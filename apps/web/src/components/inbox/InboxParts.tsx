/**
 * The parts of an inbox card the Inbox page and a card's page draw: its state's chip, the runs that sent it back, a tick's try and a
 * refusal.
 */
import { Link } from '@tanstack/react-router';
import { type CardState, type InboxEntry } from '../../lib/api/inbox.ts';
import { triedLine, type CardRefusal } from '../../lib/inbox';
import { instantWords } from 'ui/facts/instant';
import { container } from 'ui/facts/meaning';
import { CARD_WORDS } from '../../lib/words';
import { FailureBox, useNow } from 'ui/parts';
import { Body } from 'ui/ds';
import { namespaceOf } from '@/lib/factories';
import { RefusalBox } from '../remedy/RefusalBox';

/**
 * A card's state as a chip: its word (`CARD_WORDS`), drawn in its hue's tonal form, and its sentence on hover. `data-card-state` is the
 * state the chip was drawn for, so a check reads it without reading a colour.
 */
export function CardStateChip({ state }: { state: CardState }) {
  const { word, title, hue } = CARD_WORDS[state];
  return (
    <Body
      size="small"
      component="span"
      data-card-state={state}
      title={title}
      className={`inline-flex items-center whitespace-nowrap px-1.5 py-0.5 font-mono leading-none ${container[hue]}`}
    >
      {word}
    </Body>
  );
}

/** The runs that sent a card back to the inbox, each linked to its page, whose page says why: the card's history, beside its runs. */
export function SentBackBy({ runs }: { runs: readonly string[] }) {
  return (
    <Body size="medium" colorRole="on-surface-variant" data-sent-back-by className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
      <span>Sent back by</span>
      {runs.map((id, i) => (
        <span key={id}>
          <Link to="/runs/$runId" params={{ runId: id }} className="font-mono break-all underline underline-offset-2">
            {id}
          </Link>
          {i < runs.length - 1 && ','}
        </span>
      ))}
    </Body>
  );
}

/**
 * The tick's last try of a queued card's start, which did not start it (`triedLine`): refused, in amber — it stays queued and waits for
 * you; failed otherwise, muted — the tick tries it again on the next pass.
 */
export function Tried({ entry }: { entry: InboxEntry & { tried: NonNullable<InboxEntry['tried']> } }) {
  const { refused } = entry.tried;
  const now = useNow(60_000);
  const line = triedLine(entry, instantWords(new Date(entry.tried.at), new Date(now)));
  if (refused)
    return (
      <FailureBox data-tried="refused">
        <Body size="small" className="break-words">
          {line}
        </Body>
      </FailureBox>
    );
  return (
    <Body size="small" data-tried="failed" className="border border-outline-variant px-3 py-2 break-words text-on-surface-variant">
      {line}
    </Body>
  );
}

const NOT_DONE: Record<CardRefusal['action'], string> = {
  start: 'Not started',
  remove: 'Not removed',
  queue: 'Not queued',
  unqueue: 'Not taken off the queue',
  from: 'Its runs to read not changed',
  resend: 'Not sent on',
};

/**
 * What a start, a drop, a queue or its taking back, a `from:` set, or a card sent on, was refused with, its ways out to press.
 * @param props.refusal The refusal and the card it is about; null for none.
 * @param props.onDone Called once a way out went.
 */
export const Refused = ({ refusal, onDone }: { refusal: CardRefusal | null; onDone: () => void }) => (
  <RefusalBox
    refusal={refusal}
    not={refusal === null ? '' : NOT_DONE[refusal.action]}
    of={refusal?.action ?? ''}
    namespace={namespaceOf(refusal?.entry.factory)}
    onDone={onDone}
  />
);
