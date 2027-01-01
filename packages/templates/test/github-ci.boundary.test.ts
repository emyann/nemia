/**
 * sdlc's watch on CI (`programs/github/ci.ts`, a hook of the program the daemon keeps running for the factories):
 * one pass over a fixture of the factory's unfinished runs, handed to the hooks (`test/hooks.ts`), against a stub `gh`
 * answering from a fixture (`test/origin.ts`), in a scratch repository whose result branch is the step's. Each case reads what the
 * hooks answered, and what it did to GitHub as the calls of `gh`.
 *
 * The pure decisions are proved by `contracts/ci-write.contract.ts`; here is only that the hooks read them from the world and act
 * on them: green and red at the step's head, a head that is not the step's, a step that has not reached its condition, the one re-run of a
 * red across a restart (read from `run_attempt`), a dispatch, a repository with no CI, a write already served, and `base-ci`; and
 * who each False says unblocks it (`unblock`), and the state each write gives, with what it is about (its reason, subject
 * and link).
 *
 * Its subject is a spawned program, git and `gh`: a boundary file.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { BRANCH, asked, pass, placed, runOf, served, step } from './github.ts';
import { CI_URL, type Rule, commandsOf, gitIn } from './origin.ts';
import { DERIVED, listed, parents, stands, world } from './land.ts';

/** The pull request every fixture serves, as a write's subject and link name it. */
const PR = 'https://github.com/o/r/pull/7';

/** What each write of the pass `r` says of its condition: its status, its state, its subject and its link. */
const saidIn = (r: ReturnType<typeof pass>) => r.written.map((w) => [w.status, w.reason, w.subject, w.link]);

/** A condition served back as the pass `r` wrote it, as the api keeps it. */
const servedBack = (r: ReturnType<typeof pass>) => {
  const [w] = r.written;
  assert.ok(w, r.err);
  const { message, reason, subject, link } = w;
  return { status: 'Unknown' as const, message, ...(reason && subject && link ? { reason, subject, link } : {}) };
};

/** A commit of the base the merge is made on, and its merge commit, and the head's: forty hexadecimal digits each. */
const [MERGE, FIRST, SECOND, HEAD_TREE, MERGE_TREE] = ['a', 'b', 'c', 'd', 'e'].map((c) => c.repeat(40));

/** The implement step of the run, whose last check waits on `ci`, with `before` standing for what the checks before it did. */
const implement = (
  repo: string,
  over: { before?: boolean; condition?: Partial<NonNullable<Parameters<typeof served>[2]>>; status?: string } = {},
) =>
  step('implement', repo, over.status ? { status: over.status } : {}, [
    served('push', over.before ?? true),
    served('ci', false, { name: 'ci', ...over.condition }),
  ]);

/** The pull request the rules answer with: open at `head`, its rollup `rollup`, or whatever `more` says. */
const pull = (head: string, rollup: unknown[], more: Record<string, unknown> = {}) =>
  JSON.stringify([
    {
      number: 7,
      url: PR,
      state: 'OPEN',
      baseRefName: 'main',
      headRefName: BRANCH,
      headRefOid: head,
      mergeable: 'MERGEABLE',
      statusCheckRollup: rollup,
      ...more,
    },
  ]);

/** A check entry of the rollup: the context `ci`, at the job `CI_URL` names, in the state `rest` says. */
const entry = (rest: Record<string, unknown>) => ({ name: 'ci', detailsUrl: CI_URL, ...rest });
const GREEN = entry({ status: 'COMPLETED', conclusion: 'SUCCESS' });
const RED = entry({ status: 'COMPLETED', conclusion: 'FAILURE' });

/** The workflow directory of a tree that declares a CI workflow. */
const DECLARED: Rule = { when: 'contents/.github/workflows', out: JSON.stringify([{ name: 'ci.yml' }]) };

test('a green context at the step’s head writes True for the step’s try, and nothing else', () => {
  const { repo, head } = placed();
  const r = pass(runOf(implement(repo)), [{ when: 'pr list', out: pull(head, [GREEN]) }]);
  assert.equal(r.code, 0, r.err);
  assert.deepEqual(
    r.written.map((w) => [w.run, w.step, w.name, w.status, w.tried]),
    [['r-1', 'implement', 'ci', 'True', '1']],
  );
  assert.deepEqual(saidIn(r), [['True', 'Passed', '#7', PR]]);
  assert.equal(r.written[0]?.unblock, null, 'only a False says who unblocks it');
  assert.match(r.written[0]?.message ?? '', new RegExp(head.slice(0, 12)));
});

test('a red whose log names a failing line writes False, naming the head, the jobs and the Actions address, with no log line', () => {
  const { repo, head } = placed();
  const r = pass(runOf(implement(repo)), [
    { when: 'pr list', out: pull(head, [RED]) },
    { when: 'actions/jobs/5678/logs', out: '✖ the cache keeps its entries\nAssertionError: expected 1 to equal 2' },
  ]);
  assert.equal(r.code, 0, r.err);
  assert.equal(r.written.length, 1);
  const [said] = r.written;
  assert.deepEqual(saidIn(r), [['False', 'Failed', '#7', CI_URL]]);
  assert.equal(said?.unblock, 'retry', "the change's own red: the step is tried again");
  assert.ok(said?.message.includes(head.slice(0, 12)), 'the head');
  assert.ok(said?.message.includes(CI_URL), 'the Actions address');
  assert.doesNotMatch(said?.message ?? '', /AssertionError/);
  assert.equal(asked(r.calls, 'run rerun').length, 0, 'a red the change made is never re-run');
});

/**
 * The failed step of two red jobs as GitHub serves its log, which no test failed: the command's faults, its count of them, the list it
 * goes on printing (cut to its first and last three files) and npm's own lines, the runner's folder written `<repo>`
 * (Actions jobs 164316898900 and 164392002955).
 */
const COUNTED = [
  {
    log: 'ci-job-one-fault.txt',
    quotes: ['RemoveFile Cleared: its parameters name MSW handlers', '1 faults: the build is not one to publish'],
  },
  { log: 'ci-job-many-faults.txt', quotes: ['AgentForm Yours: its parameters name', '24 faults: the build is not one to publish'] },
];

