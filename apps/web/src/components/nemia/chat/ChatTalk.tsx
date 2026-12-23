/**
 * The talk of Nemia's chat: the family's talk (`conversation/Talk`) fed her events through her own adapter (`chatItems`), under the `chat`
 * prefix every page of hers reads. What is hers and hers alone is the ask — its actions, one question's form or the flow of several, as
 * `drawnAsk` says — a step of a run her words link to, drawn as the run's page's own part for it (`ChatBrought`), and a proposal they link
 * to, drawn as the proposal page's own part (`ChatProposal`): each drawn through the family's one escape hatch (`drawOwn`). And the two
 * labels her log is read by. Words the person sent stand after her events until the api answers (`sendingItems`), and a line at the foot
 * says she is being reached or is answering (`herWait`): her chat's stream carries whole messages alone, so there is no part of one to
 * hand the family's `writing`. The line over what is new, the jump pill, the read mark's sentinel and the scroll that follows her
 * latest are the family's.
 */
import { chatItems, drawnAsk, herWait, herWaitRead, newFrom, readableFrom, type ChatAsk as Ask, type ChatOwn } from '@/lib/chatFollowing';
import type { AskPick, ChatEvent, ChatPresence } from '@/lib/api/chat';
import { sendingItems, type Sending } from '@/lib/chatSending';
import type { ChatAnswering } from '@/lib/useNemiaChat';
import { Talk } from '@/components/conversation/Talk';
import { ChatAsk } from './ChatAsk';
import { ChatAskMany } from './ChatAskMany';
import { ChatBrought } from './ChatBrought';
import { ChatProposal } from './ChatProposal';
import { ChatActions } from './ChatActions';

/** What the foot of her talk says is under way, by `herWait`: nothing for none. */
const WAITING = { none: null, reaching: 'Reaching her…', answering: 'Answering…' } as const;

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

/**
 * The talk: what `events` holds on the family's shape, then the words still being sent (`sending`), with the new line, the jump pill,
 * the read mark, what is under way and her asks answered.
 */
export function ChatTalk({
  events,
  sending,
  presence,
  onRead,
  answers,
  onAnswer,
}: {
  events: readonly ChatEvent[];
  sending: readonly Sending[];
  presence: ChatPresence;
  onRead: (through: string) => void;
  answers: ReadonlyMap<string, ChatAnswering>;
  onAnswer: Answering;
}) {
  const items = chatItems(events);
  return (
    <Talk
      items={[...items, ...sendingItems(sending)]}
      marks="chat"
      label="Nemia's talk"
      backLabel="Earlier messages"
      newAt={newFrom(events, presence.unread)}
      unread={presence.unread}
      readable={readableFrom(events)}
      onRead={onRead}
      waiting={WAITING[herWait(herWaitRead(presence, events, items))]}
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
