/**
 * Nemia's chat as a page of its own, which the panel's `Open as a page` control leads to: the same panel (`ChatPanel`), full-bleed, the
 * talk filling the frame. Her face in the rail shows the page is hers and opens no side sheet over it — the page is the panel. It reads
 * the frame's one holder of her chat (`NemiaChatProvider`), so coming here from another page opens no stream of its own.
 */
import { createFileRoute } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { ChatPanel } from '@/components/nemia/chat/ChatPanel';
import { ScanLines } from '@/components/look';
import { frameRunsQuery } from '@/components/nav/nav';
import { FRAME_EDGE } from '@/lib/classes';
import { nemiaQuery } from '@/lib/api/nemia';
import { presenceOf } from '@/lib/chatFollowing';
import { atWork } from '@/lib/footer';
import { useNemiaChat } from '@/lib/useNemiaChat';
import { useNow } from 'ui/parts';

export const Route = createFileRoute('/chat')({ component: ChatPage, staticData: { frame: 'bleed', ownsChat: true } });

/** The chat, the whole page: her panel over the look's scan lines, as the board's other full-bleed pages stand. */
function ChatPage() {
  const chat = useNemiaChat();
  const nemia = useQuery(nemiaQuery).data;
  const open = useQuery(frameRunsQuery(Route.fullPath)).data;
  const now = new Date(useNow(30_000));
  const presence = presenceOf(chat.state.presence, chat.kept.length > 0, open?.counts.waiting ?? 0, chat.state.events);

  return (
    <ScanLines className="flex min-h-0 flex-1 flex-col">
      <div data-chat-page className={`flex min-h-0 flex-1 flex-col py-4 ${FRAME_EDGE}`}>
        <ChatPanel
          chat={chat}
          nemia={nemia}
          presence={presence}
          atWork={open ? atWork(open).sessions : 0}
          now={now}
          mode="page"
          onClose={() => undefined}
        />
      </div>
    </ScanLines>
  );
}
