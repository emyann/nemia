import {
  ArrowUp,
  Check,
  Hand,
  KeyRound,
  MessageSquare,
  Pause,
  Pencil,
  Play,
  Plus,
  Radio,
  RotateCw,
  Send,
  Square,
  Tag,
  Trash2,
  Undo2,
  UserRound,
  X,
  type LucideIcon,
} from 'lucide-react';
import { actorWords } from 'objects';
import { Body, Button, Label, Skeleton } from '@/components/ui/ds';
import { cn } from '@/components/ui/ds/utils';
import { CopyId, CutFrame, MeaningTag, Moving, MovingGroup, Reading, TextLink } from '@/components/look';
import type { AuditEvent } from '@/lib/api/audit';
import { writtenHref } from '@/lib/audit';
import { auditBy, auditDays, auditSaid, type AuditMark, type AuditSaid } from '@/lib/auditWords';
import { instantWhole } from '@/lib/instant';
import { hairline, ringed } from '@/lib/meaning';
import { dayHeading } from '@/lib/runWords';
import { timeOfDay } from '@/lib/timeOfDay';
import { useNow } from '@/lib/useNow';

/** The glyph of each kind of thing done. */
const GLYPHS: Record<AuditMark, LucideIcon> = {
  add: Plus,
  approve: Check,
  change: Pencil,
  decline: X,
  hold: Hand,
  key: KeyRound,
  label: Tag,
  pause: Pause,
  person: UserRound,
  play: Play,
  remove: Trash2,
  report: Radio,
  retry: RotateCw,
  say: MessageSquare,
  send: Send,
  stop: Square,
  undo: Undo2,
  upgrade: ArrowUp,
};

/**
 * A row's columns by the page's room: on a phone the mark beside everything else; from a tablet the time in a column of its own before
 * it; on a wide page how to undo it in a column after.
 */
const ROW =
  'group relative grid grid-cols-[2rem_minmax(0,1fr)] gap-x-3 px-4 @lg/page:grid-cols-[4.5rem_2rem_minmax(0,1fr)] @lg/page:gap-x-4 @lg/page:px-6 @5xl/page:grid-cols-[4.5rem_2rem_minmax(0,1fr)_minmax(0,24rem)]';

/** The time a write was made, the day being its section's; the whole instant on hover. */
function Time({ at, className }: { at: string; className?: string }) {
  const date = new Date(at);
  return (
    <time dateTime={at} title={instantWhole(date)} className={cn('font-mono whitespace-nowrap', className)}>
      {timeOfDay(date)}
    </time>
  );
}

/** The mark on the line: filled for a person's write, an outline for an agent's, in the failure's hue for one that did not go through. */
function Mark({ said, person }: { said: AuditSaid; person: boolean }) {
  const Glyph = GLYPHS[said.mark];
  const drawn = said.ended !== null ? ringed.failure : person ? 'bg-inverse-surface text-inverse-on-surface' : hairline;
  return (
    <div className="row-span-2 flex flex-col items-center @5xl/page:row-span-1">
      <span aria-hidden data-audit-mark={said.mark} className={cn('mt-3 flex size-8 shrink-0 items-center justify-center', drawn)}>
        <Glyph className="size-4" />
      </span>
      <span aria-hidden className="-mb-3 w-px flex-1 bg-outline-variant group-last:hidden" />
    </div>
  );
}

/** What was written, by its name: a link to its page where the board has one, else the name plain. */
function Written({ event, name }: { event: AuditEvent; name: string }) {
  const link = writtenHref(event.objectRef, event.verb);
  if (link === null) return <span className="font-medium">{name}</span>;
  return (
    <TextLink {...link} className="font-medium underline decoration-outline">
      {name}
    </TextLink>
  );
}

