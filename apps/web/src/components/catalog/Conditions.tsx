/**
 * What a wait stands on: each condition with its result and when it was last written, and under them what its writer said and the link to
 * what it is about, in the view's whole width; the
 * names of the fixes of one that failed, which are pressed where the page asks for them; and, where nothing else will write one, why and
 * the command that does. Read from the context alone. Nothing moves as a condition is written.
 */
import { ConditionSubject, ConditionTag, CopyId } from '@/components/look';
import { Body } from '@/components/ui/ds';
import type { ConditionShown } from '@/lib/nodeFacts';
import type { ViewContext } from '@/lib/viewContext';
import { unlinked } from '@/lib/waitLine';
import { byHandWords } from 'objects';
import { Instant } from '../time/Instant';
import { Columns, COLUMNS_ROW, HEAD_WORDS } from './Columns';
import { Dash } from './Values';

/** What the writer said, whole, and on a line of its own the link to what it is about; nothing where nothing is written. */
function Said({ line }: Pick<ConditionShown, 'line'>) {
  if (line.message === null && line.subject === null && line.link === null) return null;
  return (
    <>
      {line.message !== null && (
        <Body
          size="medium"
          component="p"
          colorRole="on-surface-variant"
          data-condition-message={line.name}
          className="m-0 whitespace-pre-line wrap-anywhere"
        >
          {unlinked(line.message, line.link)}
        </Body>
      )}
      <span className="flex max-w-full min-w-0 empty:hidden">
        <ConditionSubject line={line} />
      </span>
    </>
  );
}

/** A condition. */
function Row({ line, byHand, writtenAt, fixes }: ConditionShown) {
  return (
    <li data-condition-row={line.name} className={COLUMNS_ROW}>
      <Body size="medium" component="span" data-condition-name className="min-w-0 font-mono wrap-anywhere">
        {line.name}
      </Body>
      <span className="flex min-w-0">{line.tag === null ? <Dash /> : <ConditionTag line={line} />}</span>
      <div className="order-last flex min-w-0 basis-full flex-col gap-1.5 empty:hidden @3xl/view:col-span-full">
        <Said line={line} />
        {fixes.length > 0 && (
          <Body size="small" component="p" data-condition-fixes className="m-0 wrap-anywhere">
            Fixes: {fixes.join(', ')}
          </Body>
        )}
        {byHand !== null && (
          <div data-condition-by-hand={byHand.reason} className="min-w-0 space-y-1 pr-2">
            <Body size="small" component="p" title={byHand.message} className="m-0 wrap-anywhere">
              {byHandWords(byHand)}
            </Body>
            <CopyId id={byHand.command} of="command" wrap />
          </div>
        )}
      </div>
      <Body size="medium" component="span" colorRole="on-surface-variant" className="ml-auto whitespace-nowrap">
        {writtenAt === null ? (
          <Dash />
        ) : (
          <>
            <span className={HEAD_WORDS}>at </span>
            <Instant at={writtenAt} about="Last written" />
          </>
        )}
      </Body>
    </li>
  );
}

/**
 * The conditions.
 * @param props.context What they are drawn from: its conditions, none drawn where the node waits on none.
 */
export function Conditions({ context }: { context: ViewContext }) {
  const { step, conditions } = context.data;
  if (conditions === null) return null;
  return (
    <Columns
      name={`What ${step} waits on`}
      heads={['Waits on', 'Result', 'At']}
      columns="@3xl/view:grid-cols-[fit-content(18rem)_minmax(0,1fr)_auto]"
      lastAtEnd
    >
      {conditions.map((condition) => (
        <Row key={condition.line.name} {...condition} />
      ))}
    </Columns>
  );
}
