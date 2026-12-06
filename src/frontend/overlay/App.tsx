import type { ComponentChildren } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { DEFAULT_SETTINGS_SECTION, SETTINGS_GROUPS, SHELL_LABELS, type SettingsSection } from "./labels.js";
import { SettingsPage } from "./settings/index.js";
import type { FrontendStore } from "./store.js";
import {
  Button,
  IconButton,
  LayerStack,
  MenuIcon,
  OverlayEnvironmentContext,
  ToastHost,
  ToastProvider,
  ToastStore,
  XIcon,
  cn,
  useFocusTrap,
  useLayer
} from "./ui/index.js";
import { useIsMobile } from "./viewport.js";
import { AppContext, useApp, useAppState, type AppController } from "../state/app-state.js";

/** External navigation request (launchers may ask for a settings page). */
export type OverlayNavigation = { requestId: number; settings?: SettingsSection };

export type OverlayAppProps = {
  store: FrontendStore;
  app: AppController;
  layers: LayerStack;
  toasts: ToastStore;
  portal: () => HTMLElement | null;
  navigation: OverlayNavigation;
  onClose: () => void;
};

const SIDEBAR_WIDTH = 240;

/** Root of the overlay tree: providers + the settings shell. */
export function OverlayApp({ layers, toasts, portal, app, navigation, onClose }: OverlayAppProps) {
  useEffect(() => app.onNotice((notice) => toasts.show({ message: notice.message, tone: notice.tone, durationMs: notice.durationMs })), [app, toasts]);
  return (
    <AppContext.Provider value={app}>
      <OverlayEnvironmentContext.Provider value={{ layers, portal }}>
        <ToastProvider store={toasts}>
          <Shell navigation={navigation} onClose={onClose} />
          <ToastHost labels={{ stopTask: SHELL_LABELS.stopTask, closeNotification: SHELL_LABELS.closeNotification }} />
        </ToastProvider>
      </OverlayEnvironmentContext.Provider>
    </AppContext.Provider>
  );
}

function sectionLabel(section: SettingsSection): string {
  for (const group of SETTINGS_GROUPS) for (const item of group.items) if (item.id === section) return item.label;
  return SHELL_LABELS.appName;
}

function Shell({ navigation, onClose }: { navigation: OverlayNavigation; onClose: () => void }) {
  const app = useApp();
  const mobile = useIsMobile();
  const connection = useAppState((s) => s.connection);
  const connectionError = useAppState((s) => s.connectionError);
  const [section, setSection] = useState<SettingsSection>(navigation.settings ?? DEFAULT_SETTINGS_SECTION);
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    if (navigation.requestId && navigation.settings) {
      setSection(navigation.settings);
      setDrawerOpen(false);
    }
  }, [navigation.requestId]);

  const select = (id: SettingsSection) => {
    setSection(id);
    setDrawerOpen(false);
  };

  if (connection === "error") {
    return <ConnectionError message={connectionError?.message ?? ""} onRetry={() => void app.init()} onClose={onClose} />;
  }

  const page = <div class="min-h-0 flex-1 overflow-y-auto" data-workspace-scroll=""><SettingsPage section={section} /></div>;

  if (mobile) {
    return (
      <div class="flex h-full min-h-0 w-full flex-col bg-workspace-pane text-foreground" data-ii-am-shell="mobile">
        <header class="flex h-14 shrink-0 items-center gap-1 border-b border-border px-2">
          <IconButton label={SHELL_LABELS.sidebarToggle(SHELL_LABELS.settingsList)} aria-expanded={drawerOpen} onClick={() => setDrawerOpen(!drawerOpen)}><MenuIcon /></IconButton>
          <div class="min-w-0 flex-1 truncate px-1 text-sm font-extrabold">{sectionLabel(section)}</div>
          <IconButton label={SHELL_LABELS.close} onClick={onClose}><XIcon /></IconButton>
        </header>
        <main class="relative flex min-h-0 flex-1 flex-col">{page}</main>
        <MobileDrawer open={drawerOpen} label={SHELL_LABELS.settingsList} onClose={() => setDrawerOpen(false)}>
          <SettingsNavigation active={section} onSelect={select} />
        </MobileDrawer>
      </div>
    );
  }

  return (
    <div class="grid h-full min-h-0 w-full bg-workspace-pane text-foreground" style={{ gridTemplateColumns: `${SIDEBAR_WIDTH}px minmax(0,1fr)` }} data-ii-am-shell="desktop">
      <aside aria-label={SHELL_LABELS.settingsList} class="relative min-h-0 min-w-0 overflow-hidden border-r border-border bg-sidebar">
        <SettingsNavigation active={section} onSelect={select} />
      </aside>
      <section class="flex min-h-0 min-w-0 flex-col">
        <header class="flex h-12 shrink-0 items-center gap-2 border-b border-border px-3" data-workspace-header="">
          <div class="min-w-0 flex-1" />
          <IconButton label={SHELL_LABELS.close} onClick={onClose}><XIcon /></IconButton>
        </header>
        <div class="relative flex min-h-0 flex-1">{page}</div>
      </section>
    </div>
  );
}