for (const { log, quotes } of COUNTED)
  test(`a red whose command counted its own faults (${log}) writes False on its first attempt, quoting them, and is not re-run`, () => {
    const { repo, head } = placed();
    const job = { ...RED, name: 'a build', detailsUrl: CI_URL.replace('5678', '5679') };
    const r = pass(runOf(implement(repo)), [
      { when: 'pr list', out: pull(head, [RED, job]) },
      { when: 'actions/jobs/5679/logs', out: fs.readFileSync(path.join(import.meta.dirname, 'fixtures', log), 'utf8') },
      { when: 'actions/jobs/5678/logs', out: 'a build: failure\n##[error]Process completed with exit code 1.' },
      { when: 'actions/jobs/5679', out: JSON.stringify({ run_attempt: 1 }) },
      { when: 'actions/jobs/5678', out: JSON.stringify({ run_attempt: 1 }) },
      { when: 'actions/runs/1234', out: JSON.stringify({ run_attempt: 1 }) },
    ]);
    assert.equal(asked(r.calls, 'run rerun').length, 0, r.err);
    assert.deepEqual(
      r.written.map((w) => [w.status, w.unblock, w.reason]),
      [['False', 'retry', 'Failed']],
    );
    const said = r.written[0]?.message ?? '';
    for (const quote of quotes) assert.ok(said.includes(quote), said);
    for (const noise of ['added ', 'npm error', '2027-01-01T']) assert.ok(!said.includes(noise), said);
  });

test('two runs of the context at one head, on `opened` and then on `labeled`: the newer alone is read, passed or not over yet', () => {
  const { repo, head } = placed();
  const older = { ...RED, workflowName: 'CI', startedAt: '2026-01-01T10:00:00Z' };
  const passed = { ...GREEN, workflowName: 'CI', startedAt: '2026-01-01T10:00:20Z' };
  const queued = entry({ status: 'QUEUED', conclusion: '', workflowName: 'CI', startedAt: '0001-01-01T00:00:00Z' });
  for (const [newer, status, reason] of [
    [passed, 'True', 'Passed'],
    [queued, 'Unknown', 'Queued'],
  ] as const)
    for (const rollup of [
      [older, newer],
      [newer, older],
    ]) {
      const r = pass(runOf(implement(repo)), [{ when: 'pr list', out: pull(head, rollup) }]);
      assert.deepEqual([r.code, r.written.map((w) => [w.status, w.reason])], [0, [[status, reason]]], r.err);
      assert.equal(asked(r.calls, 'run rerun').length, 0, 'a red a newer run replaced is never re-run');
    }
});

test('a pull request whose head is not the tip of the step’s branch writes nothing', () => {
  const { repo } = placed();
  const r = pass(runOf(implement(repo)), [{ when: 'pr list', out: pull('f'.repeat(40), [GREEN]) }]);
  assert.equal(r.code, 0, r.err);
  assert.deepEqual(r.written, []);
});

test('a step that is not checking, or whose checks before the condition have not passed, gets nothing, and GitHub is not read', () => {
  const { repo, head } = placed();
  const rules = [{ when: 'pr list', out: pull(head, [GREEN]) }];
  for (const runs of [runOf(implement(repo, { before: false })), runOf(implement(repo, { status: 'working' }))]) {
    const r = pass(runs, rules);
    assert.equal(r.code, 0, r.err);
    assert.deepEqual(r.written, []);
    assert.deepEqual(r.calls, []);
  }
});

test('a red the logs do not call the change’s is re-run once; the first attempt’s red is no verdict while the re-run is awaited, and a red of the new attempt writes False', () => {
  const { repo, head } = placed();
  const rules = (attempt: number, jobAttempt: number) =>
    [
      { when: 'pr list', out: pull(head, [RED]) },
      { when: 'actions/jobs/5678/logs', out: 'Run npm ci\nnpm error network timeout' },
      { when: 'actions/jobs/5678', out: JSON.stringify({ run_attempt: jobAttempt }) },
      { when: 'actions/runs/1234', out: JSON.stringify({ run_attempt: attempt }) },
    ] satisfies Rule[];
  const first = pass(runOf(implement(repo)), rules(1, 1));
  assert.equal(first.code, 0, first.err);
  assert.equal(asked(first.calls, 'run rerun 1234 --failed').length, 1, 'the failed jobs are re-run');
  assert.deepEqual(saidIn(first), [['Unknown', 'Rerunning', '#7', CI_URL]]);
  const awaiting = pass(runOf(implement(repo)), rules(2, 1));
  assert.equal(awaiting.code, 0, awaiting.err);
  assert.equal(asked(awaiting.calls, 'run rerun').length, 0, 'a run past its first attempt is never re-run again');
  assert.deepEqual(
    saidIn(awaiting),
    [['Unknown', 'Running', '#7', CI_URL]],
    'the red of the first attempt is not a verdict while the re-run has not reported',
  );
  const red = pass(runOf(implement(repo)), rules(2, 2));
  assert.equal(red.code, 0, red.err);
  assert.equal(asked(red.calls, 'run rerun').length, 0);
  assert.deepEqual(
    red.written.map((w) => [w.status, w.unblock]),
    [['False', 'retry']],
    "a red of the re-run itself is the verdict, and the change's",
  );
});

test('a red due again whose re-run GitHub refuses writes False for a recheck: CI is due again, and no try of the change mends it', () => {
  const { repo, head } = placed();
  const r = pass(runOf(implement(repo)), [
    { when: 'run rerun', status: 1, err: 'HTTP 403: Resource not accessible by integration' },
    { when: 'pr list', out: pull(head, [RED]) },
    { when: 'actions/jobs/5678/logs', out: 'Run npm ci\nnpm error network timeout' },
    { when: 'actions/jobs/5678', out: JSON.stringify({ run_attempt: 1 }) },
    { when: 'actions/runs/1234', out: JSON.stringify({ run_attempt: 1 }) },
  ]);
  assert.equal(r.code, 0, r.err);
  assert.equal(asked(r.calls, 'run rerun 1234 --failed').length, 1, 'the re-run was asked');
  assert.deepEqual(
    r.written.map((w) => [w.status, w.unblock, w.reason]),
    [['False', 'recheck', 'Failed']],
  );
});

