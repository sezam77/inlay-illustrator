/**
 * Streaming mode markup (pure, no host calls).
 *
 * The roleplay model writes:
 *   <inlay-char name="Asuna">1girl, long orange hair, brown eyes, ...</inlay-char>   hidden character profile (body)
 *   <inlay-char name="Asuna.swimsuit">white bikini, ...</inlay-char>                   one of her outfits ("default" = usual)
 *   {[Ichika, Asuna.swimsuit] 2girls, sensitive, sitting, beach, smile, ...}          illustration tag
 *
 * The extension composes the image prompt (rating tag splits the model's tags; artist + appearances go after it),
 * renders placeholders / images over the tags while the message streams, and finally bakes image blocks into the
 * stored message. Block markers deliberately avoid "inlay-illustrator" so the upstream strip never touches them.
 */
import { BLANK_CHARS, DEFAULT_OUTFIT, findProfileOutfit, splitOutfitName, STREAM_PERSONA_RULES, STREAM_POV_RULES, trimBlank, type StreamImageTarget, type StreamingSettings, type StreamProfile } from "../../shared/contract/fork.js";

const BLANK_RUN = new RegExp(`[${BLANK_CHARS}]+`, "gu");

export const STREAM_MARKER = "<!-- inlay_stream -->";
export const STREAM_BLOCK_ATTR = "data-inlay-stream";
export const STREAM_TAG_ATTR = "data-inlay-stream-tag";

/** `{[names] tags}`; names and tags cannot contain braces. */
const IMAGE_TAG = /\{\[([^\]{}\n]{0,400})\]([^{}]{0,4000}?)\}/g;
const PROFILE = /<inlay-char\b([^>]{0,400})>([\s\S]{0,4000}?)<\/inlay-char\s*>/gi;
const PROFILE_ATTR = /\b(name|aliases|tag)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi;
const BAKED_BLOCK = /<!-- inlay_stream -->[ \t]*\r?\n?<div\b[^>]*\bdata-inlay-stream="[^"]*"[^>]*>[\s\S]*?<\/div>/g;
const BAKED_TAG = /\bdata-inlay-stream-tag="([^"]*)"/;

export interface ImageTagMatch {
  start: number;
  end: number;
  raw: string;
  /** Whitespace-collapsed raw tag: the job key. */
  key: string;
  names: string[];
  tags: string;
}

export interface ProfileMatch {
  start: number;
  end: number;
  name: string;
  aliases: string[];
  /** Danbooru character tag ("ichika (blue archive)"); "" for original characters. */
  tag: string;
  tags: string;
  /** `name="Asuna.swimsuit"`: "swimsuit" (the tags are that outfit); "" for the character's own profile. */
  outfit: string;
}

export function tagKey(raw: string): string {
  return raw.replace(/\s+/gu, " ").trim();
}

function cleanTagText(value: string): string {
  let s = trimBlank(value);
  // The instruction's own notation is <tags>; tolerate a model copying the brackets.
  if (s.startsWith("<") && s.endsWith(">")) s = trimBlank(s.slice(1, -1));
  return s.replace(/\s+/gu, " ");
}

/** Ranges of baked stream blocks: tags inside them (the stored original in an attribute) are not live tags. */
function bakedRanges(text: string): Array<[number, number]> {
  if (!text.includes("inlay_stream")) return [];
  const ranges: Array<[number, number]> = [];
  BAKED_BLOCK.lastIndex = 0;
  for (let m = BAKED_BLOCK.exec(text); m; m = BAKED_BLOCK.exec(text)) ranges.push([m.index, m.index + m[0].length]);
  return ranges;
}

export function findImageTags(text: string): ImageTagMatch[] {
  const out: ImageTagMatch[] = [];
  if (!text.includes("{[")) return out;
  const baked = bakedRanges(text);
  IMAGE_TAG.lastIndex = 0;
  for (let m = IMAGE_TAG.exec(text); m; m = IMAGE_TAG.exec(text)) {
    const at = m.index;
    if (baked.some(([s, e]) => at >= s && at < e)) continue;
    const names = m[1]!.split(",").map(trimBlank).filter(Boolean);
    out.push({ start: m.index, end: m.index + m[0].length, raw: m[0], key: tagKey(m[0]), names, tags: cleanTagText(m[2]!) });
  }
  return out;
}

