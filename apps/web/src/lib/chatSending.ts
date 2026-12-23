/**
 * The words a person sent Nemia that the api has not answered yet, which her talk shows as their own from the press: what one is
 * (`Sending`), what each learns was said before it (`knowing`), which of them still stand beside the events her chat holds
 * (`stillSending`), and how they are drawn (`sendingItems`).
 * Apart from `lib/chatOutbox.ts`, which keeps a message that did not go: a send in flight has neither failed nor been stored.
 *
 * Pure, so a node test proves each rule.
 */
import type { ChatEvent } from './api/chat.ts';
import type { ConversationItem } from './conversation.ts';

/**
 * Words sent and not answered: an id of this page's own, the words, when they were sent, and the ids of the person's messages her chat
 * held by then (`known`), none of which is these words taken.
 */
export type Sending = { id: string; text: string; at: string; known: ReadonlySet<string> };

/**
 * The ids of the person's own messages among `events`: what a new sending knows.
 * @param events Her chat's events, oldest first.
 */
export const personIds = (events: readonly ChatEvent[]) =>
  new Set(events.flatMap((event) => (event.kind === 'message' && event.from === 'person' ? [event.id] : [])));

/**
 * `sending` with the messages `ids` known to each: those are none of these words taken. Her history read while they are out brings what
 * was said before them, and another send taken is that send's own.
 * @param sending The words sent and not answered, oldest first.
 * @param ids The ids of the person's messages that settle none of them.
 */
export const knowing = (sending: readonly Sending[], ids: Iterable<string>) =>
  sending.map((one) => ({ ...one, known: new Set([...one.known, ...ids]) }));

/**
 * Those of `sending` that still stand: her stream may bring a message before its own send is answered, so one goes once a message of
 * the person's with its words, which it did not know, is among `events`. One message settles one sending, the oldest first.
 * @param sending The words sent and not answered, oldest first.
 * @param events Her chat's events, oldest first.
 */
export function stillSending(sending: readonly Sending[], events: readonly ChatEvent[]) {
  const settled = new Set<string>();
  return sending.filter((one) => {
    const taken = events.find(
      (event) =>
        event.kind === 'message' &&
        event.from === 'person' &&
        event.text === one.text &&
        !one.known.has(event.id) &&
        !settled.has(event.id),
    );
    if (taken !== undefined) settled.add(taken.id);
    return taken === undefined;
  });
}

/**
 * The words still being sent as items of the talk: the person's own bubble each, marked `sending`.
 * @param sending The words sent and not answered, oldest first.
 */
export const sendingItems = (sending: readonly Sending[]) =>
  sending.map(
    (one) =>
      ({
        kind: 'said',
        id: one.id,
        who: 'You',
        at: one.at,
        text: one.text,
        markdown: false,
        yours: true,
        links: [],
        sending: true,
      }) satisfies ConversationItem,
  );
