import { describe, expect, test } from "bun:test";
import { mergePatch } from "./app-state.js";

describe("AppController helpers", () => {
  test("mergePatch deep-merges objects and replaces arrays", () => {
    expect(mergePatch({ a: { b: 1, c: [1, 2] }, d: 1 }, { a: { c: [3] } })).toEqual({ a: { b: 1, c: [3] }, d: 1 });
  });
});
