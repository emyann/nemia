import { useState } from 'react';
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
import { actorWords, auditAt, isOutsideEdit } from 'objects';
import { Body, Disclosure, DisclosurePanel, DisclosureTrigger, Label, Skeleton } from '@/components/ui/ds';
import { cn } from '@/components/ui/ds/utils';
import {
  CopyId,
  CutFrame,
  DiffCount,
  DiffLines,
  MeaningTag,
  Moving,
  MovingGroup,
  PendingButton,
  Reading,
  TextLink,
} from '@/components/look';
import type { AuditEntry, AuditEvent, OutsideEdit } from '@/lib/api/audit';
import { writtenHref } from '@/lib/audit';
import { auditBy, auditDays, auditSaid, outsideSaid, type AuditMark, type AuditSaid } from '@/lib/auditWords';
import { markedRows, unifiedRows } from '@/lib/diffRows';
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

/** The time an entry was made, the day being its section's; the whole instant on hover, after `said` where it is another moment's. */
function Time({ at, said = '', className }: { at: string; said?: string; className?: string }) {
  const date = new Date(at);
  return (
    <time dateTime={at} title={`${said}${instantWhole(date)}`} className={cn('font-mono whitespace-nowrap', className)}>
      {timeOfDay(date)}
    </time>
  );
}

/**
 * The mark on the line: filled for a person's write, an outline for an agent's or an edit made outside Nemia, in the failure's hue for one
 * that did not go through.
 */
function Mark({ said, person }: { said: Pick<AuditSaid, 'mark' | 'ended'>; person: boolean }) {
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

/** What was written, by its name: a link to its page where the board has one that `verb` leaves, else the name plain. */
function Written({ of, verb, name }: { of: AuditEvent['objectRef']; verb: string; name: string }) {
  const link = writtenHref(of, verb);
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
          {[said.done, said.to].filter((part) => part !== '').join(' ')}{' '}
          {said.name !== null && <Written of={event.objectRef} verb={event.verb} name={said.name} />}
          {said.ended !== null && (
            <MeaningTag hue="failure" data-audit-failure className="ml-2">
              {said.ended}
            </MeaningTag>
          )}
        </Body>
        {event.words !== undefined && (
          <Body
            size="medium"
            component="blockquote"
            data-audit-words
            className="m-0 max-w-[80ch] border-l-2 border-outline pl-3 [overflow-wrap:anywhere]"
          >
            {event.words}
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
          className="col-start-2 flex min-w-0 flex-col gap-1 pb-4 @lg/page:col-start-3 @5xl/page:col-start-4 @5xl/page:pt-4"
        >
          <Label size="medium" component="span" className="text-on-surface-variant">
            To undo, run
          </Label>
          <CopyId id={event.takeBack.command} of="command" wrap />
        </div>
      )}
    </Moving>
  );
}

/** A file changed outside Nemia: its path, and what happened to it where it was not only changed. */
function FileName({ file: { path, change } }: { file: OutsideEdit['files'][number] }) {
  return (
    <Body size="small" component="span" className="min-w-0">
      <span className="font-mono [overflow-wrap:anywhere]">{path}</span>
      {change !== 'changed' && <span className="text-on-surface-variant"> {change}</span>}
    </Body>
  );
}

/** A file changed outside Nemia, its diff on a fold, closed at first and drawn only while open; a plain line where it has none. */
function OutsideFile({ file }: { file: OutsideEdit['files'][number] }) {
  const [open, setOpen] = useState(false);
  const counts = file.added !== undefined && file.removed !== undefined && (
    <Body size="small" component="span" className="shrink-0">
      <DiffCount added={file.added} removed={file.removed} />
    </Body>
  );
  if (file.diff === undefined || file.diff === '')
    return (
      <div data-audit-file={file.path} className="flex min-h-9 items-center justify-between gap-3 py-1">
        <FileName file={file} />
        {counts}
      </div>
    );
  return (
    <Disclosure data-audit-file={file.path} isExpanded={open} onExpandedChange={setOpen}>
      <DisclosureTrigger className="min-h-9 gap-3 px-0 py-1" trailing={counts}>
        <FileName file={file} />
      </DisclosureTrigger>
      <DisclosurePanel isUnstyled>
        {open && (
          <div className="pb-2">
            <DiffLines rows={markedRows(unifiedRows(file.diff.split('\n')))} />
            {file.cut === true && (
              <Body size="small" component="p" colorRole="on-surface-variant" data-audit-cut className="pt-1">
                The rest is not shown
              </Body>
            )}
          </div>
        )}
      </DisclosurePanel>
    </Disclosure>
  );
}

