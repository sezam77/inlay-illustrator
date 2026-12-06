/** Drawer-tab launcher + status panel: backend status, streaming on / off, open button. */
import { useEffect, useState } from "preact/hooks";
import type { ForkSettings } from "../../shared/contract/fork.js";
import { AppContext, useApp, useAppState, useRpcQuery, type AppController } from "../state/app-state.js";
import { LAUNCHER_LABELS as L } from "./labels.js";
import { resolveImageConnection } from "./settings/image-model.js";
import { Button, Switch, cn } from "./ui/index.js";

export type LauncherPanelProps = {
  app: AppController;
  onOpen: () => void;
};

export function LauncherPanel(props: LauncherPanelProps) {
  return (
    <AppContext.Provider value={props.app}>
      <LauncherBody {...props} />
    </AppContext.Provider>
  );
}

function StatusRow({ label, value, tone }: { label: string; value: string; tone?: "danger" | "warning" | "success" }) {
  return (
    <div class="flex items-baseline justify-between gap-3 py-1">
      <span class="shrink-0 text-2xs font-bold text-muted-foreground">{label}</span>
      <span class={cn("min-w-0 truncate text-right text-xs", tone === "danger" && "text-destructive", tone === "warning" && "text-warning", tone === "success" && "text-success")} title={value}>{value}</span>
    </div>
  );
}

/** The streaming settings, kept current through `fork.settings.changed`. */
function useForkSettings(ready: boolean): [ForkSettings | null, (next: ForkSettings) => void] {
  const app = useApp();
  const [settings, setSettings] = useState<ForkSettings | null>(null);
  useEffect(() => {
    if (!ready) return;
    let alive = true;
    app.call("fork.settings.get", {}).then((r) => alive && setSettings(r.settings)).catch(() => undefined);
    const off = app.client.on("fork.settings.changed", (event) => setSettings(event.settings));
    return () => {
      alive = false;
      off();
    };
  }, [app, ready]);
  return [settings, setSettings];
}

function LauncherBody({ app, onOpen }: LauncherPanelProps) {
  const connection = useAppState((s) => s.connection);
  const connectionError = useAppState((s) => s.connectionError);
  const status = useAppState((s) => s.status);
  // "" is the Lumiverse default connection: connected when some connection resolves (unknown until the list loads).
  const connectionId = useAppState((s) => s.config?.image.connectionId);
  const imageConnections = useRpcQuery("connections.listImage", connection === "ready" ? {} : null, [connectionId]).data?.connections;
  const imageConnected = connectionId === undefined || !imageConnections || !!resolveImageConnection(imageConnections, connectionId);
  const [fork, setFork] = useForkSettings(connection === "ready");

  const toggleStreaming = async (enabled: boolean) => {
    if (!fork) return;
    const previous = fork;
    setFork({ ...fork, streaming: { ...fork.streaming, enabled } });
    try {
      const { settings } = await app.call("fork.settings.set", { settings: { ...previous, streaming: { ...previous.streaming, enabled } } });
      setFork(settings);
    } catch (error) {
      setFork(previous);
      app.notifyError(error);
    }
  };

  const connectionText = connection === "ready" ? L.ready : connection === "error" ? `${L.error}: ${connectionError?.message ?? ""}` : L.connecting;
  return (
    <div class="grid gap-3 p-3 text-foreground" data-ii-launcher="">
      <div class="grid gap-1">
        <h2 class="text-sm font-extrabold">{L.title}</h2>
        <p class="text-xs leading-relaxed text-muted-foreground">{L.subtitle}</p>
      </div>
      <Button className="w-full" onClick={onOpen}>{L.open}</Button>
      {fork ? (
        <label class="flex items-center justify-between gap-3 rounded-md bg-card px-3 py-2">
          <span class="grid gap-0.5">
            <span class="text-xs font-bold">{L.streaming}</span>
            <span class="text-2xs text-muted-foreground">{L.streamingHint}</span>
          </span>
          <Switch aria-label={L.streaming} checked={fork.streaming.enabled} onCheckedChange={(checked) => void toggleStreaming(checked)} />
        </label>
      ) : null}
      <section class="grid rounded-md bg-card px-3 py-2" role="status" aria-live="polite" aria-label={L.status}>
        <StatusRow label={L.backend} value={connectionText} tone={connection === "error" ? "danger" : connection === "ready" ? "success" : undefined} />
        <StatusRow label={L.imageProvider} value={!imageConnected ? L.notConnected : status?.generationProvider ?? "-"} tone={!imageConnected ? "warning" : undefined} />
        {status?.missingPermissions.length ? <StatusRow label={L.permissions} value={L.missing(status.missingPermissions.join(", "))} tone="warning" /> : null}
      </section>
    </div>
  );
}
