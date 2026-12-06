/**
 * SourcesService: the Lumiverse chats, characters and personas streaming mode reads (profile scope label, persona name).
 * Host reads are cached briefly; `invalidate` drops the cache after CHARACTER_EDITED / CHARACTER_DELETED.
 */
import { fail, RpcFailure } from "../rpc/errors.js";
import type { CharacterInfo, ChatInfo, PersonaInfo, SourcesService, SpindleHost } from "./types.js";
import { asArray, asRecord, errorMessage, str, TtlCache } from "./util.js";

export const SOURCES_CACHE_TTL_MS = 30_000;

function uniqueTrimmed(values: unknown[]): string[] {
  return [...new Set(values.map(str).filter(Boolean))];
}

export interface SourcesServiceDeps {
  host: SpindleHost;
  userId: string | undefined;
  now?: () => number;
}

export function createSourcesService(deps: SourcesServiceDeps): SourcesService {
  const { host, userId } = deps;
  const cache = new TtlCache<unknown>(SOURCES_CACHE_TTL_MS, 256, deps.now ?? Date.now);

  /** Bumped by invalidate(): a load that was in flight during an invalidation may predate the edit and is not cached. */
  let generation = 0;

  async function cached<T>(key: string, load: () => Promise<T>): Promise<T> {
    const hit = cache.get(key);
    if (hit !== undefined) return hit as T;
    const started = generation;
    const value = await load();
    return (started === generation ? cache.set(key, value) : value) as T;
  }

  function toChatInfo(dto: Record<string, unknown>): ChatInfo {
    const metadata = asRecord(dto.metadata);
    const group = metadata.group === true || metadata.group === 1;
    return {
      chatId: str(dto.id),
      characterId: str(dto.character_id),
      groupCharacterIds: group ? uniqueTrimmed(asArray(metadata.character_ids)) : [],
      personaId: str(metadata.persona_id) || null,
    };
  }

  function toPersonaInfo(dto: Record<string, unknown>): PersonaInfo {
    return { personaId: str(dto.id), name: str(dto.name) };
  }

  async function chatInfo(chatId: string): Promise<ChatInfo> {
    let dto: unknown;
    try {
      dto = await host.chats.get(chatId, userId);
    } catch (error) {
      throw new RpcFailure({ code: "provider-error", message: `Could not read chat ${chatId}: ${errorMessage(error)}`, retryable: true });
    }
    if (!dto) fail("not-found", `Chat not found: ${chatId}`, { detailCode: "CHAT_NOT_FOUND" });
    return toChatInfo(asRecord(dto));
  }

  async function activePersona(): Promise<PersonaInfo | null> {
    try {
      const active = await host.personas.getActive(userId);
      const dto = active ?? (await host.personas.getDefault(userId));
      return dto ? toPersonaInfo(asRecord(dto)) : null;
    } catch {
      return null;
    }
  }

  return {
    async getCharacter(characterId) {
      const id = str(characterId);
      return cached(`char:${id}`, async (): Promise<CharacterInfo> => {
        let dto: unknown;
        try {
          dto = await host.characters.get(id, userId);
        } catch (error) {
          throw new RpcFailure({ code: "provider-error", message: `Could not read character ${id}: ${errorMessage(error)}`, retryable: true });
        }
        if (!dto) fail("not-found", `Character not found: ${id}`, { detailCode: "CHARACTER_NOT_FOUND" });
        const r = asRecord(dto);
        return { characterId: str(r.id), name: str(r.name) };
      });
    },

    async getActiveChat() {
      try {
        const dto = await host.chats.getActive(userId);
        return dto ? toChatInfo(asRecord(dto)) : null;
      } catch {
        return null;
      }
    },

    getChat: (chatId) => chatInfo(str(chatId)),

    async getActivePersona(chatId) {
      if (chatId) {
        const chat = await chatInfo(chatId).catch(() => null);
        if (chat?.personaId) {
          const dto = await host.personas.get(chat.personaId, userId).catch(() => null);
          if (dto) return toPersonaInfo(asRecord(dto));
        }
      }
      return activePersona();
    },

    invalidate(characterId) {
      generation += 1;
      if (!characterId) cache.clear();
      else cache.delete(`char:${characterId}`);
    },
  };
}