export function findProfiles(text: string): ProfileMatch[] {
  const out: ProfileMatch[] = [];
  if (!/<inlay-char/i.test(text)) return out;
  PROFILE.lastIndex = 0;
  for (let m = PROFILE.exec(text); m; m = PROFILE.exec(text)) {
    let name = "";
    let tag = "";
    let aliases: string[] = [];
    PROFILE_ATTR.lastIndex = 0;
    for (let a = PROFILE_ATTR.exec(m[1]!); a; a = PROFILE_ATTR.exec(m[1]!)) {
      const value = trimBlank(a[2] ?? a[3] ?? "");
      const attr = a[1]!.toLowerCase();
      if (attr === "name") name = value;
      else if (attr === "tag") tag = value.toLowerCase();
      else aliases = value.split(",").map(trimBlank).filter(Boolean);
    }
    const tags = cleanTagText(m[2]!);
    const split = splitOutfitName(name);
    name = split.name;
    // name="Ichika (Blue Archive)": the name is "Ichika", the parenthesised form is the character tag.
    const paren = /^(.+?)\s*\(([^()]+)\)$/u.exec(name);
    if (paren) {
      if (!tag) tag = name.toLowerCase();
      name = trimBlank(paren[1]!);
    }
    if (name && tags) out.push({ start: m.index, end: m.index + m[0].length, name, aliases, tag: trimBlank(tag).replace(BLANK_RUN, " "), tags, outfit: split.outfit });
  }
  return out;
}

/** Removes complete profile blocks (and the line break after each). */
export function stripProfiles(text: string): string {
  if (!/<inlay-char/i.test(text)) return text;
  PROFILE.lastIndex = 0;
  return text.replace(PROFILE, "").replace(/^[ \t]*\r?\n/u, "");
}

/** Hides what a stream has started but not finished: an open profile block or an open `{[` tag at the end. */
export function hideIncomplete(text: string): string {
  let out = text;
  const openProfile = out.search(/<inlay-char\b(?![\s\S]*<\/inlay-char\s*>)[\s\S]*$/i);
  if (openProfile >= 0) out = out.slice(0, openProfile);
  out = out.replace(/<(?:i|in|inl|inla|inlay|inlay-|inlay-c|inlay-ch|inlay-cha|inlay-char)$/i, "");
  const open = out.lastIndexOf("{[");
  if (open >= 0 && !out.slice(open).includes("}")) out = out.slice(0, open);
  if (out.endsWith("{")) out = out.slice(0, -1);
  return out;
}

/* ------------------------------------------------------------------------------------------------
 * Prompt composition
 * ---------------------------------------------------------------------------------------------- */

export function splitCsv(value: string): string[] {
  return value.split(",").map(trimBlank).filter(Boolean);
}

/** Lowercase, invisible fillers as single spaces: how names and tags are compared. */
export function matchKey(value: string): string {
  return trimBlank(value).replace(BLANK_RUN, " ").toLowerCase();
}

/** Drops exact repeats (compared by matchKey); weighted groups like "(a, b:0.8)" are never touched. */
function dedupeTags(tags: readonly string[]): string[] {
  const seen = new Set<string>();
  let depth = 0;
  const out: string[] = [];
  for (const tag of tags) {
    const inGroup = depth > 0 || /[()[\]{}]/u.test(tag);
    for (const ch of tag) depth += ch === "(" || ch === "[" ? 1 : ch === ")" || ch === "]" ? -1 : 0;
    if (depth < 0) depth = 0;
    if (!inGroup) {
      const key = matchKey(tag);
      if (seen.has(key)) continue;
      seen.add(key);
    }
    out.push(tag);
  }
  return out;
}

function joinCsv(parts: readonly string[]): string {
  return parts.join(", ");
}

/** Profile for a name: exact name / alias (case-insensitive), then first-word match. */
export function findProfile(name: string, profiles: readonly StreamProfile[]): StreamProfile | null {
  const n = matchKey(name);
  if (!n) return null;
  const exact = profiles.find((p) => matchKey(p.name) === n || p.aliases.some((a) => matchKey(a) === n));
  if (exact) return exact;
  const first = n.split(" ")[0]!;
  return profiles.find((p) => matchKey(p.name).split(" ")[0] === first || p.aliases.some((a) => matchKey(a) === first)) ?? null;
}

