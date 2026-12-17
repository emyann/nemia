/**
 * A task whose journal holds an entry no runtime wrote costs the runs that read it, never the list: the RunList (`runListOf`) answers
 * every other run as it would, and leaves the run whose task does not read unjudged, saying why in the runtime's words (its `unjudged`
 * entry) — in flight on a list asked by state, as the tick leaves such a run where it is and counts it. So does a run waiting on it,
 * whose parent's task is read to see if it succeeded. So does a run whose frozen steps do not read (the `steps.json` its record names by
 * digest is missing), which the list says unjudged naming that digest. A run's own page refuses in those words, the cap on runs in flight
 * counts each, unjudged, as the tick counts them, and the one whose steps do not read can still be removed. A run whose steps were frozen
 * before the node kinds (an agent's keys naming `when` and `input`) is judged as any other: finished, it is no run in flight. A pass
 * has read where the runs' branches stand (`passStanding`), which the list reads off `standing.json`.
 *
 * At shipped defaults: the api's own engine over a store this file seeds, the harness's fake `claude` (test/harness.ts) first on PATH.
 */
import { root } from '../../test/harness.ts';
import { describe, test } from 'vitest';
import { story } from 'test-kit/checkpoints';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import type { Ceilings } from '../gauges/ceilings.ts';
import { app } from '../app.ts';
import { engine, passStanding } from 'agent-orchestrator';
import { runWith } from '../../test/builtin-place.ts';
import { runListOf } from '../../test/run-reads.ts';
import { keepSteps, plantRun, runsNow, taskJournalWritten, taskJournalAppended } from 'agent-orchestrator/testing';
import type { Status } from 'objects';

/** A digest of steps no frozen folder holds: the `steps.json` a record names is missing. */
const MISSING = 'f'.repeat(64);

const git = (repo: string, ...args: string[]) =>
  execFileSync(
    'git',
    ['-c', 'user.email=t@t', '-c', 'user.name=t', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null', ...args],
    { cwd: repo, encoding: 'utf8' },
  );

const write = (file: string, text: string) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
};

const repo = fs.mkdtempSync(path.join(root, 'repo-'));
git(repo, 'init', '-q', '-b', 'main');
write(path.join(repo, 'README.md'), '# app\n');
git(repo, 'add', '-A');
git(repo, 'commit', '-q', '-m', 'base');
const base = git(repo, 'rev-parse', 'HEAD').trim();

/** A branch off main with one commit of work on it, merged into main: the run it is the result of has succeeded. */
function branchMerged(branch: string) {
  git(repo, 'checkout', '-q', '-b', branch);
  write(path.join(repo, `${branch.replaceAll('/', '-')}.txt`), branch);
  git(repo, 'add', '-A');
  git(repo, 'commit', '-q', '-m', `the work of ${branch}`);
  git(repo, 'checkout', '-q', 'main');
  git(repo, 'merge', '-q', '--no-ff', '-m', `merge ${branch}`, branch);
}

const at = '2026-09-28T09:00:00.000Z';
const jsonl = (lines: object[]) => lines.map((line) => `${JSON.stringify(line)}\n`).join('');
const signedOff = (taskId: string) =>
  taskJournalWritten(
    root,
    taskId,
    jsonl([
      { kind: 'filed', at, brief: 'Do it.', cwd: repo, maxAttempts: 1, harness: 'codex' },
      { kind: 'starting', at, attempt: 1 },
      { kind: 'spawned', at, attempt: 1 },
      {
        kind: 'ended',
        at,
        attempt: 1,
        sessionId: `ae/${taskId}/1`,
        observed: 'done',
        reason: 'harness',
        closeout: { outcome: 'done', summary: 'Did it.', needs: null, artifacts: [] },
      },
      { kind: 'settled', at, outcome: 'succeeded' },
    ]),
  );
/** A `measured` line whose usage no runtime wrote, as a person's or another program's edit leaves one. */
const MISWRITTEN = { kind: 'measured', at, attempt: 1, usage: { responses: 'three' } };

const PLAIN = [{ name: 'implement', after: [], body: 'Implement it.', harness: 'codex' }];

function writeRun(id: string, steps: Record<string, object>, more: object = {}) {
  plantRun(
    root,
    id,
    JSON.stringify({
      id,
      repo,
      baseRef: base,
      workspace: repo,
      branch: 'main',
      isolate: true,
      brief: `The brief of ${id}`,
      createdAt: at,
      workflowDir: path.join(root, 'no-such-workflow'),
      stepsFiles: keepSteps(root, PLAIN),
      steps,
      ...more,
    }),
  );
}

branchMerged('wf/r-good/implement');
signedOff('r-good-implement');
writeRun('r-good', { implement: { taskId: 'r-good-implement', branch: 'wf/r-good/implement' } }, { factory: 'pipao' });

branchMerged('wf/r-bad/implement');
signedOff('r-bad-implement');
taskJournalAppended(root, 'r-bad-implement', jsonl([MISWRITTEN]));
writeRun('r-bad', { implement: { taskId: 'r-bad-implement', branch: 'wf/r-bad/implement' } }, { factory: 'pipao' });

/**
 * A step frozen before the node kinds: its `when`, and its agent's keys and given values naming `when` and `input`, keys a node no
 * longer has.
 */
const BEFORE_KINDS = [
  {
    name: 'implement',
    after: [],
    place: 'git',
    body: 'Implement it.',
    harness: 'codex',
    when: ['go'],
    input: [],
    agent: { name: 'builder', keys: ['after', 'place', 'input', 'when'], body: '', given: { harness: 'codex', when: 'go' } },
  },
];

branchMerged('wf/r-before/implement');
signedOff('r-before-implement');
writeRun(
  'r-before',
  { implement: { taskId: 'r-before-implement', branch: 'wf/r-before/implement' } },
  { stepsFiles: keepSteps(root, BEFORE_KINDS) },
);

