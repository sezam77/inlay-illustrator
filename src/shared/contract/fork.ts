/**
 * Fork additions (not in upstream Inlay Illustrator):
 * - Prompt inspector: the exact messages / image prompts the extension sends, and what came back.
 * - Prompt rules: user edits applied to the extension's own LLM requests (append / prepend / replace / find-replace).
 * - Review gate: approve or edit image prompts before they are sent to the image model.
 * - Streaming mode: the roleplay model itself writes image tags `{[Names] tags}` and hidden character profiles
 *   `<inlay-char name="...">tags</inlay-char>` while it streams; the extension renders the images as tags complete.
 *
 * Pure module (shared by backend and frontend).
 */

export const FORK_SETTINGS_PATH = "config/fork.json";
export const FORK_PROFILES_DIR = "fork/profiles/";
export const STREAM_PLACEHOLDER = "[[INLAY_IMAGE_RULES]]";

/* ------------------------------------------------------------------------------------------------
 * Settings
 * ---------------------------------------------------------------------------------------------- */

export type PromptRuleMode = "append" | "prepend" | "replace" | "find-replace";

/** One edit of the extension's own LLM requests. Applies to the first system message of matching calls. */
export interface PromptRule {
  id: string;
  enabled: boolean;
  /** Call purpose as shown in the inspector ("analyzer", "character-analysis", ...); "*" = every call. */
  purpose: string;
  mode: PromptRuleMode;
  /** find-replace: literal text to find (every occurrence). */
  find: string;
  text: string;
  note: string;
}

export type StreamInjection = "depth" | "system-start" | "placeholder-only";

export interface StreamingSettings {
  enabled: boolean;
  /**
   * Where the instruction goes. A `[[INLAY_IMAGE_RULES]]` placeholder anywhere in the prompt (preset block, lorebook entry,
   * author's note, ...) is always replaced; without one: "depth" inserts a system message `depth` messages from the end,
   * "system-start" appends to the first system message, "placeholder-only" injects nothing.
   */
  injection: StreamInjection;
  depth: number;
  /** Instruction template: {{known_characters}}, {{rating_tags}}, {{max_images}}. */
  instruction: string;
  /** List the stored appearance tags next to each known name (costs tokens; names only when false). */
  knownWithTags: boolean;
  /** Comma-separated rating tags. The first one found in an image tag splits it into "before" and "after". */
  ratingTags: string;
  /**
   * Final prompt: {quality} {before} (count tags) {rating} {artist} {characters} (per-character template) {character_tags}
   * {appearance} {after} (scene tags) {description} (the model's sentences after the tags). Empty parts and extra commas are dropped.
   */
  composeTemplate: string;
  /** "name (series)" tags → "name \(series\)" (ComfyUI reads bare parentheses as weights). */
  escapeParentheses: boolean;
  /** One character's part: {name} {tag} (Danbooru character tag, e.g. "ichika (blue archive)") {tags} (appearance). */
  characterTemplate: string;
  artistTags: string;
  qualityTags: string;
  negativePrompt: string;
  width: number;
  height: number;
  /** Image connection id; "" = the connection of the image model settings. */
  connectionId: string;
  maxImagesPerReply: number;
  /** Keep `{[...] ...}` tags in older messages of the prompt (the model keeps the format); false = remove them. */
  keepTagsInHistory: boolean;
  /** Ask before each streaming image is sent. */
  reviewPrompts: boolean;
  /** Skip the normal analyzer illustration after each reply while streaming mode is on. */
  disableAnalyzerAuto: boolean;
}

export interface ForkSettings {
  version: 1;
  inspectorEnabled: boolean;
  /** Ask before analyzer-pipeline images (chat, regenerate) are sent. */
  reviewImagePrompts: boolean;
  /** Replace braille blanks (U+2800 "⠀") with normal spaces in every prompt sent to the image model. */
  blankToSpace: boolean;
  promptRules: PromptRule[];
  streaming: StreamingSettings;
}

