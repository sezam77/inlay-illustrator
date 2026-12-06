/**
 * Frontend state layer: one {@link AppController} per frontend (shared by the overlay, the drawer launcher and the
 * chat-side streaming UI). It owns the RPC client, a global {@link Store} of backend-backed state (status, image
 * settings), event wiring and notices. Screens use the hooks below.
 */
import { createContext } from "preact";
import { useCallback, useContext, useEffect, useRef, useState } from "preact/hooks";
import type { BackendStatus, DeepPartial, RpcError, RpcEventName, RpcEvents } from "../../shared/contract/rpc.js";
import type { InlayConfig } from "../../shared/contract/config.js";
import { RpcCallError, toRpcError, type CallOptions, type ClientMethod, type ClientParams, type ClientResult, type RpcClient } from "../rpc/client.js";
import { Store, useSelector } from "./store.js";

export type LoadState = "idle" | "loading" | "ready" | "error";

export interface AppState {
  /** Handshake state with the backend. */
  connection: LoadState;
  connectionError: RpcError | null;
  status: BackendStatus | null;
  config: InlayConfig | null;
  /** Bumped by `resync()`: views re-read what they show (the run log). */
  resyncCount: number;
}

export function createInitialAppState(): AppState {
  return { connection: "idle", connectionError: null, status: null, config: null, resyncCount: 0 };
}

export type NoticeTone = "info" | "success" | "warning" | "danger";
export interface AppNotice { tone: NoticeTone; message: string; key?: string; durationMs?: number }
type NoticeSink = (notice: AppNotice) => void;

function remove<T>(list: T[], item: T): void {
  const index = list.indexOf(item);
  if (index >= 0) list.splice(index, 1);
}

function isObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
/** Deep merge used for optimistic config patches (arrays replace). */
export function mergePatch<T>(base: T, patch: unknown): T {
  if (!isObject(base) || !isObject(patch)) return (patch === undefined ? base : (patch as T));
  const out: Record<string, unknown> = { ...base };
  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined) continue;
    out[key] = isObject(value) && isObject(out[key]) ? mergePatch(out[key], value as never) : value;
  }
  return out as T;
}

/** A break in the event sequence (backend restart, dropped events) re-reads the state after this delay (one read per burst). */
const STREAM_BREAK_RESYNC_MS = 1_000;

export class AppController {
  readonly client: RpcClient;
  readonly store = new Store<AppState>(createInitialAppState());
  readonly surface: "overlay" | "drawer" | "chat";
  private readonly noticeSinks = new Set<NoticeSink>();
  private readonly disposers: Array<() => void> = [];
  private initPromise: Promise<void> | null = null;
  /** Bumped by every status read or `status.changed`: an older `session.getStatus` answer is dropped. */
  private statusRequest = 0;
  private breakTimer: ReturnType<typeof setTimeout> | null = null;
  /** Config patches in flight (oldest first) and the last config the backend sent. */
  private readonly configPatches: Array<{ patch: DeepPartial<InlayConfig> }> = [];
  private committedConfig: InlayConfig | null = null;

  constructor(client: RpcClient, options: { surface?: "overlay" | "drawer" | "chat" } = {}) {
    this.client = client;
    this.surface = options.surface ?? "overlay";
    this.wireEvents();
    this.disposers.push(client.onStreamBreak(() => this.scheduleBreakResync()));
  }

  get state(): AppState {
    return this.store.get();
  }

  /** Typed RPC call (thin wrapper so screens only need the controller). */
  call<M extends ClientMethod>(method: M, params: ClientParams<M>, options?: CallOptions): Promise<ClientResult<M>> {
    return this.client.call(method, params, options);
  }