test('a context absent past the stuck bound has the workflow GitHub queued dispatched once; with one dispatched at the head already, it waits', () => {
  const { repo, head } = placed();
  const queued = { databaseId: 9, workflowName: 'ci', status: 'queued', event: 'pull_request', createdAt: '2020-01-01T00:00:00Z' };
  const rules = (listed: unknown[]) =>
    [
      { when: 'pr list', out: pull(head, []) },
      DECLARED,
      { when: 'run list', out: JSON.stringify(listed) },
      { when: 'actions/runs/9/jobs', out: JSON.stringify({ jobs: [{ status: 'queued' }] }) },
      { when: 'actions/runs/9', out: JSON.stringify({ path: '.github/workflows/ci.yml@refs/heads/x' }) },
    ] satisfies Rule[];
  const first = pass(runOf(implement(repo)), rules([queued]));
  assert.equal(first.code, 0, first.err);
  assert.equal(asked(first.calls, `workflow run ci.yml --ref ${BRANCH}`).length, 1);
  assert.deepEqual(saidIn(first), [['Unknown', 'Dispatched', '#7', `${PR}/checks`]]);
  const again = pass(runOf(implement(repo)), rules([queued, { ...queued, databaseId: 10, event: 'workflow_dispatch' }]));
  assert.equal(asked(again.calls, 'workflow run').length, 0, 'never a second dispatch');
  assert.deepEqual(saidIn(again), [['Unknown', 'Expected', '#7', `${PR}/checks`]]);

  const refusing = [{ when: 'workflow run', status: 1, err: 'HTTP 422: no workflow_dispatch trigger' }, ...rules([queued])];
  const stuck = pass(runOf(implement(repo)), refusing);
  assert.deepEqual(saidIn(stuck), [['Unknown', 'Stuck', '#7', `${PR}/checks`]]);
  const kept = pass(runOf(implement(repo, { condition: servedBack(stuck) })), refusing);
  assert.deepEqual([asked(kept.calls, 'workflow run'), kept.written], [[], []], 'a dispatch GitHub refused is not asked a second time');
});

test('a context not judged yet is written Queued until one of its runs starts, Running after, and Cancelled once ended with no verdict', () => {
  const { repo, head } = placed();
  for (const [rest, state] of [
    [{ status: 'QUEUED' }, 'Queued'],
    [{ status: 'IN_PROGRESS' }, 'Running'],
    [{ status: 'COMPLETED', conclusion: 'CANCELLED' }, 'Cancelled'],
  ] as const) {
    const r = pass(runOf(implement(repo)), [{ when: 'pr list', out: pull(head, [entry(rest)]) }]);
    assert.deepEqual(saidIn(r), [['Unknown', state, '#7', CI_URL]], r.err);
  }
});

test('a run that stands on no one pull request is written Missing or Several, about none', () => {
  const { repo, head } = placed();
  const two = JSON.stringify([...JSON.parse(pull(head, [])), ...JSON.parse(pull(head, [], { number: 8 }))]);
  for (const [out, state] of [
    ['[]', 'Missing'],
    [two, 'Several'],
  ] as const)
    assert.deepEqual(saidIn(pass(runOf(implement(repo)), [{ when: 'pr list', out }])), [['Unknown', state, null, null]]);
});

test('a head and a base that declare no CI workflow have True written within one pass, saying the local check judged it', () => {
  const { repo, head } = placed();
  const r = pass(runOf(implement(repo)), [
    { when: 'pr list', out: pull(head, []) },
    { when: 'contents/.github/workflows', status: 1, err: 'gh: Not Found (HTTP 404)' },
  ]);
  assert.equal(r.code, 0, r.err);
  assert.deepEqual(saidIn(r), [['True', 'Skipped', '#7', PR]]);
  assert.match(r.written[0]?.message ?? '', /local check judged it/);
});

test('an Unknown already served with the same words writes nothing', () => {
  const { repo, head } = placed();
  const rules: Rule[] = [{ when: 'pr list', out: pull(head, [entry({ status: 'IN_PROGRESS' })]) }];
  const first = pass(runOf(implement(repo)), rules);
  assert.equal(first.written.length, 1, first.err);
  const second = pass(runOf(implement(repo, { condition: servedBack(first) })), rules);
  assert.equal(second.code, 0, second.err);
  assert.deepEqual(second.written, []);
  const { reason: _, ...stateless } = servedBack(first);
  const older = pass(runOf(implement(repo, { condition: stateless })), rules);
  assert.deepEqual(saidIn(older), [['Unknown', 'Running', '#7', CI_URL]], 'one kept with no state is written again with it');
});

test('a condition already True or False for the try is left alone', () => {
  const { repo, head } = placed();
  for (const status of ['True', 'False'] as const) {
    const r = pass(runOf(implement(repo, { condition: { status, message: 'decided' } })), [{ when: 'pr list', out: pull(head, [RED]) }]);
    assert.deepEqual(r.written, [], status);
  }
});

/** The land step of the run, in `repo`, on the base: the condition `ci`, the receipt that passed, then the condition `base-ci`. */
const landing = (repo: string, receipt = true) =>
  step('land', repo, { branch: 'main' }, [
    served('ci', true, { name: 'ci', status: 'True', message: 'green' }),
    served('receipt', receipt),
    served('base-ci', false, { name: 'base-ci' }),
  ]);

/** The run whose implement step ended on the result branch and whose land step is `land`. */
const landed = (repo: string, land: unknown) => runOf(step('implement', repo, { status: 'done' }, []), land);