/** Invisible "space" characters some setups use instead of spaces (braille blank, hangul fillers, zero-width, ...). */
export const BLANK_CHARS = "\\s\\u2800\\u3164\\u115f\\u1160\\uffa0\\u200b-\\u200d\\u2060";
const EDGE_BLANKS = new RegExp(`^[${BLANK_CHARS}]+|[${BLANK_CHARS}]+$`, "gu");

/** `trim()` that also removes braille blanks and other invisible fillers. */
export function trimBlank(value: string): string {
  return value.replace(EDGE_BLANKS, "");
}

/** Braille blanks → spaces, then tidy the spacing ("a ,  b" → "a, b"). */
export function blankToSpace(value: string): string {
  if (!value.includes("⠀")) return value;
  return value.replace(/⠀/gu, " ").replace(/[ \t]{2,}/gu, " ").replace(/ +,/gu, ",").trim();
}

/** Pre-POV default (kept to migrate settings that still hold it unchanged). */
const LEGACY_STREAM_INSTRUCTION = `[Illustration directives]
You can place illustrations inside your reply. An image model renders them; the reader only ever sees the finished picture, never these tags.

1. Character profiles. At the very start of your reply, for every character who will appear in an illustration and is NOT in the known list below, write one hidden profile:
<inlay-char name="Name">appearance tags</inlay-char>
Appearance tags are Danbooru-style and comma-separated, permanent look only: gender/count tag (1girl, 1boy), hair, eyes, skin, body, default outfit. No pose, expression, action or scene.
Known characters (already stored, do not describe again): {{known_characters}}

2. Illustrations. At a moment worth showing, on its own line, write:
{[Name1, Name2] count tags, rating, scene tags}
- Inside [ ]: names of the profiled characters visible in the picture, comma-separated. Use [] when no character is visible.
- Then Danbooru-style tags: first the count tags (1girl, 2girls, 1boy, solo, ...), then exactly one rating tag from: {{rating_tags}}, then the scene: pose, expression, action, clothing state, framing/camera, location, lighting.
- Never repeat appearance tags; they are inserted automatically.
- At most {{max_images}} illustrations per reply. Never mention profiles, tags or illustrations in the story text.`;

const LEGACY_STREAM_INSTRUCTION_V2 = `[Illustration directives]
You can place illustrations inside your reply. An anime image model that understands Danbooru tags renders them; the reader only sees the finished picture, never these tags.

Point of view: every illustration shows what {{user}} sees, through {{user}}'s own eyes. {{user}} is the camera, not a character: never write a profile for {{user}}, never put {{user}} inside [ ], never describe {{user}}'s looks. If part of {{user}}'s body is in frame, tag only that part (pov hands, holding hands, ...).

1. Character profiles. At the very start of your reply, for every character who will appear in an illustration and is NOT in the known list below, write one hidden profile:
<inlay-char name="Name">appearance tags</inlay-char>
Appearance tags: Danbooru tags, comma-separated, permanent look only, 8 to 15 tags.
- First the count tag: 1girl, 1boy or 1other.
- A character from an existing anime, game, manga or other franchise: next their exact Danbooru character tag and copyright tag, e.g. "ichika (blue archive), blue archive", then the few traits that identify them and their usual outfit.
- An original character: hair colour, length and style, eye colour, distinctive features (halo, horns, wings, ...), body type, usual outfit.
- No pose, expression, action, place or anything else that belongs to a scene.
Known characters (already stored, do not describe again): {{known_characters}}

2. Illustrations. At a moment worth showing, on its own line, write:
{[Name1, Name2] count tags, rating, scene tags}
- Inside [ ]: the profiled characters visible in the picture, comma-separated. Use [] when no character is visible (scenery).
- First the count tags of the visible characters (1girl, 2girls, 1boy, solo, ...). {{user}} is never counted.
- Then exactly one rating tag from: {{rating_tags}}.
- Then the scene, as Danbooru tags, in this order:
  a. camera: pov, framing (close-up, upper body, cowboy shot, full body, wide shot), angle (from above, from below, dutch angle) when it matters;
  b. background: indoors or outdoors, the exact place (classroom, cafe, alley, bedroom, city street, ...), at least four concrete things in it (brick wall, window, desk, trees, crowd, neon lights, ...), time of day, weather, lighting (sunlight, backlighting, dim lighting, sunset, ...);
  c. each visible character's expression, gaze, pose and action (smile, blush, looking at viewer, sitting, holding phone, reaching towards viewer, ...), and clothing changes.
- Tags only: no names and no sentences anywhere in the tags. Write "sleeve grab", not "she grabs my sleeve". Never repeat appearance tags; they are inserted automatically.
- At most {{max_images}} illustrations per reply. Never mention profiles, tags or illustrations in the story text.`;

