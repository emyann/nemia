/**
 * sdlc's landing program on a base with a merge queue (`programs/github/turn.ts` and `landed.ts`), one pass at a time over a fixture
 * of runs against the stub `gh` (`test/land.ts`, `test/origin.ts`), whose GraphQL answers the queue read and the enqueue. The pure decisions are
 * proved by `contracts/land-write.contract.ts`; here is only that the program reads the queue and the branch from the world and acts on
 * them: a pair of runs queued in parallel with no push and no serial CI run each, then merged, an entry GitHub removed read back as False
 * with its reason, runs that change a derived path still taking the one slot, and a queue that squashes refused. The landing on a base
 * with no queue is `land.boundary.test.ts`'s.
 *
 * Its subject is a spawned program, git and `gh`: a boundary file.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { commandsOf, fixesOf, gitIn, tip } from './origin.ts';
import {
  BASE_RULE,
  commit,
  DERIVED,
  DOC,
  docWith,
  type Files,
  type World,
  asked,
  enqueued,
  listed,
  pass,
  queueRead,
  resultOf,
  served,
  world,
} from './land.ts';

/** `gh pr view`'s answer for the checks: `ci` green at every head. */
const GREEN = {
  when: 'statusCheckRollup',
  out: JSON.stringify({ statusCheckRollup: [{ name: 'ci', status: 'COMPLETED', conclusion: 'SUCCESS' }] }),
};

/** A served run of the world `w`, started at `at`, its land step on `land`. */
const run = (w: World, id: string, at: string, land: Parameters<typeof served>[1]['land'] = {}, files?: Files) =>
  served(id, { repo: w.repo, workspace: w.runs[id].run, startedAt: `2026-12-10T10:${at}:00Z`, land, files });

/** The pull requests of the runs, numbered from 7 in the order given, each open at its branch's tip. */
const pulls = (w: World, ids: string[]) => JSON.stringify(ids.map((id, i) => listed(id, w.runs[id].tip, 'MERGEABLE', { number: 7 + i })));

/** The turn given to a run with no slot, and `ci` passed: where a land step stands when it is due for `landed`. */
const TURNED = { turn: { status: 'True' as const, reason: 'Parallel' }, ci: { status: 'True' as const } };

/** The enqueue calls of a pass, each the head it carried. */
const enqueues = (calls: ReturnType<typeof pass>['calls']) =>
  asked(calls, 'api', 'graphql')
    .filter((call) => call.argv.join(' ').includes('enqueuePullRequest'))
    .map((call) => call.argv.find((word) => word.startsWith('head='))?.slice('head='.length));

/** What each write of a pass was: its run, condition, status and reason. */
const summary = (r: ReturnType<typeof pass>) => r.written.map((it) => [it.run, it.name, it.status, it.reason]);

/** The merge commit GitHub's queue would have made of `id`'s branch: made on the base here, the pull request answered MERGED with it. */
function mergedBy(w: World, id: string) {
  gitIn(w.repo, 'merge', '-q', '--no-ff', '-m', 'Merge the pull request', w.runs[id].tip);
  return gitIn(w.repo, 'rev-parse', 'HEAD').trim();
}