  /** Handshake + initial loads. Safe to call many times (one run at a time; re-runs after an error). */
  init(): Promise<void> {
    if (this.initPromise && this.state.connection !== "error") return this.initPromise;
    this.store.patch({ connection: "loading", connectionError: null });
    this.initPromise = (async () => {
      try {
        const hello = await this.call("session.hello", { protocol: 1, clientId: this.client.clientId, surface: this.surface });
        this.statusRequest += 1;
        this.store.patch({ status: hello.status });
        this.applyServerConfig(await this.call("config.get", {}));
        this.store.patch({ connection: "ready" });
      } catch (error) {
        this.store.patch({ connection: "error", connectionError: toRpcError(error) });
      }
    })();
    return this.initPromise;
  }

  setStatus(status: BackendStatus): void {
    this.store.patch({ status });
  }

  /**
   * Re-reads what the backend keeps current through events, for when the page was disconnected (events sent meanwhile
   * are lost). Does nothing before the first handshake; a failed read keeps the current state.
   */
  async resync(): Promise<void> {
    if (this.state.connection !== "ready") return;
    const statusRequest = ++this.statusRequest;
    try {
      const [status, cfg] = await Promise.all([this.call("session.getStatus", {}), this.call("config.get", {})]);
      if (statusRequest === this.statusRequest) this.setStatus(status);
      this.applyServerConfig(cfg);
      this.store.patch({ resyncCount: this.state.resyncCount + 1 });
    } catch {
      // Still disconnected or a read failed: the next reconnect or visibility change tries again.
    }
  }

  /** Host reconnect, tab shown again, event stream break: re-reads the state, or retries a failed handshake. */
  reconnect(): Promise<void> {
    return this.state.connection === "error" ? this.init() : this.resync();
  }

  /** Re-reads the backend status (chat switch). An answer older than a later status read or event is dropped. */
  async refreshStatus(): Promise<void> {
    const request = ++this.statusRequest;
    try {
      const status = await this.call("session.getStatus", {});
      if (request === this.statusRequest) this.setStatus(status);
    } catch {
      // The next switch, status.changed or resync brings the status.
    }
  }

  private scheduleBreakResync(): void {
    if (this.breakTimer) return;
    this.breakTimer = setTimeout(() => {
      this.breakTimer = null;
      void this.reconnect();
    }, STREAM_BREAK_RESYNC_MS);
  }

  /**
   * Settings read from the backend (config.get, an answer, a `config.changed` echo). Optimistic changes still in flight
   * stay on top, so the echo of an older change does not revert a newer one.
   */
  applyServerConfig(values: { config?: InlayConfig }): void {
    if (values.config) this.committedConfig = values.config;
    this.showConfig();
  }

  private showConfig(): void {
    const config = this.committedConfig && this.configPatches.reduce((c, entry) => mergePatch(c, entry.patch), this.committedConfig);
    if (config) this.store.patch({ config });
  }

  /**
   * Optimistic config patch: applied locally at once, then the normalized result. A failure drops this patch only (the
   * last backend config with the other patches in flight on top) and throws.
   */
  async updateConfigStrict(patch: DeepPartial<InlayConfig>): Promise<InlayConfig> {
    const entry = { patch };
    this.configPatches.push(entry);
    const current = this.state.config;
    if (current) this.store.patch({ config: mergePatch(current, patch) });
    try {
      const { config } = await this.call("config.update", { patch });
      remove(this.configPatches, entry);
      this.applyServerConfig({ config });
      return config;
    } catch (error) {
      remove(this.configPatches, entry);
      this.showConfig();
      throw error;
    }
  }

  /** {@link updateConfigStrict}; an error becomes a toast (null). */
  async updateConfig(patch: DeepPartial<InlayConfig>): Promise<InlayConfig | null> {
    try {
      return await this.updateConfigStrict(patch);
    } catch (error) {
      this.notifyError(error);
      return null;
    }
  }

  /** Toast / notice sinks (overlay toast store). */
  onNotice(sink: NoticeSink): () => void {
    this.noticeSinks.add(sink);
    return () => this.noticeSinks.delete(sink);
  }

  notify(notice: AppNotice): void {
    for (const sink of [...this.noticeSinks]) {
      try {
        sink(notice);
      } catch (error) {
        console.error("[Inlay Illustrator] notice sink failed:", error);
      }
    }
  }

