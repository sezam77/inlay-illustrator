/**
 * Inlay Illustrator backend (streaming-only build).
 *
 * - Per-user runtime (src/backend/runtime.ts): services (storage, images, sources, events, run log, streaming services),
 *   the streaming module and the RPC router (src/shared/contract/rpc.ts).
 * - Interceptor: streaming-mode instruction + baked stream images back to their tags before every LLM request.
 * - Host events: streaming follows tokens, generation start / end / stop, swipes and deletes.
 * - Frontend channel: RPC envelopes (other messages are ignored).
 */
import { createBackendRuntime, type ModuleFactory } from "./backend/runtime.js";
import { createForkModule } from "./backend/fork/index.js";
import { setRenderHookInstaller } from "./backend/fork/render-hook.js";
import type { SpindleHost } from "./backend/services/types.js";

declare const spindle: SpindleHost;

const forkModule: ModuleFactory = (services) => createForkModule(services);

const runtime = createBackendRuntime({ host: spindle, modules: [forkModule] });

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

spindle.registerInterceptor(async (messages, context) => {
  try {
    const streaming = runtime.modules(context?.userId).fork.streaming;
    if ((await runtime.services(context?.userId).fork?.settings.get())?.streaming.enabled) ensureRenderHook();
    return (await streaming.intercept(messages as unknown as Parameters<typeof streaming.intercept>[0], { chatId: context?.chatId, characterId: context?.characterId ?? null, generationType: context?.generationType })) as unknown as typeof messages;
  } catch (error) {
    try {
      runtime.services(context?.userId).log.append("error", "stream", `Interceptor failed: ${errorText(error)}`);
    } catch {
      /* ignore */
    }
    return messages;
  }
});

// Display-only rewrite of streaming-mode replies (placeholders / finished images over the tags, hidden profiles).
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
    await runtime.services(user).fork?.settings.get();
    await runtime.modules(user).fork.streaming.onGenerationEnded(payload);
  });
});

spindle.on("STREAM_TOKEN_RECEIVED", (payload, userId) => {
  forUser(userId, (user) => runtime.modules(user).fork.streaming.onToken(payload));
});

spindle.on("GENERATION_STARTED", (payload, userId) => {
  forUser(userId, (user) => runtime.modules(user).fork.streaming.onGenerationStarted(payload));
});
spindle.on("GENERATION_STOPPED", (payload, userId) => {
  forUser(userId, (user) => runtime.modules(user).fork.streaming.onGenerationStopped(payload));
});
spindle.on("MESSAGE_SWIPED", (payload, userId) => {
  forUser(userId, (user) => runtime.modules(user).fork.streaming.onMessageSwiped(payload));
});
spindle.on("MESSAGE_DELETED", (payload, userId) => {
  forUser(userId, (user) => runtime.modules(user).fork.streaming.onMessageDeleted(payload));
});
for (const event of ["CHARACTER_EDITED", "CHARACTER_DELETED"] as const) {
  spindle.on(event, (payload: unknown, userId?: string) => {
    forUser(userId, (user) => {
      const characterId = (payload as { characterId?: unknown } | null)?.characterId ?? (payload as { id?: unknown } | null)?.id;
      runtime.services(user).sources.invalidate(typeof characterId === "string" ? characterId : undefined);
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

spindle.log.info("Inlay Illustrator (streaming) loaded.");
