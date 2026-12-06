/**
 * Streaming services (per user): settings (`config/fork.json`), prompt inspector ring, image review gate, character profiles.
 * Created by `createServices` before the image service so it can be wrapped (see `wrapImageService`).
 */
import {
  blankToSpace,
  FORK_PROFILES_DIR,
  FORK_SETTINGS_PATH,
  normalizeForkSettings,
  mergeModelProfiles,
  normalizeStreamProfiles,
  type ForkSettings,
  type ImageReviewDecision,
  type ImageReviewRequest,
  type InspectorEntry,
  type ModelProfileItem,
  type StreamProfile,
} from "../../shared/contract/fork.js";
import type { EventBus, ImageGenerateRequest, ImageGenerateResult, ImageService, RunLog, StorageService } from "../services/types.js";

export const INSPECTOR_LIMIT = 40;

export interface ForkSettingsStore {
  get(): Promise<ForkSettings>;
  /** Last loaded value (defaults until the first load finished). */
  cached(): ForkSettings;
  set(next: unknown): Promise<ForkSettings>;
}

export interface PromptInspector {
  record(entry: Omit<InspectorEntry, "seq" | "at">): void;
  list(): InspectorEntry[];
  clear(): void;
}

export interface ReviewGate {
  /** Resolves when the user decides; rejects with an AbortError when `signal` aborts. */
  request(input: Omit<ImageReviewRequest, "reviewId" | "at">, signal?: AbortSignal): Promise<ImageReviewDecision>;
  resolve(decision: ImageReviewDecision): boolean;
  list(): ImageReviewRequest[];
}

export interface ProfileStore {
  load(key: string): Promise<StreamProfile[]>;
  save(key: string, profiles: StreamProfile[]): Promise<StreamProfile[]>;
  /** Adds / updates LLM-written profiles (user-edited profiles are never overwritten by the model). */
  upsertFromModel(key: string, items: ModelProfileItem[]): Promise<StreamProfile[]>;
}

export interface ForkServices {
  settings: ForkSettingsStore;
  inspector: PromptInspector;
  review: ReviewGate;
  profiles: ProfileStore;
}

function abortError(): Error {
  try {
    return new DOMException("The operation was aborted.", "AbortError");
  } catch {
    const e = new Error("The operation was aborted.");
    e.name = "AbortError";
    return e;
  }
}

export function createForkServices(deps: { storage: StorageService; events: EventBus; log: RunLog }): ForkServices {
  const { storage, events, log } = deps;

  /* settings */
  let current = normalizeForkSettings({});
  let loaded: Promise<ForkSettings> | null = null;
  const settings: ForkSettingsStore = {
    get() {
      loaded ??= storage
        .readJson<unknown>(FORK_SETTINGS_PATH, {})
        .then((raw) => (current = normalizeForkSettings(raw)))
        .catch((error: unknown) => {
          log.append("warn", "fork", `Fork settings unreadable, using defaults: ${error instanceof Error ? error.message : String(error)}`);
          return current;
        });
      return loaded;
    },
    cached: () => current,
    async set(next) {
      const value = normalizeForkSettings(next);
      await storage.writeJson(FORK_SETTINGS_PATH, value);
      current = value;
      loaded = Promise.resolve(value);
      events.emit("fork.settings.changed", { settings: value });
      return value;
    },
  };
  void settings.get();

  /* inspector */
  let entries: InspectorEntry[] = [];
  let seq = 0;
  const push = (entry: InspectorEntry) => {
    entries = [entry, ...entries].slice(0, INSPECTOR_LIMIT);
    events.emit("fork.inspector.appended", { entry });
  };
  const inspector: PromptInspector = {
    record(entry) {
      if (!current.inspectorEnabled) return;
      push({ ...entry, seq: ++seq, at: new Date().toISOString() });
    },
    list: () => entries,
    clear() {
      entries = [];
    },
  };

  /* review gate */
  const pending = new Map<string, { request: ImageReviewRequest; resolve: (d: ImageReviewDecision) => void }>();
  let reviewSeq = 0;
  const emitReviews = () => events.emit("fork.review.changed", { reviews: [...pending.values()].map((p) => p.request) });
  const review: ReviewGate = {
    request(input, signal) {
      if (signal?.aborted) return Promise.reject(abortError());
      const reviewId = `review-${Date.now().toString(36)}-${++reviewSeq}`;
      const request: ImageReviewRequest = { ...input, reviewId, at: new Date().toISOString() };
      return new Promise<ImageReviewDecision>((resolve, reject) => {
        const onAbort = () => {
          if (pending.delete(reviewId)) emitReviews();
          reject(abortError());
        };
        signal?.addEventListener("abort", onAbort, { once: true });
        pending.set(reviewId, {
          request,
          resolve: (decision) => {
            signal?.removeEventListener("abort", onAbort);
            resolve(decision);
          },
        });
        emitReviews();
      });
    },
    resolve(decision) {
      const entry = pending.get(decision.reviewId);
      if (!entry) return false;
      pending.delete(decision.reviewId);
      entry.resolve(decision);
      emitReviews();
      return true;
    },
    list: () => [...pending.values()].map((p) => p.request),
  };

  /* profiles */
  const profilePath = (key: string) => `${FORK_PROFILES_DIR}${key}.json`;
  const profiles: ProfileStore = {
    async load(key) {
      try {
        return normalizeStreamProfiles(await storage.readJson<unknown>(profilePath(key), []));
      } catch {
        return [];
      }
    },
    async save(key, list) {
      const value = normalizeStreamProfiles(list);
      await storage.writeJson(profilePath(key), value);
      events.emit("fork.profiles.changed", { key });
      return value;
    },
    async upsertFromModel(key, items) {
      const next = await storage.updateJson<unknown>(profilePath(key), [], (raw) => mergeModelProfiles(normalizeStreamProfiles(raw), items));
      events.emit("fork.profiles.changed", { key });
      return normalizeStreamProfiles(next);
    },
  };

  return { settings, inspector, review, profiles };
}

