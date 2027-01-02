/**
 * A schedule's cron, read by Effect's `Cron`, and the tick's kept try of each schedule (`ScheduleTry`): a row of `schedule_tries` in the
 * store's database, by the factory and the workflow. The tick is the try's one writer, and a write moves no revision.
 */
import { Cron, Effect, Option, Result, Schema } from 'effect';
import { storeKeyspace, storeKeyspaceHeld } from '../../keyspace/keyspace.store.ts';
import type { Schedule } from '../factory.ts';
import { ScheduleTrySchema } from './schedule-try.model.ts';
import type { ScheduleTry } from './schedule.ts';

/** The tick's kept tries, each found by its factory and the workflow its schedule starts. */
export type ScheduleTries = (factory: string, workflow: string) => ScheduleTry | undefined;

const tryIn = Schema.decodeUnknownOption(Schema.fromJsonString(ScheduleTrySchema));
const keyOf = (factory: string, workflow: string) => JSON.stringify([factory, workflow]);

/**
 * The tick's kept try of every schedule, read at once; none for a schedule it never tried, or whose row does not read as one.
 * @param home The store's root.
 */
export const readScheduleTries = Effect.fn('readScheduleTries')(function* (home: string) {
  const keyspace = yield* storeKeyspaceHeld(home);
  const rows =
    keyspace === undefined
      ? []
      : yield* keyspace.rows.all<{ factory: string; workflow: string; doc: string }>('SELECT factory, workflow, doc FROM schedule_tries');
  const tries = new Map(
    rows.flatMap((row) => Option.toArray(tryIn(row.doc)).map((tried) => [keyOf(row.factory, row.workflow), tried] as const)),
  );
  const found: ScheduleTries = (factory, workflow) => tries.get(keyOf(factory, workflow));
  return found;
});

/**
 * The tick's try of the schedule of `workflow` in `factory`, written over the one before.
 * @param home The store's root.
 * @param factory The factory's name.
 * @param workflow The name of the workflow the schedule starts.
 * @param tried The try to keep: the fire it was for, when, and the run it started or why it did not.
 */
export const putScheduleTry = Effect.fn('putScheduleTry')(function* (home: string, factory: string, workflow: string, tried: ScheduleTry) {
  const keyspace = yield* storeKeyspace(home);
  yield* keyspace
    .within((tx) =>
      tx.rows.run('INSERT OR REPLACE INTO schedule_tries (factory, workflow, doc) VALUES (?, ?, ?)', [
        factory,
        workflow,
        JSON.stringify(tried),
      ]),
    )
    .pipe(Effect.catchTag('KeyRefused', (err) => Effect.die(err)));
});

/**
 * The cron `cron` read in the zone `tz`, the machine's when none, or why it does not read: `Cron.parse`'s own words.
 * @param cron The cron expression.
 * @param tz The time zone it is read in, or undefined for the machine's.
 */
function cronOf(cron: string, tz: string | undefined) {
  const parsed = Cron.parse(cron, tz);
  return Result.isSuccess(parsed) ? parsed.success : { error: parsed.failure.message };
}

/**
 * The fires of `schedule` around `now`, in milliseconds: the latest at or before it, to the second (`Cron.prev` alone is strict, and would
 * see a pass landing on a fire one fire late), and the next after it; or why there are none: a cron that does not read, or one that reads
 * and never fires, such as the 30th of February, which `Cron` says by throwing.
 * @param schedule The schedule: its cron and its time zone, the machine's where it names none.
 * @param now The time the fires are read around, in milliseconds since the epoch.
 */
export function firesOf(schedule: Pick<Schedule, 'cron' | 'tz'>, now: number) {
  const cron = cronOf(schedule.cron, schedule.tz);
  if ('error' in cron) return cron;
  const second = new Date(now - (now % 1000));
  try {
    const latest = Cron.match(cron, second) ? second.getTime() : Cron.prev(cron, second).getTime();
    return { latest, next: Cron.next(cron, new Date(now)).getTime() };
  } catch (err) {
    return { error: `${(err as Error).message}: the cron ${schedule.cron} never fires` };
  }
}
