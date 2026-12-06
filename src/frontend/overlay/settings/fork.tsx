/**
 * Fork settings pages: streaming mode (settings, instruction, composition preview, character profiles), prompt rules +
 * review gate, and the prompt inspector. Contract: src/shared/contract/fork.ts.
 */
import { useEffect, useMemo, useState } from "preact/hooks";
import {
  applyStreamingPreset,
  blankToSpace,
  MAX_STREAMING_PRESETS,
  newStreamingPresetId,
  streamingPresetMatches,
  streamingPresetValues,
  DEFAULT_NOVELAI_CHARACTER_TEMPLATE,
  DEFAULT_OUTFIT,
  DEFAULT_STREAM_INSTRUCTION,
  novelaiDimension,
  streamImageTarget,
  STREAM_PLACEHOLDER,
  normalizeForkSettings,
  normalizePromptRule,
  type ForkSettings,
  type InspectorEntry,
  type PromptRule,
  type PromptRuleMode,
  type StreamInjection,
  type StreamOutfit,
  type StreamingPreset,
  type StreamProfile,
  type StreamProfileScope,
  type StreamingSettings,
} from "../../../shared/contract/fork.js";
import { composeStreamPrompt, findImageTags, splitCsv } from "../../../backend/fork/stream-markup.js";
import { lumiverseFontScale, readZoomPreference, setZoomPreference, ZOOM_PRESETS, type ZoomPreference } from "../../fork/display.js";
import { useApp, useAppState, useRpcQuery } from "../../state/app-state.js";
import { toRpcError } from "../../rpc/client.js";
import { Button, CheckIcon, IconButton, Select, Switch, TextArea, TextField, TrashIcon, cn, type SelectOption } from "../ui/index.js";
import { CopyIcon, SpinnerIcon } from "./icons.js";
import { Badge, ErrorBanner, Field, LoadingBox, NumberField, Row, SaveActions, SectionCard, SettingsFrame, SwitchRow } from "./parts.js";

/* ------------------------------------------------------------------------------------------------
 * Shared: fork settings draft
 * ---------------------------------------------------------------------------------------------- */

function useForkSettings() {
  const app = useApp();
  const [saved, setSaved] = useState<ForkSettings | null>(null);
  const [draft, setDraft] = useState<ForkSettings | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    app.call("fork.settings.get", {})
      .then(({ settings }) => {
        if (!alive) return;
        setSaved(settings);
        setDraft(settings);
      })
      .catch((caught) => alive && setError(toRpcError(caught).message));
    return () => {
      alive = false;
    };
  }, [app]);
  const dirty = !!draft && !!saved && JSON.stringify(draft) !== JSON.stringify(saved);
  const save = async () => {
    if (!draft) return;
    setSaving(true);
    setError(null);
    try {
      const { settings } = await app.call("fork.settings.set", { settings: normalizeForkSettings(draft) });
      setSaved(settings);
      setDraft(settings);
    } catch (caught) {
      setError(toRpcError(caught).message);
    } finally {
      setSaving(false);
    }
  };
  return { draft, setDraft, dirty, saving, error, save };
}

function useCopy(): [string | null, (text: string, key: string) => void] {
  const [copied, setCopied] = useState<string | null>(null);
  const copy = (text: string, key: string) => {
    void navigator.clipboard
      ?.writeText(text)
      .then(() => {
        setCopied(key);
        setTimeout(() => setCopied((c) => (c === key ? null : c)), 1400);
      })
      .catch(() => undefined);
  };
  return [copied, copy];
}

function CopyButton({ text, id, copied, onCopy, label = "Copy" }: { text: string; id: string; copied: string | null; onCopy: (text: string, key: string) => void; label?: string }) {
  return (
    <IconButton label={label} title={copied === id ? "Copied" : label} className="size-7" onClick={() => onCopy(text, id)}>
      {copied === id ? <CheckIcon className="size-3.5" /> : <CopyIcon className="size-3.5" />}
    </IconButton>
  );
}

function Pre({ children, className }: { children: string; className?: string }) {
  return <pre class={cn("max-h-96 overflow-auto rounded-md bg-surface-prompt-field p-2.5 font-mono text-2xs leading-relaxed whitespace-pre-wrap break-words text-foreground", className)}>{children}</pre>;
}

/* ------------------------------------------------------------------------------------------------
 * Streaming mode
 * ---------------------------------------------------------------------------------------------- */

const INJECTION_OPTIONS: SelectOption<StreamInjection>[] = [
  { value: "depth", label: "System message at depth" },
  { value: "system-start", label: "Append to the main system prompt" },
  { value: "placeholder-only", label: "Only where I put the placeholder" },
];

const SAMPLE_TAG = "{[Ichika, Asuna] 2girls, {rating}, pov, upper body, indoors, cafe, window, potted plant, wooden table, coffee cup, afternoon, sunlight, smile, looking at viewer, sitting}";

