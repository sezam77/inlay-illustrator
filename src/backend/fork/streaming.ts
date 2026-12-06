/**
 * Streaming mode controller (per user).
 *
 * - Interceptor: injects the instruction (known character list from the profile store) and turns baked image blocks of
 *   older replies back into their `{[...] ...}` tags, so the model keeps the format.
 * - STREAM_TOKEN_RECEIVED: accumulates the reply; each completed profile is stored at once, each completed image tag is
 *   composed (rating split + artist + appearances) and queued for the image model while the text keeps streaming.
 * - Render content processor: profiles are hidden, tags show a placeholder or the finished image, unfinished tags at the
 *   stream's end are hidden.
 * - GENERATION_ENDED: profiles are removed from the stored message and finished images baked in; images that finish
 *   later are baked when they finish.
 * - Stop / swipe / regenerate / delete cancel unfinished images of that reply.
 */
import {
  blankToSpace,
  mergeModelProfiles,
  normalizeStreamingSettings,
  novelaiDimension,
  profileScopeKey,
  STREAM_PLACEHOLDER,
  streamImageTarget,
  type ModelProfileItem,
  type StreamImageTarget,
  type StreamingSettings,
  type StreamProfile,
} from "../../shared/contract/fork.js";
import { loadMessages, swipeContent, writeSwipeContent, type ChatMessageView } from "../pipeline/host-chat.js";
import type { BackendServices, ImageGenerateRequest } from "../services/types.js";
import type { ForkImageRequestExtras, ForkServices } from "./services.js";
import {
  bakedStreamBlocks,
  composeStreamPrompt,
  findImageTags,
  findProfiles,
  hideIncomplete,
  isUserName,
  mapImageTags,
  removeImageTags,
  renderInstruction,
  renderPlaceholder,
  renderStreamImage,
  restoreStreamBlocks,
  stripProfiles,
  tagKey,
  type ImageTagMatch,
} from "./stream-markup.js";

type JobState = "queued" | "review" | "rendering" | "done" | "failed" | "cancelled";

interface StreamJob {
  key: string;
  chatId: string;
  generationId: string;
  messageId: string | null;
  swipeId: number | null;
  tag: ImageTagMatch;
  state: JobState;
  width: number;
  height: number;
  prompt: string;
  result: { imageId: string; url: string; width: number; height: number } | null;
  error: string;
  abort: AbortController;
  /** Reroll: which stream item of the message (document order) to replace. */
  itemIndex?: number;
}

interface GenState {
  generationId: string;
  chatId: string;
  type: string;
  targetMessageId: string;
  buffer: string;
  scanned: number;
  seenTags: Set<string>;
  seenProfiles: Set<string>;
  overCap: Set<string>;
  scopeKey: Promise<string>;
  /** The chat's persona name (POV: never drawn, never profiled; persona profiles on: profiled like everyone). */
  userName: Promise<string>;
  profiles: StreamProfile[];
  /** Profiles the model wrote in this reply (re-applied when the stored list arrives later). */
  written: ModelProfileItem[];
  profilesReady: Promise<void>;
  settings: StreamingSettings;
  count: number;
  ended: boolean;
  stopped: boolean;
  messageId: string | null;
  swipeId: number | null;
  startedAt: number;
}

export interface InterceptorMessageLike {
  role: string;
  content: string | Array<{ type: string; text?: string; [key: string]: unknown }>;
  [key: string]: unknown;
}

export interface StreamingController {
  enabled(): boolean;
  blocksAnalyzerAuto(): boolean;
  onGenerationStarted(payload: unknown): void;
  onToken(payload: unknown): void;
  onGenerationEnded(payload: unknown): Promise<void>;
  onGenerationStopped(payload: unknown): Promise<void>;
  onMessageSwiped(payload: unknown): Promise<void>;
  onMessageDeleted(payload: unknown): void;
  /** Render-origin content processor; null = unchanged. Synchronous and cheap. */
  renderContent(input: { chatId: string; content: string; isUser: boolean }): string | null;
  intercept<T extends InterceptorMessageLike>(messages: T[], context: { chatId?: string; characterId?: string | null; generationType?: string }): Promise<T[]>;
  reroll(input: { chatId: string; messageId: string; index: number }): Promise<void>;
  instructionPreview(chatId?: string): Promise<{ text: string; scopeKey: string; enabled: boolean }>;
  scopeFor(chatId?: string): Promise<{ key: string; label: string }>;
  dispose(): void;
}

