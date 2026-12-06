/**
 * Backend service interfaces. Implementations: src/backend/services/* (factory `createServices`). Everything host-facing
 * goes through `SpindleHost` (injected, so tests use a fake host; see src/backend/testing/fake-host.ts).
 *
 * Error convention: services throw `RpcFailure` (src/backend/rpc/errors.ts) for typed failures; aborts surface as an
 * `AbortError` DOMException. The router maps everything else to `internal`.
 */
import type { SpindleAPI } from "lumiverse-spindle-types";
import type {
  CharacterReferenceType,
  GenerationProvider,
  ImageConnectionSummary,
  InlayConfig,
  ModelOption,
  NovelAISampling,
  ProgressInfo,
  PromptCodecId,
  RpcError,
  RpcEventName,
  RpcEvents,
  RuntimeLogEntry,
} from "../../shared/contract/index.js";

/** The Spindle backend API (global `spindle` in production, a fake in tests). */
export type SpindleHost = SpindleAPI;

/* ------------------------------------------------------------------------------------------------
 * Storage (userStorage, contract layout: src/shared/contract/storage.ts)
 * ---------------------------------------------------------------------------------------------- */

export interface StorageService {
  /** Raw JSON (missing file -> fallback; corrupt JSON -> RpcFailure storage-error). */
  readJson<T>(path: string, fallback: T): Promise<T>;
  writeJson(path: string, value: unknown): Promise<void>;
  /** Serialized read-modify-write (one FIFO per path). The mutator may return the same object. */
  updateJson<T>(path: string, fallback: T, mutate: (current: T) => T | Promise<T>): Promise<T>;
  readBinary(path: string): Promise<Uint8Array | null>;
  writeBinary(path: string, data: Uint8Array): Promise<void>;
  /** Missing path is not an error. */
  delete(path: string): Promise<void>;
  list(prefix: string): Promise<string[]>;

  /** Global settings: merge of config/model.json + settings.json + artists-global.json + anima-artists.json, normalized. */
  loadConfig(): Promise<InlayConfig>;
  /** Serialized; writes only the changed split files as diffs vs defaults. Files from a newer build are never overwritten (storage-error). */
  updateConfig(mutate: (config: InlayConfig) => InlayConfig | Promise<InlayConfig>): Promise<InlayConfig>;
}

/* ------------------------------------------------------------------------------------------------
 * Images (spindle.imageGen; spec/novelai.md §9)
 * ---------------------------------------------------------------------------------------------- */

export interface ResolvedImageTarget {
  connectionId: string;
  connectionName: string;
  /** Lumiverse provider id of the connection ("novelai", "comfyui", ...). */
  lumiverseProvider: string;
  generationProvider: GenerationProvider;
  promptCodec: PromptCodecId;
  /** `config.image.model` || connection model. */
  model: string;
  isNovelAIV5: boolean;
  comfyuiWorkflowId: string;
  /**
   * The connection's saved parameters could be read (Lumiverse returns `default_parameters` with the connection), so its saved
   * `rawRequestOverride` is merged under ours. False: a raw override we send would replace one the user saved unseen.
   */
  connectionDefaultsReadable?: boolean;
}

export interface ImageBytes { data: string; mimeType: string }

export interface NovelAIImageOptions {
  sampler?: string;
  noiseSchedule?: string;
  steps?: number;
  scale?: number;
  cfgRescale?: number;
  qualityToggle?: boolean;
  /** Coordinates on (characters carry centers) -> rawRequestOverride `use_coords:true`. */
  useCoords?: boolean;
  useOrder?: boolean;
  /** Per-character prompts (V4+). Negative per character + center go through `rawRequestOverride`. */
  characters?: Array<{ prompt: string; negativePrompt: string; center?: { x: number; y: number } }>;
  /** Director (character) reference, V4.5 models only (dropped with a log line on V5). */
  characterReferences?: Array<ImageBytes & { strength: number; fidelity: number; type: CharacterReferenceType }>;
  /** img2img through rawRequestOverride `{action:"img2img", parameters:{image, strength, noise}}`. */
  imageToImage?: ImageBytes & { strength: number; noise: number };
  /** Already-final body fields to merge into rawRequestOverride (escape hatch). */
  rawOverride?: Record<string, unknown>;
  /** V5 Full High / Medium for this request (regenerate forces the recorded one); absent = `config.novelai.effort`. */
  effort?: "high" | "medium";
}