export function ForkStreamingPage() {
  const app = useApp();
  const form = useForkSettings();
  const connections = useRpcQuery("connections.listImage", {});
  const [preview, setPreview] = useState<{ text: string; scopeKey: string } | null>(null);
  const [previewBusy, setPreviewBusy] = useState(false);
  const [sample, setSample] = useState<string | null>(null);
  const [copied, copy] = useCopy();
  const scope = useProfiles();

  const draft = form.draft;
  const s = draft?.streaming;
  const set = (patch: Partial<StreamingSettings>) => form.setDraft((d) => (d ? { ...d, streaming: { ...d.streaming, ...patch } } : d));

  // The streaming connection as the backend resolves it: its own, else the image settings' one, else Lumiverse's default.
  const imageConnectionId = useAppState((st) => st.config?.image.connectionId ?? "");
  const imageModel = useAppState((st) => st.config?.image.model ?? "");
  const connectionList = connections.data?.connections ?? [];
  const wantedConnection = s?.connectionId || imageConnectionId;
  const connection = wantedConnection ? connectionList.find((c) => c.id === wantedConnection) : (connectionList.find((c) => c.isDefault) ?? connectionList[0]);
  const target = streamImageTarget(connection?.generationProvider, imageModel || connection?.model);

  // The sample uses your first rating tag (a rating not in the list would not split the tag).
  const sampleText = sample ?? SAMPLE_TAG.replace("{rating}", splitCsv(s?.ratingTags ?? "")[0] ?? "safe");
  const composed = useMemo(() => {
    if (!s) return null;
    const tag = findImageTags(sampleText)[0];
    if (!tag) return null;
    const out = composeStreamPrompt(tag, s, scope.profiles, { target });
    if (!draft?.blankToSpace) return out;
    return { ...out, prompt: blankToSpace(out.prompt), negativePrompt: blankToSpace(out.negativePrompt), characters: out.characters.map((c) => ({ ...c, prompt: blankToSpace(c.prompt) })) };
  }, [s, sampleText, scope.profiles, draft?.blankToSpace, target.novelai, target.characterCaptions]);

  const loadPreview = async () => {
    setPreviewBusy(true);
    try {
      setPreview(await app.call("fork.stream.preview", {}));
    } catch (caught) {
      app.notifyError(caught);
    } finally {
      setPreviewBusy(false);
    }
  };

  const actions = <SaveActions dirty={form.dirty} saving={form.saving} error={form.error} onSave={() => void form.save()} />;
  if (!draft || !s) {
    return (
      <SettingsFrame section="fork-streaming" title="Streaming mode" actions={actions} banner={<ErrorBanner message={form.error} />}>
        <LoadingBox />
      </SettingsFrame>
    );
  }
  const connectionOptions: SelectOption[] = [
    { value: "", label: "Image model settings connection" },
    ...(connections.data?.connections ?? []).map((c) => ({ value: c.id, label: `${c.name} (${c.provider})` })),
  ];

  return (
    <SettingsFrame section="fork-streaming" title="Streaming mode" actions={actions} banner={<ErrorBanner message={form.error} />} className="gap-6">
      <p class="text-xs leading-relaxed text-muted-foreground">
        Your roleplay model writes the image tags itself while it replies. At the start of a reply it writes a hidden profile for every new
        character (<code>&lt;inlay-char name="…"&gt;look&lt;/inlay-char&gt;</code>) and their outfits (<code>name="Mika.swimsuit"</code>). Where a picture fits it writes <code>{"{[Names] tags}"}</code>, with <code>Mika.swimsuit</code> for a character in a non-default outfit. Each
        finished tag goes to the image model at once, and the picture replaces the tag. Stopping the generation, swiping or regenerating cancels the images that aren't done.
      </p>

      <StreamingPresetsSection draft={draft} setDraft={form.setDraft} />

      <SectionCard title="Mode">
        <SwitchRow title="Streaming mode" description="Inject the instruction and render images from the tags the model writes." checked={s.enabled} onCheckedChange={(enabled) => set({ enabled })} />
        <SwitchRow title="Skip the analyzer illustration" description="While streaming mode is on, the normal post-reply analyzer run is skipped. The footer buttons still work." checked={s.disableAnalyzerAuto} onCheckedChange={(disableAnalyzerAuto) => set({ disableAnalyzerAuto })} />
        <Row title="Where the instruction goes" description={<>A <code>{STREAM_PLACEHOLDER}</code> placeholder anywhere in your preset, lorebook or author's note is always replaced with the instruction. Without one, this setting decides.</>}>
          <div class="w-64"><Select value={s.injection} options={INJECTION_OPTIONS} onValueChange={(injection) => set({ injection })} aria-label="Instruction position" /></div>
        </Row>
        {s.injection === "depth" ? (
          <Row title="Depth" description="Messages from the end of the chat. 0 = after the last message, 1 = before your latest message.">
            <div class="w-24"><NumberField value={s.depth} min={0} max={50} step={1} onValueChange={(depth) => set({ depth })} aria-label="Depth" /></div>
          </Row>
        ) : null}
      </SectionCard>

      <SectionCard title="Instruction for the roleplay model" end={<Button variant="ghost" size="sm" onClick={() => set({ instruction: DEFAULT_STREAM_INSTRUCTION })}>Reset to default</Button>}>
        <div class="grid gap-2 py-3">
          <p class="text-2xs text-muted-foreground">Placeholders: <code>{"{{known_characters}}"}</code> (stored profiles), <code>{"{{rating_tags}}"}</code>, <code>{"{{max_images}}"}</code>, <code>{"{{persona_rules}}"}</code> (point-of-view rules or persona rules, see the persona switch below), <code>{"{{user}}"}</code> (persona name).</p>
          <TextArea rows={16} className="min-h-80 font-mono" value={s.instruction} onInput={(e) => set({ instruction: (e.currentTarget as HTMLTextAreaElement).value })} aria-label="Instruction" />
        </div>
        <SwitchRow
          title="Persona profiles"
          description="The model also writes a profile and outfits for your persona (from the persona description it already has) and can draw your persona in the illustrations. Off: your persona is the camera and never drawn. A custom instruction without {{persona_rules}} gets the persona rules added at the end; remove its own point-of-view paragraph."
          checked={s.personaProfiles}
          onCheckedChange={(personaProfiles) => set({ personaProfiles })}
        />
        <SwitchRow title="List appearance tags of known characters" description="Show the model each stored profile's tags, not just the names. Costs more tokens." checked={s.knownWithTags} onCheckedChange={(knownWithTags) => set({ knownWithTags })} />
        <Row title="Preview for the current chat" description="The exact text the model gets now (saved settings + stored profiles).">
          <Button variant="subtle" disabled={previewBusy} onClick={() => void loadPreview()}>{previewBusy ? <SpinnerIcon /> : null}Show</Button>
        </Row>
        {preview ? (
          <div class="grid gap-1.5 pb-3">
            <div class="flex items-center justify-between text-2xs text-muted-foreground"><span>Profile scope: {preview.scopeKey}</span><CopyButton text={preview.text} id="preview" copied={copied} onCopy={copy} /></div>
            <Pre>{preview.text}</Pre>
          </div>
        ) : null}
      </SectionCard>

      <SectionCard title="Prompt composition">
        <div class="grid gap-3 py-3">
          <p class="text-2xs leading-relaxed text-muted-foreground">
            The model writes <code>{"{[Names] count tags, rating, scene}"}</code>. The first rating tag splits its tags into <code>{"{before}"}</code> and <code>{"{after}"}</code>.
            Then the template places your artist tags and each named character's stored appearance (<code>{"{characters}"}</code>).
          </p>
          <Field label="Rating tags (comma-separated)"><TextField value={s.ratingTags} onInput={(e) => set({ ratingTags: (e.currentTarget as HTMLInputElement).value })} aria-label="Rating tags" /></Field>
          <Field label="Prompt template" hint="{quality} · {rating} · {before} = count tags before the rating · {character_tags} = e.g. amiya (arknights) · {artist} · {appearance} · {characters} = per-character template · {after} = scene tags after the rating · {description} = sentences after the tags' period. Empty parts and extra commas are dropped.">
            <TextField value={s.composeTemplate} onInput={(e) => set({ composeTemplate: (e.currentTarget as HTMLInputElement).value })} aria-label="Prompt template" />
          </Field>
          <Field label="One character" hint="{name} {tag} (character tag) {tags} (body) {outfit} (the outfit worn: Mika.swimsuit, else default); e.g. ({tag}, {tags}, {outfit}) to group each character. Without {outfit}, the outfit goes into {tags}.">
            <TextField value={s.characterTemplate} onInput={(e) => set({ characterTemplate: (e.currentTarget as HTMLInputElement).value })} aria-label="Character template" />
          </Field>
          <Field label="Artist tags"><TextArea rows={2} className="min-h-14" value={s.artistTags} onInput={(e) => set({ artistTags: (e.currentTarget as HTMLTextAreaElement).value })} aria-label="Artist tags" /></Field>
          <Field label="Quality tags"><TextArea rows={2} className="min-h-14" value={s.qualityTags} onInput={(e) => set({ qualityTags: (e.currentTarget as HTMLTextAreaElement).value })} aria-label="Quality tags" /></Field>
          <Field label="Negative prompt"><TextArea rows={3} className="min-h-16" value={s.negativePrompt} onInput={(e) => set({ negativePrompt: (e.currentTarget as HTMLTextAreaElement).value })} aria-label="Negative prompt" /></Field>
          <Field label="Try it: a tag as the model would write it" hint="Uses the profiles listed below.">
            <TextField value={sampleText} onInput={(e) => setSample((e.currentTarget as HTMLInputElement).value)} aria-label="Sample tag" />
          </Field>
          {composed ? (
            <div class="grid gap-1.5">
              <div class="flex items-center justify-between text-2xs font-bold text-muted-foreground">
                <span>{composed.characters.length ? "Base prompt (NovelAI)" : target.novelai ? "Sent prompt (NovelAI)" : "Sent prompt"}{composed.missingProfiles.length ? ` · no profile: ${composed.missingProfiles.join(", ")}` : ""}</span>
                <CopyButton text={composed.prompt} id="composed" copied={copied} onCopy={copy} />
              </div>
              <Pre>{composed.prompt || "(empty)"}</Pre>
              {composed.characters.map((c, i) => (
                <Pre key={i}>{`Character ${i + 1}: ${c.prompt || "(empty)"}`}</Pre>
              ))}
              {composed.negativePrompt ? <Pre className="opacity-80">{`Negative: ${composed.negativePrompt}`}</Pre> : null}
            </div>
          ) : (
            <p class="text-2xs text-warning">The sample is not a valid tag. The format is {"{[Names] tags}"}.</p>
          )}
        </div>
      </SectionCard>

      <SectionCard title="NovelAI">
        <p class="py-3 text-2xs leading-relaxed text-muted-foreground">
          {target.novelai
            ? target.characterCaptions
              ? "The streaming connection is NovelAI with a V4 or newer model."
              : "The streaming connection is NovelAI with an older model: one prompt, no character prompts."
            : "Used when the streaming image connection is NovelAI. The current one isn't."}{" "}
          On NovelAI, parentheses are never escaped and the size is rounded to multiples of 64.
        </p>
        <SwitchRow
          title="Character prompts"
          description="V4 and newer: each named character gets their own character prompt (look, outfit, character tag), so their traits don't mix. The base prompt keeps quality, rating, counts, artist and scene. Off: one prompt, as for ComfyUI."
          checked={s.novelaiCharacterPrompts}
          onCheckedChange={(novelaiCharacterPrompts) => set({ novelaiCharacterPrompts })}
        />
        {s.novelaiCharacterPrompts ? (
          <div class="grid gap-2 pb-3">
            <Field label="One character prompt" hint="{gender} = girl / boy / other from the profile's count tag · {name} · {tag} (character tag) · {tags} (body) · {outfit}. Without {outfit}, the outfit goes into {tags}. At most 6 characters.">
              <div class="flex items-center gap-2">
                <TextField value={s.novelaiCharacterTemplate} onInput={(e) => set({ novelaiCharacterTemplate: (e.currentTarget as HTMLInputElement).value })} aria-label="NovelAI character prompt template" />
                <Button variant="ghost" size="sm" onClick={() => set({ novelaiCharacterTemplate: DEFAULT_NOVELAI_CHARACTER_TEMPLATE })}>Reset</Button>
              </div>
            </Field>
          </div>
        ) : null}
      </SectionCard>

      <SectionCard title="Images">
        <Row title="Image connection">
          <div class="w-72"><Select value={s.connectionId} options={connectionOptions} onValueChange={(connectionId) => set({ connectionId })} aria-label="Image connection" /></div>
        </Row>
        <Row title="Size" description={target.novelai && (novelaiDimension(s.width) !== s.width || novelaiDimension(s.height) !== s.height) ? `Width × height in pixels. NovelAI gets ${novelaiDimension(s.width)} × ${novelaiDimension(s.height)}.` : "Width × height in pixels."}>
          <div class="flex items-center gap-1.5">
            <div class="w-24"><NumberField value={s.width} min={64} max={4096} step={8} onValueChange={(width) => set({ width })} aria-label="Width" /></div>
            <span class="text-xs text-muted-foreground">×</span>
            <div class="w-24"><NumberField value={s.height} min={64} max={4096} step={8} onValueChange={(height) => set({ height })} aria-label="Height" /></div>
          </div>
        </Row>
        <Row title="Images per reply" description="Tags beyond this are dropped.">
          <div class="w-24"><NumberField value={s.maxImagesPerReply} min={1} max={12} step={1} onValueChange={(maxImagesPerReply) => set({ maxImagesPerReply })} aria-label="Images per reply" /></div>
        </Row>
        <SwitchRow title="Review each prompt before sending" description="A dialog shows the composed prompt. You can edit it, then send or skip." checked={s.reviewPrompts} onCheckedChange={(reviewPrompts) => set({ reviewPrompts })} />
        <SwitchRow
          title="Escape parentheses in tags"
          description="amiya (arknights) → amiya \(arknights\). ComfyUI reads bare parentheses as weights. Never applied on NovelAI."
          checked={s.escapeParentheses}
          onCheckedChange={(escapeParentheses) => set({ escapeParentheses })}
        />
        <SwitchRow
          title="Replace ⠀ with normal spaces"
          description="Turns braille blanks (U+2800) into spaces in every prompt sent to the image model, normal mode included."
          checked={draft.blankToSpace}
          onCheckedChange={(blankToSpace) => form.setDraft((d) => (d ? { ...d, blankToSpace } : d))}
        />
        <SwitchRow title="Keep tags in chat history" description="Older replies show the model their tags instead of the images, so it keeps the format." checked={s.keepTagsInHistory} onCheckedChange={(keepTagsInHistory) => set({ keepTagsInHistory })} />
      </SectionCard>

      <ProfilesSection scope={scope} />
    </SettingsFrame>
  );
}

/* ------------------------------------------------------------------------------------------------
 * Settings profiles (streaming presets)
 * ---------------------------------------------------------------------------------------------- */

type PresetEdit = { kind: "new" | "rename"; name: string } | { kind: "delete" } | null;

function StreamingPresetsSection({ draft, setDraft }: { draft: ForkSettings; setDraft: (update: (d: ForkSettings | null) => ForkSettings | null) => void }) {
  const [edit, setEdit] = useState<PresetEdit>(null);
  const presets = draft.streamingPresets;
  const active = presets.find((p) => p.id === draft.activeStreamingPreset) ?? null;
  const modified = !!active && !streamingPresetMatches(draft.streaming, active);
  const update = (patch: (d: ForkSettings) => ForkSettings) => setDraft((d) => (d ? patch(d) : d));
  const now = () => new Date().toISOString();

  const use = (id: string) => {
    setEdit(null);
    update((d) => {
      const preset = d.streamingPresets.find((p) => p.id === id);
      return preset ? { ...d, activeStreamingPreset: id, streaming: applyStreamingPreset(d.streaming, preset) } : { ...d, activeStreamingPreset: "" };
    });
  };
  const saveActive = () =>
    update((d) => ({ ...d, streamingPresets: d.streamingPresets.map((p) => (p.id === d.activeStreamingPreset ? { ...p, values: streamingPresetValues(d.streaming), updatedAt: now() } : p)) }));
  const confirmName = () => {
    if (!edit || edit.kind === "delete") return;
    const name = edit.name.trim().slice(0, 80);
    if (!name) return;
    if (edit.kind === "new") {
      const preset: StreamingPreset = { id: newStreamingPresetId(), name, values: streamingPresetValues(draft.streaming), updatedAt: now() };
      update((d) => ({ ...d, streamingPresets: [...d.streamingPresets, preset], activeStreamingPreset: preset.id }));
    } else {
      update((d) => ({ ...d, streamingPresets: d.streamingPresets.map((p) => (p.id === d.activeStreamingPreset ? { ...p, name, updatedAt: now() } : p)) }));
    }
    setEdit(null);
  };
  const remove = () => {
    update((d) => ({ ...d, streamingPresets: d.streamingPresets.filter((p) => p.id !== d.activeStreamingPreset), activeStreamingPreset: "" }));
    setEdit(null);
  };

  const options: SelectOption[] = [{ value: "", label: presets.length ? "No profile" : "No profiles yet" }, ...presets.map((p) => ({ value: p.id, label: p.name }))];
  const full = presets.length >= MAX_STREAMING_PRESETS;
  const nameTaken = (name: string) => presets.some((p) => p.name.trim().toLowerCase() === name.trim().toLowerCase() && !(edit?.kind === "rename" && p.id === active?.id));

  return (
    <SectionCard title="Settings profiles">
      <Row
        title="Profile"
        titleEnd={modified ? <Badge tone="warning" title="The settings below differ from the saved profile.">modified</Badge> : null}
        description="Picking a profile loads its settings into this page (everything except the streaming on / off switch). Save the page to keep the change."
      >
        <div class="w-64"><Select value={active?.id ?? ""} options={options} onValueChange={use} aria-label="Settings profile" /></div>
      </Row>
      {edit && edit.kind !== "delete" ? (
        <div class="flex flex-wrap items-center gap-2 py-3">
          <div class="min-w-48 flex-1">
            <TextField
              value={edit.name}
              placeholder="Profile name"
              onInput={(e) => setEdit({ ...edit, name: (e.currentTarget as HTMLInputElement).value })}
              onKeyDown={(e) => {
                if (e.key === "Enter") confirmName();
                if (e.key === "Escape") setEdit(null);
              }}
              aria-label="Profile name"
            />
          </div>
          <Button size="sm" disabled={!edit.name.trim() || nameTaken(edit.name)} onClick={confirmName}>{edit.kind === "new" ? "Create" : "Rename"}</Button>
          <Button size="sm" variant="ghost" onClick={() => setEdit(null)}>Cancel</Button>
          {nameTaken(edit.name) ? <span class="w-full text-2xs text-warning">A profile with this name already exists.</span> : null}
        </div>
      ) : edit?.kind === "delete" && active ? (
        <div class="flex flex-wrap items-center gap-2 py-3">
          <span class="mr-auto text-xs">Delete the profile “{active.name}”? The settings on this page stay as they are.</span>
          <Button size="sm" variant="danger" onClick={remove}>Delete</Button>
          <Button size="sm" variant="ghost" onClick={() => setEdit(null)}>Cancel</Button>
        </div>
      ) : (
        <div class="flex flex-wrap items-center gap-2 py-3">
          <Button size="sm" variant="subtle" disabled={!modified} onClick={saveActive} title={active ? `Store the current settings in “${active.name}”` : "Pick a profile first"}>Update profile</Button>
          <Button size="sm" variant="subtle" disabled={full} onClick={() => setEdit({ kind: "new", name: "" })} title={full ? `At most ${MAX_STREAMING_PRESETS} profiles` : "Save the current settings as a new profile"}>Save as new…</Button>
          <Button size="sm" variant="ghost" disabled={!active} onClick={() => active && setEdit({ kind: "rename", name: active.name })}>Rename</Button>
          <Button size="sm" variant="ghost" className="text-destructive" disabled={!active} onClick={() => setEdit({ kind: "delete" })}><TrashIcon />Delete</Button>
        </div>
      )}
    </SectionCard>
  );
}

/* ------------------------------------------------------------------------------------------------
 * Profiles
 * ---------------------------------------------------------------------------------------------- */

interface ProfilesState {
  scope: StreamProfileScope | null;
  profiles: StreamProfile[];
  setProfiles: (next: StreamProfile[]) => void;
  dirty: boolean;
  saving: boolean;
  error: string | null;
  save: () => Promise<void>;
  reload: () => void;
}

function useProfiles(): ProfilesState {
  const app = useApp();
  const chatId = useAppState((s) => s.status?.activeChatId ?? null);
  const [scope, setScope] = useState<StreamProfileScope | null>(null);
  const [profiles, setProfiles] = useState<StreamProfile[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let alive = true;
    app.call("fork.profiles.get", chatId ? { chatId } : {})
      .then((result) => {
        if (!alive) return;
        setScope(result);
        setProfiles(result.profiles);
      })
      .catch((caught) => alive && setError(toRpcError(caught).message));
    return () => {
      alive = false;
    };
  }, [app, chatId, tick]);
  useEffect(() => app.client.on("fork.profiles.changed", ({ key }) => {
    if (scope && key === scope.key && JSON.stringify(profiles) === JSON.stringify(scope.profiles)) setTick((t) => t + 1);
  }), [app, scope, profiles]);
  const dirty = !!scope && JSON.stringify(profiles) !== JSON.stringify(scope.profiles);
  const save = async () => {
    if (!scope) return;
    setSaving(true);
    setError(null);
    try {
      const result = await app.call("fork.profiles.save", { key: scope.key, profiles });
      setScope({ ...scope, profiles: result.profiles });
      setProfiles(result.profiles);
    } catch (caught) {
      setError(toRpcError(caught).message);
    } finally {
      setSaving(false);
    }
  };
  return { scope, profiles, setProfiles, dirty, saving, error, save, reload: () => setTick((t) => t + 1) };
}

