/**
 * Fork chat-side surfaces (body-level, independent of the overlay):
 * - Image prompt review dialog (review gate of the analyzer pipeline and of streaming mode).
 * - A small menu on streaming-mode images / placeholders: render again, copy prompt, open image.
 */
import { render } from "preact";
import { useEffect, useState } from "preact/hooks";
import type { ImageReviewRequest } from "../../shared/contract/fork.js";
import type { AppController } from "../state/app-state.js";
import { measureFixedFrame } from "../lib/ui-scale.js";

const HOST_CLASS = "ii-am-root ii-fork-host";
const ITEM_SELECTOR = ".inlay-stream-image, .inlay-stream-placeholder";

interface MenuState {
  x: number;
  y: number;
  chatId: string;
  messageId: string;
  index: number;
  prompt: string;
  url: string;
  state: string;
}

export function installForkChatSide(app: AppController, options: { getActiveChatId: () => string }): () => void {
  const doc = document;
  const root = doc.createElement("div");
  root.className = HOST_CLASS;
  // Interface size as the overlay frame (overlay.css): zoomed as a whole, own lengths divided by the zoom.
  const Z = "var(--ii-am-frame-zoom)";
  root.style.cssText = [
    "--ii-am-text-scale:1", "--ii-am-frame-zoom:var(--ii-am-zoom,var(--lumiverse-font-scale,1))", `zoom:${Z}`,
    "position:fixed", "left:0", `top:calc(var(--app-window-controls-overlay-top,0px) / ${Z})`, "z-index:9997", "pointer-events:none",
    `width:calc(var(--app-scaled-viewport-width,100vw) / ${Z})`, `height:calc((var(--app-scaled-viewport-height,100dvh) - var(--app-window-controls-overlay-top,0px)) / ${Z})`,
    // Fixed children (dialog, menu) are laid out against this box, below the host title bar.
    "contain:layout",
    "background:transparent", "overflow:visible",
  ].join(";");
  doc.body.appendChild(root);

  let setMenu: ((menu: MenuState | null) => void) | null = null;

  const onClick = (event: MouseEvent) => {
    const target = event.target as Element | null;
    if (!target || typeof target.closest !== "function") return;
    if (root.contains(target)) return;
    const item = target.closest(ITEM_SELECTOR);
    if (!item) return;
    const bubble = item.closest("[data-message-id]");
    const messageId = bubble?.getAttribute("data-message-id") ?? "";
    const chatId = options.getActiveChatId();
    if (!bubble || !messageId || !chatId) return;
    const state = item.getAttribute("data-inlay-stream-state") ?? "done";
    if (state === "queued" || state === "rendering" || state === "review") return;
    const items = [...bubble.querySelectorAll(ITEM_SELECTOR)];
    const index = items.indexOf(item);
    if (index < 0) return;
    event.preventDefault();
    event.stopPropagation();
    const img = item.querySelector("img");
    // Click position (rendered px) -> the host's fixed frame (layout px; Lumiverse UI scale).
    const frame = measureFixedFrame(root);
    setMenu?.({
      x: (event.clientX - frame.originX) / frame.scale,
      y: (event.clientY - frame.originY) / frame.scale,
      chatId,
      messageId,
      index,
      prompt: img?.getAttribute("title") ?? "",
      url: img?.getAttribute("src") ?? "",
      state,
    });
  };
  doc.addEventListener("click", onClick, true);

  render(<ForkHost app={app} registerMenu={(fn) => (setMenu = fn)} />, root);

  return () => {
    doc.removeEventListener("click", onClick, true);
    render(null, root);
    root.remove();
  };
}

function ForkHost({ app, registerMenu }: { app: AppController; registerMenu: (fn: (menu: MenuState | null) => void) => void }) {
  const [reviews, setReviews] = useState<ImageReviewRequest[]>([]);
  const [menu, setMenu] = useState<MenuState | null>(null);
  useEffect(() => registerMenu(setMenu), []);
  useEffect(() => {
    let alive = true;
    const load = () => app.call("fork.review.list", {}).then(({ reviews: list }) => alive && setReviews(list)).catch(() => undefined);
    void load();
    const off = app.client.on("fork.review.changed", ({ reviews: list }) => setReviews(list));
    const offBreak = app.client.onStreamBreak(() => void load());
    return () => {
      alive = false;
      off();
      offBreak();
    };
  }, [app]);
  return (
    <>
      {reviews.length ? <ReviewDialog app={app} reviews={reviews} /> : null}
      {menu ? <StreamMenu app={app} menu={menu} onClose={() => setMenu(null)} /> : null}
    </>
  );
}

/* ------------------------------------------------------------------------------------------------
 * Review dialog
 * ---------------------------------------------------------------------------------------------- */