export const DEFAULT_STREAM_INSTRUCTION = `[Illustration directives]
You can place illustrations inside your reply. An anime image model that understands Danbooru tags renders them; the reader only sees the finished picture, never these tags.

Point of view: every illustration shows what {{user}} sees, through {{user}}'s own eyes. {{user}} is the camera, not a character: never write a profile for {{user}}, never put {{user}} inside [ ], never describe {{user}}'s looks. If part of {{user}}'s body is in frame, tag only that part (pov hands, holding hands, ...).

1. Character profiles. At the very start of your reply, for every character who will appear in an illustration and is NOT in the known list below, write one hidden profile:
<inlay-char name="Name" tag="character tag">appearance tags</inlay-char>
- tag: only for a character from an existing anime, game, manga or other franchise: their Danbooru character tag, lowercase, normally the name followed by the franchise in parentheses, e.g. tag="ichika (blue archive)". Leave tag out for original characters.
- Appearance tags: Danbooru tags, comma-separated, permanent look only, 8 to 15 tags. First the count tag (1girl, 1boy or 1other), then hair colour, length and style, eye colour, distinctive features (halo, horns, wings, ...), body type, usual outfit.
- No pose, expression, action, place or anything else that belongs to a scene.
Known characters (already stored, do not describe again): {{known_characters}}

2. Illustrations. At a moment worth showing, on its own line, write:
{[Name1, Name2] count tags, rating, scene tags}
- Inside [ ]: the profiled characters visible in the picture, comma-separated. Use [] when no character is visible (scenery).
- First the count tags of the visible characters (1girl, 2girls, 1boy, solo, ...). {{user}} is never counted.
- Then exactly one rating tag from: {{rating_tags}}.
- Then the scene, as Danbooru tags, in this order:
  a. camera: pov, framing (close-up, upper body, cowboy shot, full body, wide shot), angle (from above, from below, dutch angle) when it matters;
  b. background: indoors or outdoors, the exact place (classroom, cafe, alley, bedroom, city street, ...), at least four concrete things in it (brick wall, window, desk, trees, crowd, neon lights, ...), time of day, weather, lighting (sunlight, backlighting, dim lighting, sunset, ...);
  c. each visible character's expression, gaze, pose and action (smile, blush, looking at viewer, sitting, holding phone, reaching towards viewer, ...), and clothing changes.
- Tags only: no names and no sentences anywhere in the tags. Write "sleeve grab", not "she grabs my sleeve". Never repeat appearance or character tags; they are inserted automatically.
- At most {{max_images}} illustrations per reply. Never mention profiles, tags or illustrations in the story text.`;

/** Anima order: quality, rating, counts, character (series), artist, appearance, scene tags, then the sentences. */
export const DEFAULT_COMPOSE_TEMPLATE = "{quality}, {rating}, {before}, {character_tags}, {artist}, {appearance}, {after}. {description}";
const LEGACY_COMPOSE_TEMPLATE = "{quality}, {before}, {rating}, {artist}, {characters}, {after}";

export function defaultStreamingSettings(): StreamingSettings {
  return {
    enabled: false,
    injection: "depth",
    depth: 1,
    instruction: DEFAULT_STREAM_INSTRUCTION,
    knownWithTags: false,
    ratingTags: "general, sensitive, questionable, explicit, sfw, nsfw, safe",
    composeTemplate: DEFAULT_COMPOSE_TEMPLATE,
    characterTemplate: "{tag}, {tags}",
    artistTags: "",
    qualityTags: "",
    negativePrompt: "",
    escapeParentheses: true,
    width: 832,
    height: 1216,
    connectionId: "",
    maxImagesPerReply: 3,
    keepTagsInHistory: true,
    reviewPrompts: false,
    disableAnalyzerAuto: true,
  };
}

