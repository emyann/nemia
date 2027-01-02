/**
 * The factories' schedules as they read now: each with its fires around now, the tick's kept try and its last run (`schedulesRead`), due
 * or not (`isDue`), and listed as `nemia get runs` and the api list them (`schedulesListed`).
 */
import type { Run } from '../../record/record.ts';
import type { RecordMemo } from '../../rest/index.ts';
import { Effect } from 'effect';
import { listedAt } from '../door/factories.store.ts';
import type { FactoryListing } from '../factory.ts';
import type { Factory, Schedule } from '../factory.ts';
import { schedulesOf } from '../applied/applied.store.ts';
import { firesOf, readScheduleTries, type ScheduleTries } from './schedule.store.ts';
import { scheduleDue, settledFire, type ScheduleTry } from './schedule.ts';

/** What a schedule reads of a run: which fire of which schedule started it, and the run itself, for its last run's line. */
export type ScheduleRun = Pick<Run, 'id' | 'createdAt' | 'scheduled'>;

/**
 * A run as a schedule's listing reads it (`ScheduleRun`): which fire of which schedule started it, and when the run was created.
 * @param run The run's record.
 */
export const scheduleRun = (run: Run) => ({
  id: run.id,
  createdAt: run.createdAt,
  ...(run.scheduled === undefined ? {} : { scheduled: run.scheduled }),
});

/** The memo a caller that polls the factories keeps of what their schedules read of every run. */
export type ScheduleRuns = RecordMemo<ScheduleRun>;

/** A schedule as a pass reads it: its factory and workflow, what the factory's file says, its fires around now, and the tick's kept try. */
export type Read = {
  factory: Factory;
  workflow: string;
  schedule: Schedule;
  fires: { latest: number; next: number } | { error: string };
  kept: ScheduleTry | undefined;
  last: ScheduleRun | undefined;
};

/** The newest run `runs` holds that the schedule of `workflow` in `factory` started, by the fire it was started for. */
const lastRun = (runs: readonly ScheduleRun[], factory: string, workflow: string) =>
  runs
    .flatMap((run) => {
      const scheduled = run.scheduled;
      return scheduled?.factory === factory && scheduled.workflow === workflow ? [{ run, due: Date.parse(scheduled.due) }] : [];
    })
    .sort((a, b) => b.due - a.due)[0]?.run;

/**
 * Every schedule of every factory of `listing` that reads, factories by name, then workflows by name, each read at `now`.
 * @param listing The store's factories, as the Factory door lists them.
 * @param home The store's root.
 * @param runs The store's runs as a schedule reads them (`ScheduleRun`), whose newest of each schedule is its last run.
 * @param tries The tick's kept tries (`readScheduleTries`).
 * @param now The time the fires are read around, in milliseconds since the epoch.
 */
export function schedulesRead(
  listing: readonly FactoryListing[],
  home: string,
  runs: readonly ScheduleRun[],
  tries: ScheduleTries,
  now: number,
) {
  return listing
    .filter((f): f is Factory & { file: string } => !('error' in f))
    .sort((a, b) => a.name.localeCompare(b.name))
    .flatMap((factory) =>
      Object.entries(schedulesOf(home, factory))
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        .map(([workflow, schedule]) => {
          return {
            factory,
            workflow,
            schedule,
            fires: firesOf(schedule, now),
            kept: tries(factory.name, workflow),
            last: lastRun(runs, factory.name, workflow),
          };
        }),
    ) satisfies Read[] as Read[];
}

/**
 * Whether the schedule read is due now (`scheduleDue`): never when its cron gives no fire.
 * @param r The schedule as a pass read it (`schedulesRead`).
 */
export const isDue = (r: Read): r is Read & { fires: { latest: number; next: number } } =>
  !('error' in r.fires) &&
  scheduleDue({
    latest: r.fires.latest,
    since: Date.parse(r.schedule.since),
    last: r.last?.scheduled ? Date.parse(r.last.scheduled.due) : undefined,
    settled: settledFire(r.kept),
  });

/** The last run of a schedule read: its newest run in the store, else the run its kept try started, when that record is gone. */
function lastOf(r: Read) {
  if (r.last) return { run: r.last.id, at: r.last.createdAt };
  return r.kept?.run ? { run: r.kept.run, at: r.kept.at } : null;
}

/** Why the schedule read does not start: its cron gives no fire, or its kept try refused its latest fire; null otherwise. */
function refusedOf(r: Read) {
  if ('error' in r.fires) return r.fires.error;
  return r.kept?.refused && Date.parse(r.kept.due) === r.fires.latest ? (r.kept.why ?? null) : null;
}

/**
 * Every factory's schedules as `nemia get runs` and the api list them (`ScheduleListed`), at `now`. An old schedule's retired `repo` is
 * listed as it reads, so a write that sends it back keeps it, and is ignored: its runs work on the factory's wiring's repository.
 * @param home The store's root.
 * @param runs The store's runs as a schedule reads them (`ScheduleRun`), whose newest of each schedule is its last run.
 * @param now The time the fires are read around, in milliseconds since the epoch; absent, the clock's.
 */
export const schedulesListed = Effect.fn('schedulesListed')(function* (
  home: string,
  runs: readonly ScheduleRun[],
  now: number = Date.now(),
) {
  const listing = yield* listedAt(home);
  return schedulesRead(listing, home, runs, yield* readScheduleTries(home), now).map((r) => ({
    factory: r.factory.name,
    workflow: r.workflow,
    cron: r.schedule.cron,
    tz: r.schedule.tz ?? null,
    brief: r.schedule.brief,
    repo: r.schedule.repo ?? null,
    next: 'error' in r.fires ? null : new Date(r.fires.next).toISOString(),
    last: lastOf(r),
    refused: refusedOf(r),
  }));
});