function ProfilesSection({ scope }: { scope: ProfilesState }) {
  const update = (index: number, patch: Partial<StreamProfile>) =>
    scope.setProfiles(scope.profiles.map((p, i) => (i === index ? { ...p, ...patch, source: "user", updatedAt: new Date().toISOString() } : p)));
  const add = () => scope.setProfiles([...scope.profiles, { name: "", aliases: [], tag: "", tags: "", outfits: [{ name: DEFAULT_OUTFIT, tags: "" }], source: "user", updatedAt: new Date().toISOString() }]);
  const remove = (index: number) => scope.setProfiles(scope.profiles.filter((_, i) => i !== index));
  const setOutfits = (index: number, edit: (outfits: StreamOutfit[]) => StreamOutfit[]) => update(index, { outfits: edit(scope.profiles[index]!.outfits) });
  return (
    <SectionCard
      title={`Character profiles${scope.scope ? ` · ${scope.scope.label}` : ""}`}
      end={
        <div class="flex items-center gap-1.5">
          <Button variant="ghost" size="sm" onClick={add}>Add</Button>
          <SaveActions dirty={scope.dirty} saving={scope.saving} error={scope.error} onSave={() => void scope.save()} />
        </div>
      }
    >
      <div class="grid gap-3 py-3">
        <p class="text-2xs leading-relaxed text-muted-foreground">
          The model writes these, and each chat has its own list. If you edit one, it's marked yours and the model can't overwrite it.
          Names are matched to the names inside <code>[ ]</code> of a tag, case-insensitive, then by first name. <code>[Mika.swimsuit]</code> uses
          her body tags plus the "swimsuit" outfit; <code>[Mika]</code> uses "default". Keep clothing out of the body tags, or it mixes with every outfit.
        </p>
        {!scope.scope ? <LoadingBox /> : !scope.profiles.length ? <p class="text-xs text-muted-foreground">No profiles yet. Open a chat. The model adds them as new characters appear.</p> : null}
        {scope.profiles.map((profile, index) => (
          <div key={index} class="grid gap-2 rounded-md bg-surface-prompt-field/60 p-3">
            <div class="flex items-center gap-2">
              <TextField className="h-8 flex-1" value={profile.name} placeholder="Name" onInput={(e) => update(index, { name: (e.currentTarget as HTMLInputElement).value })} aria-label="Profile name" />
              <TextField className="h-8 flex-1" value={profile.aliases.join(", ")} placeholder="Aliases (comma-separated)" onInput={(e) => update(index, { aliases: (e.currentTarget as HTMLInputElement).value.split(",").map((a) => a.trim()).filter(Boolean) })} aria-label="Aliases" />
              <TextField className="h-8 flex-1" value={profile.tag} placeholder="Character tag, e.g. ichika (blue archive)" onInput={(e) => update(index, { tag: (e.currentTarget as HTMLInputElement).value })} aria-label="Character tag" />
              <Badge tone={profile.source === "user" ? "primary" : "neutral"}>{profile.source === "user" ? "yours" : "model"}</Badge>
              <IconButton label="Delete profile" className="size-8" onClick={() => remove(index)}><TrashIcon className="size-3.5" /></IconButton>
            </div>
            <TextArea rows={2} className="min-h-14" value={profile.tags} placeholder="Body tags (permanent look, no clothes)" onInput={(e) => update(index, { tags: (e.currentTarget as HTMLTextAreaElement).value })} aria-label="Body tags" />
            {profile.outfits.map((outfit, o) => (
              <div key={o} class="flex items-start gap-2">
                <TextField className="h-8 w-32 shrink-0" value={outfit.name} placeholder="Outfit name" onInput={(e) => setOutfits(index, (list) => list.map((x, i) => (i === o ? { ...x, name: (e.currentTarget as HTMLInputElement).value } : x)))} aria-label="Outfit name" />
                <TextArea rows={1} className="min-h-8 flex-1" value={outfit.tags} placeholder="Outfit tags (clothes and accessories)" onInput={(e) => setOutfits(index, (list) => list.map((x, i) => (i === o ? { ...x, tags: (e.currentTarget as HTMLTextAreaElement).value } : x)))} aria-label="Outfit tags" />
                <IconButton label="Delete outfit" className="size-8" onClick={() => setOutfits(index, (list) => list.filter((_, i) => i !== o))}><TrashIcon className="size-3.5" /></IconButton>
              </div>
            ))}
            <div>
              <Button variant="ghost" size="sm" onClick={() => setOutfits(index, (list) => [...list, { name: list.some((x) => x.name.toLowerCase() === DEFAULT_OUTFIT) ? "" : DEFAULT_OUTFIT, tags: "" }])}>Add outfit</Button>
            </div>
          </div>
        ))}
      </div>
    </SectionCard>
  );
}