/** The rules of a run whose pull request merged as `MERGE` onto `main`, with the context at the merge given by `runs`. */
const merged = (runs: unknown[], trees: [string, string] = [MERGE_TREE, HEAD_TREE]) =>
  [
    {
      when: 'pr list',
      out: pull(SECOND, [], { state: 'MERGED', mergeCommit: { oid: MERGE } }),
    },
    { when: `commits/${MERGE}/check-runs`, out: JSON.stringify({ check_runs: runs }) },
    { when: `commits/${MERGE}/status`, out: JSON.stringify({ statuses: [] }) },
    { when: `commits/${MERGE}`, out: JSON.stringify({ parents: [{ sha: FIRST }, { sha: SECOND }], commit: { tree: { sha: trees[0] } } }) },
    { when: `commits/${SECOND}`, out: JSON.stringify({ commit: { tree: { sha: trees[1] } } }) },
    { when: 'commits/main', out: JSON.stringify({ sha: MERGE }) },
    DECLARED,
    { when: 'actions/runs/1234', out: JSON.stringify({ run_attempt: 2 }) },
  ] satisfies Rule[];

const atMerge = (conclusion: string) => ({ name: 'ci', status: 'completed', conclusion, html_url: CI_URL });

test('base-ci: green at the merge commit writes True; red after a re-run writes False; the land step fails as a red check does', () => {
  const { repo } = placed();
  const green = pass(landed(repo, landing(repo)), merged([atMerge('success')]));
  assert.equal(green.code, 0, green.err);
  assert.deepEqual(
    green.written.map((w) => [w.step, w.name, w.status]),
    [['land', 'base-ci', 'True']],
  );
  assert.deepEqual(saidIn(green), [['True', 'Passed', '#7', PR]]);
  const red = pass(landed(repo, landing(repo)), merged([atMerge('failure')]));
  assert.deepEqual(
    red.written.map((w) => [w.name, w.status]),
    [['base-ci', 'False']],
  );
  assert.deepEqual(saidIn(red), [['False', 'Failed', '#7', CI_URL]]);
  assert.match(red.written[0]?.message ?? '', /turned the base branch red/);
  assert.equal(red.written[0]?.unblock, 'person', 'the merge is on the base already: no step mends it');
  assert.deepEqual(commandsOf(red.written[0]), ['nemia retry r-1 land --recheck'], 'a wait node takes only a recheck');
  assert.equal(asked(red.calls, 'run rerun').length, 0, 'a run past its first attempt is not re-run again');
});

test('base-ci: a red on its first attempt is re-run once and written Unknown', () => {
  const { repo } = placed();
  const rules = merged([atMerge('failure')]).map((rule) =>
    rule.when === 'actions/runs/1234' ? { ...rule, out: JSON.stringify({ run_attempt: 1 }) } : rule,
  );
  const r = pass(landed(repo, landing(repo)), rules);
  assert.equal(asked(r.calls, 'run rerun 1234 --failed').length, 1);
  assert.deepEqual(saidIn(r), [['Unknown', 'Rerunning', '#7', CI_URL]]);
});

test('base-ci: a merge not judged yet says why it waits: none merged, several, no merge commit named, squashed, or its context cancelled', () => {
  const { repo } = placed();
  const one = { state: 'MERGED', mergeCommit: { oid: MERGE } };
  const two = JSON.stringify([...JSON.parse(pull(SECOND, [], one)), ...JSON.parse(pull(SECOND, [], { ...one, number: 8 }))]);
  const squashed = { when: `commits/${MERGE}`, out: JSON.stringify({ parents: [{ sha: FIRST }] }) };
  const rows: [Rule[], unknown[]][] = [
    [[{ when: 'pr list', out: '[]' }], ['Unmerged', null, null]],
    [[{ when: 'pr list', out: two }], ['Several', null, null]],
    [[{ when: 'pr list', out: pull(SECOND, [], { state: 'MERGED', mergeCommit: null }) }], ['Missing', '#7', PR]],
    [
      [squashed, ...merged([])],
      ['Squashed', '#7', PR],
    ],
    [merged([]), ['Expected', '#7', PR]],
    [merged([atMerge('cancelled')]), ['Cancelled', '#7', CI_URL]],
  ];
  for (const [rules, said] of rows) assert.deepEqual(saidIn(pass(landed(repo, landing(repo)), rules)), [['Unknown', ...said]]);
});

test('base-ci: a red due again whose re-run GitHub refuses, and a merge cancelled where the base’s tip holding it is red, write False for a recheck', () => {
  const { repo } = placed();
  const refused = [
    { when: 'run rerun', status: 1, err: 'HTTP 403: Resource not accessible by integration' },
    ...merged([atMerge('failure')]).map((rule) =>
      rule.when === 'actions/runs/1234' ? { ...rule, out: JSON.stringify({ run_attempt: 1 }) } : rule,
    ),
  ];
  const again = pass(landed(repo, landing(repo)), refused);
  assert.equal(asked(again.calls, 'run rerun 1234 --failed').length, 1, again.err);
  assert.deepEqual(
    again.written.map((w) => [w.name, w.status, w.unblock, w.reason]),
    [['base-ci', 'False', 'recheck', 'Failed']],
  );
  const TIP = 'f'.repeat(40);
  const cancelled = [
    { when: 'commits/main', out: JSON.stringify({ sha: TIP }) },
    { when: `compare/${MERGE}...${TIP}`, out: JSON.stringify({ status: 'ahead' }) },
    { when: `commits/${TIP}/check-runs`, out: JSON.stringify({ check_runs: [atMerge('failure')] }) },
    { when: `commits/${TIP}/status`, out: JSON.stringify({ statuses: [] }) },
    ...merged([atMerge('cancelled')]),
  ];
  const r = pass(landed(repo, landing(repo)), cancelled);
  assert.equal(r.code, 0, r.err);
  assert.deepEqual(
    r.written.map((w) => [w.name, w.status, w.unblock, w.reason]),
    [['base-ci', 'False', 'recheck', 'Failed']],
  );
});

