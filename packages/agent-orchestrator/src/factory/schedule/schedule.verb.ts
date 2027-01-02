/**
 * The factories' schedules (`schedulesRead`): started when due by the tick (`startDue`, through `startRun`, the start a person's takes),
 * and written by `nemia apply` and `nemia delete` of a Schedule, which the api serves as its writes,
 * `/api/namespaces/:namespace/schedules/:name`. No level is read here: a schedule is the daemon's, and starts at every level.
 */
import { StoreRoot } from '../../config/root.store.ts';
import path from 'node:path';
import { Cause, Effect, Exit, Schema } from 'effect';
import { ScheduleWrite } from 'objects';
import { type Handled } from '../../command/entry.verb.ts';
import type { Run } from '../../record/record.ts';
import { isDue, schedulesRead, type Read } from './listed.store.ts';
import { workflowFolder } from '../../folder/folder.store.ts';
import { FactoryDoor, filedFactory, scheduleOf, scheduleRefused } from '../door/factories.store.ts';
import { schedulesOf } from '../applied/applied.store.ts';
import { wire } from '../wiring/wire.verb.ts';
import { unscheduledRefusal } from '../factory.ts';
import { Invalid, NotFound } from '../../refusal/refusal.ts';
import { refusalLine } from '../../fixes/index.ts';
import type { Schedule } from '../factory.ts';
import { startRun, wiredRepoFor } from '../../start/start.verb.ts';
import { putScheduleTry, readScheduleTries } from './schedule.store.ts';
import type { ScheduleStarted, ScheduleTry } from './schedule.ts';

/**
 * The start of the schedule read `r` for its fire `due`, as a person's `nemia start --factory` is: on the repository the factory's wiring
 * names for its workflow, else its only one (`wiredRepoFor`), whatever retired `repo` an old schedule names; its folder the factory's
 * tree's before the repository's `workflows/` when it is made from a template. Refused, `Invalid`, naming the attach, where the wiring
 * places the workflow on none of its repositories, and `NotFound` where the factory is no longer filed.
 */
const started = (r: Read, due: string) =>
  Effect.gen(function* () {
    const repo = yield* wiredRepoFor(r.factory.name, r.workflow);
    if (repo === undefined)
      return yield* Effect.fail(
        new NotFound({
          message: `The factory ${r.factory.name} is no longer filed, so its schedule of ${r.workflow} starts nothing: see the factories with nemia get factories. Nothing was started.`,
          details: { kind: 'Factory', name: r.factory.name },
        }),
      );
    const home = yield* StoreRoot;
    const at = repo ?? undefined;
    return yield* startRun({
      brief: r.schedule.brief,
      ...(at === undefined ? {} : { repo: at }),
      repoNamed: false,
      workflowDir: workflowFolder(r.workflow, path.join(r.factory.tree ?? at ?? home, 'workflows'), at, r.factory.tree, home),
      factory: r.factory.name,
      scheduled: { factory: r.factory.name, workflow: r.workflow, due },
    });
  });

/**
 * The next fire of the factories' schedules after `now`: the earliest `fires.next` of those whose cron gives one, in milliseconds since the
 * epoch, or null where none does. The moment the step across runs next has a schedule to start, which only the clock brings.
 * @param runs The runs the schedules read their last run off (`schedulesRead`).
 * @param now The time the fires are read around, in milliseconds since the epoch.
 */
export const nextFire = Effect.fn('nextFire')(function* (runs: readonly Run[], now: number = Date.now()) {
  const home = yield* StoreRoot;
  const listing = yield* (yield* FactoryDoor).factories.listed();
  let earliest: number | null = null;
  for (const r of schedulesRead(listing, home, runs, () => undefined, now))
    if (!('error' in r.fires) && (earliest === null || r.fires.next < earliest)) earliest = r.fires.next;
  return earliest;
});

/**
 * The tick's scheduled start: the first schedule due (`scheduleDue`), factories by name, then workflows by name, started through `startRun`
 * on the repository the factory's wiring names for the workflow (`started`); one a pass, none when none is due. Its try is kept for its
 * fire (`putScheduleTry`): a start, so a removed run does not bring its fire back; a refusal (exit 2), not tried again until the next
 * fire; a failure, tried again on the next pass and said as `again` while it reads the same. A try that cannot be written is said all the
 * same.
 */
