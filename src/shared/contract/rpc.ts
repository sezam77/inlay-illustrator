/**
 * Frontend <-> backend protocol (settings overlay + chat-side streaming UI <-> Spindle backend).
 * Transport: `ctx.sendToBackend` / `spindle.sendToFrontend` messages carrying {@link RpcEnvelope} objects.
 * Every request has a `requestId`; the backend answers with exactly one response with the same `requestId`
 * and `method`. Events are pushed without a request.
 */
import type { GenerationProvider, InlayConfig, PromptCodecId } from "./config.js";
import type { ForkSettings, ImageReviewDecision, ImageReviewRequest, InspectorEntry, StreamProfile, StreamProfileScope } from "./fork.js";

export const RPC_PROTOCOL_VERSION = 1;
/** Message `type` used on the Spindle frontend/backend channel. */
export const RPC_MESSAGE_TYPE = "inlay-illustrator:rpc";

/* ------------------------------------------------------------------------------------------------
 * Shared DTOs
 * ---------------------------------------------------------------------------------------------- */

export type DeepPartial<T> = T extends readonly (infer _U)[] ? T : T extends object ? { [K in keyof T]?: DeepPartial<T[K]> } : T;

/** `generationProvider` / `promptCodec` are null for providers other than NovelAI and ComfyUI (not supported). */
export interface ImageConnectionSummary { id: string; name: string; provider: string; model: string; isDefault: boolean; generationProvider: GenerationProvider | null; promptCodec: PromptCodecId | null }
export interface ModelOption { id: string; label: string }

export interface BackendStatus {
  ready: boolean;
  extensionVersion: string;
  activeChatId: string | null;
  activeCharacterId: string | null;
  /** Group chat member character ids (empty for single chats). */
  activeGroupCharacterIds: string[];
  /** Missing permissions (e.g. "image_gen", "generation", "chat_mutation"). */
  missingPermissions: string[];
  generationProvider: GenerationProvider;
}

export interface ProgressInfo {
  /** English label (Korean original in `labelKo` when the AM text exists). */
  label: string;
  labelKo?: string;
  done?: number;
  total?: number;
  /** 0..1 */
  fraction?: number;
  retry?: { attempt: number; total: number };
  /** Formatted retry count `${attempt}/${total}` for task observability. */
  retryCount?: string;
  queue?: { position: number; depth: number };
}

export interface RuntimeLogEntry { seq: number; at: string; level: "debug" | "info" | "warn" | "error"; scope: string; message: string; details?: unknown }

/* ------------------------------------------------------------------------------------------------
 * Errors
 * ---------------------------------------------------------------------------------------------- */

export type RpcErrorCode =
  | "bad-request"
  | "unknown-method"
  | "not-found"
  | "conflict" // revision/base mismatch (AM `ASSET_MAID_CHARX_EXTERNAL_CHANGE`, draft base changed ...)
  | "busy" // another job holds the lock
  | "cancelled"
  | "timeout"
  | "permission-denied"
  | "unsupported" // provider/model lacks the feature
  | "provider-error" // LLM or image provider failure
  | "storage-error" // userStorage read/write failed or result indeterminate
  | "protocol-mismatch"
  | "internal";

export interface RpcError {
  code: RpcErrorCode;
  /** English message for the UI. */
  message: string;
  /** Korean original when the message comes from Asset Maid. */
  messageKo?: string;
  retryable?: boolean;
  /** AM-style machine codes, e.g. ANALYZER_TIMEOUT, IMAGE_REQUEST_RETRY_EXHAUSTED. */
  detailCode?: string;
  details?: unknown;
}

/* ------------------------------------------------------------------------------------------------
 * Methods: name -> { params, result }
 * ---------------------------------------------------------------------------------------------- */

type Empty = Record<string, never>;
type Ok = { ok: true };

export interface RpcMethods {
  /* session / status */
  "session.hello": { params: { protocol: number; clientId: string; surface: "overlay" | "drawer" | "chat" }; result: { protocol: number; status: BackendStatus } };
  "session.getStatus": { params: Empty; result: BackendStatus };
  /** Close the host's sidebar drawer (`spindle.ui.closeDrawer`): it is layered above the app overlay. No-op when unavailable. */
  "session.closeHostDrawer": { params: Empty; result: Ok };

  /* image settings (image-model page) */
  "config.get": { params: Empty; result: { config: InlayConfig } };
  /**
   * Deep-merge patch then normalize. Plain objects merge; arrays/primitives replace; `undefined` is skipped; `null` replaces
   * the value and the normalizer then falls back to the field default (= reset to default).
   */
  "config.update": { params: { patch: DeepPartial<InlayConfig> }; result: { config: InlayConfig } };

