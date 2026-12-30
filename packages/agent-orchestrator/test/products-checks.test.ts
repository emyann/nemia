/**
 * The rows of a step's files as the real pass settles the step (`test/story.ts`). What its checks leave has rows: the pass that reads a
 * session settled writes its try ended before any check is filed, and a check after another is filed on a later pass, so a folder is listed
 * again as each check ends. And a file its closeout named that was not there is lost, though the run leaves it out of the `closeout.json`
 * it writes. When a folder is due is proved (`contracts/listing-due.contract.ts`); what is held here is what the pass writes for it to
 * read.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { runDoorAt, runRecord } from '../testing.ts';
import type { Env } from '../src/config/config.store.ts';
import { RunId } from '../src/record/record.model.ts';
import { advanceRun, retryRun, runWith, startRun } from '../src/runner.ts';
import { engineOf } from '../src/runtime-client.ts';
import { productsOnce } from '../src/store-files/products.verb.ts';
import { staged } from './story.ts';
import { typed } from './typed.ts';

const ROOT = scratch('wf-products-checks-');
fs.mkdirSync(path.join(ROOT, 'runs'), { recursive: true });
const ENV: Env = { ...process.env, WF_ROOT: ROOT, WF_VERIFY_REST: '1', WF_MAX_CONCURRENT: undefined, WF_MAX_RUNS: undefined };
const stage = staged({ runWith, main: typed, engineOf, env: ENV });

/** The folder of a workflow named `name` of one step, `make`, whose frontmatter has `keys` besides. */
const workflowOf = (name: string, keys = '') => {
  const dir = path.join(ROOT, name);
  fs.mkdirSync(dir);
  fs.writeFileSync(path.join(dir, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
  fs.writeFileSync(path.join(dir, 'make.md'), `---\nkind: step\nplace: git\n${keys}---\nMake.\n`);
  return dir;
};

/** A run of `workflowDir` whose first pass filed `make`: its id, a pass of it, its files folder, and the state and size its rows say. */
const started = async (workflowDir: string) => {
  const repo = fs.mkdtempSync(path.join(ROOT, 'repo-'));
  stage.place().world.repository(repo, {});
  const { id } = await stage.runPlaced(startRun({ brief: 'make it', repo, workflowDir }));
  const tick = () => stage.runWith(stage.board().e, advanceRun(runRecord(ROOT, id)));
  await tick();
  const folder = path.join(ROOT, 'runs', id, 'artifacts', 'make');
  fs.mkdirSync(folder, { recursive: true });
  const listed = async () => {
    await stage.runWith(stage.board().e, productsOnce());
    const folders = await runDoorAt(ROOT, (door) => door.products.of(RunId.read(id)));
    return Object.fromEntries(folders.flatMap((f) => f.products.map((p) => [p.path, p.state === 'kept' ? p.size : p.state])));
  };
  return { id, tick, folder, listed, left: (name: string, text: string) => fs.writeFileSync(path.join(folder, name), text) };
};

const signed = (artifacts: readonly { readonly path: string }[] = []) => ({ outcome: 'done', summary: 'made it', artifacts, needs: null });

test('what each check of a step writes, takes away or writes again is in the rows once that check ended', async () => {
  const checks = '[ { name: lint, run: npm run lint, after: [] }, { name: pages, run: npm run pages, after: [ lint ] } ]';
  const { id, tick, folder, listed, left } = await started(workflowOf('checked', `checks: ${checks}\n`));
  left('page.html', '1');
  left('draft.txt', '1');
  stage.board().settle(`${id}-make`, 'succeeded', signed());
  assert.deepEqual((await tick()).checked, ['make']);
  assert.deepEqual(await listed(), { 'draft.txt': 1, 'page.html': 1 });

  left('lint.txt', '22');
  stage.board().settle(`${id}-make-check-lint`, 'succeeded', undefined, 0);
  assert.deepEqual((await tick()).checked, ['make']);
  assert.deepEqual(await listed(), { 'draft.txt': 1, 'lint.txt': 2, 'page.html': 1 });

  left('shot.png', '333');
  left('page.html', '4444');
  fs.rmSync(path.join(folder, 'draft.txt'));
  stage.board().settle(`${id}-make-check-pages`, 'succeeded', undefined, 0);
  await tick();
  assert.deepEqual(await listed(), { 'lint.txt': 2, 'page.html': 4, 'shot.png': 3 });
});

test('a file the closeout of a signed try named and the run did not find is lost, until another try signs off without it', async () => {
  const { id, tick, folder, listed, left } = await started(workflowOf('plain'));
  left('shot.png', '1');
  const named = ['shot.png', 'never.png'].map((name) => ({ path: path.join(folder, name) }));
  const lacking = signed([...named, { path: 'docs/gone.md' }]);
  stage.board().settle(`${id}-make`, 'succeeded', lacking);
  await tick();
  assert.deepEqual(await listed(), {}, 'the run asked again at once, and that try is at work');
  stage.board().settle(`${id}-make-try2`, 'succeeded', lacking);
  await tick();
  const handed = fs.readFileSync(path.join(folder, 'closeout.json'), 'utf8');
  assert.deepEqual([handed.includes('shot.png'), handed.includes('never.png')], [true, false]);
  assert.deepEqual(await listed(), { 'docs/gone.md': 'lost', 'never.png': 'lost', 'shot.png': 1 });

  await stage.runWith(stage.board().e, retryRun(id, 'make', { mode: 'fresh' }));
  await tick();
  stage.board().settle(`${id}-make-try3`, 'succeeded', signed(named.slice(0, 1)));
  await tick();
  assert.deepEqual(await listed(), { 'shot.png': 1 });
});
