/**
 * What the sidebar and Home list and count: which factories they list (`sidebarFactories`), and from the one store-wide read of the runs
 * not finished what each says of itself (`factorySigns`, proved by `contracts/factory-signs.contract.ts`; `sidebarRunsOf`). Pure.
 */
import type { FactorySignsOf, SidebarFactory, SidebarRun } from '../../contracts/factory-signs.contract.ts';
import { judged } from './api/judged.ts';
import type { Factory } from './api/factories.ts';
import type { OpenRuns } from './api/runs.ts';
import { working } from './atWork.ts';
import { factoriesShown, holdsRuns } from './factories.ts';

/**
 * What a factory's line says: how many of its runs wait on the person, how many are in flight, how many wait on the runs they
 * started, and whether a session of it is at work.
 * @param factory The factory, by its name and whether it is the default.
 * @param runs The runs of the store-wide read, each by the factory it names.
 */
export const factorySigns: FactorySignsOf = (factory, runs) => {
  const own = runs.filter((run) => (factory.default ? run.factory === null : run.factory === factory.name));
  return {
    waiting: own.filter((run) => run.stands === 'waits').length,
    inFlight: own.filter((run) => run.stands === 'flies').length,
    onParts: own.filter((run) => run.stands === 'onParts').length,
    alive: own.some((run) => run.working),
  };
};

/**
 * The runs of the store-wide read as the sidebar counts them: those that wait on the person, those in flight, which wait on nobody, and
 * those open on the runs they started, each part of which is a run of its own beside them. A run is working where it is judged, not
 * called off, and a session or a check's command of a step of it runs.
 * @param open The runs not finished, every factory's.
 */
export function sidebarRunsOf(open: Pick<OpenRuns, 'waiting' | 'inFlight' | 'onParts'>) {
  const row = (stands: SidebarRun['stands']) => (run: OpenRuns['waiting'][number] | OpenRuns['inFlight'][number]) => ({
    factory: run.factory,
    stands,
    working: judged(run) && !run.cancelledAt && run.steps.some((step) => working(run, step)),
  });
  return [
    ...open.waiting.map(row('waits')),
    ...open.inFlight.map(row('flies')),
    ...open.onParts.map(row('onParts')),
  ] satisfies SidebarRun[];
}

/**
 * The factories the sidebar lists, from what is read so far: none while `factories` is unread, and none while no factory is named and
 * `held`, the default factory's light answer, is unread. Else those the machine shows (`factoriesShown`), the default among them only
 * while its answer counts a run, and `open` after them where they leave it out, the default factory once one is filed; a name no
 * factory has is never listed, so no read is asked of it.
 * @param factories The factories the api listed, undefined while they are unread.
 * @param held The default factory's light answer, undefined while it is unread.
 * @param open The factory the page sits in, none at the store's level.
 */
export function sidebarFactories(
  factories: readonly Factory[] | undefined,
  held: Parameters<typeof holdsRuns>[0] | undefined,
  open: string | undefined,
) {
  if (factories === undefined) return [];
  if (factories.every((f) => f.default) && held === undefined) return [];
  const listed: SidebarFactory[] = factoriesShown(factories, held !== undefined && holdsRuns(held)).map((f) => ({
    name: f.name,
    default: f.default,
  }));
  const own = factories.find((f) => f.name === open);
  if (own === undefined || listed.some((item) => item.name === open)) return listed;
  return [...listed, { name: own.name, default: own.default }];
}
