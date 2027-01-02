/**
 * The feed model: a line of the feed, its cursor, and a subscription to it, as Schemas at the context's door. A line is a run's, a
 * daemon's, the store's, a factory's or a proposal's; a run's names its run, step and try by id, a subscription the runtime's task it
 * tells, by id alone, and a delivery where the deliverer is with one. A declaration in S1; in S6 the Subscription door
 * (`subscription.store.ts`) checks each write through `Subscription`, `Delivery` and `FeedLine`, pattern on create, nominal on read.
 */
import { Schema } from 'effect';
import { Decided } from 'objects';
import { StoredActor } from '../caller/stored-actor.model.ts';
import { brandedCount, brandedId, type Count, type Id } from '../model/brand.model.ts';
import type { ErModel } from '../model/er.model.ts';
import { RunId, StepName, TaskId, TryNumber } from '../record/record.model.ts';
import { FactoryName } from '../factory/factory.model.ts';
import { DAEMON_STARTED } from './reason.ts';
import { subscriptionNameRefusal } from '../subscription/index.ts';

/**
 * The id of the row of the feed a read has read to, 0 before the first: where a read of the door starts. A reader outside is
 * handed it as opaque text (`feedCursorText`).
 */
export const FeedCursor = brandedCount('FeedCursor', 0);
export type FeedCursor = Count<'FeedCursor'>;

/** A subscription's name: what its files are named after (`subscriptionNameRefusal`). */
export const SubscriptionName = brandedId('SubscriptionName', subscriptionNameRefusal);
export type SubscriptionName = Id<'SubscriptionName'>;

/**
 * A subscription as `listSubscriptions` answers one: its name, its file's, and the file's fields (`Subscription`). Its invariants are its
 * writer's: it has a selector at least, the default where none is given (subscription.verb.ts:59), and a digest waits more than zero
 * minutes (subscription.ts:164).
 */
export const Subscription = Schema.Struct({
  name: SubscriptionName.OnRead,
  task: TaskId.OnRead,
  selectors: Schema.Array(Schema.String).check(Schema.isNonEmpty()),
  digestEvery: Schema.Finite.check(Schema.isGreaterThan(0)),
  from: Schema.String,
  scope: Schema.optional(Schema.Struct({ agent: Schema.String })),
}).annotate({ identifier: 'Subscription' });
export type Subscription = typeof Subscription.Type;

/**
 * What a v1 line signs itself with (`Line`, feed.ts), as loose as the store reads it (`LINE_KEYS`): a newer `nemia` may name more. Its
 * `labels` are the closed five and the labels a person put on the run (`FeedLabels`), the rest a `Record` a `Struct` alone would strip.
 */
const signed = {
  apiVersion: Schema.optional(Schema.String),
  involved: Schema.optional(Schema.Struct({ kind: Schema.String, name: Schema.String })),
  labels: Schema.optional(
    Schema.StructWithRest(
      Schema.Struct({
        run: Schema.optional(Schema.String),
        factory: Schema.optional(FactoryName.OnRead),
        workflow: Schema.optional(Schema.String),
        step: Schema.optional(Schema.String),
        agent: Schema.optional(Schema.String),
      }),
      [Schema.Record(Schema.String, Schema.String)],
    ),
  ),
  reason: Schema.optional(Schema.String),
  type: Schema.optional(Schema.String),
  waits: Schema.optional(Schema.String),
  source: Schema.optional(Schema.String),
  message: Schema.optional(Schema.String),
  call: Schema.optional(Schema.String),
  lifecycle: Schema.optional(Schema.String),
  blockers: Schema.optional(
    Schema.Array(Schema.Struct({ reason: Schema.optional(Schema.String), message: Schema.String, remedy: Schema.optional(Schema.String) })),
  ),
  questions: Schema.optional(Schema.Finite),
  toDo: Schema.optional(Schema.Finite),
  request: Schema.optional(
    Schema.Struct({
      subject: Schema.Struct({ kind: Schema.String, name: Schema.String }),
      verb: Schema.String,
      resource: Schema.String,
      subresource: Schema.NullOr(Schema.String),
      name: Schema.NullOr(Schema.String),
      factory: Schema.NullOr(Schema.String),
      command: Schema.NullOr(Schema.String),
    }),
  ),
};

/**
 * A run's line (`RunLine`): which run, which step of it (none for the run's own), the word the tick judged and its note; and who acted
 * (`actor`, objects' `Actor`) on a line of a person's act, absent on every other and on a line written before actors were said; and, on an
 * answer's, whose decision they say it was (`decided`, objects' `Decided`), absent where they did not say.
 */
