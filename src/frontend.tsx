import type { SpindleFrontendContext } from "lumiverse-spindle-types";
import { render } from "preact";
import { CLEANUP_KEY, DRAWER_TAB_OPTIONS } from "./frontend/constants.js";
import { OVERLAY_ROOT_CLASS } from "./frontend/overlay/constants.js";
import { createOverlayController, type OverlayController } from "./frontend/overlay/controller.js";
import { LauncherPanel } from "./frontend/overlay/launcher.js";
import { FrontendStore } from "./frontend/overlay/store.js";
import { OVERLAY_CSS } from "./frontend/overlay/styles/index.js";
import { RpcClient, spindleTransport } from "./frontend/rpc/client.js";
import { AppController } from "./frontend/state/app-state.js";
import { watchConnection } from "./frontend/host-sync.js";
import { installForkChatSide } from "./frontend/fork/chat-side.js";
import { installZoomPreference } from "./frontend/fork/display.js";

/** Hides the host's drawer tab button while the overlay is open (the host drawer is layered above the overlay). */
const HOST_LAYERING_CSS = String.raw`
body:has(.ii-am-overlay[data-state="open"]) [data-app-root] button[class*="_drawerTab_"] {
  visibility: hidden !important;
}
`;

/** Handles exposed to tests. */
export type FrontendHandles = { app: AppController; client: RpcClient; overlay: OverlayController };
export type SetupOptions = { onReady?: (handles: FrontendHandles) => void };

export function setup(ctx: SpindleFrontendContext, options: SetupOptions = {}) {
  const previousCleanup = (globalThis as Record<string, unknown>)[CLEANUP_KEY];
  if (typeof previousCleanup === "function") previousCleanup();

  const client = new RpcClient(spindleTransport(ctx), { clientId: "ui" });
  const app = new AppController(client, { surface: "overlay" });
  const store = new FrontendStore();
  const removeOverlayStyle = ctx.dom.addStyle(OVERLAY_CSS);
  const removeLayeringStyle = ctx.dom.addStyle(HOST_LAYERING_CSS);

  function activeChatId(): string {
    try {
      return String(ctx.getActiveChat().chatId || "");
    } catch {
      return "";
    }
  }

  const overlay = createOverlayController(ctx, {
    store,
    app,
    onHostFallback: (kind, error) => {
      console.warn(`[Inlay Illustrator] overlay mount fell back to ${kind}:`, error);
    }
  });

  // The host drawer is layered above the app overlay (z-index 9992 > 9990): close it whenever the overlay opens.
  let overlayWasOpen = store.get().overlayOpen;
  const unsubOverlayDrawer = store.subscribe(() => {
    const open = store.get().overlayOpen;
    if (open && !overlayWasOpen) void app.call("session.closeHostDrawer", {}).catch(() => undefined);
    overlayWasOpen = open;
  });

  // Interface size of the extension screens, image prompt review dialog + menu on streaming-mode images.
  const removeZoomPreference = installZoomPreference();
  const removeChatSide = installForkChatSide(app, { getActiveChatId: activeChatId });

  // Launcher: the drawer tab is a status panel with the streaming switch and an "Open settings" button.
  const tab = ctx.ui.registerDrawerTab(DRAWER_TAB_OPTIONS);
  const launcherRoot = document.createElement("div");
  launcherRoot.className = OVERLAY_ROOT_CLASS;
  tab.root.replaceChildren(launcherRoot);
  render(<LauncherPanel app={app} onOpen={() => overlay.open()} />, launcherRoot);

  const unsubChatSwitched = ctx.events.on("CHAT_SWITCHED", (payload) => {
    const chatId = (payload as { chatId?: unknown } | null)?.chatId;
    store.set({ chatId: typeof chatId === "string" ? chatId : "" });
    void app.refreshStatus();
  });

  // Backend events sent while the page was disconnected are lost: re-read the state when the host connection is back,
  // and when the tab is shown again after a while (a failed handshake is retried instead).
  const unwatchConnection = watchConnection(ctx.events, app, document);

  void app.init();
  ctx.ready();
  options.onReady?.({ app, client, overlay });

  const cleanup = () => {
    unsubChatSwitched();
    unwatchConnection();
    unsubOverlayDrawer();
    removeChatSide();
    removeZoomPreference();
    overlay.destroy();
    render(null, launcherRoot);
    app.destroy();
    client.destroy();
    removeLayeringStyle();
    removeOverlayStyle();
    tab.destroy();
    if ((globalThis as Record<string, unknown>)[CLEANUP_KEY] === cleanup) {
      delete (globalThis as Record<string, unknown>)[CLEANUP_KEY];
    }
  };
  (globalThis as Record<string, unknown>)[CLEANUP_KEY] = cleanup;
  return cleanup;
}