test('two runs on a queued base are given the turn together, queued with no push, and read as landed once GitHub merges them', () => {
  const w = world('clean', ['r-1', 'r-2']);
  const rules = [BASE_RULE, GREEN, queueRead(7), queueRead(8), enqueued(7), enqueued(8)];
  const open = { when: 'pr list', out: pulls(w, ['r-1', 'r-2']) };
  const runs = (land = {}) => [run(w, 'r-1', '00', land), run(w, 'r-2', '05', land)];
  const config = { derives: 'never.json', refresh: 'false' };

  const turned = pass(runs(), [...rules, open], config);
  assert.equal(turned.code, 0, turned.err);
  assert.deepEqual(summary(turned), [
    ['r-1', 'turn', 'True', 'Parallel'],
    ['r-2', 'turn', 'True', 'Parallel'],
  ]);

  const queued = pass(runs(TURNED), [...rules, open], config);
  assert.equal(queued.code, 0, queued.err);
  assert.deepEqual(summary(queued), [
    ['r-1', 'landed', 'Unknown', 'Queued'],
    ['r-2', 'landed', 'Unknown', 'Queued'],
  ]);
  assert.deepEqual(enqueues(queued.calls), [w.runs['r-1'].tip, w.runs['r-2'].tip], 'each queued at its own head');
  for (const it of queued.written) assert.ok(it.message.includes('position 1'), `the first write says the place: ${it.message}`);
  assert.deepEqual(
    queued.written.map((it) => [it.subject, it.link]),
    [7, 8].map((n) => [`#${n}`, 'https://github.com/o/r/pull/7']),
    'each is about its own pull request',
  );
  assert.equal(asked(queued.calls, 'pr', 'merge').length, 0, 'the program merges nothing past the queue');
  for (const id of ['r-1', 'r-2']) assert.equal(tip(w.bare, resultOf(id)), w.runs[id].tip, `${id} is not pushed: no serial ci run`);

  const waiting = { ...TURNED, landed: { status: 'Unknown' as const, reason: 'Queued' } };
  const merged = ['r-1', 'r-2'].map((id, i) =>
    listed(id, w.runs[id].tip, 'MERGEABLE', { number: 7 + i, state: 'MERGED', mergeCommit: { oid: mergedBy(w, id) } }),
  );
  const landed = pass(runs(waiting), [...rules, { when: 'pr list', out: JSON.stringify(merged) }], config);
  assert.equal(landed.code, 0, landed.err);
  assert.deepEqual(summary(landed), [
    ['r-1', 'landed', 'True', 'Merged'],
    ['r-2', 'landed', 'True', 'Merged'],
  ]);
  assert.equal(enqueues(landed.calls).length, 0, 'nothing is queued twice');
});

test('a queued run waits with its place, and an entry GitHub removed is False with its reason and the retry line, queued again only by a retry', () => {
  const w = world('clean');
  const open = { when: 'pr list', out: pulls(w, ['r-1']) };
  const base = [BASE_RULE, GREEN, open, enqueued(7)];
  const waiting = { ...TURNED, landed: { status: 'Unknown' as const, reason: 'Queued' } };

  const placed = pass([run(w, 'r-1', '00', waiting)], [...base, queueRead(7, { entry: { position: 2, state: 'AWAITING_CHECKS' } })]);
  assert.deepEqual(summary(placed), [['r-1', 'landed', 'Unknown', 'Testing']], placed.err);
  assert.ok(placed.written[0].message.includes('position 2'), placed.written[0].message);

  for (const [state, reason] of [
    ['MERGEABLE', 'Merging'],
    ['LOCKED', 'Merging'],
    ['UNMERGEABLE', 'Unmergeable'],
  ]) {
    const at = pass([run(w, 'r-1', '00', waiting)], [...base, queueRead(7, { entry: { position: 1, state } })]);
    assert.deepEqual(summary(at), [['r-1', 'landed', 'Unknown', reason]], at.err);
    assert.ok(at.written[0].message.endsWith('https://github.com/o/r/pull/7'), at.written[0].message);
  }

  const why = 'The merge group failed required status checks';
  const removed = [...base, queueRead(7, { removed: why })];
  const ejected = pass([run(w, 'r-1', '00', waiting)], removed);
  assert.deepEqual(summary(ejected), [['r-1', 'landed', 'False', 'Ejected']], ejected.err);
  assert.equal(ejected.written[0].unblock, 'person');
  assert.ok(ejected.written[0].message.includes(why), ejected.written[0].message);
  assert.deepEqual(commandsOf(ejected.written[0]), ['nemia retry r-1 land --recheck']);
  assert.equal(enqueues(ejected.calls).length, 0, 'an ejected entry is not queued again');

  const retried = pass([run(w, 'r-1', '00', TURNED)], removed);
  assert.deepEqual(summary(retried), [['r-1', 'landed', 'Unknown', 'Queued']], retried.err);
  assert.deepEqual(enqueues(retried.calls), [w.runs['r-1'].tip], 'a new try queues the pull request again');
});

