/**
 * A run whose frozen steps do not read — the `steps.json` its record names by digest is not in the frozen store, as a record written by
 * an older release or a conversion that missed it leaves one — costs that run alone, never the list: the RunList (`runListOf`) answers
 * every other run as it would, and leaves that run unjudged, saying why; its own page refuses in the same words; and the controller's
 * pass (`runStatusesPassed`, which the list is answered after) and the tick's pass (`tickRun`) go on for the others, the tick saying
 * that run left out.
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
import { app } from '../app.ts';
import { engine, passStanding, tickRun, withProposalsPass } from 'agent-orchestrator';
import { runWith } from '../../test/builtin-place.ts';
import { runListOf } from '../../test/run-reads.ts';
import { plantRecord, runKey, runsNow, keepSteps } from 'agent-orchestrator/testing';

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

const at = '2026-09-28T09:00:00.000Z';
const jsonl = (lines: object[]) => lines.map((line) => `${JSON.stringify(line)}\n`).join('');
const signedOff = (taskId: string) =>
  write(
    path.join(root, 'engine', 'tasks', `${taskId}.jsonl`),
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

/** A digest of steps no frozen folder holds: the `steps.json` the record names is missing. */
const MISSING = 'f'.repeat(64);

function writeRun(id: string, stepsFiles: string) {
  signedOff(`${id}-implement`);
  plantRecord(
    root,
    runKey(id),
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
      stepsFiles,
      steps: { implement: { taskId: `${id}-implement`, branch: `wf/${id}/implement` } },
    }),
  );
}

writeRun('r-read', keepSteps(root, [{ name: 'implement', after: [], body: 'Implement it.', harness: 'codex' }]));
writeRun('r-lost', MISSING);
await runWith(engine(process.env), passStanding(runsNow(root).runs.list()));

describe('a run whose frozen steps do not read is left unjudged on the list and refused on its page, and every other run is answered', () => {
  const s = story(test);
  s.test('GET /api/runs answers 200 with the run whose steps read, and names the other in `unjudged` with why', async () => {
    const list = await runListOf(app);
    assert.deepEqual(
      list.items.map((run) => run.metadata.name),
      ['r-read'],
    );
    const lost = (list.unjudged ?? []).find((entry) => entry.name === 'r-lost');
    assert.ok(lost, JSON.stringify(list.unjudged));
    assert.ok(lost.error.includes(MISSING), lost.error);
    const byState = await runListOf(app, 'fieldSelector=status.state!%3Dfinished');
    assert.equal(
      byState.unjudged?.find((entry) => entry.name === 'r-lost')?.state,
      'inFlight',
      'counted in flight, as the tick counts a run it leaves unjudged',
    );
  });
  s.test("the run's own page refuses in the list's words, and the other run's page answers", async () => {
    const said = (await runListOf(app)).unjudged?.find((entry) => entry.name === 'r-lost')?.error;
    const res = await app.request('/api/runs/r-lost');
    const body = (await res.json()) as { error?: string };
    assert.equal(res.status, 502, JSON.stringify(body));
    assert.equal(body.error, said);
    const read = await app.request('/api/runs/r-read');
    assert.equal(read.status, 200, await read.clone().text());
  });
  s.test("the tick's pass goes on for the run whose steps read, and says the other left out, naming the digest it lost", async () => {
    const was = { sessions: process.env.WF_MAX_CONCURRENT, runs: process.env.WF_MAX_RUNS };
    process.env.WF_MAX_CONCURRENT = '4';
    delete process.env.WF_MAX_RUNS;
    const pass = await runWith(engine(process.env), withProposalsPass(tickRun({}))).finally(() => {
      process.env.WF_MAX_CONCURRENT = was.sessions;
      process.env.WF_MAX_RUNS = was.runs;
    });
    assert.ok(
      pass.runs.some((advanced) => advanced.run.id === 'r-read'),
      pass.runs.map((advanced) => advanced.run.id).join(', '),
    );
    assert.ok(!pass.runs.some((advanced) => advanced.run.id === 'r-lost'), 'the run whose steps do not read is not advanced');
    const said = pass.unreadable?.filter((line) => line.startsWith('r-lost ')) ?? [];
    assert.equal(said.length, 1, JSON.stringify(pass.unreadable));
    assert.ok(said[0].includes(MISSING), said[0]);
  });
});