test('base-ci: --wait-on-ci false writes True with no gh call, and a merge whose tree is the head’s needs no wait', () => {
  const { repo } = placed();
  const off = pass(landed(repo, landing(repo)), merged([]), {}, { landingWaitsOnCi: false });
  assert.deepEqual(saidIn(off), [['True', 'Skipped', null, null]]);
  assert.deepEqual(off.calls, [], 'GitHub is not read');
  const same = pass(landed(repo, landing(repo)), merged([], [HEAD_TREE, HEAD_TREE]));
  assert.deepEqual(saidIn(same), [['True', 'Passed', '#7', PR]]);
  assert.match(same.written[0]?.message ?? '', /same tree/);
});

test('the land step’s ci condition, once the pull request is merged, writes True', () => {
  const { repo } = placed();
  const land = step('land', repo, { branch: 'main' }, [
    served('ci', false, { name: 'ci' }),
    served('receipt', false),
    served('base-ci', false, { name: 'base-ci' }),
  ]);
  const r = pass(landed(repo, land), merged([]));
  assert.deepEqual(
    r.written.map((w) => [w.name, w.status]),
    [['ci', 'True']],
  );
  assert.deepEqual(saidIn(r), [['True', 'Merged', '#7', PR]]);
});

test('the land step’s ci waits while the run’s branch is ahead of the head GitHub shows: the landing’s push is not shown yet', () => {
  const { repo, head } = placed();
  fs.writeFileSync(path.join(repo, 'a.ts'), 'export const a = 2;\n');
  gitIn(repo, 'commit', '-qam', 'the base merged in by the landing');
  const land = step('land', repo, { workspace: null, branch: null }, [served('ci', false, { name: 'ci' })]);
  const r = pass(runOf(step('implement', repo, { status: 'done' }, []), land), [{ when: 'pr list', out: pull(head, [GREEN]) }]);
  assert.equal(r.code, 0, r.err);
  assert.deepEqual(r.written, [], 'no ci True for a head older than the branch');
});

/** The refresh a fixture gives the factory: it derives the one file, and the paths it owns, as settings. */
const REFRESH = { landingRefresh: `printf 'cut\\n' > ${DERIVED} && git add ${DERIVED}`, landingDerives: DERIVED };

/** The tip of the run `r-1`'s result branch on the fixture's bare origin. */
const remoteTip = (w: ReturnType<typeof world>) => gitIn(w.bare, 'rev-parse', BRANCH).trim();

test('a conflict only in derived files is refreshed with no session: the base merged in, the file cut again, pushed, ci Unknown', () => {
  const w = world('derived');
  const run = w.runs['r-1'];
  const conflicting = [{ when: 'pr list', out: JSON.stringify([listed('r-1', run.tip, 'CONFLICTING')]) }];
  const r = pass(runOf(implement(run.run)), conflicting, {}, REFRESH);
  assert.equal(r.code, 0, r.err);
  const pushed = remoteTip(w);
  assert.notEqual(pushed, run.tip, 'the branch moved on the remote');
  assert.deepEqual(parents(w.repo, pushed), [run.tip, w.moved]);
  assert.equal(fs.readFileSync(path.join(run.run, DERIVED), 'utf8'), 'cut\n');
  assert.equal(gitIn(run.run, 'rev-parse', 'HEAD').trim(), pushed);
  assert.deepEqual([stands(run.run).clean, stands(run.run).merging], [true, false]);
  assert.deepEqual(
    r.written.map((x) => [x.name, x.status, x.reason, x.subject]),
    [['ci', 'Unknown', 'Refreshed', '#7']],
  );
  assert.ok(r.written[0]?.message.includes(pushed.slice(0, 12)), 'names the head CI will judge');
});

test('REFUSED: a conflict outside the derived files goes back to the step’s own session: False for a retry, merge 1 of 2, nothing pushed, the worktree clean on its tip', () => {
  const w = world('other');
  const run = w.runs['r-1'];
  const conflicting = [{ when: 'pr list', out: JSON.stringify([listed('r-1', run.tip, 'CONFLICTING')]) }];
  const r = pass(runOf(implement(run.run)), conflicting, {}, REFRESH);
  assert.equal(r.code, 0, r.err);
  assert.deepEqual(
    r.written.map((x) => [x.step, x.name, x.status, x.unblock, x.reason]),
    [['implement', 'ci', 'False', 'retry', 'RefreshRefused']],
    'the step merges its base itself on its next try',
  );
  assert.ok(r.written[0]?.message.includes('git merge main-worktree/HEAD'), 'says the merge to type');
  assert.ok(r.written[0]?.message.includes('other.txt'), r.written[0]?.message);
  assert.ok(r.written[0]?.message.includes('merge 1 of 2'), r.written[0]?.message);
  assert.deepEqual(r.asked, [['step', 'r-1', 'implement']], 'no merge is asked through the landing: the session merges');
  assert.equal(remoteTip(w), run.tip);
  assert.equal(gitIn(run.run, 'rev-parse', 'HEAD').trim(), run.tip);
  assert.deepEqual([stands(run.run).clean, stands(run.run).merging], [true, false]);
});

test('a conflict where the factory names no refresh writes False and pushes nothing', () => {
  const w = world('derived');
  const run = w.runs['r-1'];
  const conflicting = [{ when: 'pr list', out: JSON.stringify([listed('r-1', run.tip, 'CONFLICTING')]) }];
  const r = pass(runOf(implement(run.run)), conflicting, {}, {});
  assert.equal(r.code, 0, r.err);
  assert.deepEqual(
    r.written.map((x) => [x.name, x.status, x.unblock, x.reason]),
    [['ci', 'False', 'retry', 'Conflicting']],
  );
  assert.equal(remoteTip(w), run.tip);
});

