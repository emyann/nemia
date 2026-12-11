/**
 * A run of a quick-shaped workflow on the stand-ins: `implement → review → land`, with no spec before it and no gate anywhere, planted
 * as `quick/` in a copy of the tests' team (`teamCopy`). Implement signs off, its check answers, the review reads the change, and its
 * pass files the landing with nobody's approval on disk — the run waits on no person, since a step that can send the work back
 * (`loop:`) stands before the ungated ending. A review that asks again files implement again instead, on the run's own branch, and files
 * no land. A check that refuses leaves the run to a person: the step declares no `retries:`, so no try answers a refusal by itself, which
 * a copy given one shows.
 *
 * The store is the file's own, at `ROOT`, given as `ENV`.
 */
import { runRecord, stepsOfRecord, stepsRecorded } from '../testing.ts';
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { testPlace } from '../place/memory/index.ts';
import { testEngine } from 'agent-runtime/testing';
import { eachTest, runGiven, runOver } from './placed.ts';
import { scratch } from 'test-kit/scratch';
import { teamCopy } from './team.ts';
import { advanceRun, decideRun, endingSteps, startRun, runWith as runEngine } from '../src/runner.ts';
import { engineOf } from '../src/runtime-client.ts';
import type { Env } from '../src/config/config.store.ts';

const ROOT = scratch('wf-quick-run-');
fs.mkdirSync(path.join(ROOT, 'runs'), { recursive: true });

const ENV: Env = { ...process.env, WF_ROOT: ROOT, WF_VERIFY_REST: '1', WF_MAX_CONCURRENT: undefined, WF_MAX_RUNS: undefined };

const stand = eachTest(testPlace);
const engine = eachTest(testEngine);
const runWith = runOver(runEngine, () => stand().layer, ENV);
const runPlaced = runGiven(() => stand().layer, ENV);

/** The steps of the planted `quick/`: implement, a review that can send it back, and an ending in the checkout nobody gates. */
const QUICK: Readonly<Record<string, string>> = {
  'implement.md': '---\nkind: step\nplace: git\nagent: implementer\ncheck: npm test\n---\n',
  'review.md': '---\nkind: step\nafter: implement\nplace: git\nagent: reviewer\nloop: implement\nrounds: 3\n---\n',
  'land.md': '---\nkind: step\nafter: review\nplace: git\nagent: shipper\ncheck: npm test\n---\nLand the change.\n',
};