/* ------------------------------------------------------------------------------------------------
 * Image service wrapper: blank cleanup + inspector
 * ---------------------------------------------------------------------------------------------- */

/** Extra fields the streaming controller passes along with a request (ignored by the image service). */
export interface ForkImageRequestExtras {
  forkPurpose?: string;
  forkSource?: { tag: string; names: string[]; missingProfiles: string[] };
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** Braille blanks → spaces in every prompt of a request (the fork `blankToSpace` setting). */
function withoutBlanks<T extends ImageGenerateRequest>(request: T): T {
  const next: T = { ...request, prompt: blankToSpace(request.prompt), negativePrompt: blankToSpace(request.negativePrompt ?? "") };
  if (request.novelai?.characters) {
    next.novelai = {
      ...request.novelai,
      characters: request.novelai.characters.map((c) => ({ ...c, prompt: blankToSpace(c.prompt), negativePrompt: blankToSpace(c.negativePrompt ?? "") })),
    };
  }
  return next;
}

/** Records every image request in the inspector (the streaming controller runs the review gate itself, before this). */
export function wrapImageService(inner: ImageService, fork: ForkServices): ImageService {
  return {
    ...inner,
    async generate(request, options = {}) {
      const extras = request as ImageGenerateRequest & ForkImageRequestExtras;
      const settings = await fork.settings.get();
      const purpose = extras.forkPurpose ?? request.purpose;
      const req = settings.blankToSpace ? withoutBlanks(request) : request;
      const started = Date.now();
      const base = {
        purpose,
        prompt: req.prompt,
        negativePrompt: req.negativePrompt,
        characters: (req.novelai?.characters ?? []).map((c) => ({ prompt: c.prompt, negativePrompt: c.negativePrompt })),
        width: req.width,
        height: req.height,
        ...(extras.forkSource ? { source: extras.forkSource } : {}),
      };
      try {
        const result: ImageGenerateResult = await inner.generate(req, options);
        fork.inspector.record({ ...base, provider: result.lumiverseProvider || result.provider, model: result.model, seed: result.seed, imageId: result.imageId, url: result.url, error: "", durationMs: Date.now() - started });
        return result;
      } catch (error) {
        fork.inspector.record({ ...base, provider: "", model: req.model ?? "", seed: String(req.seed ?? ""), imageId: "", url: "", error: errorText(error), durationMs: Date.now() - started });
        throw error;
      }
    },
  };
}
