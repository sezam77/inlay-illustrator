/**
 * Lumiverse chat access for streaming mode: message views with swipes and swipe content read / write.
 * Host access only through the injected `SpindleHost`.
 */
import type { SpindleHost } from "../services/types.js";

export interface ChatMessageView {
  id: string;
  index: number;
  role: "system" | "user" | "assistant";
  isUser: boolean;
  /** Speaker name (group chats: the member character's name). */
  name: string;
  swipeId: number;
  swipes: string[];
  /** Active swipe content. */
  content: string;
  extra: Record<string, unknown>;
}

type RawMessage = {
  id?: unknown;
  index_in_chat?: unknown;
  role?: unknown;
  is_user?: unknown;
  name?: unknown;
  swipe_id?: unknown;
  swipes?: unknown;
  content?: unknown;
  extra?: unknown;
};

export function toMessageView(raw: RawMessage, fallbackIndex: number): ChatMessageView | null {
  const id = typeof raw.id === "string" ? raw.id : "";
  if (!id) return null;
  const isUser = raw.is_user === true;
  const role = raw.role === "system" || raw.role === "user" || raw.role === "assistant" ? raw.role : isUser ? "user" : "assistant";
  const content = typeof raw.content === "string" ? raw.content : "";
  const swipes = Array.isArray(raw.swipes) && raw.swipes.length ? raw.swipes.map((s) => (typeof s === "string" ? s : "")) : [content];
  const swipeId = Number.isSafeInteger(raw.swipe_id) && (raw.swipe_id as number) >= 0 && (raw.swipe_id as number) < swipes.length ? (raw.swipe_id as number) : 0;
  return {
    id,
    index: Number.isSafeInteger(raw.index_in_chat) ? (raw.index_in_chat as number) : fallbackIndex,
    role,
    isUser,
    name: typeof raw.name === "string" ? raw.name : "",
    swipeId,
    swipes,
    content,
    extra: raw.extra && typeof raw.extra === "object" && !Array.isArray(raw.extra) ? (raw.extra as Record<string, unknown>) : {},
  };
}

export async function loadMessages(host: SpindleHost, chatId: string): Promise<ChatMessageView[]> {
  const raw = (await host.chat.getMessages(chatId)) as unknown as RawMessage[];
  return (Array.isArray(raw) ? raw : []).flatMap((m, i) => {
    const v = toMessageView(m, i);
    return v ? [v] : [];
  });
}

/** Content of one swipe (active swipe: `content`, which mirrors `swipes[swipe_id]`). null when the swipe does not exist. */
export function swipeContent(view: ChatMessageView, swipeIndex: number): string | null {
  if (swipeIndex === view.swipeId) return view.content;
  return swipeIndex >= 0 && swipeIndex < view.swipes.length ? view.swipes[swipeIndex]! : null;
}

/**
 * Write the content of one swipe: the active swipe through `content`; another swipe through the whole `swipes` array
 * (the active content is re-derived from `swipes[swipe_id]`, so it does not change). `skipChunkRebuild` keeps the
 * host's memory chunks (display-only rewrite).
 */
export async function writeSwipeContent(host: SpindleHost, chatId: string, view: ChatMessageView, swipeIndex: number, content: string): Promise<void> {
  if (swipeIndex === view.swipeId) {
    await host.chat.updateMessage(chatId, view.id, { content, skipChunkRebuild: true });
    return;
  }
  const swipes = [...view.swipes];
  swipes[swipeIndex] = content;
  await host.chat.updateMessage(chatId, view.id, { swipes, skipChunkRebuild: true });
}
