/**
 * Fork services (per user): settings (`config/fork.json`), prompt inspector ring, image review gate, streaming profiles.
 * Created by `createServices` before the LLM / image services so those can be hooked (see `llmHooks`, `wrapImageService`).
 */
import {
  blankToSpace,
  FORK_PROFILES_DIR,
  FORK_SETTINGS_PATH,
  normalizeForkSettings,
  normalizeStreamProfiles,
  type ForkSettings,
  type ImageReviewDecision,
  type ImageReviewRequest,
  type InspectorEntry,
  type InspectorImageEntry,
  type InspectorLlmEntry,
  type StreamProfile,
} from "../../shared/contract/fork.js";
import type { EventBus, ImageGenerateRequest, ImageGenerateResult, ImageService, LlmMessage, RunLog, StorageService } from "../services/types.js";
import { applyPromptRules, inspectorMessages } from "./prompt-rules.js";

export const INSPECTOR_LIMIT = 40;
const MAX_TEXT = 400_000;

type NewEntry<T extends InspectorEntry> = Omit<T, "seq" | "at">;

export interface ForkSettingsStore {
  get(): Promise<ForkSettings>;
  /** Last loaded value (defaults until the first load finished). */
  cached(): ForkSettings;
  set(next: unknown): Promise<ForkSettings>;
}

export interface PromptInspector {
  recordLlm(entry: NewEntry<InspectorLlmEntry>): void;
  recordImage(entry: NewEntry<InspectorImageEntry>): void;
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
  upsertFromModel(key: string, items: Array<{ name: string; aliases: string[]; tag: string; tags: string }>): Promise<StreamProfile[]>;
}

export interface ForkServices {
  settings: ForkSettingsStore;
  inspector: PromptInspector;
  review: ReviewGate;
  profiles: ProfileStore;
}

function clip(text: string): string {
  return text.length > MAX_TEXT ? `${text.slice(0, MAX_TEXT)}\n…(${(text.length - MAX_TEXT).toLocaleString("en-US")} more characters)` : text;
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
    recordLlm(entry) {
      if (!current.inspectorEnabled) return;
      push({ ...entry, seq: ++seq, at: new Date().toISOString(), response: clip(entry.response), messages: entry.messages.map((m) => ({ role: m.role, text: clip(m.text) })) });
    },
    recordImage(entry) {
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
      const now = new Date().toISOString();
      const next = await storage.updateJson<unknown>(profilePath(key), [], (raw) => {
        const list = normalizeStreamProfiles(raw);
        for (const item of items) {
          const name = item.name.trim();
          if (!name || !item.tags.trim()) continue;
          const idx = list.findIndex((p) => p.name.toLowerCase() === name.toLowerCase());
          if (idx >= 0) {
            if (list[idx]!.source === "user") continue;
            list[idx] = { ...list[idx]!, tags: item.tags.trim(), tag: item.tag.trim() || list[idx]!.tag, aliases: item.aliases.length ? item.aliases : list[idx]!.aliases, updatedAt: now };
          } else {
            list.push({ name, aliases: item.aliases, tag: item.tag.trim(), tags: item.tags.trim(), source: "llm", updatedAt: now });
          }
        }
        return list;
      });
      events.emit("fork.profiles.changed", { key });
      return normalizeStreamProfiles(next);
    },
  };

  return { settings, inspector, review, profiles };
}

/* ------------------------------------------------------------------------------------------------
 * LLM hooks (consumed by src/backend/services/llm.ts)
 * ---------------------------------------------------------------------------------------------- */

export interface LlmForkHooks {
  rewrite(purpose: string, messages: LlmMessage[]): Promise<{ messages: LlmMessage[]; applied: string[] }>;
  record(entry: { purpose: string; provider: string; model: string; messages: LlmMessage[]; applied: string[]; response: string; error: string; durationMs: number; attempts: number }): void;
}