export interface ResolvedCharacter {
  profile: StreamProfile | null;
  /** Outfit asked for by the tag ("Mika.swimsuit" → "swimsuit"); "" = the default outfit. */
  outfit: string;
  /** Tags of the outfit worn (the asked one, else "default"); "" when there is none. */
  outfitTags: string;
  /** The tag asked for an outfit the profile doesn't have. */
  unknownOutfit: boolean;
}

/** A name from `[ ]` → profile and outfit. A full-name match wins, so names with a dot ("St.Louis") still work. */
export function resolveCharacter(raw: string, profiles: readonly StreamProfile[]): ResolvedCharacter {
  const split = splitOutfitName(raw);
  const byBase = split.outfit ? findProfile(split.name, profiles) : null;
  const byFull = !byBase || matchKey(byBase.name) !== matchKey(split.name) ? exactProfile(raw, profiles) : null;
  const profile = byFull ?? byBase ?? findProfile(raw, profiles);
  const outfit = profile && !byFull ? split.outfit : "";
  if (!profile) return { profile: null, outfit, outfitTags: "", unknownOutfit: false };
  const worn = outfit ? findProfileOutfit(profile, outfit) : findProfileOutfit(profile, DEFAULT_OUTFIT);
  return { profile, outfit, outfitTags: worn?.tags ?? "", unknownOutfit: !!outfit && !worn };
}

function exactProfile(name: string, profiles: readonly StreamProfile[]): StreamProfile | null {
  const n = matchKey(name);
  return n ? profiles.find((p) => matchKey(p.name) === n || p.aliases.some((a) => matchKey(a) === n)) ?? null : null;
}

/** Whether a name means the user (persona): same name, or same first word. */
export function isUserName(name: string, userName: string): boolean {
  const n = matchKey(name);
  const u = matchKey(userName);
  if (!n || !u) return false;
  return n === u || n.split(" ")[0] === u.split(" ")[0] || n === "{{user}}" || n === "user";
}

const COUNT_TAG = /^(?:\d+\+?(?:girls?|boys?|others?)|solo|solo focus|multiple (?:girls|boys|others)|no humans)$/u;

/** How many tags at the start are count tags (1girl, 2boys, solo, ...). */
function countPrefix(tags: readonly string[]): number {
  let n = 0;
  while (n < tags.length && COUNT_TAG.test(matchKey(tags[n]!))) n += 1;
  return n;
}

function withoutCountTags(tags: string): string {
  return joinCsv(splitCsv(tags).filter((t) => !COUNT_TAG.test(matchKey(t))));
}

/** girl / boy / other from a profile's count tag (NovelAI character prompts start with one); "" when there is none. */
export function genderWord(tags: string): string {
  for (const t of splitCsv(tags)) {
    const k = matchKey(t);
    if (!COUNT_TAG.test(k)) continue;
    if (/girl/u.test(k)) return "girl";
    if (/boy/u.test(k)) return "boy";
    if (/other/u.test(k)) return "other";
  }
  return "";
}

/** Count tags for a set of characters: ["girl", "girl", "boy"] → "2girls, 1boy". */
function countTagsFor(genders: readonly string[]): string[] {
  const out: string[] = [];
  for (const [word, plural] of [["girl", "girls"], ["boy", "boys"], ["other", "others"]] as const) {
    const n = genders.filter((g) => g === word).length;
    if (n) out.push(n === 1 ? `1${word}` : `${Math.min(n, 6)}${n > 6 ? "+" : ""}${plural}`);
  }
  return out;
}

export interface StreamCharacterPrompt {
  prompt: string;
  negativePrompt: string;
}

export interface ComposedStreamPrompt {
  prompt: string;
  negativePrompt: string;
  missingProfiles: string[];
  parts: Record<ComposePart, string>;
  /** NovelAI per-character prompts (empty for a flat prompt). */
  characters: StreamCharacterPrompt[];
}

export interface ComposeStreamOptions {
  /** The persona's name: left out of the picture (POV) unless `settings.personaProfiles` is on. */
  userName?: string;
  /** The image connection (default: a flat prompt as for ComfyUI). */
  target?: StreamImageTarget;
}

export const COMPOSE_PARTS = ["quality", "before", "rating", "artist", "characters", "character_tags", "appearance", "after", "description"] as const;
export type ComposePart = (typeof COMPOSE_PARTS)[number];
const COMPOSE_PART = /\{(quality|before|rating|artist|characters|character_tags|appearance|after|description)\}/gu;

