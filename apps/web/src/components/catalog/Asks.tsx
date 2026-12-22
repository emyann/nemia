/**
 * What a step asks of the person around its gate, read only: a row an ask, in the order the step wrote them, its words, why, where the
 * run or card it waits on stands, and its state. The state sits at the row's end where there is room and under the words where there is
 * not, and a long name wraps. Nothing moves: no press here changes anything.
 */
import { Body, Tag } from '@/components/ui/ds';
import type { ViewAsks } from '@/lib/viewParts';

/** An ask's state in a word: a wait is met, a thing to do is done. */
const stateWord = ({ kind, state }: ViewAsks[number]) => (state === 'open' ? 'open' : kind === 'do' ? 'done' : 'met');

/**
 * The list of a step's asks.
 * @param asks The step's asks, as the api serves them.
 */
export function Asks({ asks }: { asks: ViewAsks }) {
  return (
    <ul data-asks className="@container min-w-0 divide-y divide-outline-variant">
      {asks.map((ask) => (
        <Body key={ask.name} size="medium" component="li" data-ask={ask.name} data-state={ask.state} className="py-2">
          <div className="flex min-w-0 flex-col items-start gap-1 @md:flex-row @md:justify-between @md:gap-4">
            <div className="max-w-full min-w-0 space-y-0.5 wrap-anywhere">
              <p>{ask.words}</p>
              <p className="text-on-surface-variant">{ask.why}</p>
              {ask.on !== null && ask.state === 'open' && <p className="text-on-surface-variant">{ask.on.message}</p>}
            </div>
            <Tag color="neutral" variant="outlined" className="shrink-0">
              {stateWord(ask)}
            </Tag>
          </div>
        </Body>
      ))}
    </ul>
  );
}