/* ------------------------------------------------------------------------------------------------
 * Prompt rules + review
 * ---------------------------------------------------------------------------------------------- */

const MODE_OPTIONS: SelectOption<PromptRuleMode>[] = [
  { value: "append", label: "Append to system prompt" },
  { value: "prepend", label: "Prepend to system prompt" },
  { value: "replace", label: "Replace system prompt" },
  { value: "find-replace", label: "Find and replace (all messages)" },
];

export function ForkPromptsPage() {
  const app = useApp();
  const form = useForkSettings();
  const [purposes, setPurposes] = useState<string[]>([]);
  useEffect(() => {
    app.call("fork.inspector.list", {})
      .then(({ entries }) => setPurposes([...new Set(entries.filter((e) => e.kind === "llm").map((e) => e.purpose))].sort()))
      .catch(() => undefined);
  }, [app]);
  const draft = form.draft;
  const setRules = (rules: PromptRule[]) => form.setDraft((d) => (d ? { ...d, promptRules: rules } : d));
  const update = (index: number, patch: Partial<PromptRule>) => draft && setRules(draft.promptRules.map((r, i) => (i === index ? { ...r, ...patch } : r)));
  const actions = <SaveActions dirty={form.dirty} saving={form.saving} error={form.error} onSave={() => void form.save()} />;
  if (!draft) return <SettingsFrame section="fork-prompts" title="Prompt rules & review" actions={actions}><LoadingBox /></SettingsFrame>;
  return (
    <SettingsFrame section="fork-prompts" title="Prompt rules & review" actions={actions} banner={<ErrorBanner message={form.error} />} className="gap-6">
      <SectionCard title="Image prompts">
        <SwitchRow title="Review analyzer image prompts before sending" description="Pauses each chat image (generate, reroll, regenerate) and shows its prompt and character prompts. Edit, then send or skip. Skipping cancels that image." checked={draft.reviewImagePrompts} onCheckedChange={(reviewImagePrompts) => form.setDraft({ ...draft, reviewImagePrompts })} />
        <SwitchRow title="Prompt inspector" description="Keep the last 40 requests (LLM messages and image prompts) in memory for the inspector page." checked={draft.inspectorEnabled} onCheckedChange={(inspectorEnabled) => form.setDraft({ ...draft, inspectorEnabled })} />
      </SectionCard>

      <SectionCard title="Rules for the extension's LLM requests" end={<Button variant="ghost" size="sm" onClick={() => setRules([...draft.promptRules, normalizePromptRule({ purpose: "*", mode: "append" }, draft.promptRules.length)])}>Add rule</Button>}>
        <div class="grid gap-3 py-3">
          <p class="text-2xs leading-relaxed text-muted-foreground">
            Rules edit what the extension sends to its analyzer model, in order. The purpose is the label shown in the inspector
            {purposes.length ? <> (seen: {purposes.map((p, i) => <><code>{p}</code>{i < purposes.length - 1 ? ", " : ""}</>)})</> : null}; <code>*</code> = every call, or list several separated by commas.
            Append, prepend and replace act on the first system message. Find and replace changes a literal text in every message, which is good for changing one instruction inside a long built-in prompt.
            Check the inspector to see the result.
          </p>
          {!draft.promptRules.length ? <p class="text-xs text-muted-foreground">No rules.</p> : null}
          {draft.promptRules.map((rule, index) => (
            <div key={rule.id} class="grid gap-2 rounded-md bg-surface-prompt-field/60 p-3">
              <div class="flex flex-wrap items-center gap-2">
                <Switch checked={rule.enabled} aria-label="Rule enabled" onCheckedChange={(enabled) => update(index, { enabled })} />
                <TextField className="h-8 w-44" value={rule.purpose} placeholder="Purpose (* = all)" onInput={(e) => update(index, { purpose: (e.currentTarget as HTMLInputElement).value })} aria-label="Purpose" />
                <div class="w-60"><Select value={rule.mode} options={MODE_OPTIONS} onValueChange={(mode) => update(index, { mode })} aria-label="Mode" /></div>
                <TextField className="h-8 min-w-32 flex-1" value={rule.note} placeholder="Note" onInput={(e) => update(index, { note: (e.currentTarget as HTMLInputElement).value })} aria-label="Note" />
                <IconButton label="Delete rule" className="size-8" onClick={() => setRules(draft.promptRules.filter((_, i) => i !== index))}><TrashIcon className="size-3.5" /></IconButton>
              </div>
              {rule.mode === "find-replace" ? (
                <TextArea rows={2} className="min-h-14 font-mono" value={rule.find} placeholder="Find (exact text)" onInput={(e) => update(index, { find: (e.currentTarget as HTMLTextAreaElement).value })} aria-label="Find" />
              ) : null}
              <TextArea rows={4} className="min-h-20 font-mono" value={rule.text} placeholder={rule.mode === "find-replace" ? "Replace with" : "Text"} onInput={(e) => update(index, { text: (e.currentTarget as HTMLTextAreaElement).value })} aria-label="Text" />
            </div>
          ))}
        </div>
      </SectionCard>
    </SettingsFrame>
  );
}

