/**
 * Service factory: everything per user (`createServices(host, userId)`), plus a per-user registry so queues and caches are
 * shared by all requests of one user.
 */
import { createEventBus } from "./events.js";
import { createImageService } from "./images.js";
import { createRunLog } from "./run-log.js";
import { createSourcesService } from "./sources.js";
import { createStorageService } from "./storage.js";
import type { BackendServices, SpindleHost } from "./types.js";
import { createForkServices, wrapImageService } from "../fork/services.js";

export * from "./types.js";
export { createEventBus } from "./events.js";
export { createImageService } from "./images.js";
export { createRunLog } from "./run-log.js";
export { createSourcesService } from "./sources.js";
export { createStorageService } from "./storage.js";

export function createServices(host: SpindleHost, userId: string | undefined): BackendServices {
  const events = createEventBus(host, userId);
  const log = createRunLog({ events, host });
  const storage = createStorageService(host, userId, { events, log });
  const loadConfig = () => storage.loadConfig();
  // Streaming settings, prompt inspector, review gate, character profiles.
  const fork = createForkServices({ storage, events, log });
  const images = wrapImageService(createImageService({ host, userId, loadConfig, log }), fork);
  const sources = createSourcesService({ host, userId });
  return { host, userId, storage, images, sources, events, log, fork };
}

export interface ServicesRegistry {
  /** Services of a user (created on first use). `undefined` = the extension owner (user-scoped extensions). */
  get(userId: string | undefined): BackendServices;
  /** Every user with services (for broadcast invalidation). */
  all(): BackendServices[];
}

export function createServicesRegistry(host: SpindleHost, factory: (host: SpindleHost, userId: string | undefined) => BackendServices = createServices): ServicesRegistry {
  const byUser = new Map<string, BackendServices>();
  const get = (userId: string | undefined) => {
    const key = userId ?? "";
    let services = byUser.get(key);
    if (!services) byUser.set(key, (services = factory(host, userId)));
    return services;
  };
  return { get, all: () => [...byUser.values()] };
}
