import { describe, expect, test } from "bun:test";
import { createDefaultConfig } from "../../../shared/contract/config.js";
import { prunePatch } from "./config-form.js";
import { formatLogList, mergeLogEntries, scopeLabel } from "./logs.js";
import { connectionPatch, resolveImageConnection } from "./image-model.js";

describe("settings form helpers", () => {
  test("prunePatch drops values equal to the saved config", () => {
    const config = createDefaultConfig();
    expect(prunePatch({ analysis: { temperature: config.analysis.temperature } }, config)).toBeUndefined();
    expect(prunePatch<unknown>({ analysis: { temperature: 0.7, timeoutMs: config.analysis.timeoutMs } }, config)).toEqual({ analysis: { temperature: 0.7 } });
  });
  test("log helpers merge newest first and export oldest first", () => {
    const a = { seq: 1, at: "2026-01-01T00:00:00Z", level: "info" as const, scope: "stream", message: "one" };
    const b = { seq: 2, at: "2026-01-01T00:00:01Z", level: "error" as const, scope: "x", message: "", details: { k: 1 } };
    expect(mergeLogEntries([a], [b, a]).map((e) => e.seq)).toEqual([2, 1]);
    const text = formatLogList([b, a]);
    expect(text.indexOf("one")).toBeLessThan(text.indexOf("(no message)"));
    expect(text).toContain("\n\n---\n\n");
    expect(scopeLabel("stream")).toBe("Streaming");
    expect(scopeLabel("raw-key")).toBe("raw-key");
  });
  test("image connection helpers", () => {
    const images = [
      { id: "n", name: "NAI", provider: "novelai", model: "nai", isDefault: false, generationProvider: "novelai" as const, promptCodec: "novelai-structured" as const },
      { id: "c", name: "Comfy", provider: "comfyui", model: "x", isDefault: true, generationProvider: "comfy-ui" as const, promptCodec: "anima-flat" as const }
    ];
    expect(resolveImageConnection(images, "")?.id).toBe("c");
    expect(connectionPatch(images, "n")).toEqual({ image: { connectionId: "n", provider: "novelai", model: "" } });
  });
});