/* ------------------------------------------------------------------------------------------------
 * Display
 * ---------------------------------------------------------------------------------------------- */

export function ForkDisplayPage() {
  const [pref, setPref] = useState<ZoomPreference>(() => readZoomPreference());
  const font = lumiverseFontScale();
  const options: SelectOption[] = [
    { value: "follow", label: `Follow Lumiverse font scale (${font}×)` },
    ...ZOOM_PRESETS.map((z) => ({ value: String(z), label: `${Math.round(z * 100)}%` })),
  ];
  const choose = (value: string) => {
    const next: ZoomPreference = value === "follow" ? "follow" : Number(value);
    setPref(next);
    setZoomPreference(next);
  };
  return (
    <SettingsFrame section="fork-display" title="Display" className="gap-6">
      <SectionCard title="Interface size">
        <Row
          title="Size of the extension's screens"
          description="The workspace, settings, image viewer and review dialog scale as a whole, so text, spacing and boxes keep their proportions. Applying Lumiverse's font scale to the text alone made it outgrow its rows. Saved on this device. Lumiverse's UI scale still applies on top."
        >
          <div class="w-64"><Select value={pref === "follow" ? "follow" : String(pref)} options={options} onValueChange={choose} aria-label="Interface size" /></div>
        </Row>
      </SectionCard>
    </SettingsFrame>
  );
}

