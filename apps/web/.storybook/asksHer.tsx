/**
 * What a story of a part that asks Nemia (`useAskNemia`) is drawn in: her sheet's holder, and a chat of hers that reads nothing and
 * sends nothing, whose `ask` keeps the words it was given where the story's play reads them (`data-asked`, hidden).
 */
import { useState, type ReactNode } from 'react';
import { HerSheetProvider } from '../src/components/frame/HerSheet';
import { unreadChat } from '../src/lib/chatFollowing';
import { HeldChat, type ChatDraft, type NemiaChat } from '../src/lib/useNemiaChat';

/** Holds `children` under her sheet and a chat that only keeps what a page asked her. */
export function AsksHer({ children }: { children: ReactNode }) {
  const [draft, setDraft] = useState<ChatDraft | null>(null);
  const chat: NemiaChat = {
    state: unreadChat(false),
    sending: [],
    kept: [],
    resending: new Set(),
    answers: new Map(),
    stopping: null,
    draft,
    ask: (words) => setDraft((was) => ({ words, id: (was?.id ?? 0) + 1 })),
    send: () => undefined,
    answer: () => undefined,
    stop: () => undefined,
    sendKept: () => undefined,
    editKept: () => undefined,
    discardKept: () => undefined,
    markRead: () => undefined,
  };
  return (
    <HeldChat.Provider value={chat}>
      <HerSheetProvider>
        {children}
        <output data-asked hidden>
          {draft?.words}
        </output>
      </HerSheetProvider>
    </HeldChat.Provider>
  );
}
