import { Body, Button, Skeleton } from '@/components/ui/ds';
import { cn } from '@/components/ui/ds/utils';
import { CopyId, CutFrame, Glyph, MeaningTag, Reading, TextLink } from '@/components/look';
import { Actor } from '@/components/actor/Actor';
import { Instant } from '@/components/time/Instant';
import type { AuditEvent } from '@/lib/api/audit';
import { writeWords, writtenHref, writtenWords } from '@/lib/audit';

/** The answers that mean the api turned the caller away; any other failure is a write that failed. */
const REFUSED_CODES: readonly number[] = [401, 403, 415];

/**
 * A row's places, by the feed's own width (a container query). Narrow: the glyph, then the sentence, its time and its undo stacked
 * beside it. From 42rem: the time first, in a column of its own. From 64rem: the undo in a column at the right, level with the sentence.
 */
const ROW = cn(
  'grid items-start gap-x-3 gap-y-1 px-4 py-3',
  "grid-cols-[auto_minmax(0,1fr)] [grid-template-areas:'glyph_main''glyph_when''glyph_undo']",
  "@2xl:grid-cols-[6.5rem_auto_minmax(0,1fr)] @2xl:[grid-template-areas:'when_glyph_main''._._undo']",
  "@5xl:grid-cols-[6.5rem_auto_minmax(0,1fr)_minmax(0,24rem)] @5xl:[grid-template-areas:'when_glyph_main_undo']",
);

/** The object of a write: a link to its page where the board has one, else its name plain; nothing where it names none. */
function Written({ event }: { event: AuditEvent }) {
  const words = writtenWords(event.objectRef);
  if (words === '') return null;
  const link = writtenHref(event.objectRef, event.verb);
  return (
    <span data-audit-object className="min-w-0 break-words">
      {link === null ? words : <TextLink {...link}>{words}</TextLink>}
    </span>
  );
}

/**
 * One write, as a sentence: who made it, what they did and to what, with a tag where the api refused it or it failed; under it the
 * words they gave with it, and how to undo it where it can be undone.
 */
function AuditRow({ event }: { event: AuditEvent }) {
  const { glyph, did } = writeWords(event);
  const failed = event.responseStatus.status === 'Failure';
  return (
    <li
      data-audit={event.auditID}
      data-audit-endpoint={event.endpoint}
      className={cn(ROW, 'border-outline-variant border-t first:border-t-0')}
    >
      <Body size="small" component="span" colorRole="on-surface-variant" data-audit-when className="[grid-area:when] @2xl:pt-0.5">
        <Instant at={event.requestReceivedTimestamp} about="Written" />
      </Body>
      <span className="text-on-surface-variant [grid-area:glyph] pt-0.5">
        <Glyph name={glyph} size={16} />
      </span>
      <div className="flex min-w-0 flex-col gap-1.5 [grid-area:main]">
        <Body size="medium" component="p" className="flex min-w-0 flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
          <span data-audit-who className="min-w-0">
            {event.actor === undefined ? <span className="break-words">{event.user.username}</span> : <Actor actor={event.actor} />}
          </span>
          <span data-audit-what title={`${event.verb} ${event.endpoint}`}>
            {did}
          </span>
          <Written event={event} />
          {failed && (
            <MeaningTag hue="failure" data-audit-failure title={`Answered ${event.responseStatus.code}`}>
              {REFUSED_CODES.includes(event.responseStatus.code) ? 'refused' : 'failed'}
            </MeaningTag>
          )}
        </Body>
        {event.said !== undefined && (
          <Body
            size="small"
            component="blockquote"
            colorRole="on-surface-variant"
            data-audit-said
            className="border-outline-variant border-l-2 pl-2 break-words"
          >
            {event.said}
          </Body>
        )}
      </div>
      {event.takeBack !== undefined && (
        <div data-audit-undo className="flex min-w-0 flex-wrap items-baseline gap-x-2 [grid-area:undo]">
          <Body size="small" component="span" colorRole="on-surface-variant">
            Undo
          </Body>
          <CopyId id={event.takeBack.command} of="command" wrap />
        </div>
      )}
    </li>
  );
}

/**
 * The record of writes as a feed framed by the look's cut, newest first, one sentence each (`AuditRow`); under it a Show more where
 * the api has another page.
 * @param props.events The entries read so far.
 * @param props.more Asks for the next page where the api has one; absent on the last.
 * @param props.pending Whether the next page is being read.
 */
export function AuditFeed({ events, more, pending = false }: { events: readonly AuditEvent[]; more?: () => void; pending?: boolean }) {
  return (
    <div className="@container flex min-w-0 flex-col gap-4">
      <CutFrame size={24}>
        <ol aria-label="Audit log" data-audit-feed className="flex flex-col">
          {events.map((event) => (
            <AuditRow key={event.auditID} event={event} />
          ))}
        </ol>
      </CutFrame>
      {more !== undefined && (
        <div>
          <Button variant="outlined" size="xsmall" data-audit-more isDisabled={pending} onPress={more}>
            {pending ? 'Reading…' : 'Show more'}
          </Button>
        </div>
      )}
    </div>
  );
}

/** The record while it is read: the feed's frame and three rows. */
export function AuditReading() {
  return (
    <Reading label="Reading audit log…">
      <CutFrame size={24}>
        <div className="flex flex-col gap-px p-2">
          {[0, 1, 2].map((at) => (
            <Skeleton key={at} shape="rectangle" className="h-12" />
          ))}
        </div>
      </CutFrame>
    </Reading>
  );
}
