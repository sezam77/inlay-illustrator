/**
 * Lazy registration of the streaming-mode display hook (installed by src/backend.ts). Anything that turns streaming
 * mode on calls `ensureRenderHook()`; the installer runs once.
 */
let installer: (() => void) | null = null;
let wanted = false;

export function setRenderHookInstaller(install: () => void): void {
  installer = install;
  if (wanted) install();
}

export function ensureRenderHook(): void {
  wanted = true;
  installer?.();
}