test('on a queued base only a run that changes a derived path takes the slot, and it is brought up to the base; the others take none', () => {
  const w = world('clean', ['r-1', 'r-2', 'r-3', 'r-4']);
  const ids = ['r-1', 'r-2', 'r-3', 'r-4'];
  const rules = [BASE_RULE, GREEN, { when: 'pr list', out: pulls(w, ids) }, ...[7, 8, 9, 10].map((n) => queueRead(n))];
  const queuedAlready = {
    turn: { status: 'True' as const, reason: 'Parallel' },
    ci: { status: 'True' as const },
    landed: { status: 'Unknown' as const, reason: 'Queued' },
  };
  const r = pass(
    ids.map((id, i) => run(w, id, `0${i}`, id === 'r-4' ? queuedAlready : {})),
    rules,
    { derives: 'r-1.ts r-2.ts' },
  );
  assert.equal(r.code, 0, r.err);
  assert.deepEqual(summary(r), [
    ['r-1', 'turn', 'True', 'Refreshed'],
    ['r-2', 'turn', 'Unknown', 'Behind'],
    ['r-3', 'turn', 'True', 'Parallel'],
    ['r-4', 'landed', 'Unknown', 'Queued'],
  ]);
  assert.notEqual(tip(w.bare, resultOf('r-1')), w.runs['r-1'].tip, 'the run with the slot is brought up to the base and pushed');
  for (const id of ['r-2', 'r-3']) assert.equal(tip(w.bare, resultOf(id)), w.runs[id].tip, `${id} is not pushed`);
});

test('a red ci on a queued base writes landed Unknown, CiRed, and queues nothing', () => {
  const w = world('clean');
  const rollup = [{ name: 'ci', status: 'COMPLETED', conclusion: 'FAILURE' }];
  const red = { when: 'statusCheckRollup', out: JSON.stringify({ statusCheckRollup: rollup }) };
  const r = pass([run(w, 'r-1', '00', TURNED)], [BASE_RULE, red, { when: 'pr list', out: pulls(w, ['r-1']) }, queueRead(7), enqueued(7)]);
  assert.deepEqual(summary(r), [['r-1', 'landed', 'Unknown', 'CiRed']], r.err);
  assert.equal(enqueues(r.calls).length, 0);
});

test('a green head with a file still to be accepted is not added to the queue, and is once it is accepted', () => {
  const w = world('held');
  const head = w.runs['r-1'].tip;
  const rules = [BASE_RULE, GREEN, { when: 'pr list', out: pulls(w, ['r-1']) }, queueRead(7), enqueued(7)];
  const land = (accepted: boolean) => pass([run(w, 'r-1', '00', TURNED, { head, items: [{ path: 'other.txt', accepted }] })], rules);
  const owed = land(false);
  assert.deepEqual(summary(owed), [['r-1', 'landed', 'Unknown', 'AwaitingFiles']], owed.err);
  assert.equal(enqueues(owed.calls).length, 0);
  const yes = land(true);
  assert.deepEqual(summary(yes), [['r-1', 'landed', 'Unknown', 'Queued']], yes.err);
  assert.deepEqual(enqueues(yes.calls), [head]);
});

test('an accepted text the base changed too, after the turn, is brought up to the base for its gate to read, and not queued', () => {
  const w = world('held');
  const mine = commit(w.runs['r-1'].run, { [DOC]: docWith({ 1: 'the branch' }) }, 'change the doc');
  gitIn(w.runs['r-1'].run, 'push', '-q', 'origin', resultOf('r-1'));
  const moved = commit(w.repo, { [DOC]: docWith({ 9: 'the base' }) }, 'change the doc on main');
  gitIn(w.repo, 'push', '-q', 'origin', 'main');
  const open = { when: 'pr list', out: JSON.stringify([listed('r-1', mine)]) };
  const files = { head: mine, items: [{ path: DOC, accepted: true }] };
  const r = pass([run(w, 'r-1', '00', TURNED, files)], [BASE_RULE, GREEN, open, queueRead(7), enqueued(7)]);
  assert.deepEqual(summary(r), [['r-1', 'landed', 'Unknown', 'Refreshed']], r.err);
  assert.equal(enqueues(r.calls).length, 0);
  assert.equal(gitIn(w.bare, 'log', '-1', '--format=%P', resultOf('r-1')).trim(), `${mine} ${moved}`);
});