/** A copy of the tests' team with `quick/` planted beside its `dev/`, which `edit` may change: its `quick` folder. */
function quickFolder(edit: (dir: string) => void = () => {}) {
  const quick = path.join(teamCopy('wf-quick-team-'), 'quick');
  fs.mkdirSync(quick);
  fs.writeFileSync(path.join(quick, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
  for (const [file, text] of Object.entries(QUICK)) fs.writeFileSync(path.join(quick, file), text);
  edit(quick);
  return quick;
}

/** A repository of the test place, with one file to change. */
function repository() {
  const repo = fs.mkdtempSync(path.join(ROOT, 'repo-'));
  stand().world.repository(repo, { 'a.ts': 'export const a = 1;\n' });
  return repo;
}

/** A closeout of quick's implement, flat. */
const SIGNED = { outcome: 'done', summary: 'removed the rule', artifacts: [], needs: null };

/** A run of the quick folder `dir`, its implement signed off and its check asked: the run's id and the engine it is on. */
async function toTheCheck(dir: string) {
  const b = engine();
  const e = engineOf(b.layer);
  const run = await runPlaced(startRun({ brief: 'remove the dividers', repo: repository(), workflowDir: dir }));
  assert.deepEqual(
    stepsOfRecord(ROOT, run.id).map((step) => [step.name, step.agent?.name, step.gate === true]),
    [
      ['implement', 'implementer', false],
      ['review', 'reviewer', false],
      ['land', 'shipper', false],
    ],
    'implement, then a review that can send it back, then a landing nobody gates',
  );
  assert.deepEqual((await runWith(e, advanceRun(runRecord(ROOT, run.id)))).filed, ['implement']);
  const work = runRecord(ROOT, run.id).steps.implement.workspace!;
  fs.appendFileSync(path.join(work, 'a.ts'), 'export const b = 2;\n');
  stand().world.commit(work, 'add b');
  b.settle(`${run.id}-implement`, 'succeeded', { closeout: SIGNED });
  assert.deepEqual((await runWith(e, advanceRun(runRecord(ROOT, run.id)))).checked, ['implement']);
  return { id: run.id, b, e };
}

/** The closeout of quick's review, flat, as the reviewer's schema requires it: `again` as given, and no finding. */
const REVIEWED = (again: boolean) => ({ outcome: 'done', summary: 'read it', artifacts: [], needs: null, findings: [], again });

test("a quick run whose check passes reaches its review, and the review's pass files the landing with nobody's approval", async () => {
  const { id, b, e } = await toTheCheck(quickFolder());
  b.settle(`${id}-implement-check`, 'succeeded', { exitCode: 0 });
  assert.deepEqual((await runWith(e, advanceRun(runRecord(ROOT, id)))).filed, ['review'], 'the review is filed, not the landing');

  b.settle(`${id}-review`, 'succeeded', { closeout: REVIEWED(false) });
  assert.deepEqual((await runWith(e, advanceRun(runRecord(ROOT, id)))).filed, ['land'], 'and its pass files the landing');
  const run = runRecord(ROOT, id);
  assert.deepEqual(run.approvals ?? [], [], 'with nothing approved');
  assert.deepEqual(
    endingSteps(stepsRecorded(ROOT, run), run).map((step) => step.name),
    [],
    "there is no gated ending: nothing of the landing is a person's to decide",
  );
  const { decision } = await runWith(e, decideRun(id));
  assert.notEqual(decision.kind, 'awaiting', `the run waits on nobody, and nemia decide says ${decision.kind}`);
});

test("a quick review that asks again files implement again on the run's branch, and files no land", async () => {
  const { id, b, e } = await toTheCheck(quickFolder());
  b.settle(`${id}-implement-check`, 'succeeded', { exitCode: 0 });
  await runWith(e, advanceRun(runRecord(ROOT, id)));
  const branch = runRecord(ROOT, id).steps.implement.branch;

  b.settle(`${id}-review`, 'succeeded', { closeout: REVIEWED(true) });
  const round = await runWith(e, advanceRun(runRecord(ROOT, id)));
  assert.deepEqual([round.filed, round.looped], [[], ['review']], "the review's loop goes round again, and no land is filed");
  assert.equal(b.filings.at(-1), `${id}-implement-try2`, `implement is filed again: ${b.filings.join(', ')}`);
  assert.ok(!b.filings.includes(`${id}-land`), b.filings.join(', '));
  assert.equal(runRecord(ROOT, id).steps.implement.branch, branch, 'on the branch the work is on');
});

test('REFUSED: a quick run whose check refuses files no land and no second try; a copy given retries: files one', async () => {
  const { id, b, e } = await toTheCheck(quickFolder());
  b.settle(`${id}-implement-check`, 'failed', { exitCode: 1 });
  for (let pass = 0; pass < 3; pass += 1) {
    const { filed, tried } = await runWith(e, advanceRun(runRecord(ROOT, id)));
    assert.deepEqual([filed, tried], [[], []]);
  }
  assert.deepEqual(b.filings, [`${id}-implement`, `${id}-implement-check`]);
  const { decision } = await runWith(e, decideRun(id));
  assert.deepEqual(
    decision.kind === 'awaiting' && [decision.failedCheck, decision.awaitingApproval],
    [['implement'], []],
    'it waits on a person',
  );

  const retried = quickFolder((dir) => {
    const file = path.join(dir, 'implement.md');
    fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace(/^check: npm test$/m, 'check: npm test\nretries: 1'));
  });
  const again = await toTheCheck(retried);
  again.b.settle(`${again.id}-implement-check`, 'failed', { exitCode: 1 });
  assert.deepEqual((await runWith(again.e, advanceRun(runRecord(ROOT, again.id)))).tried, ['implement']);
  assert.equal(again.b.filings.at(-1), `${again.id}-implement-try2`);
});