export function llmHooks(fork: ForkServices): LlmForkHooks {
  return {
    async rewrite(purpose, messages) {
      const settings = await fork.settings.get();
      if (!settings.promptRules.length) return { messages, applied: [] };
      return applyPromptRules(messages, purpose, settings.promptRules);
    },
    record(entry) {
      fork.inspector.recordLlm({
        kind: "llm",
        purpose: entry.purpose,
        provider: entry.provider,
        model: entry.model,
        messages: inspectorMessages(entry.messages),
        appliedRules: entry.applied,
        response: entry.response,
        error: entry.error,
        durationMs: entry.durationMs,
        attempts: entry.attempts,
      });
    },
  };
}

/* ------------------------------------------------------------------------------------------------
 * Image service wrapper: inspector + review gate
 * ---------------------------------------------------------------------------------------------- */

/** Extra fields the streaming controller passes along with a request (ignored by the image service). */
export interface ForkImageRequestExtras {
  forkPurpose?: string;
  forkReview?: boolean;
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

export function wrapImageService(inner: ImageService, fork: ForkServices): ImageService {
  return {
    ...inner,
    async generate(request, options = {}) {
      const extras = request as ImageGenerateRequest & ForkImageRequestExtras;
      const settings = await fork.settings.get();
      const purpose = extras.forkPurpose ?? request.purpose;
      if (settings.blankToSpace) request = withoutBlanks(request);
      let req: ImageGenerateRequest = request;
      let reviewed: InspectorImageEntry["reviewed"];
      const wantsReview = extras.forkReview ?? (settings.reviewImagePrompts && (request.purpose === "chat" || request.purpose === "regenerate"));
      if (wantsReview) {
        const characters = (request.novelai?.characters ?? []).map((c) => ({ prompt: c.prompt, negativePrompt: c.negativePrompt }));
        const decision = await fork.review.request(
          {
            purpose,
            chatId: request.ownerChatId ?? "",
            prompt: request.prompt,
            negativePrompt: request.negativePrompt,
            characters,
            width: request.width,
            height: request.height,
            ...(extras.forkSource ? { sourceTag: extras.forkSource.tag } : {}),
          },
          options.signal,
        );
        if (decision.action === "skip") {
          const error = new Error("Skipped in prompt review.");
          error.name = "AbortError";
          throw error;
        }
        const prompt = decision.prompt ?? request.prompt;
        const negativePrompt = decision.negativePrompt ?? request.negativePrompt;
        const edited = prompt !== request.prompt || negativePrompt !== request.negativePrompt || (decision.characters ? JSON.stringify(decision.characters) !== JSON.stringify(characters) : false);
        reviewed = edited ? "edited" : "sent";
        req = { ...request, prompt, negativePrompt };
        if (decision.characters && request.novelai?.characters) {
          req.novelai = {
            ...request.novelai,
            characters: request.novelai.characters.map((c, i) => ({ ...c, prompt: decision.characters![i]?.prompt ?? c.prompt, negativePrompt: decision.characters![i]?.negativePrompt ?? c.negativePrompt })),
          };
        }
      }
      const started = Date.now();
      const base = {
        kind: "image" as const,
        purpose,
        prompt: req.prompt,
        negativePrompt: req.negativePrompt,
        characters: (req.novelai?.characters ?? []).map((c) => ({ prompt: c.prompt, negativePrompt: c.negativePrompt })),
        width: req.width,
        height: req.height,
        ...(extras.forkSource ? { source: extras.forkSource } : {}),
        ...(reviewed ? { reviewed } : {}),
      };
      try {
        const result: ImageGenerateResult = await inner.generate(req, options);
        fork.inspector.recordImage({ ...base, provider: result.lumiverseProvider || result.provider, model: result.model, seed: result.seed, imageId: result.imageId, url: result.url, error: "", durationMs: Date.now() - started });
        return result;
      } catch (error) {
        fork.inspector.recordImage({ ...base, provider: "", model: req.model ?? "", seed: String(req.seed ?? ""), imageId: "", url: "", error: errorText(error), durationMs: Date.now() - started });
        throw error;
      }
    },
  };
}
