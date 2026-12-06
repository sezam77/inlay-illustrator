import { describe, expect, test } from "bun:test";
import { fixedCountPolicy, normalizeConfig, STORAGE_PATHS } from "../../shared/contract/index.js";
import { createFakeHost } from "../testing/fake-host.js";
import { createRunLog } from "./run-log.js";
import { createStorageService } from "./storage.js";
import type { EventBus } from "./types.js";

function setup() {
  const fake = createFakeHost();
  const emitted: Array<{ event: string; payload: any }> = [];
  const events: EventBus = { emit: (event, payload) => void emitted.push({ event, payload }) };
  const log = createRunLog();
  let t = Date.parse("2026-01-01T00:00:00.000Z");
  const storage = createStorageService(fake.host, fake.userId, { events, log, now: () => new Date(t) });
  return { fake, storage, emitted, log, tick: (ms = 1000) => (t += ms) };
}

describe("storage service: raw JSON", () => {
  test("missing -> fallback, corrupt -> storage-error, list is root relative", async () => {
    const { fake, storage } = setup();
    expect(await storage.readJson("x/y.json", { a: 1 })).toEqual({ a: 1 });
    fake.files.set("x/bad.json", "{oops");
    await expect(storage.readJson("x/bad.json", null)).rejects.toMatchObject({ error: { code: "storage-error", detailCode: "STORAGE_CORRUPT_JSON" } });
    await storage.writeJson("x/y.json", { b: 2 });
    expect(await storage.readJson<unknown>("x/y.json", null)).toEqual({ b: 2 });
    expect((await storage.list("x/")).sort()).toEqual(["x/bad.json", "x/y.json"]);
    expect(JSON.parse(fake.files.get("storage-schema.json") as string)).toMatchObject({ schema: "inlay-illustrator.storage", version: 1 });
  });

  test("updateJson is FIFO per path", async () => {
    const { storage } = setup();
    const results = await Promise.all(
      Array.from({ length: 10 }, (_, i) =>
        storage.updateJson<number[]>("q.json", [], async (list) => {
          await new Promise((r) => setTimeout(r, Math.random() * 3));
          return [...list, i];
        }),
      ),
    );
    expect(results.at(-1)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });

  test("binary read of a missing path is null; delete of a missing path is fine", async () => {
    const { storage } = setup();
    expect(await storage.readBinary("nope.png")).toBeNull();
    await storage.delete("nope.png");
    await storage.writeBinary("uploads/a.png", new Uint8Array([1, 2]));
    expect(Array.from((await storage.readBinary("uploads/a.png"))!)).toEqual([1, 2]);
  });
});

describe("storage service: config", () => {
  test("defaults when empty; update writes only changed split files as diffs and emits config.changed", async () => {
    const { fake, storage, emitted } = setup();
    const config = await storage.loadConfig();
    expect(config.analysis.timeoutMs).toBe(180000);
    await storage.updateConfig((c) => ({ ...c, analysis: { ...c.analysis, temperature: 0.7 } }));
    const model = JSON.parse(fake.files.get(STORAGE_PATHS.configModel) as string);
    expect(model).toEqual({ analysis: { temperature: 0.7 }, version: 1 });
    expect(emitted.map((e) => e.event)).toEqual(["config.changed"]);
    const writes = fake.storageOps.filter((o) => o.op === "write").map((o) => o.path);
    // second update with an unchanged settings part does not rewrite it
    const before = writes.length;
    await storage.updateConfig((c) => ({ ...c, analysis: { ...c.analysis, temperature: 0.8 } }));
    const after = fake.storageOps.filter((o) => o.op === "write").map((o) => o.path).slice(before);
    expect(after).toEqual([STORAGE_PATHS.configModel]);
    const fresh = createStorageService(fake.host, fake.userId);
    expect((await fresh.loadConfig()).analysis.temperature).toBe(0.8);
  });

  test("a config file from a newer build is not overwritten", async () => {
    const { fake, storage } = setup();
    fake.files.set(STORAGE_PATHS.configModel, JSON.stringify({ version: 99, analysis: { temperature: 1.5 } }));
    expect((await storage.loadConfig()).analysis.temperature).toBe(1.5);
    await expect(storage.updateConfig((c) => ({ ...c, analysis: { ...c.analysis, temperature: 0.1 } }))).rejects.toMatchObject({ error: { code: "storage-error", detailCode: "STORAGE_FILE_TOO_NEW" } });
    expect(JSON.parse(fake.files.get(STORAGE_PATHS.configModel) as string).version).toBe(99);
  });

  test("a newer build's config part the update leaves alone does not block it; a refused part writes nothing", async () => {
    const { fake, storage } = setup();
    fake.files.set(STORAGE_PATHS.configSettings, JSON.stringify({ version: 1, ui: { language: "en" } }));
    fake.files.set(STORAGE_PATHS.animaArtists, JSON.stringify({ version: 99, futureField: true }));
    const animaText = fake.files.get(STORAGE_PATHS.animaArtists);
    await storage.updateConfig((c) => ({ ...c, analysis: { ...c.analysis, temperature: 0.4 } }));
    expect(JSON.parse(fake.files.get(STORAGE_PATHS.configModel) as string).analysis.temperature).toBe(0.4);
    expect(fake.files.get(STORAGE_PATHS.animaArtists)).toBe(animaText);
    // Changing the too-new part is refused before any other part is written.
    const modelText = fake.files.get(STORAGE_PATHS.configModel);
    await expect(storage.updateConfig((c) => ({ ...c, analysis: { ...c.analysis, temperature: 0.9 }, animaArtists: { ...c.animaArtists, entries: [{ id: "x", title: "X", text: "artist:x" }] } }))).rejects.toMatchObject({ error: { detailCode: "STORAGE_FILE_TOO_NEW" } });
    expect(fake.files.get(STORAGE_PATHS.configModel)).toBe(modelText);
    expect((await storage.loadConfig()).analysis.temperature).toBe(0.4);
  });

  test("a config write that fails midway drops the cache, so loads match the disk", async () => {
    const { fake, storage } = setup();
    await storage.loadConfig();
    const write = fake.host.userStorage.write;
    fake.host.userStorage.write = (async (path: string, data: string, userId?: string) => {
      if (path === STORAGE_PATHS.configSettings) throw new Error("disk full");
      return write(path, data, userId);
    }) as typeof write;
    await expect(storage.updateConfig((c) => ({ ...c, enabled: !c.enabled, analysis: { ...c.analysis, temperature: 0.6 } }))).rejects.toMatchObject({ error: { code: "storage-error" } });
    fake.host.userStorage.write = write;
    // model.json was written before settings.json failed: the cache must not hide it.
    expect((await storage.loadConfig()).analysis.temperature).toBe(0.6);
    expect((await storage.loadConfig()).enabled).toBe(normalizeConfig({}).enabled);
  });
});
