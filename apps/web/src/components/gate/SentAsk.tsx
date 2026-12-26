/**
 * A person's ask that is sent and that the run has not picked up yet, drawn where its action was: the button that was pressed, greyed, with
 * the look's wait before its verb (`SentPress`), and on a step's own surface its name, its one word and what happens next (`SentAsk`). It
 * takes no press. Nothing moves but the wait's own glyph: the action was there, and it goes when the run picks the ask up.
 */
import { CutPress, Pending } from '@/components/look';
import { Body, Tag } from '@/components/ui/ds';
import type { Sent } from '@/lib/sent';
import { PERSON } from '@/lib/words';

/**
 * The button of an ask that is sent: its verb, disabled, the look's wait before it.
 * @param props.sent The ask: its step, its verb and what it means.
 */
export function SentPress({ sent }: { sent: Sent }) {
  return (
    <span title={sent.said} className="inline-flex shrink-0">
      <CutPress isDisabled data-sent={sent.step} aria-label={`${sent.face} ${sent.step}, ${PERSON['answer-sent'].rail}`}>
        <span className="flex items-center gap-1">
          <Pending size={16} />
          {sent.face}
        </span>
      </CutPress>
    </span>
  );
}

/** The one word of a run whose answer is sent, with the look's wait before it, on a row that lists what waits. */
export function SentWord() {
  return (
    <span data-sent className="inline-flex items-center gap-1.5">
      <Pending size={14} />
      {PERSON['answer-sent'].rail}
    </span>
  );
}

/**
 * An ask that is sent, on its step's own surface: the step, `sent`, what happens next, and its button (`SentPress`), under them where the
 * room is narrow and at their right where it is wide.
 * @param props.sent The ask: its step, its verb and what it means.
 */
export function SentAsk({ sent }: { sent: Sent }) {
  return (
    <div data-sent-ask={sent.step} className="@container/sent min-w-0">
      <div className="flex flex-col items-start gap-3 @md/sent:flex-row @md/sent:items-center @md/sent:justify-between">
        <div className="min-w-0 space-y-1">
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
        <SentPress sent={sent} />
      </div>
    </div>
  );
}
