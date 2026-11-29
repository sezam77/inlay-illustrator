/**
 * Inlay Illustrator backend (Asset Maid 0.9.88 port).
 *
 * - Per-user runtime (src/backend/runtime.ts): services (storage, LLM, images, image bytes, sources, events, run log),
 *   feature modules (chat pipeline, asset analysis) and the RPC router (src/shared/contract/rpc.ts).
 * - Interceptor: strips our baked illustration blocks (and decodes native-asset suppression carriers) before every LLM request.
 * - Host events: GENERATION_ENDED starts automatic illustration; message/chat/character events keep the pipeline consistent.
 * - Frontend channel: fetch-bridge answers and RPC envelopes (other messages are ignored).
 */
import { createAnalysisModule } from "./backend/analysis/index.js";
import { createPipelineModule, stripForInterceptor } from "./backend/pipeline/index.js";
import { createBackendRuntime, type ModuleFactory } from "./backend/runtime.js";
import { createForkModule } from "./backend/fork/index.js";
import { setRenderHookInstaller } from "./backend/fork/render-hook.js";
import type { SpindleHost } from "./backend/services/types.js";

declare const spindle: SpindleHost;

const pipelineModule: ModuleFactory = (services, getModules) => {
  const created = createPipelineModule(services, getModules);
  void created.pipeline.recover().catch((error: unknown) => services.log.append("warn", "pipeline", `Recovery failed: ${errorText(error)}`));
  return created;
};
const analysisModule: ModuleFactory = (services, getModules) => createAnalysisModule(services, getModules);
// Fork: streaming mode (+ fork RPC handlers in src/backend/fork/index.ts).
const forkModule: ModuleFactory = (services) => createForkModule(services);

const runtime = createBackendRuntime({ host: spindle, modules: [pipelineModule, analysisModule, forkModule] });

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

spindle.registerInterceptor(async (messages, context) => {
  const stripped = stripForInterceptor(messages as unknown as Parameters<typeof stripForInterceptor>[0]);
  try {
    // Fork: streaming-mode instruction + baked stream images back to their tags.
    const streaming = runtime.modules(context?.userId).fork.streaming;
    if ((await runtime.services(context?.userId).fork?.settings.get())?.streaming.enabled) ensureRenderHook();
    return (await streaming.intercept(stripped, { chatId: context?.chatId, characterId: context?.characterId ?? null, generationType: context?.generationType })) as unknown as typeof messages;
  } catch (error) {
    try {
      runtime.services(context?.userId).log.append("error", "stream", `Interceptor failed: ${errorText(error)}`);
    } catch {
      /* ignore */
    }
    return stripped as unknown as typeof messages;
  }
});

// Fork: display-only rewrite of streaming-mode replies (placeholders / finished images over the tags, hidden profiles).
// Registered lazily, only once streaming mode is on: while any render processor exists Lumiverse sends every display
// update (each streamed chunk included) through a server round trip and turns off its fast streaming path.
// Lumiverse has no unregister call: turning streaming mode off removes the hook at the next extension reload.
let renderHookInstalled = false;
function ensureRenderHook(): void {
  if (renderHookInstalled) return;
  renderHookInstalled = true;
  try {
    spindle.registerMessageContentProcessor(async (ctx) => {
      if (ctx.origin !== "render") return;
      try {
        const out = runtime.modules(ctx.userId).fork.streaming.renderContent({ chatId: ctx.chatId, content: ctx.content, isUser: ctx.isUser });
        return out === null ? undefined : { content: out };
      } catch {
        return undefined;
      }
    }, 60);
  } catch (error) {
    spindle.log.warn(`Streaming mode display hook unavailable: ${errorText(error)}`);
  }
}
setRenderHookInstaller(ensureRenderHook);
// No startup check here: calling runtime.services() before the first real user arrives pins the runtime owner to
// `undefined` and breaks storage. The interceptor (every generation) and saving the settings install the hook instead.

/* Host events -------------------------------------------------------------------------------- */

function forUser(userId: string | undefined, run: (userId: string | undefined) => Promise<unknown> | unknown): void {
  // Host events of user-scoped extensions carry no userId: they belong to the owner (undefined) and every user seen so far.
  const targets = userId !== undefined ? [userId] : runtime.users().length ? runtime.users() : [undefined];
  for (const target of targets) {
    Promise.resolve()
      .then(() => run(target))
      .catch((error: unknown) => {
        try {
          runtime.services(target).log.append("error", "host-event", errorText(error));
        } catch {
          /* ignore */
        }
      });
  }
}

spindle.on("GENERATION_ENDED", (payload, userId) => {
  forUser(userId, async (user) => {
    const mods = runtime.modules(user);
    // Fork: streaming mode bakes its images; the analyzer's automatic illustration is skipped while it is on.
    await runtime.services(user).fork?.settings.get();
    const streamed = mods.fork.streaming.onGenerationEnded(payload);
    if (!mods.fork.streaming.blocksAnalyzerAuto()) await mods.pipeline.handleGenerationEnded(payload);
    await streamed;
  });
});

spindle.on("STREAM_TOKEN_RECEIVED", (payload, userId) => {
  forUser(userId, (user) => runtime.modules(user).fork.streaming.onToken(payload));
});

const PIPELINE_HOST_EVENTS = [
  "GENERATION_STARTED",
  "GENERATION_STOPPED",
  "MESSAGE_SWIPED",
  "MESSAGE_DELETED",
  "MESSAGE_EDITED",
  "SWIPE_EDITED",
  "CHAT_CHANGED",
  "CHAT_SWITCHED",
  "CHARACTER_EDITED",
  "CHARACTER_DELETED",
] as const;
for (const event of PIPELINE_HOST_EVENTS) {
  spindle.on(event, (payload: unknown, userId?: string) => {
    forUser(userId, (user) => {
      if (event === "CHARACTER_EDITED" || event === "CHARACTER_DELETED") {
        const characterId = (payload as { id?: unknown; characterId?: unknown } | null)?.characterId ?? (payload as { id?: unknown } | null)?.id;
        runtime.services(user).sources.invalidate(typeof characterId === "string" ? characterId : undefined);
      }
      // Fork: streaming mode follows starts, stops, swipes and deletes (cancels unfinished images).
      const streaming = runtime.modules(user).fork.streaming;
      if (event === "GENERATION_STARTED") streaming.onGenerationStarted(payload);
      else if (event === "GENERATION_STOPPED") void streaming.onGenerationStopped(payload);
      else if (event === "MESSAGE_SWIPED") void streaming.onMessageSwiped(payload);
      else if (event === "MESSAGE_DELETED") streaming.onMessageDeleted(payload);
      return runtime.modules(user).pipeline.handleHostEvent(event, payload);
    });
  });
}

/* Frontend channel ---------------------------------------------------------------------------- */

spindle.onFrontendMessage(async (payload: unknown, userId, frontendSessionId) => {
  try {
    await runtime.handleFrontendMessage(payload, userId, frontendSessionId);
  } catch (error) {
    try {
      runtime.services(userId).log.append("error", "frontend", errorText(error));
    } catch {
      spindle.log.error(`Inlay Illustrator frontend message failed: ${errorText(error)}`);
    }
  }
});

spindle.log.info("Inlay Illustrator loaded.");
