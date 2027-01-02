/**
 * Whose decision each answer was, listed without reading a message: in one factory, a gate approved with the approver's own decision, one
 * on another user's word, one sent back with words and one approved saying nothing, all by one user; a pass writes each answer's line,
 * and `GET /api/events` with a selector for each of the three answers the right ones, as Events and as a Table's By and Decided.
 */
import { root } from '../../test/harness.ts';
import { test } from 'vitest';
import assert from 'node:assert/strict';
import path from 'node:path';
import { Effect, Schema } from 'effect';
import { testEngine } from 'agent-runtime/testing';
import { keepSteps, plantRun, testPlace } from 'agent-orchestrator/testing';
import { tickRun, withProposalsPass } from 'agent-orchestrator';
import { EventList, type Table } from 'objects';
import { appOver, eachTest, engineFor, runOver } from '../../test/placed.ts';

const stand = eachTest(testPlace);
const standIn = eachTest(testEngine);
const engine = () => engineFor(standIn());
const app = eachTest(() => appOver(standIn(), stand()));
const runWith = runOver(() => stand().layer);

const FACTORY = 'mill';
const ANSWERS = '/api/namespaces/mill/events?labelSelector=';
const NOT_SAID = 'reason in (Approved,Answered,Declined),decided notin (own,relayed)';

/** A folder run of `FACTORY` whose one gated step `plan` signed off: it waits at its gate. */
const waiting = (id: string) => {
  plantRun(
    root,
    id,
    JSON.stringify({
      id,
      place: { kind: 'folder' },
      workspace: path.join(root, 'runs', id, 'work'),
      brief: `Plan ${id}.`,
      createdAt: '2026-12-01T10:00:00.000Z',
      workflowDir: path.join(root, 'no-such-workflow'),
      factory: FACTORY,
      stepsFiles: keepSteps(root, [{ name: 'plan', after: [], body: 'Plan it.', gate: true }]),
      steps: { plan: { taskId: `${id}-plan`, workspace: path.join(root, 'runs', id, 'work') } },
    }),
  );
  Effect.runSync(engine().file({ id: `${id}-plan`, brief: 'Plan it.', cwd: root, harness: 'codex' }));
  standIn().settle(`${id}-plan`, 'succeeded', {
    exitCode: 0,
    closeout: { outcome: 'done', summary: 'Planned it.', needs: null, artifacts: [] },
  });
};

const answer = async (id: string, verb: 'approve' | 'retry', body: object) => {
  const res = await app().request(`/api/namespaces/${FACTORY}/runs/${id}/steps/plan/${verb}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'sec-fetch-site': 'same-origin' },
    body: JSON.stringify(body),
  });
  assert.equal(res.status, 202, await res.clone().text());
};

const QUIET = { tasks: 0, actions: 0, running: {}, views: [], refused: [], unreadable: [], unobserved: [] };
const pass = () =>
  runWith(
    Object.assign(engine(), { tick: () => Effect.succeed(QUIET) as never, tallied: undefined }),
    withProposalsPass(tickRun({ repo: root })),
  );

/** What the list answers of `selector`: each line's step, its reason and whose decision it was. */
const listed = async (selector: string) => {
  const res = await app().request(`${ANSWERS}${encodeURIComponent(selector)}`);
  assert.equal(res.status, 200, await res.clone().text());
  const { items } = Schema.decodeUnknownSync(EventList)(await res.json());
  return [...items].sort((a, b) => a.involved.name.localeCompare(b.involved.name)).map((e) => [e.involved.name, e.reason, e.decided]);
};

/** The By and Decided cells of the lines `selector` takes, as a Table says them without `-o wide`. */
const cells = async (selector: string) => {
  const res = await app().request(`${ANSWERS}${encodeURIComponent(selector)}`, {
    headers: { accept: 'application/json;as=Table;g=meta.k8s.io;v=v1' },
  });
  const table = (await res.json()) as Table;
  const at = ['By', 'Decided'].map((name) => table.columnDefinitions.findIndex((c) => c.name === name && c.priority === 0));
  return table.rows.map((row) => at.map((i) => row.cells[i]));
};

test('the decisions a user took are listed apart from those they passed on and those nobody said', async (t) => {
  t.onTestFinished(() => {
    process.env.WF_MAX_RUNS = 'set-it-in-the-test';
    process.env.WF_MAX_CONCURRENT = 'set-it-in-the-test';
  });
  process.env.WF_MAX_RUNS = '0';
  process.env.WF_MAX_CONCURRENT = '1';
  for (const id of ['d-own', 'd-relayed', 'd-back', 'd-unsaid']) waiting(id);
  await answer('d-own', 'approve', { decided: { how: 'own' } });
  await answer('d-relayed', 'approve', { decided: { how: 'relayed', of: 'ann' } });
  await answer('d-back', 'retry', { mode: 'continue', message: 'Smaller.', decided: { how: 'own' } });
  await answer('d-unsaid', 'approve', { message: 'Go.' });
  await pass();
  await pass();
  assert.deepEqual(await listed('decided=own'), [
    ['d-back/plan', 'Answered', { how: 'own' }],
    ['d-own/plan', 'Approved', { how: 'own' }],
  ]);
  assert.deepEqual(await listed('decided=relayed'), [['d-relayed/plan', 'Approved', { how: 'relayed', of: 'ann' }]]);
  assert.deepEqual(await listed(NOT_SAID), [['d-unsaid/plan', 'Approved', undefined]]);
  const [[by, decided] = []] = await cells('decided=relayed');
  assert.match(String(by), /owner/);
  assert.match(String(decided), /ann/);
  const own = new Set((await cells('decided=own')).map(([, said]) => said));
  const [[, unsaid] = []] = await cells(NOT_SAID);
  assert.equal(own.size, 1);
  assert.ok(unsaid && !own.has(unsaid), 'an answer that did not say reads otherwise, and is never blank');
});