  notifyError(error: unknown, context?: string): void {
    const rpc = toRpcError(error);
    if (rpc.code === "cancelled") return;
    this.notify({ tone: "danger", message: context ? `${context}: ${rpc.message}` : rpc.message });
  }

  destroy(): void {
    for (const dispose of this.disposers.splice(0)) dispose();
    if (this.breakTimer) clearTimeout(this.breakTimer);
    this.noticeSinks.clear();
  }

  private on<E extends RpcEventName>(event: E, handler: (payload: RpcEvents[E]) => void): void {
    this.disposers.push(this.client.on(event, handler));
  }

  private wireEvents(): void {
    this.on("status.changed", (status) => {
      this.statusRequest += 1;
      this.setStatus(status);
    });
    this.on("config.changed", ({ config }) => this.applyServerConfig({ config }));
    this.on("notice", (notice) => this.notify({ tone: notice.tone, message: notice.message, key: notice.key }));
    this.on("error", ({ error, context }) => this.notifyError(new RpcCallError(context ?? "event", error), context));
  }
}

/* ------------------------------------------------------------------------------------------------
 * Hooks
 * ---------------------------------------------------------------------------------------------- */

export const AppContext = createContext<AppController | null>(null);

export function useApp(): AppController {
  const app = useContext(AppContext);
  if (!app) throw new Error("AppContext is missing (wrap the tree in <AppContext.Provider value={controller}>).");
  return app;
}

/** Selects part of the global app state. */
export function useAppState<S>(selector: (state: AppState) => S): S {
  return useSelector(useApp().store, selector);
}

export interface QueryState<T> {
  data: T | undefined;
  error: RpcError | null;
  loading: boolean;
  /** Re-runs the query. */
  reload: () => Promise<void>;
  /** Local overwrite (optimistic updates). */
  setData: (next: T | ((previous: T | undefined) => T)) => void;
}

/**
 * Runs an RPC query when `params` changes (by JSON identity). `params === null` skips the call.
 * `deps` adds extra re-run triggers.
 * Data and error are kept with the params they belong to: other params (or null) never show them.
 */
export function useRpcQuery<M extends ClientMethod>(method: M, params: ClientParams<M> | null, deps: unknown[] = []): QueryState<ClientResult<M>> {
  const app = useApp();
  const [result, setResult] = useState<{ key: string | null; data?: ClientResult<M>; error: RpcError | null }>({ key: null, error: null });
  const [loading, setLoading] = useState(params !== null);
  const key = params === null ? null : JSON.stringify(params);
  const run = useRef(0);
  const paramsRef = useRef(params);
  paramsRef.current = params;
  const keyRef = useRef(key);
  keyRef.current = key;

  const reload = useCallback(async () => {
    const current = paramsRef.current;
    const currentKey = keyRef.current;
    // Counted even when skipped, so an answer still in flight for the previous params is dropped.
    const id = ++run.current;
    if (current === null) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const data = await app.call(method, current);
      if (id !== run.current) return;
      setResult({ key: currentKey, data, error: null });
    } catch (caught) {
      if (id !== run.current) return;
      setResult((previous) => ({ key: currentKey, data: previous.key === currentKey ? previous.data : undefined, error: toRpcError(caught) }));
    } finally {
      if (id === run.current) setLoading(false);
    }
  }, [app, method]);

  useEffect(() => {
    void reload();
  }, [key, reload, ...deps]);

  const setData = useCallback((next: ClientResult<M> | ((previous: ClientResult<M> | undefined) => ClientResult<M>)) => {
    const target = keyRef.current;
    setResult((previous) => {
      const own = previous.key === target ? previous : { key: target, error: null };
      return { ...own, data: typeof next === "function" ? (next as (p: ClientResult<M> | undefined) => ClientResult<M>)(own.data) : next };
    });
  }, []);

  const own = result.key === key;
  return { data: own ? result.data : undefined, error: own ? result.error : null, loading: loading || (key !== null && !own), reload, setData };
}
