/**
 * Handler table = union of the module groups. Each method belongs to exactly one group (checked by router tests).
 * - core.ts            (services): session, image settings, image connections, logs
 * - ../../fork/index.ts (streaming): streaming settings, inspector, review gate, character profiles, reroll
 */
import type { HandlerGroup } from "../types.js";
import { coreHandlers } from "./core.js";
import { forkHandlers } from "../../fork/index.js";

export const HANDLER_GROUPS: Readonly<Record<string, HandlerGroup>> = Object.freeze({
  core: coreHandlers,
  fork: forkHandlers,
});

export function allHandlers(): HandlerGroup {
  return { ...coreHandlers, ...forkHandlers };
}
