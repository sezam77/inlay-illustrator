/**
 * Interface size of the extension's own screens (overlay, zoom viewer, review dialog). They are zoomed as a whole by
 * `--ii-am-frame-zoom` = `--ii-am-zoom` (this preference) or Lumiverse's font scale. Stored per device (localStorage).
 */

export const ZOOM_STORAGE_KEY = "inlay-fork:interface-zoom";
export const ZOOM_PRESETS = [0.75, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2] as const;
/** "follow" = Lumiverse font scale; otherwise a zoom factor. */
export type ZoomPreference = "follow" | number;

function storage(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

export function readZoomPreference(): ZoomPreference {
  const raw = storage()?.getItem(ZOOM_STORAGE_KEY);
  const n = raw ? Number(raw) : Number.NaN;
  return Number.isFinite(n) && n >= 0.5 && n <= 3 ? n : "follow";
}

export function applyZoomPreference(pref: ZoomPreference, doc: Document = document): void {
  const style = doc.documentElement.style;
  if (pref === "follow") style.removeProperty("--ii-am-zoom");
  else style.setProperty("--ii-am-zoom", String(pref));
}

export function setZoomPreference(pref: ZoomPreference): void {
  const s = storage();
  if (pref === "follow") s?.removeItem(ZOOM_STORAGE_KEY);
  else s?.setItem(ZOOM_STORAGE_KEY, String(pref));
  applyZoomPreference(pref);
}

/** Lumiverse's current font scale (1 when unset). */
export function lumiverseFontScale(doc: Document = document): number {
  try {
    const n = Number.parseFloat(doc.defaultView?.getComputedStyle(doc.documentElement).getPropertyValue("--lumiverse-font-scale") ?? "");
    return Number.isFinite(n) && n > 0 ? n : 1;
  } catch {
    return 1;
  }
}

/** Applies the stored preference; returns the cleanup that removes it. */
export function installZoomPreference(doc: Document = document): () => void {
  applyZoomPreference(readZoomPreference(), doc);
  return () => doc.documentElement.style.removeProperty("--ii-am-zoom");
}
