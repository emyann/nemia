import { Body, Button, Cell, Column, Row, Skeleton, Table, TableBody, TableHeader } from '@/components/ui/ds';
import { cn } from '@/components/ui/ds/utils';
import { CopyId, CutFrame, FRAMED_ROW, FRAMED_TABLE, MeaningTag, Reading, TableAtCut, TextLink } from '@/components/look';
import { Actor } from '@/components/actor/Actor';
import { Instant } from '@/components/time/Instant';
import type { AuditEvent } from '@/lib/api/audit';
import { writtenHref } from '@/lib/audit';

/** A column's heading, in the look's small caps. */
const HEAD = 'uppercase';

/** The answers that mean the api turned the caller away; any other failure is a write that failed. */
const REFUSED_CODES: readonly number[] = [401, 403, 415];

/** What a write was aimed at, in words: `runs/<name>`, with its step. */
const objectWords = (event: AuditEvent) => {
  const ref = event.objectRef;
  if (ref === undefined) return '';
  const named = [ref.resource, ref.name].filter((part) => part !== undefined).join('/');
  return ref.step === undefined ? named : `${named} · ${ref.step}`;
};

/** The object of a write: a link to its page where the board has one, else its name plain. */
function Written({ event }: { event: AuditEvent }) {
  const link = writtenHref(event.objectRef, event.verb);
  const words = objectWords(event);
  if (link === null) return <span className="break-words">{words}</span>;
  return (
    <TextLink {...link} className="break-words">
      {words}
    </TextLink>
  );
}

/** One write's row: when, who, what, what it was aimed at, how it was answered, and how to take it back. */
function AuditRow({ event }: { event: AuditEvent }) {
  return (
    <Row id={event.auditID} data-audit={event.auditID} data-audit-endpoint={event.endpoint} className={FRAMED_ROW}>
      <Cell data-audit-when>
        <Body size="small" component="span">
          <Instant at={event.requestReceivedTimestamp} about="Written" />
        </Body>
      </Cell>
      <Cell data-audit-who>
        <Body size="medium" component="span">
          {event.actor === undefined ? <span className="break-words">{event.user.username}</span> : <Actor actor={event.actor} />}
        </Body>
      </Cell>
      <Cell data-audit-what>
        <Body size="small" component="span" className="font-mono break-words">
          {event.verb} {event.endpoint}
        </Body>
      </Cell>
      <Cell data-audit-object>
        <Body size="medium" component="span">
          <Written event={event} />
        </Body>
      </Cell>
      <Cell data-audit-outcome>
        <span className="inline-flex flex-wrap items-center gap-1">
          {event.responseStatus.code}
          {event.responseStatus.status === 'Failure' && (
            <MeaningTag hue="failure" data-audit-failure>
              {REFUSED_CODES.includes(event.responseStatus.code) ? 'refused' : 'failed'}
            </MeaningTag>
          )}
        </span>
      </Cell>
      <Cell data-audit-take-back>
        {event.takeBack === undefined ? (
          <span className="text-on-surface-variant">None</span>
        ) : (
          <CopyId id={event.takeBack.command} of="command" wrap />
        )}
      </Cell>
    </Row>
  );
}

/**
 * The record of writes in a table framed by the look's cut, newest first, one row each (`AuditRow`); under it a Show more where the
 * api has another page.
 * @param props.events The entries read so far.
 * @param props.more Asks for the next page where the api has one; absent on the last.
 * @param props.pending Whether the next page is being read.
 */
export function AuditTable({ events, more, pending = false }: { events: readonly AuditEvent[]; more?: () => void; pending?: boolean }) {
  return (
    <div className="flex flex-col gap-4">
      <CutFrame size={24}>
        <TableAtCut data-table-box>
          <Table aria-label="Audit log" density="dense" className={cn('min-w-[960px] table-fixed', FRAMED_TABLE)}>
            <TableHeader>
              <Column id="when" isRowHeader className={cn(HEAD, 'w-28')}>
                When
              </Column>
              <Column id="who" className={cn(HEAD, 'w-44')}>
                Who
              </Column>
              <Column id="what" className={cn(HEAD, 'w-40')}>
                What
              </Column>
              <Column id="object" className={HEAD}>
                Object
              </Column>
              <Column id="outcome" className={cn(HEAD, 'w-28')}>
                Outcome
              </Column>
              <Column id="takeBack" className={cn(HEAD, 'w-64')}>
                Take back
              </Column>
            </TableHeader>
            <TableBody>
              {events.map((event) => (
                <AuditRow key={event.auditID} event={event} />
              ))}
            </TableBody>
          </Table>
        </TableAtCut>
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

/** The record while it is read: the table's frame, its head's place and three rows. */
export function AuditReading() {
  return (
    <Reading label="Reading the audit log…">
      <CutFrame size={24}>
        <div className="flex flex-col gap-px p-2">
          <Skeleton shape="rectangle" className="h-8" />
          {[0, 1, 2].map((at) => (
            <Skeleton key={at} shape="rectangle" className="h-10" />
          ))}
        </div>
      </CutFrame>
    </Reading>
  );
}
