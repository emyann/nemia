/**
 * What stops a step now, with the api's fixes of it to press (`LazyBlocked`), one for each check that stopped it; and under them, folded,
 * the other ways the page has to answer the step (`children`): a message to its next try, a new session, a raise, its work sent back.
 */
import { useContext, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { runViewOf } from '@/lib/api/judged';
import { runObjectQuery } from '@/lib/api/run';
import { blockingOf, hasFix, type Blocking } from '@/lib/blocking';
import { namespaceOf } from '@/lib/factories';
import { runsMoved } from '@/lib/runWrites';
import { FIXES } from '@/lib/words';
import { LazyBlocked } from '../remedy/LazyBlocked';
import { Fold } from '../step/part/Fold';
import { Answered } from './Ask';

/** Whether `one` and `other` are the same fix, whole. */
const same = (one: unknown, other: unknown) => JSON.stringify(one) === JSON.stringify(other);

/**
 * The fixes of what stops the step `step` of the run `runId` (`blocking`), then `children`, folded. A press reads the run again first, and
 * sends nothing where that try no longer offers the fix; once it went, the run is read again and what holds the step's answer closes
 * (`Answered`).
 */
export function StepFixes({
  runId,
  step,
  blocking,
  children,
}: {
  runId: string;
  step: string;
  blocking: readonly Blocking[];
  children: ReactNode;
}) {
  const client = useQueryClient();
  const answered = useContext(Answered);
  const { data: run } = useQuery(runObjectQuery(runId));
  const stands = async ({ check, try: of }: Blocking, fix: unknown) => {
    const read = await client.fetchQuery({ ...runObjectQuery(runId), staleTime: 0 });
    const now = runViewOf(read).steps.find((one) => one.name === step);
    return (
      now !== undefined &&
      blockingOf(now).some((one) => one.check === check && one.try === of && one.blocker.remedies.some((r) => same(r, fix)))
    );
  };
  const lead = Math.max(
    0,
    blocking.findIndex((one) => hasFix([one])),
  );
  return (
    <li data-fixes={step} className="min-w-0 space-y-4 border border-yours bg-surface-container-low p-3">
      {blocking.map((one, at) => (
        <LazyBlocked
          key={`${step}/${one.try}/${one.check}`}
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
      ))}
      <Fold name="other-way" title={FIXES.otherWay}>
        <ul className="*:border-0 *:p-0">{children}</ul>
      </Fold>
    </li>
  );
}
