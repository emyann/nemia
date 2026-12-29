/**
 * What is lit of a whole scene (`litOf`), over the served runs of the library: the rule of one node is proved by its contract, and this
 * holds what the scene hands it.
 */
import assert from 'node:assert/strict';
import { describe, test } from 'vitest';
import { NEEDED, PARTED } from '../.storybook/fixtures/runsGraph.ts';
import { runViewOf } from '../src/lib/api/judged.ts';
import { sceneOf } from '../src/lib/runsGraph.ts';
import { litOf, type Light } from '../src/lib/runsGraphLight.ts';

const scene = sceneOf(PARTED.map(runViewOf), NEEDED.map(runViewOf));

/** The id of the scene's run that ends with `end`. */
const idOf = (end: string) => scene.runs.find((run) => run.id.endsWith(end))!.id;

/** What a light lights, by the last four characters of the ids. */
const litBy = (light: Light) => {
  const lit = litOf(scene, light);
  return lit && [...lit].map((id) => id.slice(-4)).sort();
};

describe('what is lit of the graph', () => {
  test('a run picked lights all it waits on and all behind it, the parts to come among them', () => {
    assert.deepEqual(litBy({ kind: 'run', id: idOf('csan') }), ['3n28', 'come', 'csan', 'f821', 'kuru', 'yobs']);
  });

  test('a link that says who started a run is of its chain, though it is no wait', () => {
    assert.deepEqual(litBy({ kind: 'run', id: idOf('gc6p') }), ['come', 'f821', 'gc6p']);
    assert.equal(scene.runs.find((run) => run.id === idOf('gc6p'))?.behind, 0);
  });

  test('a count lights its runs alone', () => {
    assert.deepEqual(litBy({ kind: 'count', count: 'alive' }), ['f821', 'hui5', 'vce8']);
  });

  test('a run that left the graph and a count with no run light nothing', () => {
    assert.equal(litBy({ kind: 'run', id: 'guides-long-gone-0000' }), null);
    assert.equal(litBy({ kind: 'count', count: 'failure' }), null);
    assert.equal(litOf(scene, null), null);
  });
});