function ReviewDialog({ app, reviews }: { app: AppController; reviews: ImageReviewRequest[] }) {
  const review = reviews[0]!;
  const [prompt, setPrompt] = useState(review.prompt);
  const [negative, setNegative] = useState(review.negativePrompt);
  const [characters, setCharacters] = useState(review.characters);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setPrompt(review.prompt);
    setNegative(review.negativePrompt);
    setCharacters(review.characters);
    setBusy(false);
  }, [review.reviewId]);

  const resolve = async (action: "send" | "skip") => {
    setBusy(true);
    try {
      await app.call("fork.review.resolve", action === "send" ? { reviewId: review.reviewId, action, prompt, negativePrompt: negative, characters } : { reviewId: review.reviewId, action });
    } catch (caught) {
      app.notifyError(caught);
      setBusy(false);
    }
  };
  const sendAll = async () => {
    setBusy(true);
    try {
      await app.call("fork.review.resolve", { reviewId: review.reviewId, action: "send", prompt, negativePrompt: negative, characters });
      for (const other of reviews.slice(1)) await app.call("fork.review.resolve", { reviewId: other.reviewId, action: "send" });
    } catch (caught) {
      app.notifyError(caught);
      setBusy(false);
    }
  };
  const area = "w-full resize-y rounded-md border-0 bg-input px-3 py-2 font-mono text-2xs leading-relaxed text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring/55";
  return (
    <div class="pointer-events-auto fixed inset-0 grid place-items-center bg-black/55 p-4" role="dialog" aria-modal="true" aria-label="Review image prompt"
      onKeyDown={(e) => {
        if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && !busy) {
          e.preventDefault();
          void resolve("send");
        }
      }}>
      <div class="grid max-h-full w-[min(760px,100%)] gap-3 overflow-auto rounded-lg bg-popover p-5 text-popover-foreground shadow-2xl">
        <div class="flex items-center gap-2">
          <h2 class="text-sm font-extrabold">Review image prompt</h2>
          <span class="rounded bg-secondary px-1.5 py-0.5 text-2xs font-bold">{review.purpose}</span>
          <span class="text-2xs text-muted-foreground">{`${review.width}×${review.height}`}</span>
          {reviews.length > 1 ? <span class="ml-auto text-2xs text-muted-foreground">{`1 of ${reviews.length} waiting`}</span> : null}
        </div>
        {review.sourceTag ? (
          <div class="grid gap-1">
            <span class="text-2xs font-bold text-muted-foreground">Tag the model wrote</span>
            <code class="rounded-md bg-surface-prompt-field p-2 text-2xs break-words whitespace-pre-wrap">{review.sourceTag}</code>
          </div>
        ) : null}
        <label class="grid gap-1">
          <span class="text-2xs font-bold text-muted-foreground">Prompt</span>
          <textarea class={area} rows={6} value={prompt} onInput={(e) => setPrompt((e.currentTarget as HTMLTextAreaElement).value)} />
        </label>
        <label class="grid gap-1">
          <span class="text-2xs font-bold text-muted-foreground">Negative prompt</span>
          <textarea class={area} rows={3} value={negative} onInput={(e) => setNegative((e.currentTarget as HTMLTextAreaElement).value)} />
        </label>
        {characters.map((c, i) => (
          <label key={i} class="grid gap-1">
            <span class="text-2xs font-bold text-muted-foreground">{`Character ${i + 1}`}</span>
            <textarea class={area} rows={3} value={c.prompt} onInput={(e) => {
              const value = (e.currentTarget as HTMLTextAreaElement).value;
              setCharacters((list) => list.map((x, j) => (j === i ? { ...x, prompt: value } : x)));
            }} />
          </label>
        ))}
        <div class="flex flex-wrap items-center justify-end gap-2 pt-1">
          <span class="mr-auto text-2xs text-muted-foreground">Ctrl+Enter sends</span>
          <button type="button" class="h-8 rounded-md bg-secondary px-3 text-xs font-bold hover:bg-accent disabled:opacity-50" disabled={busy} onClick={() => void resolve("skip")}>Skip</button>
          {reviews.length > 1 ? (
            <button type="button" class="h-8 rounded-md bg-secondary px-3 text-xs font-bold hover:bg-accent disabled:opacity-50" disabled={busy} onClick={() => void sendAll()}>Send all</button>
          ) : null}
          <button type="button" class="h-8 rounded-md bg-primary px-4 text-xs font-bold text-primary-foreground disabled:opacity-50" disabled={busy} onClick={() => void resolve("send")}>Send</button>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------------------------------------
 * Streamed image menu
 * ---------------------------------------------------------------------------------------------- */

function StreamMenu({ app, menu, onClose }: { app: AppController; menu: MenuState; onClose: () => void }) {
  useEffect(() => {
    const close = (event: Event) => {
      if (event instanceof KeyboardEvent && event.key !== "Escape") return;
      onClose();
    };
    const timer = setTimeout(() => {
      document.addEventListener("pointerdown", close);
      document.addEventListener("keydown", close);
    }, 0);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, []);
  const reroll = async () => {
    onClose();
    try {
      await app.call("fork.stream.reroll", { chatId: menu.chatId, messageId: menu.messageId, index: menu.index });
      app.notify({ tone: "info", message: "Rendering the illustration again…" });
    } catch (caught) {
      app.notifyError(caught);
    }
  };
  const item = "flex h-8 w-full items-center px-3 text-left text-xs hover:bg-accent";
  const left = Math.max(8, menu.x - 4);
  const top = Math.max(8, menu.y - 4);
  return (
    <div class="pointer-events-auto fixed grid min-w-44 overflow-hidden rounded-lg bg-popover py-1 text-popover-foreground shadow-2xl" style={{ left: `${left}px`, top: `${top}px` }} role="menu"
      onPointerDown={(e) => e.stopPropagation()}>
      <button type="button" role="menuitem" class={item} onClick={() => void reroll()}>Render again</button>
      {menu.prompt ? (
        <button type="button" role="menuitem" class={item} onClick={() => {
          void navigator.clipboard?.writeText(menu.prompt).catch(() => undefined);
          onClose();
        }}>Copy prompt</button>
      ) : null}
      {menu.url ? <a role="menuitem" class={item} href={menu.url} target="_blank" rel="noreferrer" onClick={() => onClose()}>Open image</a> : null}
    </div>
  );
}