/** One write: when, its mark, who did what to what, the words given with it, where it was made from, and how to undo it. */
function AuditRow({ event }: { event: AuditEvent }) {
  const said = auditSaid(event);
  const by = auditBy(event);
  const factory = event.objectRef?.namespace;
  const from = [by.through, factory === undefined ? null : `in ${factory}`].filter((part) => part !== null).join(' · ');
  return (
    <Moving as="li" moved="row" data-audit={event.auditID} data-audit-endpoint={event.endpoint} className={ROW}>
      <Body
        size="small"
        component="div"
        colorRole="on-surface-variant"
        className="row-span-2 hidden pt-5 @lg/page:block @5xl/page:row-span-1"
      >
        <Time at={event.requestReceivedTimestamp} />
      </Body>
      <Mark said={said} person={event.actor?.kind === 'user'} />
      <div className="flex min-w-0 flex-col gap-1.5 py-4">
        <Body size="large" component="p" data-audit-said className="[overflow-wrap:anywhere]">
          <span data-audit-who title={event.actor === undefined ? undefined : actorWords(event.actor)} className="font-medium">
            {by.who}
          </span>{' '}
          {said.done} {said.to} {said.name !== null && <Written event={event} name={said.name} />}
          {said.ended !== null && (
            <MeaningTag hue="failure" data-audit-failure className="ml-2">
              {said.ended}
            </MeaningTag>
          )}
        </Body>
        {event.message !== undefined && (
          <Body
            size="medium"
            component="blockquote"
            data-audit-message
            className="m-0 max-w-[80ch] border-l-2 border-outline pl-3 [overflow-wrap:anywhere]"
          >
            {event.message}
          </Body>
        )}
        <Body size="small" component="p" colorRole="on-surface-variant" className="[overflow-wrap:anywhere]">
          <Time at={event.requestReceivedTimestamp} className="mr-2 @lg/page:hidden" />
          <span data-audit-from>{from}</span>
        </Body>
      </div>
      {event.takeBack !== undefined && (
        <div
          data-audit-take-back
          title="Run this command to take it back, before what it asked for has started."
          className="col-start-2 flex min-w-0 flex-col gap-1 pb-4 @lg/page:col-start-3 @5xl/page:col-start-4 @5xl/page:pt-4"
        >
          <Label size="medium" component="span" className="text-on-surface-variant">
            To undo
          </Label>
          <CopyId id={event.takeBack.command} of="command" wrap />
        </div>
      )}
    </Moving>
  );
}

/**
 * The record of writes as a timeline, newest first: a framed list for each day, a row a write (`AuditRow`), and under them a Show more
 * where the api has another page, whose rows and days fade in under the last ones.
 * @param props.events The entries read so far.
 * @param props.more Asks for the next page where the api has one; absent on the last.
 * @param props.pending Whether the next page is being read.
 */
export function AuditFeed({ events, more, pending = false }: { events: readonly AuditEvent[]; more?: () => void; pending?: boolean }) {
  const now = new Date(useNow(60_000));
  return (
    <div className="flex flex-col gap-6">
      <MovingGroup>
        {auditDays(events).map(({ day, events: made }) => (
          <Moving as="section" moved="row" folds={false} key={day} data-audit-day={day} className="flex flex-col gap-2">
            <Label size="large" component="h2" className="text-on-surface-variant">
              {dayHeading(new Date(made[0]?.requestReceivedTimestamp ?? day), now)}
            </Label>
            <CutFrame size={24}>
              <ol className="m-0 list-none p-0 py-1">
                <MovingGroup>
                  {made.map((event) => (
                    <AuditRow key={event.auditID} event={event} />
                  ))}
                </MovingGroup>
              </ol>
            </CutFrame>
          </Moving>
        ))}
      </MovingGroup>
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

/** The record while it is read: a day's frame and three rows, each a mark and its line. */
export function AuditReading() {
  return (
    <Reading label="Reading audit log…">
      <CutFrame size={24}>
        <div className="flex flex-col gap-6 p-4 @lg/page:p-6">
          {[0, 1, 2].map((at) => (
            <div key={at} className="flex items-center gap-4">
              <Skeleton shape="rectangle" className="size-8 shrink-0" />
              <Skeleton shape="rectangle" className="h-6 w-full max-w-xl" />
            </div>
          ))}
        </div>
      </CutFrame>
    </Reading>
  );
}
