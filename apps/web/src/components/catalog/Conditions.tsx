/**
 * What a wait stands on: each condition with its result, what its writer said with what it is about, and when it was last written; the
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

/** What the writer said, whole, then the link to what it is about; a dash where nothing is written. */
function Said({ line }: Pick<ConditionShown, 'line'>) {
  if (line.message === null && line.subject === null && line.link === null) return <Dash />;
  return (
    <Body size="medium" component="p" colorRole="on-surface-variant" className="m-0 whitespace-pre-line wrap-anywhere">
      {line.message !== null && <span data-condition-message={line.name}>{unlinked(line.message, line.link)}</span>}{' '}
      <span className="inline-flex max-w-full align-baseline">
        <ConditionSubject line={line} />
      </span>
    </Body>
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
      <div className="order-last flex min-w-0 basis-full flex-col gap-1.5 @3xl/view:order-none">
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
      heads={['Waits on', 'Result', 'Said', 'At']}
      columns="@3xl/view:grid-cols-[fit-content(12rem)_fit-content(12rem)_minmax(0,1fr)_auto]"
      lastAtEnd
    >
      {conditions.map((condition) => (
        <Row key={condition.line.name} {...condition} />
      ))}
    </Columns>
  );
}
