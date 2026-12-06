import { describe, expect, test } from "bun:test";
import { isRpcEvent, type RpcMethod, type RpcParams, type RpcResult } from "../../../shared/contract/index.js";
import { createServices } from "../../services/index.js";
import { createFakeHost } from "../../testing/fake-host.js";
import type { RpcContext } from "../types.js";
import { coreHandlers } from "./core.js";

function setup() {
  const fake = createFakeHost();
  const services = createServices(fake.host, fake.userId);
  const ctx: RpcContext = { ...services, modules: {} as RpcContext["modules"] };
  const call = async <M extends RpcMethod>(method: M, params: RpcParams<M>): Promise<RpcResult<M>> => {
    const handler = coreHandlers[method] as ((p: RpcParams<M>, c: RpcContext) => Promise<RpcResult<M>> | RpcResult<M>) | undefined;
    if (!handler) throw new Error(`no handler ${method}`);
    return handler(params, ctx);
  };
  const events = () => fake.sent.map((s) => s.payload).filter(isRpcEvent);
  return { fake, services, call, events };
}

describe("core handlers: session, config, connections", () => {
  test("hello / status: protocol check, active chat, missing permissions", async () => {
    const { fake, call } = setup();
    fake.addCharacter({ id: "c1" });
    fake.addChat({ id: "chat1", character_id: "c1", metadata: { group: true, character_ids: ["c1", "c2"] } });
    fake.activeChatId = "chat1";
    fake.granted.delete("image_gen");
    const hello = await call("session.hello", { protocol: 1, clientId: "x", surface: "overlay" });
    expect(hello.status).toMatchObject({ ready: true, extensionVersion: "0.10.0", activeChatId: "chat1", activeCharacterId: "c1", activeGroupCharacterIds: ["c1", "c2"], missingPermissions: ["image_gen"] });
    await expect(call("session.hello", { protocol: 2, clientId: "x", surface: "overlay" })).rejects.toMatchObject({ error: { code: "protocol-mismatch" } });
  });

  test("config.get / update (deep merge + normalize + event, null resets a field)", async () => {
    const { fake, call, events } = setup();
    fake.imageConnections.push({ id: "comfy", name: "Comfy", provider: "comfyui", api_url: "", model: "", is_default: false, has_api_key: false, default_parameters: {}, metadata: {}, created_at: 0, updated_at: 0 });
    const got = await call("config.get", {});
    expect(got.config.analysis.timeoutMs).toBe(180000);
    const { config } = await call("config.update", { patch: { analysis: { temperature: 5 }, image: { connectionId: "comfy" } } });
    expect(config.analysis.temperature).toBe(2);
    expect(config.analysis.timeoutMs).toBe(180000);
    expect(config.image.provider).toBe("comfyui");
    expect(config.runtime.generationProvider).toBe("comfy-ui");
    expect(events().map((e) => e.event)).toEqual(["config.changed", "status.changed"]);
    const reset = await call("config.update", { patch: { analysis: { temperature: null } } as never });
    expect(reset.config.analysis.temperature).toBe(0.2);
  });

  test("image connections, logs", async () => {
    const { fake, call, services } = setup();
    fake.imageConnections.push({ id: "nai", name: "NAI", provider: "novelai", api_url: "", model: "nai-diffusion-4-5-full", is_default: true, has_api_key: true, default_parameters: {}, metadata: {}, created_at: 0, updated_at: 0 });
    expect((await call("connections.listImage", {})).connections).toMatchObject([{ id: "nai", provider: "novelai", generationProvider: "novelai", isDefault: true }]);
    services.log.append("info", "x", "line");
    expect((await call("logs.list", {})).entries.map((e) => e.message)).toContain("line");
    await call("logs.clear", {});
    expect((await call("logs.list", {})).entries).toEqual([]);
  });
});

describe("core handlers: host drawer", () => {
  test("session.closeHostDrawer calls spindle.ui.closeDrawer for the user; a missing API is a no-op", async () => {
    const { fake, call } = setup();
    const host = fake.host as unknown as { ui?: Record<string, unknown> };
    const calls: unknown[] = [];
    const saved = host.ui;
    host.ui = { ...(saved ?? {}), closeDrawer: async (options: unknown) => { calls.push(options); } };
    expect(await call("session.closeHostDrawer", {})).toEqual({ ok: true });
    expect(calls).toEqual([{ userId: fake.userId }]);
    host.ui = {};
    expect(await call("session.closeHostDrawer", {})).toEqual({ ok: true });
    host.ui = saved;
  });
});
