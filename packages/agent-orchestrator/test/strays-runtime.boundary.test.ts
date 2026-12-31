/**
 * The transcripts no task names, found and removed by the disk sweep through the runtime itself, over real files: those in the harness
 * folder of a factory of the store go 7 days after the feed said them, with what stood beside them, and the machine user's own folder,
 * a home of this file's set before `src` loads, is left whole. Everything else of the sweep is told on the stand-in, in
 * `src/store-files/strays.test.ts`.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';

const HOME = scratch('wf-strays-home-');
process.env.HOME = HOME;
delete process.env.CLAUDE_CONFIG_DIR;
const { Engine } = await import('agent-runtime');
const { aStore, ID, runOf, stepAt } = await import('./products-stage.ts');
const { plantedAt, strayLinesOf, straysFound, sweptOn } = await import('./strays-stage.ts');
const { secretsStandIn } = await import('./promised.ts');
const { Effect } = await import('effect');

const [OURS, THEIRS] = ['0f0f0f0f-0000-4000-8000-000000000001', '0f0f0f0f-0000-4000-8000-000000000002'];

test('a transcript left in a deleted factory’s harness folder goes on day 8, and the machine user’s own stay', async () => {
  const s = await aStore();
  await Effect.runPromise(s.door.runs.create(runOf({ make: stepAt('make', true) })));
  s.left('make', { 'a.md': 'left' });
  const projects = 'factories/deleted/harness/claude/projects/-w';
  const ours = [plantedAt(s, `${projects}/${OURS}.jsonl`, 200), plantedAt(s, `${projects}/${OURS}/subagents/a.jsonl`, 100)];
  const theirs = path.join(HOME, '.claude', 'projects', '-w', `${THEIRS}.jsonl`);
  fs.mkdirSync(path.dirname(theirs), { recursive: true });
  fs.writeFileSync(theirs, 'theirs');
  const engine = {
    layer: Engine.layer({
      secrets: secretsStandIn,
      root: path.join(s.home, 'engine'),
      harnesses: { claude: 'claude' },
      defaultHarness: 'claude',
    }),
  };

  for (const day of [0, 6]) await sweptOn(s, engine as never, day);
  assert.deepEqual(await straysFound(s), [`transcript claude/deleted/${OURS}`]);
  assert.ok(ours.every((at) => fs.existsSync(at)));
  await sweptOn(s, engine as never, 8);
  assert.deepEqual(
    [...ours, theirs].map((at) => fs.existsSync(at)),
    [false, false, true],
  );
  assert.deepEqual(
    (await strayLinesOf(s)).map(({ reason }) => reason),
    ['StrayFilesFound', 'StrayFilesRemoved'],
  );
  assert.equal(fs.existsSync(path.join(s.home, 'runs', ID)), true);
});
