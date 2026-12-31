/**
 * How long a factory's finished runs keep what they leave: read for a sweep and a page (`retentionOf`), and set by a person
 * (`retentionSet`), with a dry run that counts what is past those days already. The server's days are its environment's, a factory's own a
 * row of the Factory door; `daysKept` says which holds.
 */
import { Clock, Effect, Schema } from 'effect';
import {
  type FactoryRetention,
  type FactoryRetentionSet,
  NEVER_DAYS,
  RETENTION_CLOCKS,
  RETENTION_WORDS,
  daysOfWord,
  type Retention as ServedRetention,
  type RetentionClock,
} from 'objects';
import type { DaysKept } from '../../contracts/folder-retention.contract.ts';
import type { Served } from '../command/entry.verb.ts';
import { setting } from '../config/config.store.ts';
import { FactoryDoor } from '../factory/door/factories.store.ts';
import { FactoryName } from '../factory/factory.model.ts';
import type { OwnDays } from '../factory/door/retention.store.ts';
import { noFactoryFixes } from '../fixes/index.ts';
import { Invalid, NotFound } from '../refusal/refusal.ts';
import { RunDoor } from '../runs/runs.store.ts';
import { daysKept } from './retention.ts';

/** The days each clock keeps a thing in a factory, and who set them. */
export type Retention = Readonly<Record<RetentionClock, DaysKept>>;

/** A day, in milliseconds. */
const DAY = 24 * 60 * 60 * 1000;

/** The days that hold for each clock, a factory having set `own`. */
const heldBy = Effect.fnUntraced(function* (own: OwnDays) {
  return {
    succeeded: daysKept(yield* setting('teardownSucceededDays'), own.succeeded ?? null),
    failed: daysKept(yield* setting('teardownFailedDays'), own.failed ?? null),
    transcripts: daysKept(yield* setting('teardownTranscriptsDays'), own.transcripts ?? null),
  } satisfies Retention;
});

/**
 * The days that hold in the factory `factory`, as its row reads now: the server's where it set none.
 * @param factory The factory's name.
 */
export const retentionOf = Effect.fn('retentionOf')(function* (factory: string) {
  return yield* heldBy(yield* (yield* FactoryDoor).retention.read(FactoryName.read(factory)));
});

/** The days of a factory as they are served, null for never. */
const retentionServed = (held: Retention) => {
  const of = ({ days, by }: DaysKept) => ({ days: days >= NEVER_DAYS ? null : days, by });
  return { succeeded: of(held.succeeded), failed: of(held.failed), transcripts: of(held.transcripts) } satisfies ServedRetention;
};

/**
 * The days that hold in the factory `factory` and who set each, as they are served.
 * @param factory The factory's name.
 */
export const factoryRetention = (factory: string) => Effect.map(retentionOf(factory), retentionServed);

/** The moment what `kept` keeps was last active at the latest, for it to be past those days at `now`. */
const before = (now: number, { days }: DaysKept) => (days >= NEVER_DAYS ? -1 : now - days * DAY);

/** The days of a clock a person wrote, as a factory's row keeps them: undefined to follow the server. */
const written = (value: number | 'never' | 'server') => (value === 'server' ? undefined : value === 'never' ? NEVER_DAYS : value);

/**
 * A factory's days set, or, under `dryRun`, only previewed: the days that hold after, who set each, and what is past them already, which
 * the next sweep removes, or announces a week before where the run was given a date. A clock left out stays as it is. Its finished runs
 * are looked at again at once. `NotFound` where the store lists no such factory.
 * @param factory The factory.
 * @param set The clocks to set.
 * @param dryRun Whether to preview alone.
 */
export const retentionSet = Effect.fn('retentionSet')(function* (factory: string, set: FactoryRetentionSet, dryRun: boolean) {
  const door = yield* FactoryDoor;
  const names = yield* door.factories.list();
  if (!names.includes(factory))
    return yield* new NotFound({
      message: `no factory ${factory}.`,
      details: {
        kind: 'Factory',
        name: factory,
        remedies: noFactoryFixes({ command: RETENTION_WORDS.name, args: {} }, names),
      },
    });
  const name = FactoryName.read(factory);
  const was = yield* door.retention.read(name).pipe(
    Effect.catchIf(
      (err) => err instanceof Invalid && RETENTION_CLOCKS.every((clock) => set[clock] !== undefined),
      () => Effect.succeed<OwnDays>({}),
    ),
  );
  const own: OwnDays = Object.fromEntries(
    RETENTION_CLOCKS.flatMap((clock) => {
      const value = set[clock];
      const days = value === undefined ? was[clock] : written(value);
      return days === undefined ? [] : [[clock, days]];
    }),
  );
  const { runs } = yield* RunDoor;
  if (!dryRun) {
    yield* door.retention.write(name, own);
    yield* runs.foldersDue({ factory });
  }
  const held = yield* heldBy(own);
  const now = yield* Clock.currentTimeMillis;
  const past = yield* runs.pastDays({
    factory,
    succeededBefore: before(now, held.succeeded),
    failedBefore: before(now, held.failed),
    transcriptsBefore: before(now, held.transcripts),
  });
  return { factory, dryRun, retention: retentionServed(held), past } satisfies FactoryRetention;
});

const ClockWord = Schema.optionalKey(Schema.String);

/** What `nemia retention` takes: a factory, the words of the clocks it sets, and whether to preview alone. */
const RetentionInput = Schema.Struct({
  factory: Schema.String,
  succeeded: ClockWord,
  failed: ClockWord,
  transcripts: ClockWord,
  dryRun: Schema.optionalKey(Schema.Boolean),
});
type RetentionInput = typeof RetentionInput.Type;

/** The clocks the command's flags set, each by its own. */
const setBy = (args: RetentionInput) => {
  const of = (word: string | undefined) => (word === 'server' || word === 'never' ? word : daysOfWord(String(word)));
  return Object.fromEntries(
    RETENTION_CLOCKS.flatMap((clock) => (args[clock] === undefined ? [] : [[clock, of(args[clock])]])),
  ) as FactoryRetentionSet;
};

/**
 * `nemia retention <factory> [--succeeded-days …] [--failed-days …] [--transcripts-days …] [--dry-run]`, an entry of the command table: how
 * long a factory's finished runs keep what they leave, set or previewed. Served by the api's `factories.setRetention`.
 */
export const RETENTION: Served<FactoryRetention, RetentionInput> = {
  ...RETENTION_WORDS,
  input: RetentionInput,
  handler: (typed) => retentionSet(typed.factory, setBy(typed), typed.dryRun === true),
};
