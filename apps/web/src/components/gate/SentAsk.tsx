/**
 * A person's ask that is sent and that the run has not picked up yet, drawn where its action was: one word with the look's wait before it
 * (`SentWord`), and on a step's own surface its name, that word and what happens next (`SentAsk`). Nothing here is left to press. Nothing
 * moves but the wait's own glyph: the action was there, and it goes when the run picks the ask up.
 */
import { Pending } from '@/components/look';
import { Body, Tag } from '@/components/ui/ds';
import type { Sent } from '@/lib/sent';
import { PERSON } from '@/lib/words';

/** The one word of an ask that is sent, with the look's wait before it, where a row or a card had its action. */
export function SentWord() {
  return (
    <span data-sent className="inline-flex items-center gap-1.5">
      <Pending size={14} />
      {PERSON['answer-sent'].rail}
    </span>
  );
}

/**
 * An ask that is sent, on its step's own surface: the step, `sent`, and what happens next.
 * @param props.sent The ask: its step and what it means.
 */
export function SentAsk({ sent }: { sent: Sent }) {
  return (
    <div data-sent-ask={sent.step} className="min-w-0 space-y-1">
      <div className="flex flex-wrap items-center gap-2">
        <Body size="medium" component="strong" className="min-w-0 break-words font-medium">
          {sent.step}
        </Body>
        <Tag variant="outlined" className="uppercase">
          {PERSON['answer-sent'].rail}
        </Tag>
      </div>
      <Body size="medium" colorRole="on-surface-variant" className="m-0 break-words">
        {sent.said}
      </Body>
    </div>
  );
}
