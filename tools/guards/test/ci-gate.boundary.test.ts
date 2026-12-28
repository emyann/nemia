/**
 * The gate's own verdict: the `ci` context is green only when every job it needs read success, or, on a run that stands on
 * one before it, when stand, the scan and the job of work it names, if any, read success and every other was skipped.
 *
 * A boundary test, and the real thing is its whole subject — the gate is a shell script, and a stand-in for the shell would decide
 * nothing. So it is run as GitHub runs it, `bash -e` over a file with the results in the environment, against every result GitHub can
 * hand it and three it cannot. Matching the script's text would prove nothing: a list of the words that mean failure and a check that
 * every word means success read alike to a pattern, and differ exactly on the result nobody foresaw, where one reports a landing green
 * that nothing tested.
 *
 * Where the gate's step is, and how the workflow parses, is `ci-workflow.ts`; the file's agreement with the repository is held next door
 * in `ci-workflow.test.ts`.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { gateSteps, readWorkflow } from './ci-workflow.ts';
import { scratch } from 'test-kit/scratch';

/**
 * The gate's script, run as GitHub runs it: `bash -e` over a file, with the results and the stand job's answers in the environment and
 * nothing else of the run's.
 */
function verdictOf(run: string, results: string, stands = '', runs = '') {
  const file = path.join(scratch('ci-gate-'), 'gate.sh');
  fs.writeFileSync(file, run);
  const ran = spawnSync('bash', ['-e', file], {
    env: { PATH: process.env.PATH, RESULTS: results, STANDS: stands, RUNS: runs },
    encoding: 'utf8',
    timeout: 30_000,
  });
  return { status: ran.status ?? -1, said: `${ran.stdout}${ran.stderr}` };
}

/** The results GitHub hands the gate, as `toJSON(needs)` writes them: a result per needed job. */
const resultsOf = (results: Record<string, string>) =>
  JSON.stringify(Object.fromEntries(Object.entries(results).map(([job, result]) => [job, { result, outputs: {} }])), undefined, 2);

test('the gate reports the ci context green only when every job it needs read success', () => {
  const steps = gateSteps(readWorkflow());
  assert.equal(steps.length, 1, 'the gate has one step that runs a command today');
  const run = steps[0].run ?? '';

  const green = verdictOf(run, resultsOf({ test: 'success', check: 'success' }));
  assert.equal(green.status, 0, `every job succeeded, so the gate passes: ${green.said}`);

  for (const result of ['failure', 'cancelled', 'skipped', 'neutral', 'timed_out']) {
    const red = verdictOf(run, resultsOf({ test: 'success', check: result }));
    assert.equal(red.status, 1, `a job that read ${result} is not a success: ${red.said}`);
    assert.match(red.said, /read that job's log/, `the gate says what to do next about ${result}: ${red.said}`);
  }

  for (const [why, results] of [
    ['empty', ''],
    ['no job at all', '{}'],
    ['another shape', '[{"state":"ok"}]'],
    ['cut short', '{"check": {"result": "success"'],
    ['the stand job alone', resultsOf({ stand: 'success' })],
  ] as const) {
    const red = verdictOf(run, results);
    assert.equal(red.status, 1, `results that are ${why} say nothing was checked, which is a failure: ${red.said}`);
    assert.match(red.said, /read no job result out of needs/, `the gate says what to set when the results are ${why}: ${red.said}`);
  }
});

/** The gate's one deciding script. */
const gateRun = () => gateSteps(readWorkflow())[0]?.run ?? '';

test('on a push that stands the gate takes skipped jobs of work, and nothing else in their place or beside them', () => {
  const run = gateRun();
  const standing = { stand: 'success', gitleaks: 'success', test: 'skipped', check: 'skipped' };
  const green = verdictOf(run, resultsOf(standing), 'true');
  assert.equal(green.status, 0, `the jobs of work are skipped and the scan passed: ${green.said}`);

  for (const stands of ['', 'false', 'TRUE'])
    assert.equal(verdictOf(run, resultsOf(standing), stands).status, 1, `skipped jobs are red where the answer reads '${stands}'`);

  for (const [why, results] of [
    ['a scan that found a secret', { ...standing, gitleaks: 'failure' }],
    ['a scan that did not run', { ...standing, gitleaks: 'skipped' }],
    ['a job that ran and failed', { ...standing, check: 'failure' }],
    ['a cancelled job', { ...standing, check: 'cancelled' }],
    ['a stand job that failed after its answer', { ...standing, stand: 'failure' }],
    ['the stand job alone', { stand: 'success' }],
  ] as const)
    assert.equal(verdictOf(run, resultsOf(results), 'true').status, 1, `${why} is red on a push that stands`);
});

test('on a release that stands the gate wants the one job stand names to have run green, and every other skipped', () => {
  const run = gateRun();
  const standing = { stand: 'success', gitleaks: 'success', test: 'skipped', guards: 'success' };
  const green = verdictOf(run, resultsOf(standing), 'true', 'guards');
  assert.equal(green.status, 0, `the named job and the scan passed: ${green.said}`);

  const { guards: _named, ...absent } = standing;
  for (const [why, results, runs] of [
    ['the named job skipped', { ...standing, guards: 'skipped' }, 'guards'],
    ['the named job failed', { ...standing, guards: 'failure' }, 'guards'],
    ['the named job among no results', absent, 'guards'],
    ['another job run beside it', { ...standing, test: 'success' }, 'guards'],
    ['a job run that stand did not name', standing, ''],
  ] as const)
    assert.equal(verdictOf(run, resultsOf(results), 'true', runs).status, 1, `${why} is red on a release that stands`);
});

test('where the stand job gave no answer, its own result is not judged and every other is', () => {
  const run = gateRun();
  for (const stand of ['skipped', 'failure', 'cancelled', 'success']) {
    const green = verdictOf(run, resultsOf({ stand, gitleaks: 'success', check: 'success' }));
    assert.equal(green.status, 0, `the jobs ran though stand read ${stand}: ${green.said}`);
    assert.equal(
      verdictOf(run, resultsOf({ stand, gitleaks: 'success', check: 'failure' })).status,
      1,
      `a failed job beside stand ${stand}`,
    );
  }
});
