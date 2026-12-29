/**
 * What a press lights on the graph of the runs in flight: what is lit after a press, whether a count is drawn pressed and whether a run is
 * lit, each proved by `contracts/runs-graph-light.contract.ts`; and what is lit of a whole scene (`litOf`), which
 * `test/runs-graph-light.test.ts` holds. Pure.
 */
import type { CountOn, Light, LightAfter, LitBy } from '../../contracts/runs-graph-light.contract.ts';
import type { GraphScene } from './runsGraph.ts';

export type { Light, LightPress } from '../../contracts/runs-graph-light.contract.ts';

/**
 * Whether a count is drawn pressed: it is what is lit, or the run picked is the one it holds.
 * @param light What is lit, null where nothing is.
 * @param count The count.
 * @param ids The runs in it.
 */
export const countOn: CountOn = (light, count, ids) => {
  if (light === null) return false;
  return light.kind === 'count' ? light.count === count : ids.length === 1 && ids.at(0) === light.id;
};

/**
 * What is lit after a press: what was pressed, or nothing where it was lit already; a count of one picks its run.
 * @param light What is lit, null where nothing is.
 * @param press What was pressed.
 */
export const lightAfter: LightAfter = (light, press) => {
  if (press.kind === 'out') return null;
  if (press.kind === 'run') return light?.kind === 'run' && light.id === press.id ? null : { kind: 'run', id: press.id };
  const first = press.ids.at(0);
  if (first === undefined) return light;
  if (countOn(light, press.count, press.ids)) return null;
  return press.ids.length === 1 ? { kind: 'run', id: first } : { kind: 'count', count: press.count };
};

/**
 * Whether a run, or parts to come, is lit: with a run picked, it and all of its chain; with a count, the runs in it alone.
 * @param light What is lit.
 * @param node The run or the parts, by its id, its counts and what stands behind it.
 * @param behindPick What stands behind the run picked; empty for a count.
 * @public tsverify proves it through this export.
 */
export const litBy: LitBy = (light, node, behindPick) =>
  light.kind === 'count'
    ? node.counts.includes(light.count)
    : node.id === light.id || node.behind.includes(light.id) || behindPick.includes(node.id);

/**
 * The ids of what is lit of a scene, runs and parts to come alike; null where nothing is: no light, a picked run that has left the graph,
 * or a count that is now empty.
 * @param scene What the graph draws.
 * @param light What a person lit.
 */
export function litOf(scene: Pick<GraphScene, 'runs' | 'folds'>, light: Light | null) {
  if (light === null) return null;
  const { runs, folds } = scene;
  const pick = light.kind === 'run' ? runs.find((run) => run.id === light.id) : undefined;
  const nodes = [
    ...runs.map(({ id, counts, chain }) => ({ id, counts, behind: chain })),
    ...folds.map(({ id }) => ({ id, counts: [], behind: [] })),
  ];
  const lit = nodes.filter((node) => litBy(light, node, pick?.chain ?? [])).map((node) => node.id);
  return lit.length === 0 || (light.kind === 'run' && !pick) ? null : new Set(lit);
}