export function defaultForkSettings(): ForkSettings {
  return { version: 1, inspectorEnabled: true, reviewImagePrompts: false, blankToSpace: true, promptRules: [], streaming: defaultStreamingSettings() };
}

const RULE_MODES: readonly PromptRuleMode[] = ["append", "prepend", "replace", "find-replace"];
const INJECTIONS: readonly StreamInjection[] = ["depth", "system-start", "placeholder-only"];

function rec(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}
function text(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}
function bool(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
}
function int(value: unknown, fallback: number, min: number, max: number): number {
  const n = Math.round(Number(value));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
}

export function normalizePromptRule(value: unknown, index = 0): PromptRule {
  const r = rec(value);
  const mode = RULE_MODES.includes(r.mode as PromptRuleMode) ? (r.mode as PromptRuleMode) : "append";
  return {
    id: text(r.id) || `rule-${index + 1}-${Math.random().toString(36).slice(2, 8)}`,
    enabled: bool(r.enabled, true),
    purpose: text(r.purpose).trim() || "*",
    mode,
    find: text(r.find),
    text: text(r.text),
    note: text(r.note),
  };
}

function isLegacyInstruction(value: string): boolean {
  const v = value.replace(/\r\n?/gu, "\n").trim();
  return v === LEGACY_STREAM_INSTRUCTION || v === LEGACY_STREAM_INSTRUCTION_V2;
}

export function normalizeStreamingSettings(value: unknown): StreamingSettings {
  const d = defaultStreamingSettings();
  const s = rec(value);
  return {
    enabled: bool(s.enabled, d.enabled),
    injection: INJECTIONS.includes(s.injection as StreamInjection) ? (s.injection as StreamInjection) : d.injection,
    depth: int(s.depth, d.depth, 0, 50),
    instruction: !text(s.instruction).trim() || isLegacyInstruction(text(s.instruction)) ? d.instruction : text(s.instruction),
    knownWithTags: bool(s.knownWithTags, d.knownWithTags),
    ratingTags: typeof s.ratingTags === "string" ? s.ratingTags : d.ratingTags,
    composeTemplate: text(s.composeTemplate).trim() && text(s.composeTemplate).trim() !== LEGACY_COMPOSE_TEMPLATE ? text(s.composeTemplate) : d.composeTemplate,
    // "{tags}" was the default before profiles had a character tag.
    characterTemplate: text(s.characterTemplate).trim() && text(s.characterTemplate).trim() !== "{tags}" ? text(s.characterTemplate) : d.characterTemplate,
    artistTags: text(s.artistTags),
    qualityTags: text(s.qualityTags),
    negativePrompt: text(s.negativePrompt),
    escapeParentheses: bool(s.escapeParentheses, d.escapeParentheses),
    width: int(s.width, d.width, 64, 4096),
    height: int(s.height, d.height, 64, 4096),
    connectionId: text(s.connectionId),
    maxImagesPerReply: int(s.maxImagesPerReply, d.maxImagesPerReply, 1, 12),
    keepTagsInHistory: bool(s.keepTagsInHistory, d.keepTagsInHistory),
    reviewPrompts: bool(s.reviewPrompts, d.reviewPrompts),
    disableAnalyzerAuto: bool(s.disableAnalyzerAuto, d.disableAnalyzerAuto),
  };
}

export function normalizeForkSettings(value: unknown): ForkSettings {
  const d = defaultForkSettings();
  const s = rec(value);
  return {
    version: 1,
    inspectorEnabled: bool(s.inspectorEnabled, d.inspectorEnabled),
    reviewImagePrompts: bool(s.reviewImagePrompts, d.reviewImagePrompts),
    blankToSpace: bool(s.blankToSpace, d.blankToSpace),
    promptRules: Array.isArray(s.promptRules) ? s.promptRules.slice(0, 50).map(normalizePromptRule) : [],
    streaming: normalizeStreamingSettings(s.streaming),
  };
}