/* ------------------------------------------------------------------------------------------------
 * Inspector
 * ---------------------------------------------------------------------------------------------- */

function entryText(entry: InspectorEntry): string {
  if (entry.kind === "llm") {
    const lines = [`[${entry.at}] LLM · ${entry.purpose} · ${entry.provider}/${entry.model} · ${entry.durationMs} ms`];
    for (const m of entry.messages) lines.push(`--- ${m.role} ---`, m.text);
    lines.push("--- response ---", entry.error ? `ERROR: ${entry.error}` : entry.response);
    return lines.join("\n");
  }
  return [
    `[${entry.at}] Image · ${entry.purpose} · ${entry.provider} ${entry.model} · ${entry.width}x${entry.height} · seed ${entry.seed}`,
    entry.source ? `Model tag: ${entry.source.tag}` : "",
    `Prompt: ${entry.prompt}`,
    `Negative: ${entry.negativePrompt}`,
    ...entry.characters.map((c, i) => `Character ${i + 1}: ${c.prompt}${c.negativePrompt ? ` | negative: ${c.negativePrompt}` : ""}`),
    entry.error ? `ERROR: ${entry.error}` : "",
  ].filter(Boolean).join("\n");
}

export function ForkInspectorPage() {
  const app = useApp();
  const [entries, setEntries] = useState<InspectorEntry[] | null>(null);
  const [filter, setFilter] = useState<"all" | "llm" | "image">("all");
  const [copied, copy] = useCopy();
  useEffect(() => {
    let alive = true;
    app.call("fork.inspector.list", {}).then(({ entries: list }) => alive && setEntries(list)).catch((caught) => app.notifyError(caught));
    const off = app.client.on("fork.inspector.appended", ({ entry }) => setEntries((current) => [entry, ...(current ?? []).filter((e) => e.seq !== entry.seq)].slice(0, 40)));
    return () => {
      alive = false;
      off();
    };
  }, [app]);
  const clear = async () => {
    await app.call("fork.inspector.clear", {}).catch((caught) => app.notifyError(caught));
    setEntries([]);
  };
  const shown = (entries ?? []).filter((e) => filter === "all" || e.kind === filter);
  const filterOptions: SelectOption<"all" | "llm" | "image">[] = [
    { value: "all", label: "Everything" },
    { value: "llm", label: "LLM requests" },
    { value: "image", label: "Image prompts" },
  ];
  return (
    <SettingsFrame
      section="fork-inspector"
      title="Prompt inspector"
      actions={
        <div class="flex items-center gap-2">
          <div class="w-40"><Select value={filter} options={filterOptions} onValueChange={setFilter} aria-label="Filter" /></div>
          <Button variant="danger" disabled={!entries?.length} onClick={() => void clear()}><TrashIcon />Clear</Button>
        </div>
      }
      className="gap-3"
    >
      <p class="text-xs leading-relaxed text-muted-foreground">
        Every request the extension sent, newest first: the full messages to the analyzer model (after your prompt rules) with its answer, and every
        prompt sent to the image model, including streaming-mode tags and how they were composed. Kept in memory only (last 40).
      </p>
      {entries === null ? <LoadingBox /> : !shown.length ? <p class="rounded-lg bg-card p-6 text-center text-xs text-muted-foreground">Nothing yet. Generate an illustration.</p> : null}
      {shown.map((entry) => (
        <details key={entry.seq} class="group rounded-lg bg-card px-4 py-3">
          <summary class="flex cursor-pointer list-none items-center gap-2 select-none">
            <Badge tone={entry.kind === "llm" ? "primary" : "success"}>{entry.kind === "llm" ? "LLM" : "Image"}</Badge>
            <Badge>{entry.purpose}</Badge>
            {entry.error ? <Badge tone="danger">failed</Badge> : null}
            {entry.kind === "llm" && entry.appliedRules.length ? <Badge tone="warning">{`${entry.appliedRules.length} rule(s)`}</Badge> : null}
            {entry.kind === "image" && entry.reviewed ? <Badge tone="warning">{entry.reviewed}</Badge> : null}
            {entry.kind === "image" && entry.source?.missingProfiles.length ? <Badge tone="warning">{`no profile: ${entry.source.missingProfiles.join(", ")}`}</Badge> : null}
            <span class="min-w-0 truncate text-2xs text-muted-foreground">{entry.kind === "llm" ? `${entry.provider}/${entry.model}` : entry.prompt}</span>
            <span class="ml-auto shrink-0 text-2xs text-muted-foreground tabular-nums">{new Date(entry.at).toLocaleTimeString()} · {(entry.durationMs / 1000).toFixed(1)}s</span>
            <CopyButton text={entryText(entry)} id={`e${entry.seq}`} copied={copied} onCopy={copy} label="Copy entry" />
          </summary>
          <div class="mt-3 grid gap-2">
            {entry.kind === "llm" ? (
              <>
                {entry.messages.map((m, i) => (
                  <div key={i} class="grid gap-1">
                    <div class="flex items-center justify-between text-2xs font-bold text-muted-foreground">
                      <span>{`#${i + 1} ${m.role} · ${m.text.length.toLocaleString()} chars`}</span>
                      <CopyButton text={m.text} id={`e${entry.seq}m${i}`} copied={copied} onCopy={copy} />
                    </div>
                    <Pre>{m.text}</Pre>
                  </div>
                ))}
                <div class="flex items-center justify-between text-2xs font-bold text-muted-foreground">
                  <span>Response</span>
                  <CopyButton text={entry.error || entry.response} id={`e${entry.seq}r`} copied={copied} onCopy={copy} />
                </div>
                <Pre className={entry.error ? "text-destructive" : undefined}>{entry.error || entry.response}</Pre>
              </>
            ) : (
              <>
                {entry.source ? <><span class="text-2xs font-bold text-muted-foreground">Tag the model wrote</span><Pre>{entry.source.tag}</Pre></> : null}
                <span class="text-2xs font-bold text-muted-foreground">Prompt</span>
                <Pre>{entry.prompt}</Pre>
                {entry.negativePrompt ? <><span class="text-2xs font-bold text-muted-foreground">Negative</span><Pre>{entry.negativePrompt}</Pre></> : null}
                {entry.characters.map((c, i) => (
                  <div key={i} class="grid gap-1">
                    <span class="text-2xs font-bold text-muted-foreground">{`Character ${i + 1}`}</span>
                    <Pre>{c.negativePrompt ? `${c.prompt}\n\nNegative: ${c.negativePrompt}` : c.prompt}</Pre>
                  </div>
                ))}
                <p class="text-2xs text-muted-foreground">{`${entry.provider} ${entry.model} · ${entry.width}×${entry.height} · seed ${entry.seed || "random"}`}{entry.url ? <> · <a class="underline" href={entry.url} target="_blank" rel="noreferrer">open image</a></> : null}</p>
                {entry.error ? <p class="text-xs text-destructive">{entry.error}</p> : null}
              </>
            )}
          </div>
        </details>
      ))}
    </SettingsFrame>
  );
}
