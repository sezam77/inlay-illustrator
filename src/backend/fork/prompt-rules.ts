/**
 * Prompt rules (pure): user edits applied to the extension's own LLM requests before they are sent.
 * append / prepend / replace act on the first system message (one is created at the top when there is none);
 * find-replace replaces a literal text in every message.
 */
import type { InspectorMessage, PromptRule } from "../../shared/contract/fork.js";
import type { LlmMessage, LlmTextPart } from "../services/types.js";

export function ruleMatches(rule: PromptRule, purpose: string): boolean {
  if (!rule.enabled) return false;
  const want = rule.purpose.trim();
  if (!want || want === "*") return true;
  return want.split(",").map((p) => p.trim()).filter(Boolean).includes(purpose);
}

function mapText(message: LlmMessage, edit: (text: string) => string): LlmMessage {
  if (typeof message.content === "string") return { ...message, content: edit(message.content) };
  return { ...message, content: message.content.map((part) => (part.type === "text" ? { ...part, text: edit(part.text) } : part)) };
}

function editSystem(message: LlmMessage, rule: PromptRule): LlmMessage {
  const add = rule.text;
  if (typeof message.content === "string") {
    const c = message.content;
    const content = rule.mode === "replace" ? add : rule.mode === "prepend" ? `${add}\n\n${c}` : `${c}\n\n${add}`;
    return { ...message, content };
  }
  const parts = message.content;
  const textIdx = parts.map((p, i) => (p.type === "text" ? i : -1)).filter((i) => i >= 0);
  if (rule.mode === "replace") {
    const kept = parts.filter((p) => p.type !== "text");
    return { ...message, content: [{ type: "text", text: add } as LlmTextPart, ...kept] };
  }
  if (!textIdx.length) return { ...message, content: rule.mode === "prepend" ? [{ type: "text", text: add }, ...parts] : [...parts, { type: "text", text: add }] };
  const target = rule.mode === "prepend" ? textIdx[0]! : textIdx[textIdx.length - 1]!;
  return {
    ...message,
    content: parts.map((p, i) => {
      if (i !== target || p.type !== "text") return p;
      return { ...p, text: rule.mode === "prepend" ? `${add}\n\n${p.text}` : `${p.text}\n\n${add}` };
    }),
  };
}

export function applyPromptRules(messages: readonly LlmMessage[], purpose: string, rules: readonly PromptRule[]): { messages: LlmMessage[]; applied: string[] } {
  let out = [...messages];
  const applied: string[] = [];
  for (const rule of rules) {
    if (!ruleMatches(rule, purpose)) continue;
    if (rule.mode === "find-replace") {
      if (!rule.find) continue;
      let changed = false;
      out = out.map((m) => {
        const next = mapText(m, (t) => (t.includes(rule.find) ? t.split(rule.find).join(rule.text) : t));
        if (JSON.stringify(next.content) !== JSON.stringify(m.content)) changed = true;
        return next;
      });
      if (changed) applied.push(rule.id);
      continue;
    }
    if (!rule.text && rule.mode !== "replace") continue;
    const idx = out.findIndex((m) => m.role === "system");
    if (idx < 0) out = [{ role: "system", content: rule.text }, ...out];
    else out = out.map((m, i) => (i === idx ? editSystem(m, rule) : m));
    applied.push(rule.id);
  }
  return { messages: out, applied };
}

/** Readable copy of messages for the inspector (images summarized). */
export function inspectorMessages(messages: readonly LlmMessage[]): InspectorMessage[] {
  return messages.map((m) => {
    if (typeof m.content === "string") return { role: m.role, text: m.content };
    const text = m.content
      .map((p) => (p.type === "text" ? p.text : `[image ${p.mime_type}, ~${Math.round((p.data.length * 3) / 4 / 1024)} KB]`))
      .join("\n");
    return { role: m.role, text };
  });
}
