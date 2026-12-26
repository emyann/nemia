/**
 * What a condition decided: each step its routes may start and the run's end where a route ends it, whether it was taken, proposed or
 * skipped, and the route's word that leads there. Read from the context alone, and never pressed. Nothing moves as the route is answered.
 */
import { Body } from '@/components/ui/ds';
import type { RouteResult, RouteRow } from '@/lib/nodeFacts';
import type { ViewContext } from '@/lib/viewContext';
import { Columns, COLUMNS_ROW, HEAD_WORDS } from './Columns';

/** The word of each result. */
const RESULTS: Record<RouteResult, string> = { taken: 'Taken', proposed: 'Proposed', skipped: 'Skipped', open: 'Open' };

/** What one or more routes lead to. */
function Row({ condition, row }: { condition: string; row: RouteRow }) {
  const on = row.result === 'taken' || row.result === 'proposed';
  return (
    <li data-route-row={row.step ?? ''} data-result={row.result} className={COLUMNS_ROW}>
      <Body size="medium" component="span" className={row.step === null ? 'min-w-0' : 'min-w-0 font-mono wrap-anywhere'}>
        {row.step ?? 'Ends the run'}
      </Body>
      <Body size="medium" component="span" colorRole={on ? 'on-surface' : 'on-surface-variant'}>
        {RESULTS[row.result]}
      </Body>
      <Body size="medium" component="span" colorRole="on-surface-variant" className="min-w-0 basis-full wrap-anywhere">
        <span className={HEAD_WORDS}>when {condition} is </span>
        {row.routes.join(' or ')}
      </Body>
    </li>
  );
}

/**
 * The route.
 * @param props.context What it is drawn from: its route, none drawn where the node is no condition.
 */
export function RouteTaken({ context }: { context: ViewContext }) {
  const { step, route } = context.data;
  if (route === null) return null;
  return (
    <Columns
      name={`What ${step} may start`}
      heads={['Step', 'Result', `When ${step} is`]}
      columns="@3xl/view:grid-cols-[fit-content(18rem)_auto_minmax(0,1fr)]"
    >
      {route.rows.map((row) => (
        <Row key={row.step ?? ''} condition={step} row={row} />
      ))}
    </Columns>
  );
}