/** The model's natural-language part starts after the first ". " that is followed by a capital letter or a quote. */
const DESCRIPTION_START = new RegExp(`\\.[${BLANK_CHARS}]+(?=[\\p{Lu}"'“‘«])`, "u");

/** Splits "tags. Sentences." into the tag block and the description. */
export function splitDescription(text: string): { tags: string; description: string } {
  const m = DESCRIPTION_START.exec(text);
  if (!m) return { tags: text, description: "" };
  return { tags: text.slice(0, m.index), description: trimBlank(text.slice(m.index + m[0].length)) };
}

/** "amiya (arknights)" → "amiya \(arknights\)": ComfyUI reads bare parentheses as weights. Weighted groups are left alone. */
export function escapeTagParens(tag: string): string {
  if (!/^[^()\\]+?[\s\u2800]\([^()]+\)$/u.test(tag)) return tag;
  return tag.replace(/(?<!\\)\(/gu, "\\(").replace(/(?<!\\)\)/gu, "\\)");
}

export function composeStreamPrompt(
  tag: Pick<ImageTagMatch, "names" | "tags">,
  settings: StreamingSettings,
  profiles: readonly StreamProfile[],
  options: ComposeStreamOptions = {},
): ComposedStreamPrompt {
  const novelai = options.target?.novelai === true;
  // NovelAI V4+: appearances go into per-character prompts (NovelAI takes at most 6).
  const captions = novelai && options.target?.characterCaptions === true && settings.novelaiCharacterPrompts;
  const split = splitDescription(tag.tags);
  const tags = splitCsv(split.tags);
  const ratings = new Set(splitCsv(settings.ratingTags).map(matchKey));
  const ratingIndex = tags.findIndex((t) => ratings.has(matchKey(t)));
  // No rating tag: the leading count tags still go first, so the characters never jump ahead of them.
  const leadingCounts = ratingIndex >= 0 ? ratingIndex : countPrefix(tags);
  const before = tags.slice(0, leadingCounts);
  const rating = ratingIndex >= 0 ? tags[ratingIndex]! : "";
  const after = tags.slice(ratingIndex >= 0 ? ratingIndex + 1 : leadingCounts);
  // The scene's count tags (2girls, ...) describe the picture; a profile's own "1girl" would contradict them.
  const sceneCounts = tags.some((t) => COUNT_TAG.test(matchKey(t)));
  const missing: string[] = [];
  const characterParts: string[] = [];
  const characterTags: string[] = [];
  const appearances: string[] = [];
  const characters: StreamCharacterPrompt[] = [];
  const genders: string[] = [];
  const outfitSlot = settings.characterTemplate.includes("{outfit}");
  const naiOutfitSlot = settings.novelaiCharacterTemplate.includes("{outfit}");
  for (const name of tag.names) {
    // POV: the user is the camera; their appearance never goes into the picture (unless persona profiles are on).
    if (!settings.personaProfiles && options.userName && (isUserName(name, options.userName) || isUserName(splitOutfitName(name).name, options.userName))) continue;
    const { profile, outfitTags, unknownOutfit } = resolveCharacter(name, profiles);
    if (!profile || (!profile.tags && !profile.tag && !outfitTags)) {
      missing.push(name);
      continue;
    }
    // An outfit the profile doesn't have yet: body only (no wrong clothes), and it's reported.
    if (unknownOutfit) missing.push(name);
    if (captions) {
      if (characters.length >= 6) continue;
      // The count tag becomes the leading girl / boy / other; the base prompt carries the picture's counts.
      const gender = genderWord(profile.tags);
      const naiBody = withoutCountTags(profile.tags);
      genders.push(gender);
      const filled = settings.novelaiCharacterTemplate
        .replace(/\{gender\}/gu, gender)
        .replace(/\{name\}/gu, profile.name)
        .replace(/\{tag\}/gu, profile.tag)
        .replace(/\{tags\}/gu, naiOutfitSlot ? naiBody : joinCsv([naiBody, outfitTags].filter(Boolean)))
        .replace(/\{outfit\}/gu, outfitTags);
      characters.push({ prompt: dedupeTags(filled.split(",").map(trimBlank).filter(Boolean)).join(", "), negativePrompt: "" });
      continue;
    }
    const body = sceneCounts ? withoutCountTags(profile.tags) : profile.tags;
    const look = joinCsv([body, outfitTags].filter(Boolean));
    if (profile.tag) characterTags.push(profile.tag);
    if (look) appearances.push(look);
    characterParts.push(
      settings.characterTemplate
        .replace(/\{name\}/gu, profile.name)
        .replace(/\{tag\}/gu, profile.tag)
        .replace(/\{tags\}/gu, outfitSlot ? body : look)
        .replace(/\{outfit\}/gu, outfitTags),
    );
  }
  const parts: Record<ComposePart, string> = {
    quality: settings.qualityTags.trim(),
    // Character prompts carry no count tag; without counts in the scene, the base prompt gets them from the profiles.
    before: joinCsv(captions && !sceneCounts ? [...before, ...countTagsFor(genders)] : before),
    rating,
    artist: settings.artistTags.trim(),
    characters: joinCsv(characterParts),
    character_tags: joinCsv(characterTags),
    appearance: joinCsv(appearances),
    after: joinCsv(after),
    description: split.description,
  };
  // The description is prose: kept out of the comma clean-up (a sentinel holds its place), inserted at the end.
  const DESC = "\u0000description\u0000";
  const filled = settings.composeTemplate.replace(COMPOSE_PART, (_m, key: ComposePart) => (key === "description" ? DESC : parts[key]));
  // Drop empty parts: split on commas (weights like "(a, b:0.8)" rejoin unchanged), keep everything non-empty.
  let pieces = dedupeTags(filled.split(",").map(trimBlank).filter(Boolean));
  // NovelAI reads parentheses literally ({} / [] / "1.2::" are its weights): escaping would send the backslashes.
  if (settings.escapeParentheses && !novelai) pieces = pieces.map(escapeTagParens);
  let prompt = pieces.join(", ");
  if (prompt.includes(DESC)) {
    prompt = parts.description
      ? prompt.split(DESC).join(parts.description)
      : prompt.split(DESC).join("").replace(/[\s.,]+$/u, "").replace(/\.\s*,/gu, ",");
  } else if (parts.description) {
    // A template without {description}: the sentences still reach the image model, after the tags.
    prompt = `${prompt.replace(/[\s.,]+$/u, "")}. ${parts.description}`;
  }
  return { prompt: prompt.trim(), negativePrompt: settings.negativePrompt.trim(), missingProfiles: missing, parts, characters };
}

