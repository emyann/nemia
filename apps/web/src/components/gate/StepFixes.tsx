/**
 * What stops a step now, or holds a run behind others, with the api's fixes of it to press (`LazyBlocked`), one for each (`Fixes`).
 */
import { useContext } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { runViewOf } from '@/lib/api/judged';
import { runObjectQuery } from '@/lib/api/run';
import { type Blocking, hasFix, type Stop, stopKey, stopsIn, waitStopsIn } from '@/lib/blocking';
import { namespaceOf } from '@/lib/factories';
import type { RunDetail } from '@/lib/runView';
import { runsMoved } from '@/lib/runWrites';
import { LazyBlocked } from '../remedy/LazyBlocked';
import { Answered } from './Ask';

/** Whether `one` and `other` are the same fix, whole. */
const same = (one: unknown, other: unknown) => JSON.stringify(one) === JSON.stringify(other);

/**
 * The fixes of `stops`, blockers of the run `runId`. A press reads the run again first, and sends nothing where what `now` finds in it no
 * longer offers the fix; once it went, the run is read again and what holds the answer closes (`Answered`).
 */
function Fixes({
  runId,
  stops,
  now,
}: {
  runId: string;
  stops: readonly Stop[];
  now: (run: ReturnType<typeof runViewOf>) => readonly Stop[];
}) {
  const client = useQueryClient();
  const answered = useContext(Answered);
  const { data: run } = useQuery(runObjectQuery(runId));
  const stands = async ({ key }: Stop, fix: unknown) => {
    const read = await client.fetchQuery({ ...runObjectQuery(runId), staleTime: 0 });
    return now(runViewOf(read)).some((one) => one.key === key && one.blocker.remedies.some((r) => same(r, fix)));
  };
  const lead = Math.max(
    0,
    stops.findIndex((one) => hasFix([one])),
  );
  return stops.map((one, at) => (
    <LazyBlocked
      key={one.key}
      blocker={one.blocker}
      press={
        run && {
          namespace: namespaceOf(run.metadata.namespace),
          lead: at === lead,
          stands: (fix) => stands(one, fix),
          moved: () => runsMoved(client, runId),
          done: () => answered?.(),
        }
      }
    />
  ));
}

/** The fixes of what stops the step `step` of the run `runId` (`blocking`): a `<li>`, so its parent is a list. */
export const StepFixes = ({ runId, step, blocking }: { runId: string; step: string; blocking: readonly Blocking[] }) => (
  <li data-fixes={step} className="min-w-0 space-y-4 border border-yours bg-surface-container-low p-3">
    <Fixes
      runId={runId}
      stops={blocking.map(({ check, try: of, blocker }) => ({ key: stopKey(step, of, check), blocker }))}
      now={(run) => run.steps.filter((one) => one.name === step).flatMap(stopsIn)}
    />
  </li>
);

/** The fixes of the runs the run `runId` waits on, or is held until (`of`), that never succeed without a person; nothing where none is. */
export function WaitFixes({ runId, of, wait }: { runId: string; of: 'waiting' | 'holding'; wait: RunDetail['waiting' | 'holding'] }) {
  const stops = waitStopsIn(wait);
  if (stops.length === 0) return null;
  return (
    <div data-wait-fixes className="min-w-0 space-y-4">
      <Fixes runId={runId} stops={stops} now={(run) => waitStopsIn(run[of])} />
    </div>
  );
}