/** One edit made outside Nemia: when it was noticed, what it changed, its factory, and each file with its diff. Nobody is named. */
function OutsideRow({ edit }: { edit: OutsideEdit }) {
  const { what, name, done, factory } = outsideSaid(edit);
  const gone = edit.objectRef.resource === 'agents' && edit.files.every((file) => file.change === 'removed');
  return (
    <Moving as="li" moved="row" data-audit={edit.auditID} data-audit-outside className={ROW}>
      <Body
        size="small"
        component="div"
        colorRole="on-surface-variant"
        className="row-span-2 hidden pt-5 @lg/page:block @5xl/page:row-span-1"
      >
        <Time at={edit.noticedTimestamp} said="Noticed " />
      </Body>
      <Mark said={{ mark: 'change', ended: null }} person={false} />
      <div className="flex min-w-0 flex-col gap-1.5 py-4 @5xl/page:col-span-2">
        <Body size="large" component="p" data-audit-said className="[overflow-wrap:anywhere]">
          {what} <Written of={edit.objectRef} verb={gone ? 'delete' : 'update'} name={name} /> {done}
        </Body>
        <Body size="small" component="p" colorRole="on-surface-variant" className="[overflow-wrap:anywhere]">
          <Time at={edit.noticedTimestamp} said="Noticed " className="mr-2 @lg/page:hidden" />
          {factory !== null && <span data-audit-from>in {factory}</span>}
        </Body>
        <div className="flex flex-col divide-y divide-outline-variant">
          {edit.files.map((file) => (
            <OutsideFile key={file.path} file={file} />
          ))}
        </div>
      </div>
    </Moving>
  );
}

/**
 * The record of writes as a timeline, newest first: a framed list for each day, a row a write (`AuditRow`) or an edit made outside Nemia
 * (`OutsideRow`), and under them a Show more where the api has another page, whose rows and days fade in under the last ones.
 * @param props.events The entries read so far.
 * @param props.more Asks for the next page where the api has one; absent on the last.
 * @param props.pending Whether the next page is being read.
 */
export function AuditFeed({ events, more, pending = false }: { events: readonly AuditEntry[]; more?: () => void; pending?: boolean }) {
  const now = new Date(useNow(60_000));
  return (
    <div className="flex flex-col gap-6">
      <MovingGroup>
        {auditDays(events).map(({ day, events: made }) => (
          <Moving as="section" moved="row" folds={false} key={day} data-audit-day={day} className="flex flex-col gap-2">
            <Label size="large" component="h2" className="text-on-surface-variant">
              {dayHeading(new Date(made[0] === undefined ? day : auditAt(made[0])), now)}
            </Label>
            <CutFrame size={24}>
              <ol className="m-0 list-none p-0 py-1">
                <MovingGroup>
                  {made.map((entry) =>
                    isOutsideEdit(entry) ? <OutsideRow key={entry.auditID} edit={entry} /> : <AuditRow key={entry.auditID} event={entry} />,
                  )}
                </MovingGroup>
              </ol>
            </CutFrame>
          </Moving>
        ))}
      </MovingGroup>
      {more !== undefined && (
        <div>
          <PendingButton variant="outlined" size="xsmall" data-audit-more pending={pending} onPress={more}>
            {pending ? 'Reading…' : 'Show more'}
          </PendingButton>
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
