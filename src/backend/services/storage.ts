/**
 * StorageService over Spindle `userStorage` with the contract layout (src/shared/contract/storage.ts).
 *
 * - JSON reads: missing file -> fallback, corrupt JSON -> RpcFailure `storage-error`.
 * - Writes are serialized per path (FIFO). The config is read-modify-write inside that queue.
 * - Versions: every stored file goes through `migrateStoredFile`; files from a newer build (`tooNew`) are read best effort and
 *   never overwritten (RpcFailure `storage-error`, detailCode STORAGE_FILE_TOO_NEW).
 * - The marker `storage-schema.json` is written before the first write (AM `asset_maid:v1:schema`).
 * - Events: `config.changed` (updateConfig). RPC handlers do not emit it again.
 */
import {
  mergeStoredConfig,
  migrateStoredFile,
  normalizeConfig,
  splitConfigForStorage,
  STORAGE_FILE_VERSIONS,
  STORAGE_LAYOUT_VERSION,
  STORAGE_PATHS,
  STORAGE_SCHEMA,
  type InlayConfig,
  type StorageFileKind,
  type StoredGlobalConfig,
} from "../../shared/contract/index.js";
import { RpcFailure } from "../rpc/errors.js";
import type { EventBus, RunLog, SpindleHost, StorageService } from "./types.js";
import { asRecord, errorMessage, jsonClone, KeyedQueue } from "./util.js";

export interface StorageServiceOptions {
  events?: EventBus;
  log?: RunLog;
  now?: () => Date;
}

/** Extra members of the concrete storage service (beyond the shared interface). */
export interface StorageServiceImpl extends StorageService {
  /** Drop the in-memory config cache (tests / external edits). */
  invalidateCache(): void;
}

const CONFIG_PARTS: ReadonlyArray<{ part: keyof StoredGlobalConfig; kind: StorageFileKind; path: string }> = [
  { part: "model", kind: "config-model", path: STORAGE_PATHS.configModel },
  { part: "settings", kind: "config-settings", path: STORAGE_PATHS.configSettings },
  { part: "artistsGlobal", kind: "artists-global", path: STORAGE_PATHS.artistsGlobal },
  { part: "animaArtists", kind: "anima-artists", path: STORAGE_PATHS.animaArtists },
];
const CONFIG_QUEUE_KEY = "\u0000config";

function storageFailure(message: string, error?: unknown, detailCode?: string): RpcFailure {
  return new RpcFailure(
    { code: "storage-error", message, retryable: true, ...(detailCode ? { detailCode } : {}), ...(error !== undefined ? { details: { cause: errorMessage(error) } } : {}) },
    { cause: error },
  );
}

function normalizePath(path: string): string {
  return path.replace(/\\/g, "/").replace(/^\/+/, "");
}