  /* image connections */
  "connections.listImage": { params: Empty; result: { connections: ImageConnectionSummary[] } };
  "connections.listImageModels": { params: { connectionId: string }; result: { models: ModelOption[] } };
  "image.testConnection": { params: { connectionId?: string }; result: { ok: boolean; latencyMs: number; error?: RpcError } };

  /* logs */
  "logs.list": { params: { sinceSeq?: number; limit?: number }; result: { entries: RuntimeLogEntry[] } };
  "logs.clear": { params: Empty; result: Ok };

  /* streaming mode (contract fork.ts): settings, prompt inspector, review gate, character profiles */
  "fork.settings.get": { params: Empty; result: { settings: ForkSettings } };
  "fork.settings.set": { params: { settings: ForkSettings }; result: { settings: ForkSettings } };
  "fork.inspector.list": { params: Empty; result: { entries: InspectorEntry[] } };
  "fork.inspector.clear": { params: Empty; result: Ok };
  "fork.review.list": { params: Empty; result: { reviews: ImageReviewRequest[] } };
  "fork.review.resolve": { params: ImageReviewDecision; result: { ok: boolean } };
  /** Profiles of a chat's scope (no chatId: the active chat). */
  "fork.profiles.get": { params: { chatId?: string }; result: StreamProfileScope };
  "fork.profiles.save": { params: { key: string; profiles: StreamProfile[] }; result: { profiles: StreamProfile[] } };
  /** The instruction the roleplay model would get now (no chatId: the active chat). */
  "fork.stream.preview": { params: { chatId?: string }; result: { text: string; scopeKey: string; enabled: boolean } };
  /** Render a streamed illustration again (`index` = position among the message's illustrations). */
  "fork.stream.reroll": { params: { chatId: string; messageId: string; index: number }; result: Ok };
}

export type RpcMethod = keyof RpcMethods;
export type RpcParams<M extends RpcMethod> = RpcMethods[M]["params"];
export type RpcResult<M extends RpcMethod> = RpcMethods[M]["result"];

/* ------------------------------------------------------------------------------------------------
 * Events (backend -> frontend)
 * ---------------------------------------------------------------------------------------------- */

export interface RpcEvents {
  "status.changed": BackendStatus;
  "config.changed": { config: InlayConfig };
  "log.appended": { entry: RuntimeLogEntry };
  /** Non-fatal notice / toast. */
  notice: { tone: "info" | "success" | "warning" | "danger"; message: string; messageKo?: string; key?: string };
  error: { error: RpcError; context?: string };
  /* streaming mode */
  "fork.settings.changed": { settings: ForkSettings };
  "fork.inspector.appended": { entry: InspectorEntry };
  "fork.review.changed": { reviews: ImageReviewRequest[] };
  "fork.profiles.changed": { key: string };
}
export type RpcEventName = keyof RpcEvents;

/* ------------------------------------------------------------------------------------------------
 * Envelopes
 * ---------------------------------------------------------------------------------------------- */

export interface RpcRequestEnvelope<M extends RpcMethod = RpcMethod> {
  type: typeof RPC_MESSAGE_TYPE;
  kind: "request";
  protocol: typeof RPC_PROTOCOL_VERSION;
  requestId: string;
  method: M;
  params: RpcParams<M>;
}
export type RpcResponseEnvelope<M extends RpcMethod = RpcMethod> =
  | { type: typeof RPC_MESSAGE_TYPE; kind: "response"; protocol: typeof RPC_PROTOCOL_VERSION; requestId: string; method: M; ok: true; result: RpcResult<M> }
  | { type: typeof RPC_MESSAGE_TYPE; kind: "response"; protocol: typeof RPC_PROTOCOL_VERSION; requestId: string; method: M; ok: false; error: RpcError };
export interface RpcEventEnvelope<E extends RpcEventName = RpcEventName> {
  type: typeof RPC_MESSAGE_TYPE;
  kind: "event";
  protocol: typeof RPC_PROTOCOL_VERSION;
  event: E;
  payload: RpcEvents[E];
  /** Monotonic per backend start. */
  seq: number;
}

/** Discriminated unions over all methods / events. */
export type RpcRequest = { [M in RpcMethod]: RpcRequestEnvelope<M> }[RpcMethod];
export type RpcResponse = { [M in RpcMethod]: RpcResponseEnvelope<M> }[RpcMethod];
export type RpcEvent = { [E in RpcEventName]: RpcEventEnvelope<E> }[RpcEventName];
export type RpcEnvelope = RpcRequest | RpcResponse | RpcEvent;

