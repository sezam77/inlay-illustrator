/** Image generation settings page: connection, model, NovelAI sampling / ComfyUI workflow, queue and retries (used by streaming mode). */
import { useRef, useState } from "preact/hooks";
import {
  NOVELAI_MODELS,
  NOVELAI_V5_FULL_MODEL,
  NOVELAI_V5_MEDIUM_MODEL,
  novelAISamplingOptions,
  generationProviderFromLumiverse,
  isNovelAIV5Model,
  novelAIEffortAvailable,
  type NovelAIEffort,
  promptCodecForProvider,
  type GenerationProvider,
  type InlayConfig
} from "../../../shared/contract/config.js";
import type { ImageConnectionSummary } from "../../../shared/contract/rpc.js";
import { useApp, useRpcQuery } from "../../state/app-state.js";
import { toRpcError } from "../../rpc/client.js";
import { IconButton, Select, TextField, cn, type SelectOption } from "../ui/index.js";
import { useConfigForm, type ConfigForm } from "./config-form.js";
import { AlertCircleIcon, PlugIcon, SpinnerIcon } from "./icons.js";
import { COMMON_LABELS as C, IMAGE_LABELS as I, PAGE_TITLES } from "./labels.js";
import { Badge, Card, ChoiceCard, Column, Columns, ErrorBanner, Field, LabeledCheckbox, LoadingBox, NumberField, SaveActions, SettingsFrame, Stepper, useFieldId } from "./parts.js";

const PROVIDER_KINDS: Array<{ value: GenerationProvider; gradient: string }> = [
  { value: "novelai", gradient: "from-primary/28 via-primary/10 to-transparent" },
  { value: "comfy-ui", gradient: "from-success/28 via-success/10 to-transparent" }
];

/** The connection a config points at ("" = the default connection). */
export function resolveImageConnection(connections: readonly ImageConnectionSummary[], connectionId: string): ImageConnectionSummary | undefined {
  return connectionId ? connections.find((c) => c.id === connectionId) : connections.find((c) => c.isDefault) ?? connections[0];
}

/** Patch for choosing a connection (provider follows the connection; the model override is cleared). */
export function connectionPatch(connections: readonly ImageConnectionSummary[], connectionId: string) {
  const connection = resolveImageConnection(connections, connectionId);
  return { image: { connectionId, provider: connection?.provider ?? "", model: "" } };
}

