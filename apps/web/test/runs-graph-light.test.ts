/**
 * What is lit of a whole scene (`litOf`), over the served runs of the library: the rule of one node is proved by its contract, and this
 * holds what the scene hands it.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ratio, rgbOf } from 'test-kit/contrast';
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

test('what is dim reads on the ground at 4.5:1 at least in both schemes, by the share the stylesheet writes', () => {
  const read = (file: string) => fs.readFileSync(path.resolve(import.meta.dirname, file), 'utf8');
  const share = /--graph-dim-ink: color-mix\(in srgb, var\(--md-sys-color-on-surface-variant\) (\d+)%/.exec(read('../src/styles.css'));
  assert.ok(share, 'the stylesheet writes the share of the ink');
  const part = Number(share[1]) / 100;
  const theme = read('../../../packages/ui/theme/theme.css');
  const role = (name: string) =>
    [...theme.matchAll(new RegExp(`--md-sys-color-${name}:\\s*(hsl\\([^)]*\\))`, 'g'))].map((m) => rgbOf(m[1]));
  const [inks, grounds] = [role('on-surface-variant'), role('background')];
  assert.equal(inks.length, 2, 'one a scheme');
  inks.forEach((ink, i) => {
    const mixed = (at: 0 | 1 | 2) => ink[at] * part + grounds[i][at] * (1 - part);
    assert.ok(ratio([mixed(0), mixed(1), mixed(2)], grounds[i]) >= 4.5);
  });
});