export interface ComfyImageOptions {
  /** img2img / reference source through `resolvedSourceImages` (+ denoise) when the workflow maps `init_image`. */
  sourceImage?: ImageBytes;
  denoise?: number;
  workflowId?: string;
}

export interface ImageGenerateRequest {
  purpose: "chat" | "regenerate" | "outfit" | "reference" | "test";
  prompt: string;
  negativePrompt: string;
  width: number;
  height: number;
  /** "" / undefined = random (NovelAI: non-negative safe integer). */
  seed?: string | number;
  novelai?: NovelAIImageOptions;
  comfy?: ComfyImageOptions;
  ownerCharacterId?: string;
  ownerChatId?: string;
  connectionId?: string;
  model?: string;
  /** Default `runtime.generationAutoRetryCount`; pass 0 when an outer dispatcher (engine) already retries. */
  retries?: number;
  /** Default true: NovelAI requests run one at a time with `runtime.novelaiParallelIntervalSec` between them. */
  queue?: boolean;
  /** Keep the base64 of the result in `dataBase64` (default false). */
  includeData?: boolean;
}

export interface ImageGenerateResult {
  imageId: string;
  url: string;
  width: number;
  height: number;
  seed: string;
  provider: GenerationProvider;
  lumiverseProvider: string;
  model: string;
  mimeType: string;
  dataBase64?: string;
  /** Parameters actually sent (for the zoom view / regeneration). */
  sentParameters: Record<string, unknown>;
  /** NovelAI: the sampling actually used (AM 0.9.90 `novelaiSampling`), so a Medium image rerolls as Medium. */
  sampling?: NovelAISampling;
  attempts: number;
}

export interface ImageService {
  resolveTarget(overrides?: { connectionId?: string; model?: string }): Promise<ResolvedImageTarget>;
  generate(
    request: ImageGenerateRequest,
    options?: { signal?: AbortSignal; onProgress?: (progress: ProgressInfo) => void },
  ): Promise<ImageGenerateResult>;
  /** Deletes generated images (spindle.images.delete); unknown ids -> "unknown". */
  deleteImages(imageIds: string[]): Promise<Array<{ imageId: string; status: "removed" | "unknown" | "failed" }>>;
  listConnections(): Promise<ImageConnectionSummary[]>;
  listModels(connectionId: string): Promise<ModelOption[]>;
  testConnection(connectionId?: string): Promise<{ ok: boolean; latencyMs: number; error?: RpcError }>;
}

/* ------------------------------------------------------------------------------------------------
 * Sources (Lumiverse chats, characters, personas)
 * ---------------------------------------------------------------------------------------------- */

export interface CharacterInfo {
  characterId: string;
  name: string;
}

export interface PersonaInfo {
  personaId: string;
  name: string;
}

export interface ChatInfo {
  chatId: string;
  characterId: string;
  /** Group members (empty for single chats). */
  groupCharacterIds: string[];
  personaId: string | null;
}

export interface SourcesService {
  /** RpcFailure not-found when missing. */
  getCharacter(characterId: string): Promise<CharacterInfo>;
  getActiveChat(): Promise<ChatInfo | null>;
  getChat(chatId: string): Promise<ChatInfo>;
  /** The chat's persona (its bound persona when `chatId` is given), else the active / default one. */
  getActivePersona(chatId?: string): Promise<PersonaInfo | null>;
  /** Drop cached host data (after CHARACTER_EDITED etc.). */
  invalidate(characterId?: string): void;
}

/* ------------------------------------------------------------------------------------------------
 * Events, status, run log
 * ---------------------------------------------------------------------------------------------- */

export interface EventBus {
  emit<E extends RpcEventName>(event: E, payload: RpcEvents[E]): void;
}

export interface RunLog {
  /** Ring of 250 entries; emits `log.appended`. Also mirrors warn/error to spindle.log. */
  append(level: RuntimeLogEntry["level"], scope: string, message: string, details?: unknown): RuntimeLogEntry;
  list(options?: { sinceSeq?: number; limit?: number }): RuntimeLogEntry[];
  clear(): void;
}

/** Everything per user. Created by `createServices(host, userId)` (src/backend/services/index.ts). */
export interface BackendServices {
  host: SpindleHost;
  userId: string | undefined;
  storage: StorageService;
  images: ImageService;
  sources: SourcesService;
  events: EventBus;
  log: RunLog;
  /** Streaming settings, inspector, review gate, character profiles; absent in hand-built test services. */
  fork?: import("../fork/services.js").ForkServices;
}
