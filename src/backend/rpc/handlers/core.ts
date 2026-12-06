/**
 * Core RPC handlers: session / status, image settings (config), image connections and test, run logs.
 *
 * Events: `config.changed` is emitted by the storage service; handlers only add `status.changed` where the status changes.
 */
import { createDefaultConfig, RPC_PROTOCOL_VERSION, type BackendStatus, type InlayConfig } from "../../../shared/contract/index.js";
import { fail } from "../errors.js";
import type { HandlerGroup, RpcContext } from "../types.js";
import { asRecord, deepMergePatch, jsonClone, str } from "../../services/util.js";

export const EXTENSION_VERSION = "0.10.0";
/** Spindle permissions the backend features need (spindle.json). `generation` delivers GENERATION_* / STREAM_TOKEN_RECEIVED; `app_manipulation` is the overlay mount (frontend). */
export const REQUIRED_PERMISSIONS = ["generation", "interceptor", "image_gen", "chat_mutation", "images", "chats", "characters", "personas", "app_manipulation"] as const;

function requireId(value: unknown, name: string): string {
  const id = str(value);
  if (!id) fail("bad-request", `${name} is required.`);
  return id;
}

/** Contract `config.update`: a `null` in the patch resets that field to its default (the normalizer alone would coerce it). */
export function nullsToDefaults(value: unknown, defaults: unknown): unknown {
  if (value === null) return defaults === undefined ? undefined : jsonClone(defaults);
  if (!value || typeof value !== "object" || Array.isArray(value)) return value;
  const d = asRecord(defaults);
  const out: Record<string, unknown> = {};
  for (const [key, v] of Object.entries(value as Record<string, unknown>)) {
    const next = nullsToDefaults(v, d[key]);
    if (next !== undefined) out[key] = next;
  }
  return out;
}

async function backendStatus(ctx: RpcContext): Promise<BackendStatus> {
  const [config, chat] = await Promise.all([ctx.storage.loadConfig(), ctx.sources.getActiveChat()]);
  let missingPermissions: string[] = [];
  try {
    const perms = ctx.host.permissions;
    if (perms && typeof perms.getGranted === "function") {
      const granted = new Set(await perms.getGranted());
      missingPermissions = REQUIRED_PERMISSIONS.filter((p) => !granted.has(p));
    } else if (perms && typeof perms.has === "function") {
      missingPermissions = REQUIRED_PERMISSIONS.filter((p) => !perms.has(p));
    }
  } catch {
    missingPermissions = [];
  }
  return {
    ready: true,
    extensionVersion: EXTENSION_VERSION,
    activeChatId: chat?.chatId ?? null,
    activeCharacterId: chat?.characterId || null,
    activeGroupCharacterIds: chat?.groupCharacterIds ?? [],
    missingPermissions,
    generationProvider: config.runtime.generationProvider,
  };
}

export const coreHandlers: HandlerGroup = {
  /* session / status */
  async "session.hello"(params, ctx) {
    if (params.protocol !== RPC_PROTOCOL_VERSION) {
      fail("protocol-mismatch", `The page speaks protocol ${String(params.protocol)}, the backend ${RPC_PROTOCOL_VERSION}. Reload the page.`, { details: { backend: RPC_PROTOCOL_VERSION, frontend: params.protocol } });
    }
    return { protocol: RPC_PROTOCOL_VERSION, status: await backendStatus(ctx) };
  },
  "session.getStatus": (_params, ctx) => backendStatus(ctx),
  async "session.closeHostDrawer"(_params, ctx) {
    const ui = (ctx.host as { ui?: { closeDrawer?: (options?: { userId?: string }) => Promise<void> | void } }).ui;
    try {
      await ui?.closeDrawer?.(ctx.userId ? { userId: ctx.userId } : undefined);
    } catch (error) {
      ctx.log.append("debug", "ui", `closeDrawer failed: ${error instanceof Error ? error.message : String(error)}`);
    }
    return { ok: true };
  },

  /* image settings */
  async "config.get"(_params, ctx) {
    return { config: await ctx.storage.loadConfig() };
  },
  async "config.update"(params, ctx) {
    const patch = asRecord(params.patch);
    // An image connection change refreshes `image.provider` (drives the codec / provider kind).
    let providerHint: string | null = null;
    const imagePatch = asRecord(patch.image);
    if (typeof imagePatch.connectionId === "string" && typeof imagePatch.provider !== "string") {
      const id = imagePatch.connectionId;
      const list = await ctx.images.listConnections().catch(() => []);
      const found = id ? list.find((c) => c.id === id) : (list.find((c) => c.isDefault) ?? list[0]);
      if (found) providerHint = found.provider;
    }
    const before = (await ctx.storage.loadConfig()).runtime.generationProvider;
    const config = await ctx.storage.updateConfig((current) => {
      const merged = nullsToDefaults(deepMergePatch(current, patch), createDefaultConfig()) as InlayConfig;
      return providerHint !== null ? { ...merged, image: { ...merged.image, provider: providerHint } } : merged;
    });
    if (config.runtime.generationProvider !== before) ctx.events.emit("status.changed", await backendStatus(ctx));
    return { config };
  },

  /* image connections */
  "connections.listImage": async (_p, ctx) => ({ connections: await ctx.images.listConnections() }),
  "connections.listImageModels": async (params, ctx) => ({ models: await ctx.images.listModels(requireId(params.connectionId, "connectionId")) }),
  "image.testConnection": (params, ctx) => ctx.images.testConnection(params.connectionId),

  /* logs */
  "logs.list": (params, ctx) => ({ entries: ctx.log.list({ sinceSeq: params.sinceSeq, limit: params.limit }) }),
  "logs.clear"(_p, ctx) {
    ctx.log.clear();
    return { ok: true };
  },
};
