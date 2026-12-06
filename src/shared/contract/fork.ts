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
  /** Instruction template: {{known_characters}}, {{rating_tags}}, {{max_images}}, {{persona_rules}}, {{user}}. */
  instruction: string;
  /** List the stored appearance tags next to each known name (costs tokens; names only when false). */
  knownWithTags: boolean;
  /**
   * The user's persona gets profiles and outfits too and can appear in illustrations ({{persona_rules}} switches from the
   * POV rules to the persona rules). Off: the persona is the camera and never drawn.
   */
  personaProfiles: boolean;
  /** Comma-separated rating tags. The first one found in an image tag splits it into "before" and "after". */
  ratingTags: string;
  /**
   * Final prompt: {quality} {before} (count tags) {rating} {artist} {characters} (per-character template) {character_tags}
   * {appearance} {after} (scene tags) {description} (the model's sentences after the tags). Empty parts and extra commas are dropped.
   */
  composeTemplate: string;
  /** "name (series)" tags → "name \(series\)" (ComfyUI reads bare parentheses as weights). Never applied on NovelAI. */
  escapeParentheses: boolean;
  /**
   * NovelAI V4 and newer: each named character gets their own character prompt (`novelaiCharacterTemplate`); the base
   * prompt keeps quality, rating, counts, artist and scene ({characters}, {character_tags} and {appearance} stay empty there).
   */
  novelaiCharacterPrompts: boolean;
  /** One NovelAI character prompt: {gender} (girl / boy / other, from the profile's count tag) {name} {tag} {tags} {outfit}. */
  novelaiCharacterTemplate: string;
  /** One character's part: {name} {tag} (Danbooru character tag, e.g. "ichika (blue archive)") {tags} (body) {outfit} (outfit worn). */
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
  /** Named streaming setups (everything but the on / off switch). Using one copies its values into `streaming`. */
  streamingPresets: StreamingPreset[];
  /** Id of the preset last used or saved; "" = none. */
  activeStreamingPreset: string;
}

/** Streaming settings a preset holds: all of them except `enabled`. */
export type StreamingPresetValues = Omit<StreamingSettings, "enabled">;

export interface StreamingPreset {
  id: string;
  name: string;
  values: StreamingPresetValues;
  updatedAt: string;
}

export const MAX_STREAMING_PRESETS = 30;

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

const LEGACY_STREAM_INSTRUCTION_V3 = `[Illustration directives]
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

const LEGACY_STREAM_INSTRUCTION_V4 = `[Illustration directives]
You can place illustrations inside your reply. An anime image model that understands Danbooru tags renders them; the reader only sees the finished picture, never these tags.

Point of view: every illustration shows what {{user}} sees, through {{user}}'s own eyes. {{user}} is the camera, not a character: never write a profile for {{user}}, never put {{user}} inside [ ], never describe {{user}}'s looks. If part of {{user}}'s body is in frame, tag only that part (pov hands, holding hands, ...).

1. Character profiles. At the very start of your reply, for every character who will appear in an illustration and is NOT in the known list below, write two hidden profiles, their look and their usual outfit:
<inlay-char name="Name" tag="character tag">body tags</inlay-char>
<inlay-char name="Name.default">outfit tags</inlay-char>
- tag: only for a character from an existing anime, game, manga or other franchise: their Danbooru character tag, lowercase, normally the name followed by the franchise in parentheses, e.g. tag="ichika (blue archive)". Leave tag out for original characters.
- Body tags: Danbooru tags, comma-separated, permanent look only, 6 to 12 tags. First the count tag (1girl, 1boy or 1other), then hair colour, length and style, eye colour, distinctive features (halo, horns, wings, ...), body type. No clothing.
- Outfit tags: only clothes and accessories, 4 to 10 tags.
- When a character changes into an outfit that is not among their known outfits (swimsuit, pajamas, yukata, ...), write it before the illustration that shows it: <inlay-char name="Name.swimsuit">outfit tags</inlay-char>. Outfit names are one lowercase word.
- No pose, expression, action, place or anything else that belongs to a scene.
Known characters and their outfits (already stored, do not describe again): {{known_characters}}

