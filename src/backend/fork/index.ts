/**
 * Fork module: streaming mode controller + RPC handlers of the fork additions (prompt inspector, prompt rules, review
 * gate, streaming profiles). Registered in src/backend.ts next to the upstream pipeline / analysis modules.
 */
import { ensureRenderHook } from "./render-hook.js";
import { fail } from "../rpc/errors.js";
import type { HandlerGroup, RpcContext } from "../rpc/types.js";
import type { BackendServices } from "../services/types.js";
import type { ForkServices } from "./services.js";
import { createStreamingController, type StreamingController } from "./streaming.js";

export interface ForkModule {
  streaming: StreamingController;
  dispose(): void;
}

declare module "../rpc/types.js" {
  interface BackendModules {
    fork: ForkModule;
  }
}

export function createForkModule(services: BackendServices): { fork: ForkModule } {
  if (!services.fork) throw new Error("Fork services are missing.");
  const streaming = createStreamingController(services);
  return { fork: { streaming, dispose: () => streaming.dispose() } };
}

function forkOf(ctx: RpcContext): ForkServices {
  const fork = (ctx as unknown as BackendServices).fork;
  if (!fork) fail("unsupported", "The fork services are not available.");
  return fork;
}

function streamingOf(ctx: RpcContext): StreamingController {
  const mod = (ctx.modules as { fork?: ForkModule }).fork;
  if (!mod) fail("unsupported", "Streaming mode is not available.");
  return mod.streaming;
}

function need(value: unknown, name: string): string {
  if (typeof value !== "string" || !value.trim()) fail("bad-request", `${name} is required.`);
  return value.trim();
}

const OK = { ok: true } as const;

export const forkHandlers: HandlerGroup = {
  "fork.settings.get": async (_params, ctx) => ({ settings: await forkOf(ctx).settings.get() }),
  "fork.settings.set": async (params, ctx) => {
    const settings = await forkOf(ctx).settings.set(params.settings);
    if (settings.streaming.enabled) ensureRenderHook();
    return { settings };
  },
  "fork.inspector.list": (_params, ctx) => ({ entries: forkOf(ctx).inspector.list() }),
  "fork.inspector.clear": (_params, ctx) => {
    forkOf(ctx).inspector.clear();
    return OK;
  },
  "fork.review.list": (_params, ctx) => ({ reviews: forkOf(ctx).review.list() }),
  "fork.review.resolve": (params, ctx) => ({ ok: forkOf(ctx).review.resolve({ ...params, reviewId: need(params.reviewId, "reviewId") }) }),
  "fork.profiles.get": async (params, ctx) => {
    const scope = await streamingOf(ctx).scopeFor(params.chatId || undefined);
    return { key: scope.key, label: scope.label, profiles: await forkOf(ctx).profiles.load(scope.key) };
  },
  "fork.profiles.save": async (params, ctx) => {
    const key = need(params.key, "key");
    if (!/^[A-Za-z0-9_.-]{1,120}$/u.test(key)) fail("bad-request", "Invalid profile scope.");
    return { profiles: await forkOf(ctx).profiles.save(key, params.profiles) };
  },
  "fork.stream.preview": (params, ctx) => streamingOf(ctx).instructionPreview(params.chatId || undefined),
  "fork.stream.reroll": async (params, ctx) => {
    await streamingOf(ctx).reroll({ chatId: need(params.chatId, "chatId"), messageId: need(params.messageId, "messageId"), index: Math.max(0, Math.floor(Number(params.index) || 0)) });
    return OK;
  },
};