export function ImageModelSettingsPage() {
  const app = useApp();
  const form = useConfigForm();
  const config = form.config;
  const connections = useRpcQuery("connections.listImage", {});
  const list = connections.data?.connections ?? [];
  const resolved = config ? resolveImageConnection(list, config.image.connectionId) : undefined;
  const models = useRpcQuery("connections.listImageModels", resolved ? { connectionId: resolved.id } : null);
  const [test, setTest] = useState<{ status: "idle" | "loading" | "success" | "error"; text?: string; title?: string }>({ status: "idle" });
  /** Counts tests and connection changes: a result that arrives after either is dropped. */
  const testRun = useRef(0);
  const connectionFieldId = useFieldId("ii-image-connection");

  const actions = <SaveActions dirty={form.dirty} saving={form.saving} error={form.error} onSave={() => void form.save()} />;
  if (!config) return <SettingsFrame section="image-model" title={PAGE_TITLES["image-model"]} actions={actions}><LoadingBox /></SettingsFrame>;

  // null: the connection's provider is not NovelAI or ComfyUI (not supported since the generic providers were removed).
  const kind = generationProviderFromLumiverse(resolved?.provider ?? config.image.provider);
  const codec = kind ? promptCodecForProvider(kind) : null;
  const connectionOptions: SelectOption[] = [
    { value: "", label: resolved && !config.image.connectionId ? `${C.connectionDefault} (${resolved.name})` : C.connectionDefault },
    // Only NovelAI and ComfyUI connections are offered; a selected unsupported one stays listed below as an existing value.
    ...list.filter((c) => c.generationProvider).map((c) => ({ value: c.id, label: `${c.name} · ${c.provider}${c.model ? ` · ${c.model}` : ""}` }))
  ];
  if (config.image.connectionId && !list.some((c) => c.id === config.image.connectionId && c.generationProvider)) connectionOptions.push({ value: config.image.connectionId, label: C.existingValue(config.image.connectionId) });
  const listed = models.data?.models ?? [];
  const modelList = listed.length || kind !== "novelai" ? listed : NOVELAI_MODELS.map((m) => ({ id: m.value, label: m.label }));
  const modelOptions: SelectOption[] = [{ value: "", label: C.connectionModel(resolved?.model ?? "") }, ...modelList.map((m) => ({ value: m.id, label: m.label || m.id }))];
  if (config.image.model && !modelList.some((m) => m.id === config.image.model)) modelOptions.splice(1, 0, { value: config.image.model, label: C.existingValue(config.image.model) });

  const runTest = async () => {
    const run = ++testRun.current;
    setTest({ status: "loading" });
    try {
      const result = await app.call("image.testConnection", { connectionId: resolved?.id });
      if (run !== testRun.current) return;
      setTest(result.ok ? { status: "success", text: I.connected(result.latencyMs) } : { status: "error", text: I.connectionFailed, title: result.error?.message });
    } catch (caught) {
      if (run !== testRun.current) return;
      setTest({ status: "error", text: I.connectionFailed, title: toRpcError(caught).message });
    }
  };
  const chooseConnection = (connectionId: string) => {
    testRun.current += 1;
    setTest({ status: "idle" });
    void form.apply(connectionPatch(list, connectionId));
  };

  return (
    <SettingsFrame section="image-model" title={PAGE_TITLES["image-model"]} actions={actions} banner={<ErrorBanner message={form.error} />} className="gap-8">
      <div class="grid min-w-0 grid-cols-2 gap-3 mobile:grid-cols-1" role="radiogroup" aria-label={I.connectionGroup} data-image-generation-provider-selector="">
        {PROVIDER_KINDS.map((option) => {
          const first = list.find((c) => generationProviderFromLumiverse(c.provider) === option.value);
          return (
            <ChoiceCard key={option.value} selected={kind === option.value} label={I.providerKinds[option.value].label} description={I.providerKinds[option.value].description}
              gradient={option.gradient} disabled={!first && kind !== option.value}
              onSelect={() => { if (kind !== option.value && first) chooseConnection(first.id); }}
              data-image-generation-provider-option={option.value} />
          );
        })}
      </div>
      <Card data-image-provider-settings-box="connection">
        <Columns>
          <Field label={I.connection} htmlFor={connectionFieldId} hint={list.length || connections.loading ? I.connectionHint : I.noConnections}>
            <div class="flex min-w-0 items-center gap-1.5">
              <div class="min-w-0 flex-1">
                <Select id={connectionFieldId} aria-label={I.connection} value={config.image.connectionId} options={connectionOptions}
                  onValueChange={chooseConnection} />
              </div>
              <IconButton label={I.testConnection} disabled={!resolved || test.status === "loading"} onClick={() => void runTest()}
                className={cn(test.status === "success" && "text-success", test.status === "error" && "text-destructive")} title={test.title ?? I.testConnection}>
                {test.status === "loading" ? <SpinnerIcon /> : test.status === "error" ? <AlertCircleIcon /> : <PlugIcon />}
              </IconButton>
            </div>
            {test.text ? <span class={cn("text-3xs font-medium", test.status === "success" ? "text-success" : "text-destructive")} title={test.title} role="status">{test.text}</span> : null}
          </Field>
          <Column>
            <Field label={I.model}>
              <Select aria-label={I.modelAria} value={config.image.model} options={modelOptions}
                onValueChange={(value) => void form.apply({ image: { model: value } })} />
            </Field>
            {kind === "novelai" ? <EffortField form={form} config={config} model={config.image.model || resolved?.model || ""} /> : null}
            <div class="flex flex-wrap items-center gap-2 text-xs font-bold text-muted-foreground">
              {I.promptFormat}
              {codec ? <Badge tone="primary">{I.codecs[codec]}</Badge> : null}
            </div>
          </Column>
        </Columns>
      </Card>
      {kind === "novelai" ? <NovelAIBox form={form} config={config} model={config.image.model || resolved?.model || ""} /> : null}
      {kind === "comfy-ui" ? <ComfyBox form={form} config={config} /> : null}
      {resolved && !kind ? (
        <Card title={I.unsupportedBox} data-image-provider-settings-box="unsupported">
          <p class="text-xs leading-relaxed text-muted-foreground">{I.unsupportedNote}</p>
        </Card>
      ) : null}
      <QueueBox form={form} config={config} />
    </SettingsFrame>
  );
}