2. Illustrations. At a moment worth showing, on its own line, write:
{[Name1, Name2.outfit] count tags, rating, scene tags}
- Inside [ ]: the profiled characters visible in the picture, comma-separated. Add .outfit to a name for what they wear right now, e.g. [Ichika.swimsuit, Asuna]; a name without .outfit wears their default outfit. Use [] when no character is visible (scenery).
- First the count tags of the visible characters (1girl, 2girls, 1boy, solo, ...). {{user}} is never counted.
- Then exactly one rating tag from: {{rating_tags}}.
- Then the scene, as Danbooru tags, in this order:
  a. camera: pov, framing (close-up, upper body, cowboy shot, full body, wide shot), angle (from above, from below, dutch angle) when it matters;
  b. background: indoors or outdoors, the exact place (classroom, cafe, alley, bedroom, city street, ...), at least four concrete things in it (brick wall, window, desk, trees, crowd, neon lights, ...), time of day, weather, lighting (sunlight, backlighting, dim lighting, sunset, ...);
  c. each visible character's expression, gaze, pose and action (smile, blush, looking at viewer, sitting, holding phone, reaching towards viewer, ...), and the state of their clothes (wet clothes, open jacket, ...).
- Tags only: no names and no sentences anywhere in the tags. Write "sleeve grab", not "she grabs my sleeve". Never repeat body, outfit or character tags; they are inserted automatically.
- At most {{max_images}} illustrations per reply. Never mention profiles, tags or illustrations in the story text.`;

export const DEFAULT_STREAM_INSTRUCTION = `[Illustration directives]
You can place illustrations inside your reply. An anime image model that understands Danbooru tags renders them; the reader only sees the finished picture, never these tags.

{{persona_rules}}

1. Character profiles. At the very start of your reply, for every character who will appear in an illustration and is NOT in the known list below, write two hidden profiles, their look and their usual outfit:
<inlay-char name="Name" tag="character tag">body tags</inlay-char>
<inlay-char name="Name.default">outfit tags</inlay-char>
- tag: only for a character from an existing anime, game, manga or other franchise: their Danbooru character tag, lowercase, normally the name followed by the franchise in parentheses, e.g. tag="ichika (blue archive)". Leave tag out for original characters.
- Body tags: Danbooru tags, comma-separated, permanent look only, 6 to 12 tags. First the count tag (1girl, 1boy or 1other), then hair colour, length and style, eye colour, distinctive features (halo, horns, wings, ...), body type. No clothing.
- Outfit tags: only clothes and accessories, 4 to 10 tags.
- When a character changes into an outfit that is not among their known outfits (swimsuit, pajamas, yukata, ...), write it before the illustration that shows it: <inlay-char name="Name.swimsuit">outfit tags</inlay-char>. Outfit names are one lowercase word.
- No pose, expression, action, place or anything else that belongs to a scene.
Known characters and their outfits (already stored, do not describe again): {{known_characters}}

2. Illustrations. At a moment worth showing, on its own line, write:
{[Name1, Name2.outfit] count tags, rating, scene tags}
- Inside [ ]: the profiled characters visible in the picture, comma-separated. Add .outfit to a name for what they wear right now, e.g. [Ichika.swimsuit, Asuna]; a name without .outfit wears their default outfit. Use [] when no character is visible (scenery).
- First the count tags of the visible characters (1girl, 2girls, 1boy, solo, ...).
- Then exactly one rating tag from: {{rating_tags}}.
- Then the scene, as Danbooru tags, in this order:
  a. camera: pov, framing (close-up, upper body, cowboy shot, full body, wide shot), angle (from above, from below, dutch angle) when it matters;
  b. background: indoors or outdoors, the exact place (classroom, cafe, alley, bedroom, city street, ...), at least four concrete things in it (brick wall, window, desk, trees, crowd, neon lights, ...), time of day, weather, lighting (sunlight, backlighting, dim lighting, sunset, ...);
  c. each visible character's expression, gaze, pose and action (smile, blush, looking at viewer, sitting, holding phone, reaching towards viewer, ...), and the state of their clothes (wet clothes, open jacket, ...).
