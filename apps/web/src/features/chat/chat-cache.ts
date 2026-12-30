import type { InfiniteData } from '@tanstack/react-query';
import type { ChatMessage, MessagesPage } from './chat-types';

export type ChatPages = InfiniteData<MessagesPage, string | undefined>;

/** History pages are newest first, so a live message goes to the front of the first page. */
export function addMessageToPages(old: ChatPages | undefined, message: ChatMessage): ChatPages | undefined {
  if (!old || old.pages.length === 0) return old;
  if (old.pages.some((page) => page.messages.some((m) => m.id === message.id))) return old;

  const [first, ...rest] = old.pages;
  if (!first) return old;
  return { ...old, pages: [{ ...first, messages: [message, ...first.messages] }, ...rest] };
}