/**
 * NovelAI V5 Full High / Medium (AM 0.9.90 `$nt$990` N 106200): shown only for V5 Full. Switching never touches the stored
 * steps, sampler, CFG rescale or negatives, so High uses them again; a stored `-medium` model becomes V5 Full + effort.
 */
function EffortField({ form, config, model }: { form: ConfigForm; config: InlayConfig; model: string }) {
  if (!novelAIEffortAvailable(model)) return null;
  const effort: NovelAIEffort = model === NOVELAI_V5_MEDIUM_MODEL ? "medium" : config.novelai.effort;
  const options: SelectOption<NovelAIEffort>[] = [{ value: "high", label: I.effortHigh }, { value: "medium", label: I.effortMedium }];
  return (
    <Field label={I.effort}>
      <Select aria-label={I.effortAria} value={effort} options={options}
        onValueChange={(value) => void form.apply({ novelai: { effort: value }, ...(config.image.model === NOVELAI_V5_MEDIUM_MODEL ? { image: { model: NOVELAI_V5_FULL_MODEL } } : {}) })} />
      {effort === "medium" ? <p role="status" class="text-2xs leading-relaxed text-muted-foreground" data-novelai-effort-note="">{I.effortMediumNote}</p> : null}
    </Field>
  );
}

function NovelAIBox({ form, config, model }: { form: ConfigForm; config: InlayConfig; model: string }) {
  const nai = config.novelai;
  const ids = { steps: useFieldId("ii-nai-steps"), scale: useFieldId("ii-nai-scale"), rescale: useFieldId("ii-nai-rescale") };
  const sampling = novelAISamplingOptions(model);
  const samplerOptions: SelectOption[] = sampling.samplers.map((s) => ({ value: s.value, label: s.label }));
  if (!samplerOptions.some((o) => o.value === nai.sampler)) samplerOptions.push({ value: nai.sampler, label: C.existingValue(nai.sampler), disabled: true });
  const scheduleOptions: SelectOption[] = sampling.noiseSchedules.map((s) => ({ value: s, label: s }));
  if (!scheduleOptions.some((o) => o.value === nai.noiseSchedule)) scheduleOptions.push({ value: nai.noiseSchedule, label: C.existingValue(nai.noiseSchedule), disabled: true });
  return (
    <Card title={I.novelaiBox} data-image-provider-settings-box="novelai">
      <Columns>
        <Column>
          <div class="grid grid-cols-2 gap-3">
            <Field label={I.sampler}>
              <Select aria-label={I.samplerAria} value={nai.sampler} options={samplerOptions} onValueChange={(value) => void form.apply({ novelai: { sampler: value } })} />
            </Field>
            <Field label={I.noiseSchedule}>
              <Select aria-label={I.noiseScheduleAria} value={nai.noiseSchedule} options={scheduleOptions} onValueChange={(value) => void form.apply({ novelai: { noiseSchedule: value } })} />
            </Field>
          </div>
          <div class="grid grid-cols-3 gap-3">
            <Field label={I.steps} htmlFor={ids.steps}>
              <NumberField id={ids.steps} value={nai.steps} min={1} max={50} step={1} onValueChange={(value) => form.draft({ novelai: { steps: value } })} />
            </Field>
            <Field label={I.scale} htmlFor={ids.scale}>
              <NumberField id={ids.scale} value={nai.scale} min={0} max={20} step={0.1} onValueChange={(value) => form.draft({ novelai: { scale: value } })} />
            </Field>
            <Field label={I.cfgRescale} htmlFor={ids.rescale}>
              <NumberField id={ids.rescale} value={nai.cfgRescale} min={0} max={1} step={0.1} onValueChange={(value) => form.draft({ novelai: { cfgRescale: value } })} />
            </Field>
          </div>
        </Column>
        <Column>
          <div class="grid gap-2">
            <LabeledCheckbox label={I.qualityToggle} checked={nai.qualityToggle} background="promptField" className="h-9 w-full" onCheckedChange={(checked) => void form.apply({ novelai: { qualityToggle: checked } })} />
            <LabeledCheckbox label={I.useOrder} checked={nai.useOrder} background="promptField" className="h-9 w-full" onCheckedChange={(checked) => void form.apply({ novelai: { useOrder: checked } })} />
          </div>
        </Column>
      </Columns>
    </Card>
  );
}

