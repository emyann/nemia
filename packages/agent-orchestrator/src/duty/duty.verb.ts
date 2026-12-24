/**
 * What the duties of runs are told against, read once for the runs of one answer: the time, how long after its asking a duty is late, and
 * where the programs of their factories stand, which is read only where one of the duties is late. A verb: it reads the settings and,
 * where one is late, the engine.
 */
import { Clock, Effect } from 'effect';
import { setting } from '../config/config.store.ts';
import { StoreRoot } from '../config/root.store.ts';
import { DEFAULT_NAMESPACE } from '../factory/factory.ts';
import { programsStanding } from '../program/program.verb.ts';
import { EngineService } from '../runtime-client.ts';
import { isLate, type DutyTold } from './duties.ts';
import type { RunDuty } from './duty.model.ts';

/** How long after its asking a duty is late, in milliseconds. */
export const dutyLateMs = Effect.map(setting('dutyLateMinutes'), (minutes) => minutes * 60_000);

/**
 * What the duties of each of `runs` are told against (`DutyTold`), by the run.
 * @param runs The runs, each with its duties, whose lateness says whether the programs are read.
 */
export const dutyTelling = Effect.fnUntraced(function* (runs: readonly { readonly duties?: readonly RunDuty[] | undefined }[]) {
  const now = yield* Clock.currentTimeMillis;
  const lateMs = yield* dutyLateMs;
  const late = runs.some(({ duties }) => (duties ?? []).some((duty) => isLate(duty, { now, lateMs })));
  const standing = late ? yield* programsStanding(yield* EngineService, yield* StoreRoot) : undefined;
  return (run: { readonly id: string; readonly ended: boolean; readonly factory?: string | undefined }) =>
    ({
      run: run.id,
      ended: run.ended,
      now,
      lateMs,
      ...(standing === undefined ? {} : { programs: standing.get(run.factory ?? DEFAULT_NAMESPACE) ?? [] }),
    }) satisfies DutyTold;
});
