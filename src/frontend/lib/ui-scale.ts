/**
 * Lumiverse UI scale support.
 *
 * Lumiverse zooms <body> by `--lumiverse-ui-scale` (frontend/src/theme/reset.css; `scale` transform on Linux desktop).
 * Inside that zoom layer two pixel spaces exist:
 *   rendered px - `getBoundingClientRect()`, `event.clientX/Y`, `window.innerWidth/innerHeight`
 *   layout px   - what inline `left/top/width/height` and CSS lengths mean
 * Mixing them places floating content off by exactly the scale factor. Browsers also differ in whether zoomed
 * elements report rendered px at all, so the factor is measured with a probe instead of read from the variable.
 */

export interface FixedFrame {
  /** Rendered px per layout px. */
  scale: number;
  /** Rendered position of the containing block's origin (what `left:0; top:0` resolves to). */
  originX: number;
  originY: number;
  /** Visible viewport size, in layout px, measured from the origin. */
  width: number;
  height: number;
}

const PROBE = 1000;

function validScale(value: number): number {
  return Number.isFinite(value) && value > 0.05 ? value : 1;
}

/** The CSS variable value (no measurement); 1 when unset. */
export function cssUiScale(doc: Document = document): number {
  try {
    const view = doc.defaultView;
    const raw = view?.getComputedStyle(doc.documentElement).getPropertyValue("--lumiverse-ui-scale") ?? "";
    return validScale(Number.parseFloat(raw));
  } catch {
    return 1;
  }
}

/**
 * Measures the frame that `position: fixed` content appended to `parent` is laid out in: a hidden fixed probe is
 * inserted, measured and removed. Falls back to the CSS variable when the probe cannot be measured (no layout).
 */
export function measureFixedFrame(parent: Element): FixedFrame {
  const doc = parent.ownerDocument;
  const view = doc.defaultView;
  const innerWidth = view?.innerWidth ?? 0;
  const innerHeight = view?.innerHeight ?? 0;
  let scale = 0;
  let originX = 0;
  let originY = 0;
  try {
    const probe = doc.createElement("div");
    probe.setAttribute("aria-hidden", "true");
    probe.style.cssText = `position:fixed;left:0;top:0;width:${PROBE}px;height:${PROBE}px;visibility:hidden;pointer-events:none;margin:0;padding:0;border:0;`;
    parent.appendChild(probe);
    const rect = probe.getBoundingClientRect();
    probe.remove();
    if (rect.width > 0) {
      scale = rect.width / PROBE;
      originX = rect.left;
      originY = rect.top;
    }
  } catch {
    scale = 0;
  }
  if (!(scale > 0)) {
    scale = cssUiScale(doc);
    originX = 0;
    originY = 0;
  }
  scale = validScale(scale);
  return {
    scale,
    originX,
    originY,
    width: Math.max(0, (innerWidth - originX) / scale),
    height: Math.max(0, (innerHeight - originY) / scale)
  };
}

export interface LayoutRect { top: number; bottom: number; left: number; right: number; width: number; height: number }

/** A rendered rect (getBoundingClientRect) converted into the frame's layout px. */
export function toFrameRect(rect: { top: number; left: number; width: number; height: number }, frame: FixedFrame): LayoutRect {
  const left = (rect.left - frame.originX) / frame.scale;
  const top = (rect.top - frame.originY) / frame.scale;
  const width = rect.width / frame.scale;
  const height = rect.height / frame.scale;
  return { top, left, width, height, bottom: top + height, right: left + width };
}

/**
 * Rendered px per layout px for an element: its rendered width over its layout width when the element is wide enough
 * for the ratio to be precise, else the CSS variable.
 */
export function elementScale(element: HTMLElement): number {
  try {
    const layout = element.offsetWidth;
    const rendered = element.getBoundingClientRect().width;
    if (layout >= 100 && rendered > 0) return validScale(rendered / layout);
  } catch {
    // fall through
  }
  return cssUiScale(element.ownerDocument);
}
