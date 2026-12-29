/**
 * The board's frame of a run, as a RunList asked by state (`?fieldSelector=status.state…`) carries it: where a run's wall time went
 * (`RunClock`), what each step cost (`StepCost`), and the list's metadata with its counts per state and the instant it is measured to
 * (`RunListMeta`). The keys of the Run's status beside them are `run.ts`'s.
 */
import { Schema } from 'effect';
import { ListMeta } from './meta.ts';
import { Spent } from './run-step.ts';

/**
 * Where a run's wall time went, in ms (`RunClock`): its sessions, its checks, a person's turn, waiting for a run slot, waiting on other
 * runs, held until a card is done, and the rest, the seven adding up to `wallMs`, measured to the instant the run's own `wallMs` is.
 */
export const RunClock = Schema.Struct({
  wallMs: Schema.Finite.annotate({ description: "The run's wall time in milliseconds, the sum of the seven below." }),
  sessionsMs: Schema.Finite.annotate({ description: 'The milliseconds its sessions were at work.' }),
  checksMs: Schema.Finite.annotate({
    description: 'The milliseconds its checks ran, or waited on their conditions with no hold on the run, while no session ran.',
  }),
  personMs: Schema.Finite.annotate({ description: "The milliseconds it waited on a person's turn, or was held until a person lifts it." }),
  slotMs: Schema.Finite.annotate({ description: 'The milliseconds it waited for a run slot.' }),
  runsMs: Schema.Finite.annotate({
    description: 'The milliseconds it waited on other runs: those it was started after, and those a hold on it named.',
  }),
  cardsMs: Schema.Finite.annotate({ description: 'The milliseconds it was held until a card is done, on a hold that named no run.' }),
  restMs: Schema.Finite.annotate({ description: 'The rest of its wall time, none of the six above.' }),
}).annotate({ identifier: 'RunClock' });
export type RunClock = typeof RunClock.Type;

/**
 * What one step of a run has cost, every try's session together; `cost` null until one was measured or a session at work said what it
 * has spent.
 */
export const StepCost = Schema.Struct({
  step: Schema.String.annotate({ description: 'The step, by name.' }),
  cost: Schema.NullOr(Spent).annotate({
    description:
      "What every try's session of the step cost together; null until one was measured or a session at work said what it has spent.",
  }),
}).annotate({ identifier: 'StepCost' });
export type StepCost = typeof StepCost.Type;

/**
 * A RunList's metadata (`ListMeta`) and, on a list asked by state alone, how many runs of its namespace and labels are in each state
 * (`counts`), counted before its `fieldSelector` and its page, which a paged list cannot otherwise give, and the instant its runs'
 * durations are measured to (`asOf`). `asOf` is no key of Kubernetes': a duration needs the instant it is measured to.
 */
export const RunListMeta = Schema.Struct({
  ...ListMeta.fields,
  counts: Schema.optionalKey(
    Schema.Struct({
      waiting: Schema.Finite.annotate({ description: 'How many runs wait on a person.' }),
      inFlight: Schema.Finite.annotate({ description: 'How many runs are in flight.' }),
      onParts: Schema.Finite.annotate({
        description: 'How many runs wait at a join on the runs they started, with nothing of their own at work.',
      }),
      finished: Schema.Finite.annotate({ description: 'How many runs have finished.' }),
    }).annotate({
      description:
        'How many runs of its namespace and labels are in each state, counted before its fieldSelector and its page; on a list asked by state alone.',
    }),
  ),
  asOf: Schema.optionalKey(
    Schema.String.annotate({ description: "The instant its runs' durations are measured to; on a list asked by state alone." }),
  ),
}).annotate({
  identifier: 'RunListMeta',
  description:
    "A page of runs' metadata: where the page stands, and on a list asked by state, its counts per state and the instant it is measured to.",
});
export type RunListMeta = typeof RunListMeta.Type;