function rec(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}
function str(value: unknown): string {
  return typeof value === "string" ? value : "";
}
function cancelledNow(job: { state: string }): boolean {
  return job.state === "cancelled";
}
function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
function isAbort(error: unknown): boolean {
  return !!error && typeof error === "object" && (error as { name?: unknown }).name === "AbortError";
}

/** Hover text of a finished image: the base prompt, then each NovelAI character prompt. */
function promptTitle(prompt: string, characters: ReadonlyArray<{ prompt: string }>): string {
  return [prompt, ...characters.map((c, i) => `Character ${i + 1}: ${c.prompt}`)].join("\n");
}

const GEN_MAX_AGE_MS = 30 * 60_000;
const STOP_FINALIZE_DELAY_MS = 1500;

export function createStreamingController(services: BackendServices): StreamingController {
  const fork = services.fork as ForkServices;
  const { host, log } = services;
  const gens = new Map<string, GenState>();
  const jobsByChat = new Map<string, Map<string, StreamJob>>();
  const scopeCache = new Map<string, Promise<{ key: string; label: string }>>();
  const userNameCache = new Map<string, { at: number; name: Promise<string> }>();
  const writeChains = new Map<string, Promise<unknown>>();
  let queue: Promise<unknown> = Promise.resolve();
  let disposed = false;

  const settings = () => fork.settings.cached().streaming;
  const info = (message: string, details?: unknown) => log.append("info", "stream", message, details);
  const warn = (message: string, details?: unknown) => log.append("warn", "stream", message, details);

  function chatJobs(chatId: string): Map<string, StreamJob> {
    let map = jobsByChat.get(chatId);
    if (!map) jobsByChat.set(chatId, (map = new Map()));
    return map;
  }

  function scopeFor(chatId?: string): Promise<{ key: string; label: string }> {
    const id = chatId ?? "";
    const cached = id ? scopeCache.get(id) : undefined;
    if (cached) return cached;
    const promise = (async () => {
      const chat = id ? await services.sources.getChat(id) : await services.sources.getActiveChat();
      if (!chat) return { key: profileScopeKey(null, null), label: "No chat" };
      // Profiles are per chat: the same card can tell different stories (outfits, alternate universes) in each chat.
      const key = profileScopeKey(null, chat.chatId);
      if (chat.groupCharacterIds.length) return { key, label: "this group chat" };
      let name = "";
      try {
        name = (await services.sources.getCharacter(chat.characterId)).name;
      } catch {
        /* name unavailable */
      }
      return { key, label: name ? `this chat with ${name}` : "this chat" };
    })();
    if (id) {
      scopeCache.set(id, promise);
      promise.catch(() => scopeCache.delete(id));
    }
    return promise;
  }

  /** Persona name of a chat (cached briefly: personas can be switched mid-chat). */
  function userNameFor(chatId?: string): Promise<string> {
    const id = chatId ?? "";
    const hit = userNameCache.get(id);
    if (hit && Date.now() - hit.at < 60_000) return hit.name;
    const name = services.sources
      .getActivePersona(id || undefined)
      .then((p) => p?.name ?? "")
      .catch(() => "");
    userNameCache.set(id, { at: Date.now(), name });
    return name;
  }

  function prune(): void {
    const now = Date.now();
    for (const [id, gen] of gens) if (now - gen.startedAt > GEN_MAX_AGE_MS) gens.delete(id);
    for (const [chatId, map] of jobsByChat) {
      for (const [key, job] of map) if ((job.state === "done" || job.state === "failed" || job.state === "cancelled") && map.size > 200) map.delete(key);
      if (!map.size) jobsByChat.delete(chatId);
    }
  }

  function newGen(generationId: string, chatId: string, type: string, targetMessageId: string): GenState {
    const s = normalizeStreamingSettings(settings());
    const scopeKey = scopeFor(chatId).then((scope) => scope.key);
    const gen: GenState = {
      generationId,
      chatId,
      type,
      targetMessageId,
      buffer: "",
      scanned: 0,
      seenTags: new Set(),
      seenProfiles: new Set(),
      overCap: new Set(),
      scopeKey,
      userName: userNameFor(chatId),
      profiles: [],
      written: [],
      profilesReady: Promise.resolve(),
      settings: s,
      count: 0,
      ended: false,
      stopped: false,
      messageId: null,
      swipeId: null,
      startedAt: Date.now(),
    };
    gen.profilesReady = scopeKey
      .then((key) => fork.profiles.load(key))
      .then((list) => {
        // Profiles written during this reply win over the stored ones.
        gen.profiles = mergeModelProfiles(list, gen.written);
      })
      .catch((error: unknown) => {
        warn(`Profiles unavailable: ${errorText(error)}`);
      });
    gens.set(generationId, gen);
    prune();
    return gen;
  }

  function cancelJob(job: StreamJob, reason: string): void {
    if (job.state === "done" || job.state === "failed" || job.state === "cancelled") return;
    job.state = "cancelled";
    job.error = reason;
    job.abort.abort();
  }

  /* ---------------------------------------------------------------------------------------------- */

  function scan(gen: GenState, text: string): void {
    // Profiles first: an image tag later in the same chunk must see them.
    const profiles = findProfiles(text);
    const fresh = profiles.filter((p) => !gen.seenProfiles.has(profileSeenKey(p)));
    if (fresh.length) void storeProfiles(gen, fresh);
    for (const tag of findImageTags(text)) {
      if (gen.seenTags.has(tag.key)) continue;
      gen.seenTags.add(tag.key);
      if (gen.count >= gen.settings.maxImagesPerReply) {
        gen.overCap.add(tag.key);
        continue;
      }
      gen.count += 1;
      startJob(gen, tag);
    }
  }

  /** Merges profiles the model just wrote into this reply's set and stores them (the user's own profile is skipped unless persona profiles are on). */
  function storeProfiles(gen: GenState, found: ReturnType<typeof findProfiles>): void {
    for (const p of found) gen.seenProfiles.add(profileSeenKey(p));
    // Set synchronously: a job started by the same scan waits for this merge.
    const work = gen.userName.then(async (userName) => {
      const fresh = userName && !gen.settings.personaProfiles ? found.filter((p) => !isUserName(p.name, userName)) : found;
      if (!fresh.length) return;
      const items: ModelProfileItem[] = fresh.map((p) => ({ name: p.name, aliases: p.aliases, tag: p.tag, tags: p.tags, outfit: p.outfit }));
      gen.written.push(...items);
      gen.profiles = mergeModelProfiles(gen.profiles, items);
      try {
        await fork.profiles.upsertFromModel(await gen.scopeKey, items);
        info(`Stored ${fresh.length} character profile(s): ${fresh.map((p) => (p.outfit ? `${p.name}.${p.outfit}` : p.name)).join(", ")}`);
      } catch (error) {
        warn(`Could not store profiles: ${errorText(error)}`);
      }
    });
    gen.profilesReady = Promise.all([gen.profilesReady, work]).then(
      () => undefined,
      () => undefined,
    );
  }

  function profileSeenKey(p: { name: string; outfit: string }): string {
    return `${p.name} ${p.outfit}`.toLowerCase();
  }

  function startJob(gen: GenState, tag: ImageTagMatch, itemIndex?: number): StreamJob {
    const map = chatJobs(gen.chatId);
    const previous = map.get(tag.key);
    if (previous && itemIndex === undefined && previous.state !== "cancelled" && previous.state !== "failed") return previous;
    if (previous) cancelJob(previous, "replaced");
    const job: StreamJob = {
      key: tag.key,
      chatId: gen.chatId,
      generationId: gen.generationId,
      messageId: gen.messageId,
      swipeId: gen.swipeId,
      tag,
      state: "queued",
      width: gen.settings.width,
      height: gen.settings.height,
      prompt: "",
      result: null,
      error: "",
      abort: new AbortController(),
      ...(itemIndex !== undefined ? { itemIndex } : {}),
    };
    map.set(tag.key, job);
    queue = queue.then(() => runJob(gen, job)).catch(() => undefined);
    return job;
  }

  async function runJob(gen: GenState, job: StreamJob): Promise<void> {
    if (disposed || job.state === "cancelled") return;
    await gen.profilesReady;
    // A stop / swipe may have cancelled the job while it waited.
    if (cancelledNow(job)) return;
    const s = gen.settings;
    const target = await imageTarget(s.connectionId);
    if (cancelledNow(job)) return;
    const width = target.novelai ? novelaiDimension(s.width) : s.width;
    const height = target.novelai ? novelaiDimension(s.height) : s.height;
    job.width = width;
    job.height = height;
    const composed = composeStreamPrompt(job.tag, s, gen.profiles, { userName: await gen.userName, target });
    if (composed.missingProfiles.length) warn(`No profile for ${composed.missingProfiles.join(", ")}; rendering without their appearance.`);
    const cleanBlanks = fork.settings.cached().blankToSpace;
    const clean = (value: string) => (cleanBlanks ? blankToSpace(value) : value);
    let prompt = clean(composed.prompt);
    let negativePrompt = clean(composed.negativePrompt);
    let characters = composed.characters.map((c) => ({ prompt: clean(c.prompt), negativePrompt: clean(c.negativePrompt) }));
    job.prompt = promptTitle(prompt, characters);
    try {
      if (s.reviewPrompts) {
        job.state = "review";
        const decision = await fork.review.request(
          { purpose: "stream", chatId: job.chatId, prompt, negativePrompt, characters, width, height, sourceTag: job.tag.raw },
          job.abort.signal,
        );
        if (decision.action === "skip") {
          job.state = "cancelled";
          job.error = "Skipped in review.";
          await afterJob(gen, job);
          return;
        }
        prompt = decision.prompt ?? prompt;
        negativePrompt = decision.negativePrompt ?? negativePrompt;
        if (decision.characters) characters = characters.map((c, i) => ({ prompt: decision.characters![i]?.prompt ?? c.prompt, negativePrompt: decision.characters![i]?.negativePrompt ?? c.negativePrompt }));
        job.prompt = promptTitle(prompt, characters);
      }
      job.state = "rendering";
      const request: ImageGenerateRequest & ForkImageRequestExtras = {
        purpose: "chat",
        prompt,
        negativePrompt,
        width,
        height,
        ownerChatId: job.chatId,
        ...(characters.length ? { novelai: { characters } } : {}),
        ...(s.connectionId ? { connectionId: s.connectionId } : {}),
        forkPurpose: "stream",
        forkReview: false,
        forkSource: { tag: job.tag.raw, names: job.tag.names, missingProfiles: composed.missingProfiles },
      };
      const result = await services.images.generate(request, { signal: job.abort.signal });
      if (job.state !== "rendering") return;
      job.result = { imageId: result.imageId, url: result.url, width: result.width || width, height: result.height || height };
      job.state = "done";
      info(`Illustration ready (${job.tag.names.join(", ") || "no characters"}).`);
    } catch (error) {
      if (job.state === "cancelled" || isAbort(error)) {
        job.state = "cancelled";
      } else {
        job.state = "failed";
        job.error = errorText(error);
        warn(`Illustration failed: ${job.error}`);
      }
    }
    await afterJob(gen, job);
  }

  /** The streaming image connection's provider and model; a flat prompt when it can't be read (the request then reports why). */
  async function imageTarget(connectionId: string): Promise<StreamImageTarget> {
    try {
      const target = await services.images.resolveTarget(connectionId ? { connectionId } : {});
      return streamImageTarget(target.generationProvider, target.model);
    } catch {
      return streamImageTarget(null, null);
    }
  }

  /** A job reached a final state: bake it when its reply is already stored. */
  async function afterJob(gen: GenState, job: StreamJob): Promise<void> {
    if (!job.messageId) return;
    if (job.state === "done" && job.result) {
      const block = renderStreamImage({ tag: job.tag.raw, imageId: job.result.imageId, url: job.result.url, width: job.result.width, height: job.result.height, prompt: job.prompt });
      await patchMessage(job.chatId, job.messageId, job.swipeId, (content) => replaceItem(content, job, block));
    } else if (job.state === "cancelled" && job.itemIndex === undefined) {
      await patchMessage(job.chatId, job.messageId, job.swipeId, (content) => removeImageTags(content, new Set([job.key])));
    }
    void gen;
  }

  /** Replaces the job's raw tag (or, for a reroll, the nth stream item when it still holds the same tag). */
  function replaceItem(content: string, job: StreamJob, replacement: string): string {
    if (job.itemIndex !== undefined) {
      const items = streamItems(content);
      const item = items[job.itemIndex];
      if (!item || tagKey(item.tag) !== job.key) return content;
      return content.slice(0, item.start) + replacement + content.slice(item.end);
    }
    let done = false;
    return mapImageTags(content, (tag) => {
      if (done || tag.key !== job.key) return tag.raw;
      done = true;
      return replacement;
    });
  }

  async function patchMessage(chatId: string, messageId: string, swipeId: number | null, transform: (content: string) => string): Promise<void> {
    const key = `${chatId}\u0000${messageId}`;
    const run = async () => {
      const view = (await loadMessages(host, chatId)).find((m) => m.id === messageId);
      if (!view) return;
      const index = swipeId ?? view.swipeId;
      const before = swipeContent(view, index);
      if (before === null) return;
      const after = transform(before);
      if (after === before) return;
      await writeSwipeContent(host, chatId, view, index, after);
    };
    const next = (writeChains.get(key) ?? Promise.resolve()).then(run, run);
    writeChains.set(key, next.catch(() => undefined));
    try {
      await next;
    } catch (error) {
      warn(`Could not update message ${messageId}: ${errorText(error)}`);
    } finally {
      if (writeChains.get(key) === next) writeChains.delete(key);
    }
  }

  function finalizeContent(gen: GenState, content: string): string {
    const map = chatJobs(gen.chatId);
    let out = stripProfiles(content);
    out = mapImageTags(out, (tag) => {
      if (gen.overCap.has(tag.key)) return "";
      const job = map.get(tag.key);
      if (!job) return gen.seenTags.has(tag.key) ? "" : tag.raw;
      if (job.state === "done" && job.result) {
        return renderStreamImage({ tag: tag.raw, imageId: job.result.imageId, url: job.result.url, width: job.result.width, height: job.result.height, prompt: job.prompt });
      }
      if (job.state === "cancelled") return "";
      return tag.raw;
    });
    return out.replace(/\n{3,}/gu, "\n\n");
  }

  async function finalize(gen: GenState, messageId: string): Promise<void> {
    const view = (await loadMessages(host, gen.chatId)).find((m) => m.id === messageId);
    const swipeId = view?.swipeId ?? 0;
    gen.messageId = messageId;
    gen.swipeId = swipeId;
    for (const job of chatJobs(gen.chatId).values()) {
      if (job.generationId === gen.generationId) {
        job.messageId = messageId;
        job.swipeId = swipeId;
      }
    }
    await gen.profilesReady;
    await patchMessage(gen.chatId, messageId, swipeId, (content) => finalizeContent(gen, content));
  }

  function streamItems(content: string): Array<{ start: number; end: number; tag: string }> {
    const items = [
      ...bakedStreamBlocks(content).map((b) => ({ start: b.start, end: b.end, tag: b.tag })),
      ...findImageTags(content).map((t) => ({ start: t.start, end: t.end, tag: t.raw })),
    ];
    return items.sort((a, b) => a.start - b.start);
  }

  function cancelForMessage(chatId: string, messageId: string, filter: (job: StreamJob) => boolean = () => true): StreamJob[] {
    const cancelled: StreamJob[] = [];
    for (const job of chatJobs(chatId).values()) {
      if (job.messageId === messageId && filter(job) && job.state !== "done" && job.state !== "failed" && job.state !== "cancelled") {
        cancelJob(job, "swiped away");
        cancelled.push(job);
      }
    }
    return cancelled;
  }

  /* ---------------------------------------------------------------------------------------------- */

  const controller: StreamingController = {
    enabled: () => settings().enabled,
    blocksAnalyzerAuto: () => settings().enabled && settings().disableAnalyzerAuto,

    onGenerationStarted(payload) {
      const p = rec(payload);
      const generationId = str(p.generationId);
      const chatId = str(p.chatId);
      const type = str(p.generationType);
      if (!generationId || !chatId || !settings().enabled || type === "impersonate") return;
      const target = str(p.targetMessageId);
      // A new swipe / regenerate of a reply: its unfinished images belong to the replaced text.
      if (target) {
        const cancelled = cancelForMessage(chatId, target);
        if (cancelled.length) info(`Cancelled ${cancelled.length} unfinished illustration(s): the reply is being regenerated.`);
      }
      newGen(generationId, chatId, type, target);
    },

    onToken(payload) {
      const p = rec(payload);
      if (p.type === "reasoning") return;
      const generationId = str(p.generationId);
      let gen = gens.get(generationId);
      if (!gen) {
        if (!settings().enabled || !generationId || !str(p.chatId)) return;
        gen = newGen(generationId, str(p.chatId), "", "");
      }
      if (gen.ended || gen.stopped) return;
      const token = str(p.token);
      if (!token) return;
      gen.buffer += token;
      // Only a closing character can complete a tag or a profile.
      if (!token.includes("}") && !token.includes(">")) return;
      scan(gen, gen.buffer);
    },

    async onGenerationEnded(payload) {
      const p = rec(payload);
      const generationId = str(p.generationId);
      const chatId = str(p.chatId);
      let gen = gens.get(generationId);
      if (!gen) {
        const type = str(p.generationType);
        if (!settings().enabled || !chatId || type === "impersonate") return;
        const content = str(p.content);
        if (!content.includes("{[") && !/<inlay-char/i.test(content)) return;
        gen = newGen(generationId, chatId, type, "");
      }
      gen.ended = true;
      if (p.error) {
        for (const job of chatJobs(gen.chatId).values()) if (job.generationId === gen.generationId) cancelJob(job, "generation failed");
        gens.delete(gen.generationId);
        return;
      }
      const content = str(p.content) || gen.buffer;
      scan(gen, content);
      const messageId = str(p.messageId);
      if (!messageId) return;
      await finalize(gen, messageId);
    },

    async onGenerationStopped(payload) {
      const p = rec(payload);
      const gen = gens.get(str(p.generationId));
      if (!gen) return;
      gen.stopped = true;
      let cancelled = 0;
      for (const job of chatJobs(gen.chatId).values()) {
        if (job.generationId === gen.generationId && job.state !== "done" && job.state !== "failed" && job.state !== "cancelled") {
          cancelJob(job, "generation stopped");
          cancelled += 1;
        }
      }
      if (cancelled) info(`Generation stopped: cancelled ${cancelled} unfinished illustration(s).`);
      // The partial reply is saved after the stop; its id is not in the event. Clean it up once it is stored.
      const partial = str(p.content) || gen.buffer;
      await new Promise((resolve) => setTimeout(resolve, STOP_FINALIZE_DELAY_MS));
      if (gen.messageId || disposed) return;
      try {
        const messages = await loadMessages(host, gen.chatId);
        const last = [...messages].reverse().find((m: ChatMessageView) => m.role === "assistant" && !m.isUser);
        if (!last) return;
        const head = partial.slice(0, 200);
        const looksLikeIt = (head && last.content.includes(head.slice(0, 60))) || findImageTags(last.content).some((t) => gen.seenTags.has(t.key)) || /<inlay-char/i.test(last.content);
        if (looksLikeIt) await finalize(gen, last.id);
      } catch (error) {
        warn(`Could not clean up the stopped reply: ${errorText(error)}`);
      }
    },

    async onMessageSwiped(payload) {
      const p = rec(payload);
      const chatId = str(p.chatId);
      const message = rec(p.message);
      const messageId = str(message.id);
      const action = str(p.action);
      if (!chatId || !messageId) return;
      if (action !== "navigated" && action !== "added" && action !== "deleted") return;
      const previous = typeof p.previousSwipeId === "number" ? p.previousSwipeId : null;
      const affected = action === "deleted" ? (typeof p.swipeId === "number" ? p.swipeId : null) : previous;
      const cancelled = cancelForMessage(chatId, messageId, (job) => affected === null || job.swipeId === affected || job.swipeId === null);
      if (!cancelled.length) return;
      info(`Swiped: cancelled ${cancelled.length} unfinished illustration(s).`);
      if (action !== "deleted" && affected !== null) {
        const keys = new Set(cancelled.map((j) => j.key));
        await patchMessage(chatId, messageId, affected, (content) => removeImageTags(content, keys));
      }
    },

    onMessageDeleted(payload) {
      const p = rec(payload);
      const chatId = str(p.chatId) || str(rec(p.message).chat_id);
      const messageId = str(p.messageId) || str(rec(p.message).id) || str(p.id);
      if (!chatId || !messageId) return;
      cancelForMessage(chatId, messageId);
    },

    renderContent({ chatId, content, isUser }) {
      if (isUser || !settings().enabled) return null;
      // Fast exit for ordinary messages: no tag / profile, and no half-written one at the end of a stream.
      if (!/\{\[|<inlay-char/i.test(content) && !/[{<][^{<]{0,11}$/u.test(content)) return null;
      const map = jobsByChat.get(chatId);
      const streaming = [...gens.values()].some((g) => g.chatId === chatId && !g.ended && !g.stopped);
      const overCap = new Set<string>();
      for (const g of gens.values()) if (g.chatId === chatId) for (const k of g.overCap) overCap.add(k);
      let out = stripProfiles(content);
      out = mapImageTags(out, (tag) => {
        if (overCap.has(tag.key)) return "";
        const job = map?.get(tag.key);
        const w = job?.width ?? settings().width;
        const h = job?.height ?? settings().height;
        if (!job) return renderPlaceholder(streaming ? "queued" : "missing", tag.names, "", w, h);
        if (job.state === "done" && job.result) {
          return renderStreamImage({ tag: tag.raw, imageId: job.result.imageId, url: job.result.url, width: job.result.width, height: job.result.height, prompt: job.prompt });
        }
        if (job.state === "failed") return renderPlaceholder("failed", tag.names, job.error, w, h);
        if (job.state === "cancelled") return "";
        return renderPlaceholder(job.state === "review" ? "review" : job.state === "rendering" ? "rendering" : "queued", tag.names, "", w, h);
      });
      if (streaming) out = hideIncomplete(out);
      return out === content ? null : out;
    },

    async intercept(messages, context) {
      const fs = await fork.settings.get();
      const s = fs.streaming;
      const active = s.enabled && context.generationType !== "impersonate";
      const keepTags = active && s.keepTagsInHistory;
      const edit = (text: string) => {
        let t = restoreStreamBlocks(text, keepTags);
        t = stripProfiles(t);
        if (!keepTags) t = removeImageTags(t);
        return t;
      };
      let out = messages.map((m) => mapMessageText(m, edit));
      const hasPlaceholder = out.some((m) => messageText(m).includes(STREAM_PLACEHOLDER));
      if (!active) return hasPlaceholder ? out.map((m) => mapMessageText(m, (t) => t.split(STREAM_PLACEHOLDER).join(""))) : out;
      let profiles: StreamProfile[] = [];
      try {
        profiles = await fork.profiles.load((await scopeFor(context.chatId)).key);
      } catch (error) {
        warn(`Profiles unavailable for the instruction: ${errorText(error)}`);
      }
      const instruction = renderInstruction(s, profiles, await userNameFor(context.chatId));
      if (hasPlaceholder) return out.map((m) => mapMessageText(m, (t) => t.split(STREAM_PLACEHOLDER).join(instruction)));
      if (s.injection === "placeholder-only") return out;
      if (s.injection === "system-start") {
        const idx = out.findIndex((m) => m.role === "system");
        if (idx >= 0) return out.map((m, i) => (i === idx ? mapLastText(m, (t) => `${t}\n\n${instruction}`) : m));
        return [{ role: "system", content: instruction } as unknown as (typeof out)[number], ...out];
      }
      const leading = out.findIndex((m) => m.role !== "system");
      const at = Math.max(leading < 0 ? out.length : leading, out.length - s.depth);
      out = [...out.slice(0, at), { role: "system", content: instruction } as unknown as (typeof out)[number], ...out.slice(at)];
      return out;
    },

    async reroll({ chatId, messageId, index }) {
      const view = (await loadMessages(host, chatId)).find((m) => m.id === messageId);
      if (!view) throw new Error("The message no longer exists.");
      const item = streamItems(view.content)[index];
      if (!item) throw new Error("That illustration is no longer in the message.");
      const tag = findImageTags(item.tag)[0];
      if (!tag) throw new Error("The illustration has no tag to render again.");
      const gen = newGen(`reroll-${Date.now().toString(36)}-${index}`, chatId, "reroll", messageId);
      gen.ended = true;
      gen.messageId = messageId;
      gen.swipeId = view.swipeId;
      startJob(gen, tag, index);
    },

    async instructionPreview(chatId) {
      const scope = await scopeFor(chatId);
      const profiles = await fork.profiles.load(scope.key);
      const s = (await fork.settings.get()).streaming;
      return { text: renderInstruction(s, profiles, await userNameFor(chatId)), scopeKey: scope.key, enabled: s.enabled };
    },

    scopeFor,

    dispose() {
      disposed = true;
      for (const map of jobsByChat.values()) for (const job of map.values()) cancelJob(job, "extension stopped");
      jobsByChat.clear();
      gens.clear();
    },
  };
  return controller;
}

/* ------------------------------------------------------------------------------------------------
 * Interceptor message helpers
 * ---------------------------------------------------------------------------------------------- */

function messageText(message: InterceptorMessageLike): string {
  if (typeof message.content === "string") return message.content;
  if (!Array.isArray(message.content)) return "";
  return message.content.map((p) => (p && p.type === "text" && typeof p.text === "string" ? p.text : "")).join("\n");
}

function mapMessageText<T extends InterceptorMessageLike>(message: T, edit: (text: string) => string): T {
  if (typeof message.content === "string") {
    const content = edit(message.content);
    return content === message.content ? message : { ...message, content };
  }
  if (!Array.isArray(message.content)) return message;
  let changed = false;
  const content = message.content.map((part) => {
    if (!part || part.type !== "text" || typeof part.text !== "string") return part;
    const text = edit(part.text);
    if (text === part.text) return part;
    changed = true;
    return { ...part, text };
  });
  return changed ? ({ ...message, content } as T) : message;
}

function mapLastText<T extends InterceptorMessageLike>(message: T, edit: (text: string) => string): T {
  if (typeof message.content === "string") return { ...message, content: edit(message.content) };
  if (!Array.isArray(message.content)) return message;
  const last = message.content.map((p, i) => (p && p.type === "text" ? i : -1)).filter((i) => i >= 0).pop();
  if (last === undefined) return { ...message, content: [...message.content, { type: "text", text: edit("") }] } as T;
  return { ...message, content: message.content.map((p, i) => (i === last ? { ...p, text: edit(String(p.text ?? "")) } : p)) } as T;
}
