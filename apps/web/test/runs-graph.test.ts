/**
 * The graph of the runs in flight, where its contract does not reach: what stands behind each run, however far (`behindTestedSpec`), and
 * that the links left out lose no connection, over every graph of four runs; the scene built from served runs; and the places.
 */
import assert from 'node:assert/strict';
import { describe, test } from 'vitest';
import { holds } from '@emyann/tsverify';
import { behindTestedSpec, type LinkKind } from '../contracts/runs-graph.contract.ts';
import { LINKED, NEEDED } from '../.storybook/fixtures/runsGraph.ts';
import { runViewOf } from '../src/lib/api/judged.ts';
import { behindOf, drawnOf, neededOf, sceneOf, type GraphLink } from '../src/lib/runsGraph.ts';
import { placesOf, type PlaceNode } from '../src/lib/runsGraphPlaces.ts';

const RUNS = ['a', 'b', 'c', 'd'];
const PAIRS = RUNS.flatMap((from) => RUNS.filter((to) => to !== from).map((to) => ({ from, to })));
const KINDS: readonly LinkKind[] = ['after', 'held', 'started'];

/** Every graph of four runs, its links' kinds taken in turn from `kinds`. */
const graphsOf = (kinds: readonly LinkKind[]) =>
  Array.from({ length: 2 ** PAIRS.length }, (_, mask) =>
    PAIRS.flatMap((pair, i) => (mask & (1 << i) ? [{ ...pair, kind: kinds[(i + mask) % kinds.length] } satisfies GraphLink] : [])),
  );

const GRAPHS = [...KINDS.map((kind) => graphsOf([kind])), graphsOf(KINDS)].flat();

/** What stands behind each run, in one order. */
const said = (links: readonly GraphLink[]) => {
  const behind = behindOf(links);
  return RUNS.map((run) => [...(behind[run] ?? [])].sort());
};

/** The links that are waits: all but a start. */
const waits = (links: readonly GraphLink[]) => links.filter((link) => link.kind !== 'started');

describe('every graph of four runs', () => {
  for (const [name, law] of Object.entries(behindTestedSpec.ensures)) {
    const keeps = holds(law as never) as (run: { input: unknown[]; output: unknown }) => boolean;
    test(`behindOf keeps ${name}`, () => {
      for (const links of GRAPHS) assert.ok(keeps({ input: [links], output: behindOf(links) }), JSON.stringify(links));
    });
  }

  test('a link left out loses no connection, a wait no wait', () => {
    for (const links of GRAPHS) {
      const drawn = drawnOf(links);
      assert.deepEqual(said(drawn), said(links), JSON.stringify(links));
      assert.deepEqual(said(waits(drawn)), said(waits(links)), JSON.stringify(links));
    }
  });
});

const open = LINKED.map(runViewOf);
const named = NEEDED.map(runViewOf);
const [trails, index, walks] = open as [(typeof open)[0], (typeof open)[0], (typeof open)[0]];

/** What the links of a scene say, by the last four characters of the ids they join. */
const saysOf = (scene: ReturnType<typeof sceneOf>) =>
  Object.fromEntries(scene.links.map((link) => [`${link.from.slice(-4)}>${link.to.slice(-4)}`, link.says]));

describe('the scene', () => {
  test('a run named by three fields is read once, and an open one never', () => {
    const id = named[0].id;
    const thrice = { ...walks, after: [id, id], holdUntil: [id, index.id], startedBy: { run: id, node: 'articles' } };
    assert.deepEqual(neededOf([index, thrice]), [id, ...index.after].sort());
  });

  test('a link a longer way says is left out, and a run read by name says how it ended by its phase', () => {
    const failed = named.map((run) => (run.id === index.after[1] ? { ...run, phase: 'failed' as const } : run));
    assert.deepEqual(saysOf(sceneOf(open, failed)), {
      '3n28>csan': 'done',
      '4ewu>yobs': 'failed',
      'csan>yobs': 'yours',
      'gc6p>f821': 'done',
      'yobs>f821': 'waits',
      'yobs>kuru': 'waits',
    });
  });

  test('an open run a label leaves out of the list is drawn as what it does, never as over', () => {
    const scene = sceneOf([index], [trails]);
    assert.deepEqual(scene.runs.find((run) => run.id === trails.id)?.source, { over: false, succeeded: false, tone: 'yours' });
    assert.equal(scene.counts.yours, 1);
  });

  test('parts to come are one number however many edges serve their count, and wait behind nobody', () => {
    const edge = { to: 'articles', kind: 'after' as const, count: 9 };
    const graph = {
      ...walks.graph,
      nodes: [...walks.graph.nodes, { name: 'articles', kind: 'workflow' as const, workflow: 'article', forEach: 'plan.articles' }],
      edges: [...walks.graph.edges, { from: 'plan', ...edge }, { from: 'write', ...edge }],
    };
    const scene = sceneOf([{ ...walks, graph }], []);
    assert.deepEqual(scene.folds, [{ id: `${walks.id}/to-come`, of: walks.id, count: 9 }]);
    assert.equal(scene.runs[0]?.behind, 0);
  });
});

describe('the places', () => {
  const nodes: PlaceNode[] = [
    ...RUNS.map((id) => ({ id, kind: 'open' as const, mark: 54 })),
    { id: 'over', kind: 'row' },
    { id: 'fold', kind: 'fold' },
    ...Array.from({ length: 9 }, (_, i) => ({ id: `lone-${i}`, kind: 'open' as const, mark: i % 2 ? 54 : 120 })),
  ];
  const links = [
    ['over', 'a'],
    ['a', 'b'],
    ['a', 'c'],
    ['b', 'd'],
    ['c', 'd'],
    ['over', 'd'],
    ['d', 'fold'],
  ].map(([from, to]) => ({ id: `${from}>${to}`, from: from, to: to }));
  const laid = placesOf(nodes, links);

  test('no two overlap, and no run nothing links shares a column with one that is linked', () => {
    const apart = laid.places.flatMap((one, i) =>
      laid.places
        .slice(i + 1)
        .filter((two) => one.x < two.x + two.width && two.x < one.x + one.width && one.y < two.y + two.height && two.y < one.y + one.height)
        .map((two) => [one.id, two.id]),
    );
    assert.deepEqual(apart, []);
    const lone = laid.places.filter((place) => place.id.startsWith('lone'));
    const right = Math.max(...laid.places.filter((place) => !lone.includes(place)).map((place) => place.x + place.width));
    assert.ok(lone.every((place) => place.x > right));
    assert.ok(new Set(lone.map((place) => place.x)).size > 1, 'nine of them take more than one column');
  });

  test('the same runs and links stand in the same places in whatever order they come', () => {
    assert.deepEqual(placesOf([...nodes].reverse(), [...links].reverse()), laid);
  });
});