/* ------------------------------------------------------------------------------------------------
 * Inspector
 * ---------------------------------------------------------------------------------------------- */

export interface InspectorMessage { role: string; text: string }

export interface InspectorLlmEntry {
  kind: "llm";
  seq: number;
  at: string;
  purpose: string;
  provider: string;
  model: string;
  messages: InspectorMessage[];
  /** Prompt rules that changed this request (ids). */
  appliedRules: string[];
  response: string;
  error: string;
  durationMs: number;
  attempts: number;
}

export interface InspectorImageEntry {
  kind: "image";
  seq: number;
  at: string;
  /** "chat", "regenerate", "outfit", "reference", "test", "stream". */
  purpose: string;
  provider: string;
  model: string;
  prompt: string;
  negativePrompt: string;
  /** NovelAI per-character prompts. */
  characters: Array<{ prompt: string; negativePrompt: string }>;
  width: number;
  height: number;
  seed: string;
  imageId: string;
  url: string;
  error: string;
  durationMs: number;
  /** Streaming mode: the tag the model wrote and how it was composed. */
  source?: { tag: string; names: string[]; missingProfiles: string[] };
  reviewed?: "sent" | "edited";
}

export type InspectorEntry = InspectorLlmEntry | InspectorImageEntry;

/* ------------------------------------------------------------------------------------------------
 * Review gate
 * ---------------------------------------------------------------------------------------------- */

export interface ImageReviewRequest {
  reviewId: string;
  at: string;
  purpose: string;
  chatId: string;
  prompt: string;
  negativePrompt: string;
  characters: Array<{ prompt: string; negativePrompt: string }>;
  width: number;
  height: number;
  /** Streaming mode: the tag the model wrote. */
  sourceTag?: string;
}

export interface ImageReviewDecision {
  reviewId: string;
  action: "send" | "skip";
  prompt?: string;
  negativePrompt?: string;
  characters?: Array<{ prompt: string; negativePrompt: string }>;
}

/* ------------------------------------------------------------------------------------------------
 * Streaming: character profiles
 * ---------------------------------------------------------------------------------------------- */

export interface StreamProfile {
  name: string;
  aliases: string[];
  /** Danbooru character tag of a franchise character ("ichika (blue archive)"); "" for original characters. */
  tag: string;
  tags: string;
  source: "llm" | "user";
  updatedAt: string;
}

export interface StreamProfileScope {
  /** Storage key: `chat-<chatId>` (profiles are per chat). */
  key: string;
  label: string;
  profiles: StreamProfile[];
}

export function normalizeStreamProfile(value: unknown): StreamProfile | null {
  const r = rec(value);
  const name = text(r.name).trim();
  if (!name) return null;
  return {
    name,
    aliases: Array.isArray(r.aliases) ? r.aliases.map((a) => text(a).trim()).filter(Boolean).slice(0, 20) : [],
    tag: text(r.tag).trim(),
    tags: text(r.tags).trim(),
    source: r.source === "user" ? "user" : "llm",
    updatedAt: text(r.updatedAt) || new Date(0).toISOString(),
  };
}

export function normalizeStreamProfiles(value: unknown): StreamProfile[] {
  const list = Array.isArray(value) ? value : Array.isArray(rec(value).profiles) ? (rec(value).profiles as unknown[]) : [];
  const out: StreamProfile[] = [];
  const seen = new Set<string>();
  for (const item of list) {
    const p = normalizeStreamProfile(item);
    if (!p) continue;
    const key = p.name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(p);
  }
  return out.slice(0, 500);
}

/** Storage key of a profile scope; safe as a path segment. */
export function profileScopeKey(characterId: string | null | undefined, chatId: string | null | undefined): string {
  const raw = characterId ? characterId : chatId ? `chat-${chatId}` : "global";
  return raw.replace(/[^A-Za-z0-9_.-]/gu, "_").slice(0, 120) || "global";
}