/** Runtime list of methods (for validation / routing tables). */
export const RPC_METHODS = [
  "session.hello", "session.getStatus", "session.closeHostDrawer",
  "config.get", "config.update",
  "connections.listImage", "connections.listImageModels", "image.testConnection",
  "logs.list", "logs.clear",
  "fork.settings.get", "fork.settings.set", "fork.inspector.list", "fork.inspector.clear", "fork.review.list", "fork.review.resolve",
  "fork.profiles.get", "fork.profiles.save", "fork.stream.preview", "fork.stream.reroll",
] as const satisfies readonly RpcMethod[];

export const RPC_EVENTS = [
  "status.changed", "config.changed", "log.appended", "notice", "error",
  "fork.settings.changed", "fork.inspector.appended", "fork.review.changed", "fork.profiles.changed",
] as const satisfies readonly RpcEventName[];

// Compile-time completeness checks: every method / event is listed exactly in the runtime arrays.
type MissingMethods = Exclude<RpcMethod, (typeof RPC_METHODS)[number]>;
type MissingEvents = Exclude<RpcEventName, (typeof RPC_EVENTS)[number]>;
const _methodsComplete: MissingMethods extends never ? true : MissingMethods = true;
const _eventsComplete: MissingEvents extends never ? true : MissingEvents = true;
void _methodsComplete;
void _eventsComplete;

const METHOD_SET = new Set<string>(RPC_METHODS);
const EVENT_SET = new Set<string>(RPC_EVENTS);

export function isRpcMethod(value: unknown): value is RpcMethod {
  return typeof value === "string" && METHOD_SET.has(value);
}
export function isRpcEventName(value: unknown): value is RpcEventName {
  return typeof value === "string" && EVENT_SET.has(value);
}

function envelopeBase(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const v = value as Record<string, unknown>;
  return v.type === RPC_MESSAGE_TYPE ? v : null;
}
/** Structural guard (params are validated by each handler). */
export function isRpcRequest(value: unknown): value is RpcRequest {
  const v = envelopeBase(value);
  return !!v && v.kind === "request" && typeof v.requestId === "string" && v.requestId !== "" && isRpcMethod(v.method) && typeof v.params === "object" && v.params !== null;
}
export function isRpcResponse(value: unknown): value is RpcResponse {
  const v = envelopeBase(value);
  return !!v && v.kind === "response" && typeof v.requestId === "string" && isRpcMethod(v.method) && typeof v.ok === "boolean";
}
export function isRpcEvent(value: unknown): value is RpcEvent {
  const v = envelopeBase(value);
  return !!v && v.kind === "event" && isRpcEventName(v.event) && typeof v.seq === "number";
}

let requestCounter = 0;
/** Request id: `<clientId>:<base36 time>:<counter>`. */
export function createRequestId(clientId = "ui"): string {
  requestCounter = (requestCounter + 1) % Number.MAX_SAFE_INTEGER;
  return `${clientId}:${Date.now().toString(36)}:${requestCounter.toString(36)}`;
}
export function createRequest<M extends RpcMethod>(method: M, params: RpcParams<M>, requestId: string = createRequestId()): RpcRequestEnvelope<M> {
  return { type: RPC_MESSAGE_TYPE, kind: "request", protocol: RPC_PROTOCOL_VERSION, requestId, method, params };
}
export function okResponse<M extends RpcMethod>(request: Pick<RpcRequestEnvelope<M>, "requestId" | "method">, result: RpcResult<M>): RpcResponseEnvelope<M> {
  return { type: RPC_MESSAGE_TYPE, kind: "response", protocol: RPC_PROTOCOL_VERSION, requestId: request.requestId, method: request.method, ok: true, result };
}
export function errorResponse<M extends RpcMethod>(request: Pick<RpcRequestEnvelope<M>, "requestId" | "method">, error: RpcError): RpcResponseEnvelope<M> {
  return { type: RPC_MESSAGE_TYPE, kind: "response", protocol: RPC_PROTOCOL_VERSION, requestId: request.requestId, method: request.method, ok: false, error };
}
export function createEvent<E extends RpcEventName>(event: E, payload: RpcEvents[E], seq: number): RpcEventEnvelope<E> {
  return { type: RPC_MESSAGE_TYPE, kind: "event", protocol: RPC_PROTOCOL_VERSION, event, payload, seq };
}
export function rpcError(code: RpcErrorCode, message: string, extra: Omit<RpcError, "code" | "message"> = {}): RpcError {
  return { code, message, ...extra };
}

/** Handler table type for the backend router. */
export type RpcHandlers<Ctx = unknown> = { [M in RpcMethod]: (params: RpcParams<M>, ctx: Ctx) => Promise<RpcResult<M>> | RpcResult<M> };
