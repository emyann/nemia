/**
 * A run's timeline, the answer of its record read's `timeline` part (`GET /api/runs/:name/record?include=timeline`): where its time went
 * as a whole, each round of its loops and the run in total, how long it waited for a run slot, and each step's tries on the clock. The Run
 * object holds none of it: the orchestrator works it out when it is asked for (`runTimelineOf`).
 */
import { Schema } from 'effect';
import { TimelineTotal, TimelineTry } from './run-step.ts';

const List = <S extends Schema.Top>(item: S) => Schema.mutable(Schema.Array(item));

/** One step's tries on the clock, by its name. */
export const StepTimeline = Schema.Struct({
  name: Schema.String.annotate({ description: "The step's name in its workflow." }),
  tries: List(TimelineTry).annotate({
    description: 'Each try of the step on the clock: its session and check, when each was filed, ran and ended, and what its session used.',
  }),
}).annotate({ identifier: 'StepTimeline' });
export type StepTimeline = typeof StepTimeline.Type;

/** Where a run's time went: each round, the run in total, its wait for a slot, and each step's tries. */
export const RunTimeline = Schema.Struct({
  rounds: List(TimelineTotal).annotate({ description: 'Each round of each of its loops on the clock.' }),
  run: TimelineTotal.annotate({ description: 'The run in total on the clock.' }),
  slot: Schema.NullOr(
    Schema.Struct({
      from: Schema.String.annotate({ description: 'The instant the wait for a slot is counted from.' }),
      filedAt: Schema.NullOr(Schema.String).annotate({ description: 'When its first task was filed; null while none was.' }),
      ms: Schema.NullOr(Schema.Finite).annotate({ description: 'The milliseconds it waited; null where it cannot be measured.' }),
      queued: Schema.String.annotate({ description: 'The wait in words.' }),
    }),
  ).annotate({ description: 'How long it waited for a run slot before its first task was filed; null where it did not.' }),
  steps: List(StepTimeline).annotate({ description: "Each step's tries on the clock, in the workflow's order." }),
}).annotate({
  identifier: 'RunTimeline',
  description:
    "Where the run's time went: each round of its loops, the run in total, how long it waited for a run slot before its first task was filed, and each step's tries.",
});
export type RunTimeline = typeof RunTimeline.Type;
