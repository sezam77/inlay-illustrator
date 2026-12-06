/**
 * Entry wiring test: imports src/backend.ts over the fake Spindle host and checks the registrations, the RPC channel,
 * and the interceptor. Feature behaviour is tested in the module suites.
 */
import { beforeAll, beforeEach, describe, expect, test } from "bun:test";
import type { InterceptorResultDTO, LlmMessageDTO } from "lumiverse-spindle-types";
import { createRequest, isRpcResponse, RPC_METHODS, STREAM_PLACEHOLDER } from "./shared/contract/index.js";
import { createFakeHost, type FakeHost } from "./backend/testing/fake-host.js";

type Interceptor = (messages: LlmMessageDTO[], context: unknown) => Promise<LlmMessageDTO[] | InterceptorResultDTO>;
let fake: FakeHost;

beforeAll(async () => {
  fake = createFakeHost({ userId: "user-1" });
  (globalThis as unknown as { spindle: unknown }).spindle = fake.host;
  await import("./backend");
});

beforeEach(() => {
  fake.sent.splice(0);
});

async function rpc(method: string, params: Record<string, unknown>): Promise<Record<string, any>> {
  const request = createRequest(method as never, params as never, `t:${Math.random()}`);
  fake.sendFromFrontend(request);
  for (let i = 0; i < 200; i += 1) {
    const response = fake.sent.map((s) => s.payload).find((p) => isRpcResponse(p) && p.requestId === request.requestId);
    if (response) return response as Record<string, any>;
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
  throw new Error(`No response for ${method}`);
}

describe("backend wiring", () => {
  test("registers the interceptor and the host event listeners", () => {
    expect(fake.interceptors.length).toBe(1);
    for (const event of ["GENERATION_STARTED", "GENERATION_ENDED", "GENERATION_STOPPED", "STREAM_TOKEN_RECEIVED", "MESSAGE_SWIPED", "MESSAGE_DELETED", "CHARACTER_EDITED"]) {
      expect(fake.eventHandlers.get(event)?.size ?? 0).toBeGreaterThan(0);
    }
  });

  test("answers RPC requests with exactly one response", async () => {
    const hello = await rpc("session.hello", { protocol: 1, clientId: "test", surface: "overlay" });
    expect(hello.ok).toBe(true);
    expect(hello.result.protocol).toBe(1);
    const config = await rpc("config.get", {});
    expect(config.ok).toBe(true);
    expect(config.result.config.analysis).toBeDefined();
    const responses = fake.sent.map((s) => s.payload).filter((p) => isRpcResponse(p));
    expect(responses.length).toBe(2);
  });

  test("every contract method has a handler", async () => {
    const { allHandlers } = await import("./backend/rpc/handlers/index.js");
    const handlers = allHandlers();
    const missing = RPC_METHODS.filter((method) => typeof (handlers as Record<string, unknown>)[method] !== "function");
    expect(missing).toEqual([]);
  });

  test("ignores unknown legacy message types", async () => {
    fake.sendFromFrontend({ type: "generate_latest", chatId: "chat-1" });
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(fake.sent.length).toBe(0);
  });
});

describe("streaming interceptor", () => {
  test("streaming off: messages pass through, a leftover placeholder is removed", async () => {
    const plain: LlmMessageDTO = { role: "user", content: "hello" };
    const withPlaceholder: LlmMessageDTO = { role: "system", content: `Rules.${STREAM_PLACEHOLDER}` };
    const interceptor = fake.interceptors[0]!.handler as Interceptor;
    const result = await interceptor([plain, withPlaceholder], { generationType: "normal" });
    if (!Array.isArray(result)) throw new Error("Expected messages.");
    expect(result[0]).toBe(plain);
    expect(result[1]).toMatchObject({ role: "system", content: "Rules." });
  });
});
