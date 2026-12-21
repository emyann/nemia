/**
 * A factory's schedules as objects (`Schedule`, `ScheduleList`, from `objects`), in the factory's namespace, each named by its workflow:
 * its spec what the factory's file holds (its cron, brief, repository and zone), its status the package's listing of it
 * (`schedulesListed`, as `nemia get schedules` reads it) — when it was filed (`since`), its next fire, its last scheduled run and a kept
 * refusal of its latest fire. The default factory schedules nothing. What a schedule fired is found among every run's record, read through
 * the memo a caller that polls hands in (`keptRuns`): a warm read reads no finished run's record, and a run started since is read.
 */
import { setting } from '../../config/config.store.ts';
import { Effect } from 'effect';
import { API_VERSION, type Schedule, type ScheduleList } from 'objects';
import type { FactoryListing } from '../factory.ts';
import { keptRuns } from '../../runs/runs.store.ts';
import { NotFound, type Invalid } from '../../refusal/refusal.ts';
import { schedulesOf as heldSchedules } from '../applied/applied.store.ts';
import { scheduleRun, schedulesListed, type ScheduleRuns } from '../schedule/listed.store.ts';
import type { ScheduleListed } from '../schedule/schedule.ts';
import { factoryFiled } from './factory.verb.ts';
import { atRevisions, objectsListed, type AtRevisions, type ObjectQuery } from '../../object/listed.verb.ts';

/**
 * The object of the schedule `s`, which the factory `listing`'s file holds.
 * @param s The schedule as listed.
 * @param listing The factory's file, which reads, that holds the schedule.
 * @param at The revisions of the Schedule kind.
 */
export const scheduleOf = (s: ScheduleListed, listing: Exclude<FactoryListing, { error: string }>, at: AtRevisions) => {
  const since = listing.schedules[s.workflow]?.since ?? '';
  const spec: Schedule['spec'] = {
    cron: s.cron,
    brief: s.brief,
    ...(s.repo === null ? {} : { repo: s.repo }),
    ...(s.tz === null ? {} : { tz: s.tz }),
  };
  const status: Schedule['status'] = {
    since,
    ...(s.next === null ? {} : { next: s.next }),
    ...(s.last === null ? {} : { last: { ...s.last } }),
    ...(s.refused === null ? {} : { refused: s.refused }),
  };
  return {
    apiVersion: API_VERSION,
    kind: 'Schedule',
    metadata: { name: s.workflow, namespace: s.factory, creationTimestamp: since, resourceVersion: at.stamp(s.factory, s.workflow) },
    spec,
    status,
  } satisfies Schedule;
};

/**
 * The schedules of the factory `namespace`, read now, the runs read through `memo` where one is handed; none for the default factory or a
 * file that does not read; `NotFound` where no factory has the name.
 * @param home The store's root.
 * @param namespace The factory's name.
 * @param memo The run memo a caller that polls hands in; undefined to read every record.
 * @param at The revisions its objects are stamped at.
 */
export const schedulesOf = Effect.fn('schedulesOf')(function* (
  home: string,
  namespace: string,
  memo: ScheduleRuns | undefined,
  at: AtRevisions,
) {
  const { listing } = yield* factoryFiled(home, namespace);
  if (listing === undefined || 'error' in listing) return [];
  const verify = yield* setting('verifyRest');
  const listed = yield* Effect.flatMap(keptRuns(memo, scheduleRun, verify), (runs) => schedulesListed(home, runs));
  return listed
    .filter((s) => s.factory === namespace)
    .map((s) => scheduleOf(s, { ...listing, schedules: heldSchedules(home, listing) }, at));
});

/** A page of the schedules of the factory `namespace` (`ScheduleList`), read now at the store `home`, the runs through `memo`. */
export const scheduleList = Effect.fn('scheduleList')(function* (
  home: string,
  namespace: string,
  query: ObjectQuery,
  memo: ScheduleRuns | undefined,
) {
  const at = yield* atRevisions('Schedule', home);
  const listed: ScheduleList = yield* objectsListed('Schedule', yield* schedulesOf(home, namespace, memo, at), query, 'schedule', at.head);
  return listed;
});

/** The schedule of the workflow `name` in the factory `namespace`, the runs read through `memo`; `NotFound` where it schedules none. */
export const scheduleObject = Effect.fn('scheduleObject')(function* (
  home: string,
  namespace: string,
  name: string,
  memo: ScheduleRuns | undefined,
) {
  const found = (yield* schedulesOf(home, namespace, memo, yield* atRevisions('Schedule', home))).find((s) => s.metadata.name === name);
  if (found === undefined)
    return yield* Effect.fail<NotFound | Invalid>(
      new NotFound({
        message: `the factory ${namespace} schedules no workflow ${name}: schedule it with nemia apply -f schedule.yaml -n ${namespace}`,
        details: { kind: 'Schedule', name },
      }),
    );
  return found;
});