test('a run that changes a derived path and gave the slot up for its files takes it again, and the base in, before it is queued', () => {
  const w = world('derived', ['r-1', 'r-2']);
  const rules = [
    BASE_RULE,
    GREEN,
    { when: 'pr list', out: pulls(w, ['r-1', 'r-2']) },
    queueRead(7),
    queueRead(8),
    enqueued(7),
    enqueued(8),
  ];
  const slot = { turn: { status: 'True' as const, reason: 'Slot' }, ci: { status: 'True' as const } };
  const waited = { ...slot, landed: { status: 'Unknown' as const, reason: 'AwaitingFiles' } };
  const first = run(w, 'r-1', '00', waited, { head: w.runs['r-1'].tip, items: [{ path: 'other.txt', accepted: true }] });
  const config = { derives: DERIVED, refresh: `printf 'cut\\n' > ${DERIVED} && git add ${DERIVED}` };

  const other = { ...slot, landed: { status: 'Unknown' as const, reason: 'Testing' } };
  const behind = pass([first, run(w, 'r-2', '05', other)], rules, config);
  assert.deepEqual(summary(behind)[0], ['r-1', 'landed', 'Unknown', 'Behind'], behind.err);
  assert.equal(enqueues(behind.calls).length, 0);

  const free = pass([first, run(w, 'r-2', '05')], rules, config);
  assert.deepEqual(
    summary(free),
    [
      ['r-1', 'landed', 'Unknown', 'Refreshed'],
      ['r-2', 'turn', 'Unknown', 'Behind'],
    ],
    free.err,
  );
  assert.equal(enqueues(free.calls).length, 0);
});

test('an enqueue GitHub declines is False for a person', () => {
  const w = world('clean');
  const declined = { when: 'pull=PR_7', status: 1, err: 'the pull request is locked' };
  const r = pass([run(w, 'r-1', '00', TURNED)], [BASE_RULE, GREEN, { when: 'pr list', out: pulls(w, ['r-1']) }, queueRead(7), declined]);
  assert.deepEqual(summary(r), [['r-1', 'landed', 'False', 'EnqueueDeclined']], r.err);
  assert.equal(r.written[0].unblock, 'person');
});

test('a queue that squashes is refused with its setting named, and nothing is queued', () => {
  const w = world('clean');
  const rules = [BASE_RULE, GREEN, { when: 'pr list', out: pulls(w, ['r-1']) }, queueRead(7, { method: 'SQUASH' }), enqueued(7)];
  const r = pass([run(w, 'r-1', '00', TURNED)], rules);
  assert.deepEqual(summary(r), [['r-1', 'landed', 'False', 'QueueMergeMethod']], r.err);
  assert.deepEqual(fixesOf(r.written[0]).map(([name]) => name)[0], 'Set the merge queue to merge commits');
  assert.equal(enqueues(r.calls).length, 0);
});

test('a run’s pull request GitHub calls conflicting on a queued base is sent back to the implementer, not refused, twice at most', () => {
  const w = world('clean');
  const conflicting = { when: 'pr list', out: JSON.stringify([listed('r-1', w.runs['r-1'].tip, 'CONFLICTING', { number: 7 })]) };
  const rules = [BASE_RULE, GREEN, conflicting, queueRead(7), enqueued(7)];
  const r = pass([run(w, 'r-1', '00', TURNED)], rules);
  assert.deepEqual(summary(r), [['r-1', 'landed', 'Unknown', 'SentBack']], r.err);
  assert.deepEqual(r.asked.at(-1), ['refresh', 'r-1', '--base']);
  assert.equal(enqueues(r.calls).length, 0, 'nothing is queued');

  const bound = pass([run(w, 'r-1', '00', TURNED)], rules, { merges: 2 });
  assert.deepEqual(summary(bound), [['r-1', 'landed', 'False', 'Conflicting']], bound.err);
  assert.deepEqual(bound.written[0].unblock, 'person');
});