test('a step with no workspace of its own (the land step) is never refreshed here: its conflict is sent back to the implementer, nothing pushed', () => {
  const w = world('derived');
  const run = w.runs['r-1'];
  const conflicting = [{ when: 'pr list', out: JSON.stringify([listed('r-1', run.tip, 'CONFLICTING')]) }];
  const landing = step('land', run.run, { workspace: null, branch: null }, [served('ci', false, { name: 'ci' })]);
  const first = step('implement', run.run, { status: 'finished' }, []);
  const r = pass(runOf(first, landing), conflicting, {}, REFRESH);
  assert.equal(r.code, 0, r.err);
  assert.deepEqual(
    r.written.map((x) => [x.step, x.name, x.status, x.reason]),
    [['land', 'ci', 'Unknown', 'SentBack']],
    'a wait node has no try that merges the base: the implementer is asked to',
  );
  assert.deepEqual(r.asked.at(-1), ['refresh', 'r-1', '--base']);
  assert.equal(remoteTip(w), run.tip);

  const again = pass(
    runOf(
      first,
      step('land', run.run, { workspace: null, branch: null }, [
        served('ci', false, { name: 'ci', status: 'Unknown', reason: 'SentBack' }),
      ]),
    ),
    conflicting,
    {},
    REFRESH,
  );
  assert.deepEqual([again.written, again.asked], [[], []], 'a condition sent back is left alone');
});

test('a land step sent back twice already waits on a person at its third conflict, saying how often it was sent back', () => {
  const w = world('derived');
  const run = w.runs['r-1'];
  const conflicting = [{ when: 'pr list', out: JSON.stringify([listed('r-1', run.tip, 'CONFLICTING')]) }];
  const landing = step('land', run.run, { workspace: null, branch: null }, [served('ci', false, { name: 'ci' })]);
  const r = pass(runOf(step('implement', run.run, { status: 'finished' }, []), landing), conflicting, { merges: 2 }, REFRESH);
  assert.deepEqual(
    r.written.map((x) => [x.step, x.status, x.unblock, x.reason]),
    [['land', 'False', 'person', 'Conflicting']],
  );
  assert.ok(r.written[0]?.message.includes('2 times'), r.written[0]?.message);
  assert.deepEqual(commandsOf(r.written[0]), ['nemia refresh r-1 --base', 'nemia retry r-1 land --recheck']);
  assert.deepEqual(
    r.asked.map((a) => a[0]),
    ['step'],
  );
});

test('REFUSED: the program runs no refresh itself: where `nemia exec` cannot, ci says so, nothing is pushed and the merge is taken back', () => {
  const w = world('derived');
  const run = w.runs['r-1'];
  const conflicting = [{ when: 'pr list', out: JSON.stringify([listed('r-1', run.tip, 'CONFLICTING')]) }];
  const r = pass(runOf(implement(run.run)), conflicting, { execEnds: 'NotStarted' }, REFRESH);
  assert.equal(r.code, 0, r.err);
  assert.deepEqual(
    r.written.map((x) => [x.name, x.status, x.reason]),
    [['ci', 'Unknown', 'NotRun']],
  );
  assert.equal(remoteTip(w), run.tip);
  assert.deepEqual([stands(run.run).clean, stands(run.run).merging], [true, false]);
});

/**
 * The run `r-1` as the api serves it once its implement step finished: the land step, a wait node, served the repository's checkout
 * `repo` as its workspace and no branch, its `ci` due.
 */
const servedLanding = (repo: string, run: string) => [
  {
    metadata: { name: 'r-1' },
    spec: { repo },
    status: {
      steps: [
        step('implement', run, { status: 'finished' }, []),
        step('land', repo, { branch: null }, [served('ci', false, { name: 'ci' })]),
      ],
    },
  },
];

test('a land step served the checkout whose refresh leaves a path unmerged is sent back to the implementer once: SentBack, nothing pushed', () => {
  const w = world('other');
  const run = w.runs['r-1'];
  const conflicting = [{ when: 'pr list', out: JSON.stringify([listed('r-1', run.tip, 'CONFLICTING')]) }];
  const r = pass(servedLanding(w.repo, run.run), conflicting, {}, REFRESH);
  assert.equal(r.code, 0, r.err);
  assert.deepEqual(
    r.written.map((x) => [x.step, x.name, x.status, x.reason]),
    [['land', 'ci', 'Unknown', 'SentBack']],
  );
  assert.ok(r.written[0]?.message.includes('other.txt'), r.written[0]?.message);
  assert.deepEqual(
    r.asked.filter((a) => a[0] === 'refresh'),
    [['refresh', 'r-1', '--base']],
    'the merge is asked once',
  );
  assert.equal(remoteTip(w), run.tip);
  assert.deepEqual([stands(run.run).clean, stands(run.run).merging], [true, false]);
});

test('a land step served the checkout waits on a person at its third unmerged refresh, or where the merge asked is refused', () => {
  const w = world('other');
  const run = w.runs['r-1'];
  const conflicting = [{ when: 'pr list', out: JSON.stringify([listed('r-1', run.tip, 'CONFLICTING')]) }];
  const third = pass(servedLanding(w.repo, run.run), conflicting, { merges: 2 }, REFRESH);
  assert.equal(third.code, 0, third.err);
  assert.deepEqual(
    third.written.map((x) => [x.step, x.status, x.unblock, x.reason]),
    [['land', 'False', 'person', 'RefreshRefused']],
  );
  assert.ok(third.written[0]?.message.includes('2 times'), third.written[0]?.message);
  assert.deepEqual(
    third.asked.map((a) => a[0]),
    ['step'],
  );

  const refused = pass(
    servedLanding(w.repo, run.run),
    conflicting,
    { refused: { reason: 'Conflict', message: 'no implement step to file again' } },
    REFRESH,
  );
  assert.deepEqual(
    refused.written.map((x) => [x.step, x.status, x.unblock, x.reason]),
    [['land', 'False', 'person', 'RefreshRefused']],
  );
  assert.deepEqual(
    refused.asked.map((a) => a[0]),
    ['step', 'refresh'],
  );
  assert.equal(remoteTip(w), run.tip);
});