/* ------------------------------------------------------------------------------------------------
 * HTML
 * ---------------------------------------------------------------------------------------------- */

export function escapeHtml(value: string): string {
  return value.replace(/&/gu, "&amp;").replace(/"/gu, "&quot;").replace(/</gu, "&lt;").replace(/>/gu, "&gt;").replace(/\r\n?|\n/gu, "&#10;");
}

/** Attribute text that can't be mistaken for a live `{[...]}` tag (or a host macro) by anything scanning the message. */
function escapeTagAttribute(value: string): string {
  return escapeHtml(value).replace(/\{/gu, "&#123;").replace(/\}/gu, "&#125;").replace(/\[/gu, "&#91;").replace(/\]/gu, "&#93;");
}

export function unescapeHtml(value: string): string {
  return value
    .replace(/&#10;/gu, "\n")
    .replace(/&#123;/gu, "{")
    .replace(/&#125;/gu, "}")
    .replace(/&#91;/gu, "[")
    .replace(/&#93;/gu, "]")
    .replace(/&lt;/gu, "<")
    .replace(/&gt;/gu, ">")
    .replace(/&quot;/gu, '"')
    .replace(/&#39;/gu, "'")
    .replace(/&amp;/gu, "&");
}

export interface StreamImageBlock {
  tag: string;
  imageId: string;
  url: string;
  width: number;
  height: number;
  prompt: string;
}

/**
 * Wrapper / frame / img styles shared by a finished image and its in-progress placeholder. Both use the same element
 * structure (div > span frame > img) so host CSS that resizes chat images (Lumiverse "Inline image size", which targets
 * `span:has(> img)` and `img` inside messages) sizes the placeholder exactly like the image that replaces it.
 */
function streamImageLayout(width: number, height: number): { w: number; h: number; wrapper: string; frame: string; img: string } {
  const w = Math.max(1, Math.round(width) || 832);
  const h = Math.max(1, Math.round(height) || 1216);
  const ratio = `${w}/${h}`;
  return {
    w,
    h,
    wrapper: "display:flex;flex-direction:column;align-items:center;margin:10px 0;width:100%;",
    frame: `position:relative;display:block;width:min(var(--ii-am-chat-image-width,70%),calc(min(994px,85vh)*${ratio}));max-width:100%;aspect-ratio:${ratio};overflow:hidden;border-radius:8px;`,
    img: `display:block;width:100%;height:auto;max-width:100%;max-height:none;aspect-ratio:${ratio};object-fit:contain;border-radius:8px;`,
  };
}

/**
 * 1x1 fully transparent PNG (RGBA 0,0,0,0): the placeholder's stand-in image (`aspect-ratio` gives it the real image's
 * shape). It must stay invisible: host CSS draws it with `object-fit: contain`, i.e. as a square inside the frame.
 */
const PLACEHOLDER_PIXEL = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgYGBgAAAABQABpfZFQAAAAABJRU5ErkJggg==";

/** Baked block: marker line + one div with one span + img (no nested div, so the block regex ends at its `</div>`). */
export function renderStreamImage(block: StreamImageBlock): string {
  const l = streamImageLayout(block.width, block.height);
  return (
    `${STREAM_MARKER}\n<div class="inlay-stream-image" ${STREAM_BLOCK_ATTR}="true" data-no-island ${STREAM_TAG_ATTR}="${escapeTagAttribute(block.tag)}" data-inlay-stream-image-id="${escapeHtml(block.imageId)}"` +
    ` style="${l.wrapper}">` +
    `<span class="inlay-stream-frame" style="${l.frame}">` +
    `<img class="inlay-stream-img" src="${escapeHtml(block.url)}" width="${l.w}" height="${l.h}" alt="Illustration" title="${escapeHtml(block.prompt)}" loading="lazy" decoding="async"` +
    ` style="${l.img}"/></span></div>`
  );
}

export type PlaceholderState = "queued" | "rendering" | "review" | "failed" | "cancelled" | "missing";

const PLACEHOLDER_TEXT: Record<PlaceholderState, string> = {
  queued: "Illustration queued",
  rendering: "Rendering illustration…",
  review: "Waiting for your prompt review",
  failed: "Illustration failed",
  cancelled: "Illustration cancelled",
  missing: "Illustration not rendered",
};

/**
 * Display-only placeholder over a tag (never stored). While a picture is on its way (queued / rendering / review) it is
 * built like `renderStreamImage` (same frame, a transparent stand-in img, the outline drawn over it), so it gets the
 * finished image's exact size, including under host image-size settings. Failed / missing ones never turn into an image
 * and stay a compact box without an img (the chat-side menu reads the img of finished items).
 */
export function renderPlaceholder(state: PlaceholderState, names: readonly string[], detail = "", width = 832, height = 1216): string {
  const who = names.length ? ` · ${names.join(", ")}` : "";
  const tone = state === "failed" ? "var(--lumiverse-danger,#ef7f86)" : "var(--lumiverse-text-muted,#bca98c)";
  const label = escapeHtml(PLACEHOLDER_TEXT[state] + who);
  const box = `align-items:center;justify-content:center;text-align:center;padding:12px;box-sizing:border-box;border:1px dashed ${tone};border-radius:8px;color:${tone};font-size:.85em;background:color-mix(in srgb,${tone} 7%,transparent);`;
  const active = state === "queued" || state === "rendering" || state === "review";
  if (active) {
    const l = streamImageLayout(width, height);
    return (
      `<div class="inlay-stream-placeholder" data-no-island data-inlay-stream-state="${state}" style="${l.wrapper}">` +
      `<span class="inlay-stream-frame" style="${l.frame}">` +
      // pointer-events:none: the host opens its image viewer on clicks on message images.
      `<img src="${PLACEHOLDER_PIXEL}" width="${l.w}" height="${l.h}" alt="" aria-hidden="true" style="${l.img}pointer-events:none;"/>` +
      `<span role="status" style="position:absolute;inset:0;display:flex;${box}">${label}</span></span></div>`
    );
  }
  const ratio = `${Math.max(1, width)}/${Math.max(1, height)}`;
  const info = detail ? `<br><small style="opacity:.75;">${escapeHtml(detail.slice(0, 200))}</small>` : "";
  return (
    `<div class="inlay-stream-placeholder" data-no-island data-inlay-stream-state="${state}" style="display:flex;justify-content:center;margin:10px 0;width:100%;">` +
    `<span style="display:flex;width:min(var(--ii-am-chat-image-width,70%),calc(min(420px,45vh)*${ratio}));max-width:100%;min-height:56px;${box}">` +
    `${label}${info}</span></div>`
  );
}

/** Replaces baked blocks with their original tag (`keepTags`) or nothing: what the LLM sees of older replies. */
export function restoreStreamBlocks(text: string, keepTags: boolean): string {
  if (!text.includes("inlay_stream")) return text;
  BAKED_BLOCK.lastIndex = 0;
  return text.replace(BAKED_BLOCK, (block) => {
    if (!keepTags) return "";
    const m = BAKED_TAG.exec(block);
    return m ? unescapeHtml(m[1]!) : "";
  });
}

/** Removes raw tags (all, or only the given keys). */
export function removeImageTags(text: string, keys?: ReadonlySet<string>): string {
  // Through mapImageTags, so tags stored inside baked blocks are left alone.
  return mapImageTags(text, (tag) => (keys && !keys.has(tag.key) ? tag.raw : ""));
}

/** Replaces each raw tag through `replace` (return the raw tag to keep it). */
export function mapImageTags(text: string, replace: (tag: ImageTagMatch) => string): string {
  const tags = findImageTags(text);
  if (!tags.length) return text;
  let out = "";
  let at = 0;
  for (const tag of tags) {
    out += text.slice(at, tag.start) + replace(tag);
    at = tag.end;
  }
  return out + text.slice(at);
}

/** Baked blocks in a message, in order (tag + image id). */
export function bakedStreamBlocks(text: string): Array<{ start: number; end: number; tag: string; imageId: string }> {
  const out: Array<{ start: number; end: number; tag: string; imageId: string }> = [];
  if (!text.includes("inlay_stream")) return out;
  BAKED_BLOCK.lastIndex = 0;
  for (let m = BAKED_BLOCK.exec(text); m; m = BAKED_BLOCK.exec(text)) {
    const tag = BAKED_TAG.exec(m[0]);
    const id = /\bdata-inlay-stream-image-id="([^"]*)"/.exec(m[0]);
    out.push({ start: m.index, end: m.index + m[0].length, tag: tag ? unescapeHtml(tag[1]!) : "", imageId: id ? unescapeHtml(id[1]!) : "" });
  }
  return out;
}

/** Instruction text for the roleplay model. */
export function renderInstruction(settings: StreamingSettings, profiles: readonly StreamProfile[], userName = ""): string {
  // POV mode: the persona is never profiled, so it is not listed (an old persona profile would only confuse the model).
  const shown = userName && !settings.personaProfiles ? profiles.filter((p) => !isUserName(p.name, userName)) : profiles;
  const withOutfits = shown.some((p) => p.outfits.length);
  const known = shown.length
    ? shown
        .map((p) => {
          const look = settings.knownWithTags && (p.tags || p.tag) ? ` (${[p.tag, p.tags].filter(Boolean).join(", ")})` : "";
          const outfits = p.outfits.length
            ? ` [outfits: ${p.outfits.map((o) => (settings.knownWithTags && o.tags ? `${o.name}: ${o.tags}` : o.name)).join(settings.knownWithTags ? "; " : ", ")}]`
            : "";
          return `${p.name}${look}${outfits}`;
        })
        .join(settings.knownWithTags || withOutfits ? "; " : ", ")
    : "none yet";
  const ratings = splitCsv(settings.ratingTags).join(", ") || "sfw, nsfw";
  const personaRules = settings.personaProfiles ? STREAM_PERSONA_RULES : STREAM_POV_RULES;
  // A custom instruction without the placeholder still gets the persona rules when they are on.
  const template = settings.instruction.includes("{{persona_rules}}") || !settings.personaProfiles ? settings.instruction : `${settings.instruction.trimEnd()}\n\n${personaRules}`;
  return template
    .replace(/\{\{persona_rules\}\}/gu, personaRules)
    .replace(/\{\{known_characters\}\}/gu, known)
    .replace(/\{\{rating_tags\}\}/gu, ratings)
    .replace(/\{\{max_images\}\}/gu, String(settings.maxImagesPerReply))
    .replace(/\{\{user\}\}/giu, userName || "the user");
}
