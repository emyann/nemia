/**
 * The files a step's checks leave have rows, as the real pass settles the step (`test/story.ts`): the pass that reads a session settled
 * writes its try ended before any check is filed, and a check after another is filed on a later pass, so a folder is listed again as each
 * check ends. When a folder is due is proved (`contracts/listing-due.contract.ts`); what is held here is what the pass writes for it to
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
import { advanceRun, runWith, startRun } from '../src/runner.ts';
import { engineOf } from '../src/runtime-client.ts';
import { staged } from './story.ts';
import { typed } from './typed.ts';

const ROOT = scratch('wf-products-checks-');
fs.mkdirSync(path.join(ROOT, 'runs'), { recursive: true });
const ENV: Env = { ...process.env, WF_ROOT: ROOT, WF_VERIFY_REST: '1', WF_MAX_CONCURRENT: undefined, WF_MAX_RUNS: undefined };
const stage = staged({ runWith, main: typed, engineOf, env: ENV });

/** The folder of a workflow of one step, `make`, whose check `pages` runs once its check `lint` passed. */
const checkedTwice = () => {
  const dir = path.join(ROOT, 'checked');
  fs.mkdirSync(dir);
  fs.writeFileSync(path.join(dir, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
  const checks = '[ { name: lint, run: npm run lint, after: [] }, { name: pages, run: npm run pages, after: [ lint ] } ]';
  fs.writeFileSync(path.join(dir, 'make.md'), `---\nkind: step\nplace: git\nchecks: ${checks}\n---\nMake.\n`);
  return dir;
};

test('what each check of a step writes, takes away or writes again is in the rows once that check ended', async () => {
  const repo = path.join(ROOT, 'repo');
  fs.mkdirSync(repo);
  stage.place().world.repository(repo, {});
  const { id } = await stage.runPlaced(startRun({ brief: 'make it', repo, workflowDir: checkedTwice() }));
  const tick = () => stage.runWith(stage.board().e, advanceRun(runRecord(ROOT, id)));
  const folder = path.join(ROOT, 'runs', id, 'artifacts', 'make');
  const left = (name: string, text: string) => fs.writeFileSync(path.join(folder, name), text);
  const listed = async () => {
    await runDoorAt(ROOT, (door) => door.products.list(RunId.read(id)));
    const folders = await runDoorAt(ROOT, (door) => door.products.of(RunId.read(id)));
    return Object.fromEntries(folders.flatMap((f) => f.products.map((p) => [p.path, p.size])));
  };
  await tick();
  fs.mkdirSync(folder, { recursive: true });
  left('page.html', '1');
  left('draft.txt', '1');
  stage.board().settle(`${id}-make`, 'succeeded', { outcome: 'done', summary: 'made it', artifacts: [], needs: null });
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
