/**
 * Whether a step's check has waited too long on a condition written Unknown (agent-orchestrator, src/condition/condition.ts,
 * `conditionOverdue`): written Unknown for the try the step is on, and Unknown since at least `patience` ago. The check keeps waiting
 * (`conditionStanding` is not changed: a verdict written later still passes or refuses it), but the step's row then says it waits on a
 * person (`AwaitingCondition`, phase `waiting`), so the feed writes a line that wakes one, where until now it waited in silence.
 * Kubernetes' Deployment says the same of a rollout past `progressDeadlineSeconds`: it reports, and stops nothing.
 *
 * Times are milliseconds since the epoch, the caller's parse of the written `transitionedAt` and of the pass's clock.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { WrittenStatus } from './condition-standing.contract.ts';

/** What the store holds of a condition written for a step, as this judgement reads it: its status, its try, and when its status moved. */
export type WrittenSince = { readonly status: WrittenStatus; readonly try: number; readonly since: number };

/** The last moment a date holds, in milliseconds since the epoch. */
const LAST_INSTANT = 8_640_000_000_000_000;

/** Whether `ms` is a whole millisecond of a date's range, so a difference of two is exact. */
const instant = (ms: number) => Number.isSafeInteger(ms) && ms >= 0 && ms <= LAST_INSTANT;

/** Whether `written` speaks of the try `current` and says Unknown. */
const unknownForThisTry = (written: WrittenSince | null, current: number) =>
  written !== null && written.try === current && written.status === 'Unknown';

const conditionOverdueSpec = spec<(written: WrittenSince | null, current: number, now: number, patience: number) => boolean>({
  /**
   * A try is counted from 1; the clock, the patience and the time a status moved are whole milliseconds within a date's range (so their
   * difference is exact), the patience above zero.
   */
  requires: ({ input: [written, current, now, patience] }) =>
    Number.isInteger(current) &&
    current >= 1 &&
    instant(now) &&
    instant(patience) &&
    patience > 0 &&
    (written === null || (Number.isInteger(written.try) && written.try >= 1 && instant(written.since))),
  ensures: {
    onlyUnknownForThisTry: {
      description:
        'Only a condition written Unknown for the try the step is on is overdue: a verdict, nothing written, or another try’s word never is',
      condition: ({ input: [written, current], output }) => !output || unknownForThisTry(written, current),
    },
    notBeforePatience: {
      description: 'A condition Unknown for less than the patience is not overdue',
      condition: ({ input: [written, , now, patience], output }) => !output || (written !== null && now - written.since >= patience),
    },
    overdueOncePatienceSpent: {
      description: 'A condition Unknown for the try the step is on, for the patience or longer, is overdue',
      condition: ({ input: [written, current, now, patience], output }) =>
        !(unknownForThisTry(written, current) && written !== null && now - written.since >= patience) || output,
    },
  },
});

/** `conditionOverdue`'s type, which `src/condition/condition.ts` takes. */
export type ConditionOverdue = Implementation<typeof conditionOverdueSpec>;