test('a refresh that fails on a conflict: outside the derived paths it is sent back; in them alone a person is offered the merge for the step’s session', () => {
  const failing = { ...REFRESH, landingRefresh: 'exit 1' };
  const met = (moved: 'other' | 'derived', runs: (repo: string, run: string) => unknown[]) => {
    const w = world(moved);
    const run = w.runs['r-1'];
    const conflicting = [{ when: 'pr list', out: JSON.stringify([listed('r-1', run.tip, 'CONFLICTING')]) }];
    const r = pass(runs(w.repo, run.run), conflicting, {}, failing);
    assert.equal(remoteTip(w), run.tip, 'nothing is pushed');
    const [said] = r.written;
    assert.ok(said, r.err);
    return [said.status, said.unblock, said.reason, commandsOf(said)];
  };
  const working = (_: string, run: string) => runOf(implement(run));
  assert.deepEqual(met('other', servedLanding).slice(0, 3), ['Unknown', null, 'SentBack']);
  assert.deepEqual(met('other', working).slice(0, 3), ['False', 'retry', 'RefreshRefused']);
  assert.deepEqual(met('derived', servedLanding), [
    'False',
    'person',
    'RefreshRefused',
    ["nemia refresh r-1 --base --message '<what to fix>'", 'nemia retry r-1 land --recheck'],
  ]);
  assert.deepEqual(met('derived', working), [
    'False',
    'person',
    'RefreshRefused',
    ["nemia retry r-1 implement --message '<the conflict>'", 'nemia retry r-1 implement --recheck'],
  ]);
});

test('an implement step counts the merges asked of it with the landing’s: a second is retried, a third waits on a person', () => {
  const w = world('other');
  const run = w.runs['r-1'];
  const conflicting = [{ when: 'pr list', out: JSON.stringify([listed('r-1', run.tip, 'CONFLICTING')]) }];
  const flags = REFRESH;
  const outputOf = (n: number) => ['check-output', 'r-1', 'implement', String(n), 'ci'];

  const second = pass(runOf(implement(run.run)), conflicting, { retries: 2, askedTries: [2] }, flags);
  assert.equal(second.code, 0, second.err);
  assert.deepEqual(
    second.written.map((x) => [x.step, x.status, x.unblock]),
    [['implement', 'False', 'retry']],
    'try 1 was retried for a red, not a merge: only try 2 counts',
  );
  assert.ok(second.written[0]?.message.includes('merge 2 of 2'), second.written[0]?.message);
  assert.deepEqual(
    second.asked.map((a) => a.slice(0, 5)),
    [['step', 'r-1', 'implement'], outputOf(1), outputOf(2)],
  );

  const third = pass(runOf(implement(run.run)), conflicting, { merges: 1, retries: 1, askedTries: [2] }, flags);
  assert.equal(third.code, 0, third.err);
  assert.deepEqual(
    third.written.map((x) => [x.step, x.status, x.unblock, x.reason]),
    [['implement', 'False', 'person', 'RefreshRefused']],
    'one merge sent back by the landing and one asked here: the bound is spent',
  );
  assert.ok(third.written[0]?.message.includes('2 merges'), third.written[0]?.message);
  assert.deepEqual(
    third.asked.map((a) => a.slice(0, 5)),
    [['step', 'r-1', 'implement'], outputOf(2)],
  );
  assert.equal(remoteTip(w), run.tip);
});

test('REFUSED: a merge left unfinished in the step’s worktree is not refreshed over: False, for a person, nothing pushed', () => {
  const w = world('clean');
  const run = w.runs['r-1'];
  gitIn(run.run, 'merge', '-q', '--no-ff', '--no-commit', 'main');
  const conflicting = [{ when: 'pr list', out: JSON.stringify([listed('r-1', run.tip, 'CONFLICTING')]) }];
  const r = pass(runOf(implement(run.run)), conflicting, {}, REFRESH);
  assert.equal(r.code, 0, r.err);
  assert.deepEqual(
    r.written.map((x) => [x.name, x.status, x.unblock, x.reason]),
    [['ci', 'False', 'person', 'RefreshRefused']],
  );
  assert.ok(r.written[0]?.message.includes(run.run), 'names the worktree');
  assert.equal(remoteTip(w), run.tip);
});

/** A land step of the run on `repo`, a wait node, its `ci` as `condition` says and `landed` as `landed` does, with the word `status`. */
const landOn = (
  repo: string,
  condition: Partial<NonNullable<Parameters<typeof served>[2]>> = {},
  landed: Partial<NonNullable<Parameters<typeof served>[2]>> = {},
  status = 'checking',
) =>
  runOf(
    step('implement', repo, { status: 'finished' }, []),
    step('land', repo, { workspace: null, branch: null, status }, [
      served('ci', condition.status === 'True', { name: 'ci', ...condition }),
      served('landed', false, { name: 'landed', ...landed }),
    ]),
  );

/** What GitHub says of a red at `head` whose run is on its attempt `attempt`, its log naming no line of the change. */
const redAt = (head: string, attempt: number) =>
  [
    { when: 'pr list', out: pull(head, [RED, { ...RED, name: 'api' }]) },
    { when: 'actions/jobs/5678/logs', out: 'npm error network timeout' },
    { when: 'actions/jobs/5678', out: JSON.stringify({ run_attempt: attempt }) },
    { when: 'actions/runs/1234', out: JSON.stringify({ run_attempt: attempt }) },
  ] satisfies Rule[];

const MOVED = { kind: 'agent', agent: 'github' };