branchMerged('wf/r-lost/implement');
signedOff('r-lost-implement');
writeRun('r-lost', { implement: { taskId: 'r-lost-implement', branch: 'wf/r-lost/implement' } }, { stepsFiles: MISSING });

writeRun('r-child', {}, { after: ['r-bad'] });
writeRun('r-sibling', {}, { after: ['r-good'] });
await runWith(engine(process.env), passStanding(runsNow(root).runs.list()));

describe('a run whose task journal holds an entry no runtime wrote is answered off its record on the list, refused on its page in those words, and counted in flight', () => {
  const s = story(test);
  s.test(
    'GET /api/runs answers every run while one task journal holds an entry no runtime wrote, and says of the runs that read it why',
    async () => {
      const list = await runListOf(app);
      const runs = new Map(list.items.map((run) => [run.metadata.name, run]));
      const unjudged = new Map((list.unjudged ?? []).map((entry) => [entry.name, { namespace: entry.namespace, unreadable: entry.error }]));
      assert.deepEqual([...runs.keys(), ...unjudged.keys()].sort(), ['r-bad', 'r-before', 'r-child', 'r-good', 'r-lost', 'r-sibling']);

      const good = runs.get('r-good')!;
      assert.equal(good.status.status, 'succeeded');
      assert.ok(!unjudged.has('r-good'), 'judged');
      assert.ok(runs.has('r-sibling'), 'a run waiting on a run whose tasks read is judged as ever');
      assert.equal(good.metadata.namespace, 'pipao', 'judged, a run names the factory its record names');
      assert.equal(runs.get('r-before')?.status.status, 'succeeded', 'a run frozen before the node kinds is judged, and finished');
      assert.equal(runs.get('r-sibling')!.metadata.namespace, 'default', 'and a record that names none is the default factory');

      const bad = unjudged.get('r-bad')!;
      const said = `entry 6 is a \`measured\` event, and its \`usage.responses\` is "three", where the runtime writes number.`;
      assert.ok(
        bad.unreadable.startsWith(
          `r-bad's record reads, but the journal of its task r-bad-implement does not: r-bad-implement's journal, ${said}`,
        ),
        bad.unreadable,
      );
      assert.ok(bad.unreadable.includes('the tick does not advance it, until that journal reads again'), bad.unreadable);
      assert.equal(bad.namespace, 'pipao', 'its factory among it');
      const byState = await runListOf(app, 'fieldSelector=status.state!%3Dfinished');
      assert.deepEqual(
        byState.unjudged?.map((entry) => [entry.name, entry.state]).sort(),
        [
          ['r-bad', 'inFlight'],
          ['r-child', 'inFlight'],
          ['r-lost', 'inFlight'],
        ],
        'counted in flight, as the tick counts it',
      );
      assert.ok(
        !byState.items.some((run) => run.metadata.name === 'r-before'),
        'the run frozen before the node kinds is finished, so the runs in flight do not count it',
      );

      const child = unjudged.get('r-child')!;
      assert.ok(
        child.unreadable.startsWith(
          `r-child's record reads, but the journal of a task of a run it waits on does not: r-bad-implement's journal, `,
        ),
        child.unreadable,
      );

      const lost = unjudged.get('r-lost')!;
      assert.ok(lost.unreadable.includes(MISSING), lost.unreadable);
    },
  );
  s.test("a run a task of which does not read has its page refused in the list's words, and every other run answered in full", async () => {
    const list = new Map(((await runListOf(app)).unjudged ?? []).map((entry) => [entry.name, entry.error]));
    for (const id of ['r-bad', 'r-child', 'r-lost']) {
      const res = await app.request(`/api/runs/${id}`);
      const body = (await res.json()) as Status;
      assert.equal(res.status, 502, JSON.stringify(body));
      assert.ok(list.get(id), `${id} is unjudged on the list`);
      assert.equal(body.reason, 'Unjudged', `${id}'s page is unjudged`);
    }
    for (const id of ['r-good', 'r-sibling']) {
      const res = await app.request(`/api/runs/${id}`);
      assert.equal(res.status, 200, await res.clone().text());
    }
  });
  s.test(
    'GET /api/daemon?include=ceilings answers while a task journal does not read, and counts the runs that read it in flight, as the tick does',
    async () => {
      const was = process.env.WF_MAX_RUNS;
      process.env.WF_MAX_RUNS = '4';
      try {
        const res = await app.request('/api/daemon?include=ceilings');
        assert.equal(res.status, 200, await res.clone().text());
        const { ceilings } = (await res.json()) as { ceilings: Ceilings };
        assert.equal(ceilings.cap, 4);
        assert.deepEqual([...(ceilings.inFlight ?? [])].sort(), ['r-bad', 'r-child', 'r-lost']);
      } finally {
        if (was === undefined) delete process.env.WF_MAX_RUNS;
        else process.env.WF_MAX_RUNS = was;
      }
    },
  );
  s.test('the run whose steps do not read can still be removed, nemia delete runs/<id>, and the others stay', async () => {
    const gone = await app.request('/api/namespaces/default/runs/r-lost?whole=true', {
      method: 'DELETE',
      headers: { 'content-type': 'application/json' },
      body: '{}',
    });
    assert.equal(gone.status, 200, await gone.clone().text());
    assert.equal(runsNow(root).runs.exists('r-lost'), false);
    const list = await runListOf(app);
    assert.ok(!(list.unjudged ?? []).some((entry) => entry.name === 'r-lost'), 'no longer unjudged');
    assert.ok(
      list.items.some((run) => run.metadata.name === 'r-good'),
      'the run beside it is answered as before',
    );
  });
});