- Tags only: no names and no sentences anywhere in the tags. Write "sleeve grab", not "she grabs my sleeve". Never repeat body, outfit or character tags; they are inserted automatically.
- At most {{max_images}} illustrations per reply. Never mention profiles, tags or illustrations in the story text.`;

/** `{{persona_rules}}` with persona profiles off: {{user}} is the camera and never drawn. */
export const STREAM_POV_RULES = "Point of view: every illustration shows what {{user}} sees, through {{user}}'s own eyes. {{user}} is the camera, not a character: never write a profile for {{user}}, never put {{user}} inside [ ], never describe {{user}}'s looks, never count {{user}} in the count tags. If part of {{user}}'s body is in frame, tag only that part (pov hands, holding hands, ...).";

/** `{{persona_rules}}` with persona profiles on: {{user}} gets profiles and outfits like any other character. */
export const STREAM_PERSONA_RULES = `{{user}} (the user's own character) is drawn like every other character. Their look comes from {{user}}'s persona description you already have.
- If {{user}} is not in the known list below, write {{user}}'s profiles in this reply, even before {{user}} appears in an illustration: body tags as <inlay-char name="{{user}}">...</inlay-char> and their usual outfit as <inlay-char name="{{user}}.default">...</inlay-char>, following the same rules as for the other characters. New outfits for {{user}} work the same way too.
- When {{user}} is visible in an illustration, put {{user}} inside [ ] (with .outfit when needed) and count them in the count tags.
- An illustration may also show the scene through {{user}}'s own eyes: then leave {{user}} out of [ ] and the count tags, and tag only the parts of their body in frame (pov hands, holding hands, ...).`;


/** Anima order: quality, rating, counts, character (series), artist, appearance, scene tags, then the sentences. */
export const DEFAULT_COMPOSE_TEMPLATE = "{quality}, {rating}, {before}, {character_tags}, {artist}, {appearance}, {after}. {description}";
/** NovelAI character prompts start with girl / boy / other (NovelAI's V4 prompting guide). */
export const DEFAULT_NOVELAI_CHARACTER_TEMPLATE = "{gender}, {tag}, {tags}, {outfit}";
const LEGACY_CHARACTER_TEMPLATES: readonly string[] = ["{tags}", "{tag}, {tags}"];
const LEGACY_COMPOSE_TEMPLATE = "{quality}, {before}, {rating}, {artist}, {characters}, {after}";

/** What the streaming composer needs to know about the image connection. */
export interface StreamImageTarget {
  /** NovelAI connection: no `\(…\)` escaping, sizes in multiples of 64. */
  novelai: boolean;
  /** NovelAI V4 / V4.5 / V5 model: per-character prompts are possible. */
  characterCaptions: boolean;
}

export function streamImageTarget(generationProvider: string | null | undefined, model: string | null | undefined): StreamImageTarget {
  const novelai = generationProvider === "novelai";
  return { novelai, characterCaptions: novelai && /^nai-diffusion-(?:4|5)(?:-|$)/u.test(String(model ?? "").trim()) };
}

/** NovelAI wants width and height in multiples of 64 (64..2048). */
export function novelaiDimension(value: number): number {
  return Math.min(2048, Math.max(64, Math.round(value / 64) * 64));
}

export function defaultStreamingSettings(): StreamingSettings {
  return {
    enabled: false,
    injection: "depth",
    depth: 1,
    instruction: DEFAULT_STREAM_INSTRUCTION,
    knownWithTags: false,
    personaProfiles: false,
    ratingTags: "general, sensitive, questionable, explicit, sfw, nsfw, safe",
    composeTemplate: DEFAULT_COMPOSE_TEMPLATE,
    characterTemplate: "{tag}, {tags}, {outfit}",
    artistTags: "",
    qualityTags: "",
    negativePrompt: "",
    escapeParentheses: true,
    novelaiCharacterPrompts: true,
    novelaiCharacterTemplate: DEFAULT_NOVELAI_CHARACTER_TEMPLATE,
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
  return { version: 1, inspectorEnabled: true, reviewImagePrompts: false, blankToSpace: true, promptRules: [], streaming: defaultStreamingSettings(), streamingPresets: [], activeStreamingPreset: "" };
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
  return v === LEGACY_STREAM_INSTRUCTION || v === LEGACY_STREAM_INSTRUCTION_V2 || v === LEGACY_STREAM_INSTRUCTION_V3 || v === LEGACY_STREAM_INSTRUCTION_V4;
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
    personaProfiles: bool(s.personaProfiles, d.personaProfiles),
    ratingTags: typeof s.ratingTags === "string" ? s.ratingTags : d.ratingTags,
    composeTemplate: text(s.composeTemplate).trim() && text(s.composeTemplate).trim() !== LEGACY_COMPOSE_TEMPLATE ? text(s.composeTemplate) : d.composeTemplate,
    // Older defaults: "{tags}" (before character tags), "{tag}, {tags}" (before outfits).
    characterTemplate: text(s.characterTemplate).trim() && !LEGACY_CHARACTER_TEMPLATES.includes(text(s.characterTemplate).trim()) ? text(s.characterTemplate) : d.characterTemplate,
    artistTags: text(s.artistTags),
    qualityTags: text(s.qualityTags),
    negativePrompt: text(s.negativePrompt),
    escapeParentheses: bool(s.escapeParentheses, d.escapeParentheses),
    novelaiCharacterPrompts: bool(s.novelaiCharacterPrompts, d.novelaiCharacterPrompts),
    novelaiCharacterTemplate: text(s.novelaiCharacterTemplate).trim() ? text(s.novelaiCharacterTemplate) : d.novelaiCharacterTemplate,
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
    ...normalizePresets(s.streamingPresets, s.activeStreamingPreset),
  };
}

/* ------------------------------------------------------------------------------------------------
 * Streaming presets
 * ---------------------------------------------------------------------------------------------- */

export function streamingPresetValues(settings: StreamingSettings): StreamingPresetValues {
  const { enabled: _enabled, ...values } = normalizeStreamingSettings(settings);
  return values;
}

/** The streaming settings with a preset's values (the on / off switch stays as it is). */
export function applyStreamingPreset(settings: StreamingSettings, preset: Pick<StreamingPreset, "values">): StreamingSettings {
  return normalizeStreamingSettings({ ...preset.values, enabled: settings.enabled });
}

/** Whether the settings hold exactly the preset's values. */
export function streamingPresetMatches(settings: StreamingSettings, preset: Pick<StreamingPreset, "values">): boolean {
  return JSON.stringify(streamingPresetValues(settings)) === JSON.stringify(streamingPresetValues({ ...preset.values, enabled: false }));
}

export function newStreamingPresetId(): string {
  return `preset-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function normalizeStreamingPreset(value: unknown): StreamingPreset | null {
  const r = rec(value);
  const name = text(r.name).trim().slice(0, 80);
  if (!name) return null;
  return {
    id: text(r.id).trim() || newStreamingPresetId(),
    name,
    values: streamingPresetValues(normalizeStreamingSettings(r.values)),
    updatedAt: text(r.updatedAt) || new Date(0).toISOString(),
  };
}

function normalizePresets(list: unknown, active: unknown): Pick<ForkSettings, "streamingPresets" | "activeStreamingPreset"> {
  const presets: StreamingPreset[] = [];
  const ids = new Set<string>();
  for (const item of Array.isArray(list) ? list : []) {
    const preset = normalizeStreamingPreset(item);
    if (!preset || ids.has(preset.id)) continue;
    ids.add(preset.id);
    presets.push(preset);
    if (presets.length >= MAX_STREAMING_PRESETS) break;
  }
  const id = text(active);
  return { streamingPresets: presets, activeStreamingPreset: ids.has(id) ? id : "" };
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

/** A named outfit (clothing and accessories only); "default" is worn when a tag names the character without one. */
export interface StreamOutfit {
  name: string;
  tags: string;
}

export const DEFAULT_OUTFIT = "default";

export interface StreamProfile {
  name: string;
  aliases: string[];
  /** Danbooru character tag of a franchise character ("ichika (blue archive)"); "" for original characters. */
  tag: string;
  /** Permanent look (body). Older profiles may still hold their clothing here too. */
  tags: string;
  outfits: StreamOutfit[];
  source: "llm" | "user";
  updatedAt: string;
}

/** How outfit names are compared: "Swim suit", "swim_suit" and "swimsuit" are the same outfit. */
export function outfitKey(name: string): string {
  return trimBlank(name).toLowerCase().replace(new RegExp(`[${BLANK_CHARS}_-]+`, "gu"), "");
}

const OUTFIT_SUFFIX = new RegExp(`^(.+?)\\.([^.${BLANK_CHARS}][^.]*)$`, "u");

/** "Mika.swimsuit" → { name: "Mika", outfit: "swimsuit" }. "Dr. Kal'tsit" has no outfit (blank after the dot). */
export function splitOutfitName(raw: string): { name: string; outfit: string } {
  const value = trimBlank(raw);
  const m = OUTFIT_SUFFIX.exec(value);
  if (!m) return { name: value, outfit: "" };
  const name = trimBlank(m[1]!);
  const outfit = trimBlank(m[2]!);
  return name && outfit ? { name, outfit } : { name: value, outfit: "" };
}

export function findProfileOutfit(profile: Pick<StreamProfile, "outfits">, name: string): StreamOutfit | null {
  const key = outfitKey(name);
  return key ? profile.outfits.find((o) => outfitKey(o.name) === key) ?? null : null;
}

/** A profile the roleplay model wrote: the character itself (`outfit` "") or one of their outfits. */
export interface ModelProfileItem {
  name: string;
  aliases: string[];
  tag: string;
  tags: string;
  outfit: string;
}

/**
 * Merges profiles the model wrote into a list (returns a new list). Profiles you edited ("user") keep their look and
 * their outfits, but the model can still add outfits they don't have. An outfit for an unknown character creates it.
 */
export function mergeModelProfiles(list: readonly StreamProfile[], items: readonly ModelProfileItem[], now = new Date().toISOString()): StreamProfile[] {
  const out = list.map((p) => ({ ...p, outfits: [...p.outfits] }));
  for (const item of items) {
    const name = trimBlank(item.name);
    const tags = trimBlank(item.tags);
    if (!name || !tags) continue;
    let idx = out.findIndex((p) => p.name.toLowerCase() === name.toLowerCase());
    if (!item.outfit) {
      if (idx < 0) {
        out.push({ name, aliases: item.aliases, tag: trimBlank(item.tag), tags, outfits: [], source: "llm", updatedAt: now });
        continue;
      }
      const old = out[idx]!;
      if (old.source === "user") continue;
      out[idx] = { ...old, tags, tag: trimBlank(item.tag) || old.tag, aliases: item.aliases.length ? item.aliases : old.aliases, updatedAt: now };
      continue;
    }
    if (idx < 0) {
      out.push({ name, aliases: [], tag: trimBlank(item.tag), tags: "", outfits: [], source: "llm", updatedAt: now });
      idx = out.length - 1;
    }
    const base = out[idx]!;
    const existing = findProfileOutfit(base, item.outfit);
    if (existing && base.source === "user") continue;
    const outfits = existing
      ? base.outfits.map((o) => (o === existing ? { ...o, tags } : o))
      : [...base.outfits, { name: trimBlank(item.outfit), tags }];
    out[idx] = { ...base, outfits, tag: base.tag || (base.source === "user" ? "" : trimBlank(item.tag)), updatedAt: now };
  }
  return out;
}

export interface StreamProfileScope {
  /** Storage key: `chat-<chatId>` (profiles are per chat). */
  key: string;
  label: string;
  profiles: StreamProfile[];
}

function normalizeOutfits(value: unknown): StreamOutfit[] {
  if (!Array.isArray(value)) return [];
  const out: StreamOutfit[] = [];
  const seen = new Set<string>();
  for (const item of value) {
    const r = rec(item);
    const name = text(r.name).trim();
    const key = outfitKey(name);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push({ name, tags: text(r.tags).trim() });
  }
  return out.slice(0, 40);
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
    outfits: normalizeOutfits(r.outfits),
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