test('a red at the land step is re-run once, and one that stands is sent back once with the head, the failing jobs and the address; a restarted program asks nothing again', () => {
  const { repo, head } = placed();
  const first = pass(landOn(repo), redAt(head, 1));
  assert.equal(asked(first.calls, 'run rerun 1234 --failed').length, 1, first.err);
  assert.deepEqual([first.asked, saidIn(first)], [[], [['Unknown', 'Rerunning', '#7', CI_URL]]]);
  const rerun = first.written[0]?.message ?? '';
  const sentence = rerun.split('\n')[0] ?? '';
  for (const part of [head.slice(0, 12), 'was red', 'api', 're-run']) assert.ok(sentence.includes(part), sentence);
  const pendingRerun = redAt(head, 2).map((rule) =>
    rule.when === 'actions/jobs/5678' ? { ...rule, out: JSON.stringify({ run_attempt: 1 }) } : rule,
  );
  const awaited = pass(landOn(repo, servedBack(first)), pendingRerun);
  assert.deepEqual([awaited.asked, awaited.written], [[], []], 'the red stays said while its re-run is pending');
  const other = { ...servedBack(first), message: rerun.replace(head.slice(0, 12), '0123456789ab') };
  const elsewhere = pass(landOn(repo, other), pendingRerun);
  assert.deepEqual(saidIn(elsewhere), [['Unknown', 'Running', '#7', CI_URL]], 'the red of another head is not kept');

  const red = pass(landOn(repo), redAt(head, 2));
  assert.deepEqual(
    red.written.map((w) => [w.step, w.name, w.status, w.reason]),
    [['land', 'ci', 'Unknown', 'SentBack']],
    red.err,
  );
  assert.deepEqual([red.written[0]?.subject, red.written[0]?.link], ['#7', PR]);
  const said = `ci failed at ${head.slice(0, 12)} of #7: api`;
  assert.ok(red.written[0]?.message.startsWith(said), red.written[0]?.message);
  const sent = red.asked.filter((a) => a[0] === 'refresh');
  assert.deepEqual(
    sent.map((a) => a.slice(0, 4)),
    [['refresh', 'r-1', '--base', '--message']],
  );
  const words = sent[0]?.[4] ?? '';
  assert.ok(words.startsWith(`${said}.\n`) && words.includes(CI_URL), words);

  const again = pass(landOn(repo, { status: 'Unknown', reason: 'SentBack', message: red.written[0]?.message }), redAt(head, 2));
  assert.deepEqual([again.asked, again.written], [[], []]);
});

test('with a conflict and a red sent back already the third waits on a person, saying both, and is judged again once the branch leaves its head; a person’s own send-back is not counted', () => {
  const w = world('clean');
  const { run: tree, tip } = w.runs['r-1'];
  const red = { by: MOVED, message: 'ci failed at 0123456789ab of #7: web.\nmore' };
  const byHand = pass(landOn(tree), redAt(tip, 2), {
    merges: 2,
    sent: [red, { by: { kind: 'user', user: 'ada' } }],
  });
  assert.deepEqual(
    byHand.written.map((x) => x.reason),
    ['SentBack'],
    byHand.err,
  );

  const third = pass(landOn(tree), redAt(tip, 2), { merges: 2, sent: [null, red] });
  assert.deepEqual(
    third.written.map((x) => [x.status, x.unblock, x.reason, x.link]),
    [['False', 'person', 'Failed', CI_URL]],
    third.err,
  );
  const message = third.written[0]?.message ?? '';
  assert.ok(message.includes('a conflict with the base; ci failed at 0123456789ab'), message);
  assert.deepEqual(commandsOf(third.written[0]), [`nemia refresh r-1 --base --message '<what to fix>'`, 'nemia retry r-1 land --recheck']);
  assert.deepEqual(
    third.asked.map((a) => a[0]),
    ['step'],
  );

  const failed = landOn(tree, { status: 'False', message }, {}, 'failed (check)');
  assert.deepEqual(pass(failed, redAt(tip, 2)).written, [], 'the same head is not judged twice');

  fs.writeFileSync(path.join(tree, 'fix.ts'), 'export const fixed = true;\n');
  gitIn(tree, 'add', '-A');
  gitIn(tree, 'commit', '-qm', 'the fix');
  const moved = gitIn(tree, 'rev-parse', 'HEAD').trim();
  const pushes = pass(failed, redAt(tip, 2));
  assert.deepEqual([pushes.written, remoteTip(w)], [[], moved], 'a tip GitHub was not given is pushed first');
  const shown = pass(failed, redAt(moved, 2));
  assert.deepEqual(
    shown.written.map((x) => [x.name, x.status, x.reason]),
    [['ci', 'Unknown', 'Rejudged']],
    shown.err,
  );

  const byWord = landOn(tree, { status: 'False', message: 'not today' }, {}, 'failed (check)');
  assert.deepEqual(pass(byWord, redAt(moved, 2)).written, [], 'a False that names no head is a person’s, and stands');
});

test('a third conflict left to a person names the head it was met at, refreshed or not, and is judged again once the branch leaves it', () => {
  for (const refresh of [REFRESH, {}]) {
    const w = world('other');
    const { run: tree, tip } = w.runs['r-1'];
    const listing = (head: string) => [{ when: 'pr list', out: JSON.stringify([listed('r-1', head, 'CONFLICTING')]) }];
    const flags = refresh;
    const third = pass(servedLanding(w.repo, tree), listing(tip), { merges: 2 }, flags);
    assert.deepEqual(
      third.written.map((x) => [x.status, x.unblock]),
      [['False', 'person']],
      third.err,
    );
    const message = third.written[0]?.message ?? '';
    const failed = landOn(tree, { status: 'False', message }, {}, 'failed (check)');
    assert.deepEqual(pass(failed, listing(tip), {}, flags).written, [], 'the same head is not judged twice');
    fs.writeFileSync(path.join(tree, 'fix.ts'), 'export const fixed = true;\n');
    gitIn(tree, 'add', '-A');
    gitIn(tree, 'commit', '-qm', 'the fix');
    const moved = gitIn(tree, 'rev-parse', 'HEAD').trim();
    assert.deepEqual([pass(failed, listing(tip), {}, flags).written, remoteTip(w)], [[], moved]);
    const shown = pass(failed, listing(moved), {}, flags);
    assert.deepEqual(
      shown.written.map((x) => [x.name, x.status, x.reason]),
      [['ci', 'Unknown', 'Rejudged']],
      shown.err,
    );
  }
});

test('a ci that passed and the landing then found red is written Unknown, for its next try to judge', () => {
  const { repo, head } = placed();
  const r = pass(landOn(repo, { status: 'True' }, { status: 'Unknown', reason: 'CiRed' }), redAt(head, 2));
  assert.deepEqual(
    r.written.map((w) => [w.name, w.status, w.reason]),
    [['ci', 'Unknown', 'Rejudged']],
    r.err,
  );
  const passed = pass(landOn(repo, { status: 'True' }, { status: 'Unknown', reason: 'AwaitingCi' }), redAt(head, 2));
  assert.deepEqual(passed.written, []);
});