function SettingsNavigation({ active, onSelect }: { active: SettingsSection; onSelect: (id: SettingsSection) => void }) {
  return (
    <div class="flex h-full min-h-0 flex-col">
      <div class="shrink-0 px-4.5 pt-4 pb-2 text-sm font-extrabold">{SHELL_LABELS.appName}</div>
      <nav class="min-h-0 flex-1 overflow-y-auto px-2.5 pb-4" aria-label={SHELL_LABELS.settings}>
        {SETTINGS_GROUPS.map((group) => (
          <section key={group.label} class="grid gap-1 pb-4">
            <h2 class="flex h-7.5 items-center px-2 text-3xs font-black uppercase text-muted-foreground">{group.label}</h2>
            <div class="grid gap-0.5">
              {group.items.map((item) => {
                const current = item.id === active;
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-settings-navigation-item={item.id}
                    aria-current={current ? "page" : undefined}
                    onClick={() => onSelect(item.id)}
                    class={cn(
                      "flex h-9 w-full items-center rounded-md px-2.5 text-left text-xs font-bold text-muted-foreground outline-none transition-colors hover:bg-surface-navigation-hover hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/55 max-md:h-11",
                      current && "bg-surface-navigation-selected text-selected-foreground hover:bg-surface-navigation-selected"
                    )}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </section>
        ))}
      </nav>
    </div>
  );
}

function ConnectionError({ message, onRetry, onClose }: { message: string; onRetry: () => void; onClose: () => void }) {
  return (
    <div class="grid h-full w-full place-items-center bg-workspace-pane p-6 text-foreground" data-connection-error="">
      <div class="grid max-w-120 justify-items-center gap-3 text-center">
        <h1 class="text-lg font-extrabold">{SHELL_LABELS.connectionFailed}</h1>
        <p class="text-xs text-muted-foreground" role="alert">{message}</p>
        <div class="flex gap-2">
          <Button onClick={onRetry}>{SHELL_LABELS.retry}</Button>
          <Button variant="ghost" onClick={onClose}>{SHELL_LABELS.close}</Button>
        </div>
      </div>
    </div>
  );
}

function MobileDrawer({ open, label, onClose, children }: { open: boolean; label: string; onClose: () => void; children: ComponentChildren }) {
  const panel = useRef<HTMLDivElement>(null);
  useLayer(open, onClose);
  useFocusTrap(panel, open);
  if (!open) return null;
  return (
    <div class="fixed inset-0 z-90">
      <button type="button" tabIndex={-1} aria-label={SHELL_LABELS.sidebarClose(label)} class="absolute inset-0 bg-black/50" onClick={onClose} />
      <div ref={panel} role="dialog" aria-modal="true" aria-label={label} class="absolute inset-y-0 left-0 flex w-[min(320px,86%)] flex-col bg-sidebar shadow-2xl animate-mobile-workspace-in">
        {children}
      </div>
    </div>
  );
}