export const RunLine = Schema.Struct({
  at: Schema.String,
  run: RunId.OnRead,
  step: Schema.optional(StepName.OnRead),
  word: Schema.String,
  note: Schema.optional(Schema.String),
  ...signed,
  try: Schema.optional(TryNumber.OnRead),
  actor: Schema.optional(StoredActor),
  decided: Schema.optional(Decided),
}).annotate({ identifier: 'RunLine' });
export type RunLine = typeof RunLine.Type;

/** A daemon's line (`DaemonLine`): its pid, that it started, and how the daemon before it ended. */
export const DaemonLine = Schema.Struct({
  at: Schema.String,
  daemon: Schema.Finite,
  word: Schema.Literal(DAEMON_STARTED),
  note: Schema.optional(Schema.String),
  ...signed,
}).annotate({ identifier: 'DaemonLine' });
export type DaemonLine = typeof DaemonLine.Type;

/**
 * The store's line (`StoreLine`): its pause put or lifted, a put with who put it and why where the pause's file says, and the caller who
 * put it (`actor`) where the file names one.
 */
export const StoreLine = Schema.Struct({
  at: Schema.String,
  store: Schema.String,
  word: Schema.String,
  note: Schema.optional(Schema.String),
  by: Schema.optional(Schema.String),
  why: Schema.optional(Schema.String),
  ...signed,
  actor: Schema.optional(StoredActor),
}).annotate({ identifier: 'StoreLine' });
export type StoreLine = typeof StoreLine.Type;

/** A factory's line (`FactoryLine`): its upgrade's conflicts pending or settled, the condition's message as its note. */
export const FactoryLine = Schema.Struct({
  at: Schema.String,
  factory: Schema.String,
  word: Schema.String,
  note: Schema.optional(Schema.String),
  ...signed,
}).annotate({ identifier: 'FactoryLine' });
export type FactoryLine = typeof FactoryLine.Type;

/**
 * A proposal's line (`ProposalLine`): the move it says, its note, and on an answer's line who gave it (`actor`) and whose decision they
 * say it was (`decided`).
 */
export const ProposalLine = Schema.Struct({
  at: Schema.String,
  proposal: Schema.String,
  word: Schema.String,
  note: Schema.optional(Schema.String),
  ...signed,
  actor: Schema.optional(StoredActor),
  decided: Schema.optional(Decided),
}).annotate({ identifier: 'ProposalLine' });
export type ProposalLine = typeof ProposalLine.Type;

/**
 * One line of the feed (`FeedLine`): a run's, a daemon's, the store's, a factory's or a proposal's. No identifier of its own, so the
 * printer draws its members.
 */
export const FeedLine = Schema.Union([RunLine, DaemonLine, StoreLine, FactoryLine, ProposalLine]);
export type FeedLine = typeof FeedLine.Type;

/** A moment as the deliverer stamps a digest's first line: the wall clock, and the boot's monotonic reading where it has one. */
const Instant = Schema.Struct({
  at: Schema.Finite,
  mono: Schema.optional(Schema.Struct({ boot: Schema.String.check(Schema.isNonEmpty()), ms: Schema.Finite })),
});

/**
 * Where the deliverer is with a subscription (`KeptDelivery`, subscription.ts), as `writeDelivery` keeps it beside the subscription's
 * file: the task and the `from` of the subscription it was written for (`of`), the cursor of the feed's row every line before
 * which is delivered
 * or folded (`cursor`, the text of `feedCursorText`), the routine lines folded and not yet said (`digest`), and when the first of
 * them was (`since`). A cursor of before the table
 * is read as text and is answered expired, once (deliver.verb.ts).
 */
export const Delivery = Schema.Struct({
  name: SubscriptionName.OnRead,
  of: Schema.Struct({ task: TaskId.OnRead, from: Schema.String }),
  cursor: Schema.String,
  digest: Schema.Array(FeedLine),
  since: Schema.optional(Instant),
}).annotate({ identifier: 'Delivery' });
export type Delivery = typeof Delivery.Type;

/** The feed context's part of the orchestrator's diagram. */
export const feedModel = {
  entities: [Subscription, Delivery, RunLine, DaemonLine, StoreLine, FactoryLine, ProposalLine],
  ids: { SubscriptionName: 'Subscription' },
} satisfies ErModel;
