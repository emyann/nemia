/**
 * The talk of Nemia's chat: the family's talk (`conversation/Talk`) fed her events through her own adapter (`chatItems`), under the `chat`
 * prefix every page of hers reads. What is hers and hers alone is the ask — its actions, one question's form or the flow of several, as
 * `drawnAsk` says — a step of a run her words link to, drawn as the run's page's own part for it (`ChatBrought`), and a proposal they link
 * to, drawn as the proposal page's own part (`ChatProposal`): each drawn through the family's one escape hatch (`drawOwn`). And the two
 * labels her log is read by. The line over what is new, the jump pill, the read mark's sentinel and the scroll that follows her latest are
 * the family's.
 */
import { chatItems, drawnAsk, newFrom, readableFrom, type ChatAsk as Ask, type ChatOwn } from '@/lib/chatFollowing';
import type { AskPick, ChatEvent } from '@/lib/api/chat';
import type { ChatAnswering } from '@/lib/useNemiaChat';
import { Talk } from '@/components/conversation/Talk';
import { ChatAsk } from './ChatAsk';
import { ChatAskMany } from './ChatAskMany';
import { ChatBrought } from './ChatBrought';
import { ChatProposal } from './ChatProposal';
import { ChatActions } from './ChatActions';

/** The person's answer to an ask of hers, filed whole. */
type Answering = (id: string, picks: readonly AskPick[]) => void;

/**
 * An ask of hers, drawn as `drawnAsk` says: the proposal's actions, one question's form, or the flow of several. A permission is
 * always the form, the one part that draws what the SDK said of the call.
 */
function Asked({ ask, answering, onAnswer }: { ask: Ask; answering?: ChatAnswering; onAnswer: Answering }) {
  const drawn = ask.kind === 'permission' ? 'form' : drawnAsk(ask.questions);
  if (drawn === 'many') return <ChatAskMany ask={ask} answering={answering} onAnswer={onAnswer} />;
  if (drawn === 'actions') return <ChatActions ask={ask} answering={answering} onAnswer={onAnswer} />;
  return <ChatAsk ask={ask} answering={answering} onAnswer={onAnswer} />;
}

/** The talk: what `events` holds on the family's shape, with the new line, the jump pill, the read mark and her asks answered. */
export function ChatTalk({
  events,
  unread,
  onRead,
  answers,
  onAnswer,
}: {
  events: readonly ChatEvent[];
  unread: number;
  onRead: (through: string) => void;
  answers: ReadonlyMap<string, ChatAnswering>;
  onAnswer: Answering;
}) {
  return (
    <Talk
      items={chatItems(events)}
      marks="chat"
      label="Nemia's talk"
      backLabel="Earlier messages"
      newAt={newFrom(events, unread)}
      unread={unread}
      readable={readableFrom(events)}
      onRead={onRead}
      drawOwn={(own: ChatOwn) =>
        own.kind === 'brought' ? (
          <ChatBrought run={own.run} step={own.step} />
        ) : own.kind === 'brought-proposal' ? (
          <ChatProposal factory={own.factory} name={own.name} />
        ) : (
          <Asked ask={own} answering={answers.get(own.call)} onAnswer={onAnswer} />
        )
      }
    />
  );
}