export function createStorageService(host: SpindleHost, userId: string | undefined, options: StorageServiceOptions = {}): StorageServiceImpl {
  const us = host.userStorage;
  const queue = new KeyedQueue();
  const now = options.now ?? (() => new Date());
  let schemaChecked: Promise<void> | null = null;
  let configCache: { config: InlayConfig; stored: Partial<Record<keyof StoredGlobalConfig, string>>; tooNew: Set<string> } | null = null;
  /** Bumped on every cache write or reset, so a read that started before a config write never caches its older result. */
  let configGeneration = 0;
  const setConfigCache = (state: typeof configCache) => {
    configCache = state;
    configGeneration += 1;
  };

  const log = (level: "info" | "warn" | "error", message: string, details?: unknown) => options.log?.append(level, "storage", message, details);

  /** Raw read: undefined when missing; throws storage-error on I/O failure or corrupt JSON. */
  async function readRaw(path: string): Promise<unknown> {
    let text: string;
    try {
      text = await us.read(path, userId);
    } catch (error) {
      let exists = true;
      try {
        exists = await us.exists(path, userId);
      } catch {
        /* keep exists = true -> report the read failure */
      }
      if (!exists) return undefined;
      throw storageFailure(`Could not read ${path}.`, error);
    }
    if (!text.trim()) return undefined;
    try {
      return JSON.parse(text);
    } catch (error) {
      throw storageFailure(`Stored file ${path} is not valid JSON.`, error, "STORAGE_CORRUPT_JSON");
    }
  }

  async function ensureSchemaMarker(): Promise<void> {
    if (!schemaChecked) {
      schemaChecked = (async () => {
        const marker = asRecord(await readRaw(STORAGE_PATHS.schema).catch(() => ({ unreadable: true })));
        if (marker.unreadable) return;
        if (marker.schema === STORAGE_SCHEMA) {
          if (Number(marker.version) > STORAGE_LAYOUT_VERSION) log("warn", `Storage layout v${marker.version} is newer than this build (v${STORAGE_LAYOUT_VERSION}).`);
          return;
        }
        await us.write(STORAGE_PATHS.schema, JSON.stringify({ schema: STORAGE_SCHEMA, version: STORAGE_LAYOUT_VERSION, createdAt: now().toISOString() }), userId);
      })().catch((error) => {
        schemaChecked = null;
        log("warn", "Could not write the storage schema marker.", errorMessage(error));
      });
    }
    await schemaChecked;
  }

  async function writeRaw(path: string, value: unknown): Promise<void> {
    await ensureSchemaMarker();
    try {
      await us.write(path, JSON.stringify(value), userId);
    } catch (error) {
      throw storageFailure(`Could not write ${path}.`, error);
    }
  }

  /** Read + migrate one versioned file. */
  async function readVersioned(kind: StorageFileKind, path: string): Promise<{ raw: unknown; value: Record<string, unknown> | undefined; tooNew: boolean; migrated: boolean }> {
    const raw = await readRaw(path);
    if (raw === undefined) return { raw, value: undefined, tooNew: false, migrated: false };
    const result = migrateStoredFile(kind, raw);
    if (result.tooNew) log("warn", `${path} was written by a newer build (v${result.fromVersion}); it is read best effort and will not be overwritten.`);
    else if (result.applied.length) log("info", `Migrated ${path}: ${result.applied.join(", ")}`);
    return { raw, value: result.value, tooNew: result.tooNew, migrated: result.applied.length > 0 };
  }

  function assertWritable(tooNew: boolean, path: string): void {
    if (tooNew) throw storageFailure(`${path} was written by a newer version of Inlay Illustrator and cannot be changed by this version.`, undefined, "STORAGE_FILE_TOO_NEW");
  }

  async function loadConfigState() {
    if (configCache) return configCache;
    const generation = configGeneration;
    const parts: Partial<StoredGlobalConfig> = {};
    const stored: Partial<Record<keyof StoredGlobalConfig, string>> = {};
    const tooNew = new Set<string>();
    for (const { part, kind, path } of CONFIG_PARTS) {
      const read = await readVersioned(kind, path);
      if (read.value === undefined) continue;
      (parts as Record<string, unknown>)[part] = read.value;
      stored[part] = JSON.stringify(read.raw);
      if (read.tooNew) tooNew.add(path);
    }
    const state = { config: mergeStoredConfig(parts), stored, tooNew };
    // loadConfig reads outside the config queue: a write (or reset) during this read wins over the older files read here.
    if (generation !== configGeneration) return configCache ?? state;
    configCache = state;
    return state;
  }

  function withVersion(kind: StorageFileKind, value: Record<string, unknown>): Record<string, unknown> {
    return { ...value, version: STORAGE_FILE_VERSIONS[kind] };
  }

  const service: StorageServiceImpl = {
    invalidateCache() {
      setConfigCache(null);
    },

    async readJson<T>(path: string, fallback: T): Promise<T> {
      const raw = await readRaw(normalizePath(path));
      return raw === undefined ? fallback : (raw as T);
    },
    async writeJson(path, value) {
      const p = normalizePath(path);
      await queue.run(p, () => writeRaw(p, value));
    },
    async updateJson<T>(path: string, fallback: T, mutate: (current: T) => T | Promise<T>): Promise<T> {
      const p = normalizePath(path);
      return queue.run(p, async () => {
        const raw = await readRaw(p);
        const current = raw === undefined ? jsonClone(fallback) : (raw as T);
        const next = await mutate(current);
        await writeRaw(p, next);
        return next;
      });
    },
    async readBinary(path) {
      const p = normalizePath(path);
      try {
        return await us.readBinary(p, userId);
      } catch (error) {
        let exists = true;
        try {
          exists = await us.exists(p, userId);
        } catch {
          /* report the read failure */
        }
        if (!exists) return null;
        throw storageFailure(`Could not read ${p}.`, error);
      }
    },
    async writeBinary(path, data) {
      const p = normalizePath(path);
      await queue.run(p, async () => {
        await ensureSchemaMarker();
        try {
          await us.writeBinary(p, data, userId);
        } catch (error) {
          throw storageFailure(`Could not write ${p}.`, error);
        }
      });
    },
    async delete(path) {
      const p = normalizePath(path);
      await queue.run(p, async () => {
        try {
          await us.delete(p, userId);
        } catch (error) {
          let exists = true;
          try {
            exists = await us.exists(p, userId);
          } catch {
            /* report */
          }
          if (exists) throw storageFailure(`Could not delete ${p}.`, error);
        }
      });
    },
    /** Paths under `prefix`, relative to the storage root, with `/` separators. */
    async list(prefix) {
      const p = normalizePath(prefix);
      let entries: string[];
      try {
        entries = await us.list(p, userId);
      } catch {
        return [];
      }
      const dir = p === "" || p.endsWith("/") ? p : `${p}/`;
      return (Array.isArray(entries) ? entries : []).filter((e): e is string => typeof e === "string" && e.length > 0).map((e) => `${dir}${normalizePath(e)}`);
    },

    async loadConfig() {
      return jsonClone((await loadConfigState()).config);
    },
    async updateConfig(mutate) {
      const config = await queue.run(CONFIG_QUEUE_KEY, async () => {
        const state = await loadConfigState();
        const next = normalizeConfig(await mutate(jsonClone(state.config)));
        const split = splitConfigForStorage(next);
        const previous = splitConfigForStorage(state.config);
        const stored = { ...state.stored };
        // Check every part before writing any, so a refused part leaves no half-written config behind.
        const writes: Array<{ part: keyof StoredGlobalConfig; path: string; value: Record<string, unknown>; text: string }> = [];
        for (const { part, kind, path } of CONFIG_PARTS) {
          const value = withVersion(kind, asRecord(split[part]));
          const text = JSON.stringify(value);
          if (stored[part] === text) continue;
          if (state.tooNew.has(path)) {
            // A newer build's file keeps its own version: it only blocks updates that change its part.
            if (JSON.stringify(split[part] ?? {}) === JSON.stringify(previous[part] ?? {})) continue;
            assertWritable(true, path);
          }
          writes.push({ part, path, value, text });
        }
        try {
          for (const write of writes) {
            await writeRaw(write.path, write.value);
            stored[write.part] = write.text;
          }
        } catch (error) {
          // Some parts may be on disk already: reload from disk next time.
          setConfigCache(null);
          throw error;
        }
        setConfigCache({ config: next, stored, tooNew: state.tooNew });
        return next;
      });
      options.events?.emit("config.changed", { config: jsonClone(config) });
      return jsonClone(config);
    },
  };
  return service;
}