export const startDue = Effect.fn('startDue')(function* (runs: readonly Run[], now: number = Date.now()) {
  const home = yield* StoreRoot;
  const listing = yield* (yield* FactoryDoor).factories.listed();
  const due = schedulesRead(listing, home, runs, yield* readScheduleTries(home), now).find(isDue);
  if (!due) return undefined;
  const at = { factory: due.factory.name, workflow: due.workflow, due: new Date(due.fires.latest).toISOString() };
  const exit = yield* Effect.exit(started(due, at.due));
  const keep = (tried: ScheduleTry) =>
    putScheduleTry(home, at.factory, at.workflow, tried).pipe(
      Effect.catchDefect(() => Effect.void),
      Effect.ignore,
    );
  if (Exit.isSuccess(exit)) {
    yield* keep({ due: at.due, at: new Date().toISOString(), run: exit.value.id });
    return { ...at, run: exit.value.id } satisfies ScheduleStarted;
  }
  const err = Cause.squash(exit.cause);
  const why = refusalLine(err);
  const refused = (err as { exitCode?: number }).exitCode === 2;
  const last = due.kept;
  if (!refused && last && !last.refused && last.run === undefined && last.due === at.due && last.why === why)
    return { ...at, failed: why, again: true } satisfies ScheduleStarted;
  yield* keep({ due: at.due, at: new Date().toISOString(), why, refused });
  return (refused ? { ...at, refused: why } : { ...at, failed: why, again: false }) satisfies ScheduleStarted;
});

/** What `nemia apply -f schedule.yaml -n <factory>` answers: the file written, the schedule, and the one it replaced, or null. */
type Scheduled = { file: string; schedule: Schedule; replaced: Schedule | null };

/**
 * What `nemia apply -f schedule.yaml -n <factory>` takes: the factory, the workflow, and the Schedule's write (`objects`'
 * `ScheduleWrite`).
 */
export const ScheduleInput = Schema.Struct({ ...ScheduleWrite.fields, factory: Schema.String, workflow: Schema.String });
export type ScheduleInput = typeof ScheduleInput.Type;

/** What `nemia delete schedules/<workflow> -n <factory>` takes: the factory, and the workflow whose schedule is taken back. */
export const UnscheduleInput = Schema.Struct({ factory: Schema.String, workflow: Schema.String });
export type UnscheduleInput = typeof UnscheduleInput.Type;

/** `nemia apply -f schedule.yaml -n <factory>`: a workflow the factory has attached, started by the daemon at each fire of its cron. */
export const FACTORY_SCHEDULE: Handled<Scheduled, ScheduleInput> = {
  input: ScheduleInput,
  handler: ({ factory, workflow, cron, brief, repo, tz }) => {
    const opts = { workflow, cron, brief, ...(repo ? { repo } : {}), ...(tz ? { tz } : {}) };
    const schedule = scheduleOf(opts);
    return Effect.map(
      wire(factory, { verb: 'schedule', workflow, schedule }, (named) => scheduleRefused(named, opts)),
      ({ was, file }) => ({ file, schedule, replaced: was.schedules[workflow] ?? null }),
    );
  },
};

/** `nemia delete schedules/<workflow> -n <factory>`: a workflow's schedule taken back. */
export const FACTORY_UNSCHEDULE: Handled<{ file: string; cleared: Schedule }, UnscheduleInput> = {
  input: UnscheduleInput,
  handler: ({ factory, workflow }) => {
    return Effect.gen(function* () {
      const home = yield* StoreRoot;
      const held = yield* filedFactory(factory, 'unschedule');
      if (held.schedules[workflow] === undefined && schedulesOf(home, held)[workflow] !== undefined)
        return yield* Effect.fail(
          new Invalid({
            message: `${factory} schedules ${workflow} from a start it accepted, which is not its own schedule to delete: take it back with nemia factory upgrade ${factory} --decline ${workflow}. Nothing was unscheduled.`,
            details: { kind: 'Schedule', name: workflow },
          }),
        );
      const { was, file } = yield* wire(factory, { verb: 'unschedule', workflow });
      const cleared = was.schedules[workflow];
      if (cleared === undefined)
        return yield* Effect.fail(
          new NotFound({
            message: unscheduledRefusal(factory, workflow, Object.keys(was.schedules)),
            details: { kind: 'Schedule', name: workflow },
          }),
        );
      return { file, cleared };
    });
  },
};
