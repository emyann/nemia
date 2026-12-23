/**
 * What a step asks of the person around its gate, read only: a row an ask, in the order the step wrote them, drawn by the rows the gate
 * draws them with (`AskRows`), so a closeout's view says an ask as the gate does. Nothing moves: no press here changes anything.
 */
import type { ViewAsks } from '@/lib/viewParts';
import { DoRow, WaitRow } from '../gate/AskRows';

/** The list of a step's asks, as the api serves them. */
export function Asks({ asks }: { asks: ViewAsks }) {
  return (
    <ul data-asks className="@container/gate min-w-0 divide-y divide-outline-variant">
      {asks.map((ask) => (
        <li key={ask.name} className="py-3">
          {ask.kind === 'wait' ? <WaitRow ask={ask} place="view" /> : <DoRow ask={ask} />}
        </li>
      ))}
    </ul>
  );
}