function ComfyBox({ form, config }: { form: ConfigForm; config: InlayConfig }) {
  const ids = { workflow: useFieldId("ii-comfy-workflow"), timeout: useFieldId("ii-comfy-timeout") };
  return (
    <Card title={I.comfyBox} data-image-provider-settings-box="comfy-ui">
      <Columns>
        <Column>
          <Field label={I.workflowId} htmlFor={ids.workflow} hint={I.workflowIdHint}>
            <TextField id={ids.workflow} className="bg-surface-prompt-field" value={config.image.comfyuiWorkflowId} aria-label={I.workflowIdAria} autoComplete="off"
              onInput={(event) => form.draft({ image: { comfyuiWorkflowId: (event.currentTarget as HTMLInputElement).value } })} />
          </Field>
        </Column>
        <Column>
          <Field label={I.timeout} htmlFor={ids.timeout}>
            <div class="flex items-center gap-2">
              <NumberField id={ids.timeout} aria-label={I.timeoutAria} value={Math.round(config.runtime.comfyuiCompletionTimeoutMs / 1000)} min={1} max={3600} step={1}
                onValueChange={(value) => form.draft({ runtime: { comfyuiCompletionTimeoutMs: Math.round(value) * 1000 } })} />
              <span class="text-xs text-muted-foreground">s</span>
            </div>
          </Field>
        </Column>
      </Columns>
    </Card>
  );
}

/** Request queue and automatic retries (apply to every image request). */
function QueueBox({ form, config }: { form: ConfigForm; config: InlayConfig }) {
  const runtime = config.runtime;
  return (
    <Card title={I.queueBox} data-image-provider-settings-box="queue">
      <Columns>
        <Field label={I.queue.title} hint={I.queue.description}>
          <Stepper value={runtime.novelaiParallelIntervalSec} label={I.queue.title} format={C.seconds} decreaseLabel={I.queue.decrease} increaseLabel={I.queue.increase}
            min={0} max={30} onChange={(value) => void form.apply({ runtime: { novelaiCallMode: "sequential", novelaiParallelIntervalSec: value } })} />
        </Field>
        <Field label={I.retry.title} hint={I.retry.description}>
          <Stepper value={runtime.generationAutoRetryCount} label={I.retry.title} format={C.times} decreaseLabel={I.retry.decrease} increaseLabel={I.retry.increase}
            min={0} max={10} onChange={(value) => void form.apply({ runtime: { generationAutoRetryCount: value } })} />
        </Field>
      </Columns>
    </Card>
  );
}
