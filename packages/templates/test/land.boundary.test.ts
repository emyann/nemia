/**
 * The landing's hooks on GitHub and in a checkout (`programs/github/turn.ts` and `landed.ts`, `programs/local-landing/land.ts`): one pass
 * over a fixture of the factory's unfinished runs (`hooks.ts`), against a stub `gh` answering from a fixture (`test/origin.ts`), in a
 * scratch checkout whose `origin` is a bare repository and whose runs each have a branch in a worktree of its own (`test/land.ts`). Each
 * case reads what the hooks answered, what it did to GitHub as the calls of `gh`, and what it did to the checkout as git says.
 *
 * The pure decisions are proved by `contracts/land-write.contract.ts`; here is only that the program reads them from the world and acts
 * on them: two runs landed one at a time, a head that lacks the base brought up and pushed at its turn, a base that moves after it
 * brought up again by `landed`, which waits for ci on the pushed head and lands it, a red ci refused, a pull request merged by hand read
 * as landed, a restart that lands nothing twice, a merge GitHub declines, the merge's message, a landing with no remote, one a stopped
 * program left staged, and a condition written by hand; and the state each write gives, with what it is about (its reason, subject and
 * link). The refresh the program makes before it gives a turn is
 * `refresh.boundary.test.ts`'s.
 *
 * Its subject is a spawned program, git and `gh`: a boundary file.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { commandsOf, gitIn } from './origin.ts';
import { scratch } from 'test-kit/scratch';
import {
  BASE_RULE,
  DERIVED,
  DOC,
  HELD_WORDS,
  type Files,
  type World,
  docWith,
  asked,
  commit,
  listed,
  pass,
  parents,
  resultOf,
  served,
  stands,
  world,
} from './land.ts';

/** The pull request's title and description, which are the merge commit's message on GitHub. */
const TITLE = { title: 'Add the thing', body: 'With its reasons, said by Grace.' };

/** `gh pr view`'s two answers: the title and body, and the checks, `ci` green. */
const VIEWS = [
  { when: 'title,body', out: JSON.stringify(TITLE) },
  { when: 'statusCheckRollup', out: JSON.stringify({ statusCheckRollup: [{ name: 'ci', status: 'COMPLETED', conclusion: 'SUCCESS' }] }) },
];

/** The refresh a fixture gives the factory: it derives the one file, and the paths it owns. */
const REFRESH = { refresh: `printf 'cut\\n' > ${DERIVED} && git add ${DERIVED}`, derives: DERIVED };

/** A served run of the world `w`, started at `at`, its land step on `land`. */
const run = (w: World, id: string, at: string, land: Parameters<typeof served>[1]['land'] = {}, github = true, files?: Files) =>
  served(id, { repo: w.repo, workspace: w.runs[id].run, startedAt: `2026-11-27T10:${at}:00Z`, github, land, files });

/** The tip of the run's branch in the checkout now. */
const tipOf = (w: World, id: string) => gitIn(w.repo, 'rev-parse', resultOf(id)).trim();

/** The merge commit GitHub would have made of `id`'s branch: made on the base here, the pull request then answered MERGED with it. */
function mergedBy(w: World, id: string) {
  gitIn(w.repo, 'merge', '-q', '--no-ff', '-m', 'Merge the pull request', w.runs[id].tip);
  return gitIn(w.repo, 'rev-parse', 'HEAD').trim();
}

/** A condition a pass wrote. */
type Written = ReturnType<typeof pass>['written'][number];

/** The one write of a pass, which every case here reads. */
function only(r: ReturnType<typeof pass>) {
  assert.equal(r.code, 0, r.err);
  assert.equal(r.written.length, 1, JSON.stringify(r.written));
  return r.written[0];
}

/** The pull request every fixture serves for `r-1`, as a write's subject and link name it. */
const PULL = ['#7', 'https://github.com/o/r/pull/7'];

/** What a write is: its condition, its status and its state. */
const stateOf = (it: Written) => [it.name, it.status, it.reason];

/** What a write is about: its subject and its link. */
const aboutOf = (it: Written) => [it.subject, it.link];

/** Whether a sentence opens with the merge into the base and names no commit, which the program's own log says. */
const saysMerged = (it: Written) => it.message.startsWith('Merged') && it.message.includes('into main') && !/[0-9a-f]{12}/.test(it.message);

/** The conditions of a land step served True for its try: `turn` and `ci`, the two before `landed`. */
const TURNED = { turn: { status: 'True' as const, message: 'the landing’s turn' }, ci: { status: 'True' as const, message: 'passed' } };

test('two runs are landed one at a time: the older takes the turn, the other waits behind it, and takes it once the first landed', () => {
  const w = world('derived', ['r-1', 'r-2']);
  const first = tipOf(w, 'r-1');
  const open = (id: string, number: number, head: string) => listed(id, head, 'MERGEABLE', { number });
  const pulls = (a: string, b: string) => [
    BASE_RULE,
    ...VIEWS,
    { when: 'pr list', out: JSON.stringify([open('r-1', 7, a), open('r-2', 8, b)]) },
  ];

  const one = pass([run(w, 'r-1', '00'), run(w, 'r-2', '05')], pulls(first, tipOf(w, 'r-2')), REFRESH);
  assert.equal(one.code, 0, one.err);
  assert.deepEqual(
    one.written.map((it) => [it.run, it.name, it.status, it.reason]),
    [
      ['r-1', 'turn', 'True', 'Refreshed'],
      ['r-2', 'turn', 'Unknown', 'Behind'],
    ],
  );
  assert.ok(one.written[1].message.includes('r-1'), `r-2 says whom it waits behind:\n${one.written[1].message}`);
  const refreshed = tipOf(w, 'r-1');
  assert.notEqual(refreshed, first, 'r-1 is refreshed onto the base');
  assert.deepEqual(parents(w.repo, refreshed), [first, w.moved]);
  assert.equal(tipOf(w, 'r-2'), w.runs['r-2'].tip, 'r-2 is not touched while it waits');

  const waiting = { turn: { status: 'Unknown' as const, message: one.written[1].message } };
  const two = pass([run(w, 'r-1', '00', TURNED), run(w, 'r-2', '05', waiting)], pulls(refreshed, tipOf(w, 'r-2')), REFRESH);
  assert.deepEqual(
    two.written.map((it) => [it.run, it.name, it.status, it.reason]),
    [
      ['r-1', 'landed', 'True', 'Merged'],
      ['r-2', 'turn', 'True', 'Refreshed'],
    ],
    two.err,
  );
  const merges = asked(two.calls, 'pr', 'merge');
  assert.equal(merges.length, 1, 'one merge');
  assert.deepEqual(merges[0].argv.slice(0, 5), ['pr', 'merge', '7', '--merge', '--match-head-commit']);
  assert.equal(merges[0].argv[5], refreshed, 'merged at the refreshed head ci judged');

  assert.notEqual(tipOf(w, 'r-2'), w.runs['r-2'].tip, 'r-2 is refreshed in the pass where r-1 landed, which frees the slot');
});

/** A refresh that derives the file as the branch has it, whatever the base's other files: a base moved elsewhere changes nothing of it. */
const STEADY = { refresh: `printf '{ "v": 1 }\\n' > ${DERIVED} && git add ${DERIVED}`, derives: DERIVED };

test('with landingParallel, runs that change no derived path take no slot and are merged at the heads ci judged, behind the base, side by side', () => {
  const w = world('clean', ['r-1', 'r-2']);
  const [a, b] = [tipOf(w, 'r-1'), tipOf(w, 'r-2')];
  const rules = [
    BASE_RULE,
    ...VIEWS,
    { when: 'pr list', out: JSON.stringify([listed('r-1', a, 'MERGEABLE', { number: 7 }), listed('r-2', b, 'MERGEABLE', { number: 8 })]) },
  ];
  const one = pass([run(w, 'r-1', '00'), run(w, 'r-2', '05')], rules, { parallel: true });
  assert.equal(one.code, 0, one.err);
  assert.deepEqual(
    one.written.map((it) => [it.run, it.name, it.status, it.reason]),
    [
      ['r-1', 'turn', 'True', 'Parallel'],
      ['r-2', 'turn', 'True', 'Parallel'],
    ],
  );
  assert.ok(
    one.written.every((it) => it.message.includes('landingParallel')),
    JSON.stringify(one.written),
  );
  assert.deepEqual([tipOf(w, 'r-1'), tipOf(w, 'r-2')], [a, b], 'neither head is brought up to the base');

  const parallel = { status: 'True' as const, message: one.written[0].message, reason: 'Parallel' };
  const turned = { ...TURNED, turn: parallel };
  const two = pass([run(w, 'r-1', '00', turned), run(w, 'r-2', '05', turned)], rules, { parallel: true });
  assert.deepEqual(
    two.written.map((it) => [it.run, it.name, it.status, it.reason]),
    [
      ['r-1', 'landed', 'True', 'Merged'],
      ['r-2', 'landed', 'True', 'Merged'],
    ],
    two.err,
  );
  assert.deepEqual(
    asked(two.calls, 'pr', 'merge').map((it) => [it.argv[2], it.argv[5]]),
    [
      ['7', a],
      ['8', b],
    ],
    'each merged at its own head, which lacks the base',
  );
});

test('a run whose pull request conflicts says so while it waits behind another, and is sent back only at its turn', () => {
  const w = world('other', ['r-1', 'r-2']);
  const pulls = [listed('r-1', tipOf(w, 'r-1')), listed('r-2', tipOf(w, 'r-2'), 'CONFLICTING', { number: 8 })];
  const judging = { turn: TURNED.turn, ci: { status: 'Unknown' as const } };
  const r = pass(
    [run(w, 'r-1', '00', judging), run(w, 'r-2', '05')],
    [BASE_RULE, ...VIEWS, { when: 'pr list', out: JSON.stringify(pulls) }],
    REFRESH,
  );
  assert.equal(r.code, 0, r.err);
  const waits = r.written.find((it) => it.run === 'r-2');
  assert.deepEqual([waits?.name, waits?.status, waits?.reason], ['turn', 'Unknown', 'Behind']);
  assert.ok(waits?.message.includes('r-1') && waits.message.includes('#8 conflicts'), waits?.message);
  assert.ok(!r.asked.some(([verb, id]) => verb === 'refresh' && id === 'r-2'), 'no merge is asked of it yet');
});

test('with landingParallel, a run that changes a derived path still takes the one slot and is brought up to the base first', () => {
  const w = world('clean', ['r-1', 'r-2']);
  const rules = [
    BASE_RULE,
    ...VIEWS,
    {
      when: 'pr list',
      out: JSON.stringify([
        listed('r-1', tipOf(w, 'r-1'), 'MERGEABLE', { number: 7 }),
        listed('r-2', tipOf(w, 'r-2'), 'MERGEABLE', { number: 8 }),
      ]),
    },
  ];
  const one = pass([run(w, 'r-1', '00'), run(w, 'r-2', '05')], rules, { ...STEADY, parallel: true });
  assert.equal(one.code, 0, one.err);
  assert.deepEqual(
    one.written.map((it) => [it.run, it.name, it.status, it.reason]),
    [
      ['r-1', 'turn', 'True', 'Refreshed'],
      ['r-2', 'turn', 'Unknown', 'Behind'],
    ],
  );
  assert.notEqual(tipOf(w, 'r-1'), w.runs['r-1'].tip, 'r-1 is brought up to the base at its turn');
});

test('a head that lacks a base moved outside the derived paths is brought up and pushed at its turn, and landed merges the pushed head', () => {
  const w = world('clean');
  const tip = w.runs['r-1'].tip;
  const rules = (head: string) => [BASE_RULE, ...VIEWS, { when: 'pr list', out: JSON.stringify([listed('r-1', head)]) }];
  const turned = only(pass([run(w, 'r-1', '00')], rules(tip), STEADY));
  assert.deepEqual(stateOf(turned), ['turn', 'True', 'Refreshed']);
  const pushed = gitIn(w.bare, 'rev-parse', resultOf('r-1')).trim();
  assert.notEqual(pushed, tip, 'the merge is pushed though the refresh derived nothing new');
  assert.ok(turned.message.includes(pushed.slice(0, 12)), turned.message);
  assert.deepEqual(parents(w.repo, pushed), [tip, w.moved]);
  assert.deepEqual(stands(w.runs['r-1'].run), { branch: resultOf('r-1'), head: pushed, clean: true, merging: false });

  const r = pass([run(w, 'r-1', '00', TURNED)], rules(pushed), STEADY);
  const landed = only(r);
  assert.deepEqual(stateOf(landed), ['landed', 'True', 'Merged'], landed.message);
  const merges = asked(r.calls, 'pr', 'merge');
  assert.equal(merges.length, 1);
  assert.equal(merges[0].argv[5], pushed, 'merged at the head ci judged, which holds the base');
  assert.ok(saysMerged(landed) && landed.message.includes('#7') && landed.message.endsWith(PULL[1]), landed.message);
  assert.ok(r.err.includes(pushed.slice(0, 12)), `the log names the head merged:\n${r.err}`);
});

/** `gh pr view`'s answers where the checks of the head say `rollup`: the title and body, then those checks. */
const viewsWith = (rollup: unknown[]) => [VIEWS[0], { when: 'statusCheckRollup', out: JSON.stringify({ statusCheckRollup: rollup }) }];

test('a base that moves after the turn is merged into the head by landed, which waits for ci on the pushed head and lands it once green, with no retry', () => {
  const w = world('clean');
  const tip = w.runs['r-1'].tip;
  const rules = (head: string, views = VIEWS) => [BASE_RULE, ...views, { when: 'pr list', out: JSON.stringify([listed('r-1', head)]) }];
  assert.deepEqual(stateOf(only(pass([run(w, 'r-1', '00')], rules(tip), STEADY))), ['turn', 'True', 'Refreshed']);
  const judged = gitIn(w.bare, 'rev-parse', resultOf('r-1')).trim();
  const moved = commit(w.repo, { 'd.ts': 'export const d = 4;\n' }, 'a landing that moves the base');
  gitIn(w.repo, 'push', '-q', 'origin', 'main');

  const brought = pass([run(w, 'r-1', '00', TURNED)], rules(judged), STEADY);
  const waits = only(brought);
  assert.deepEqual(stateOf(waits), ['landed', 'Unknown', 'Refreshed'], waits.message);
  const pushed = gitIn(w.bare, 'rev-parse', resultOf('r-1')).trim();
  assert.deepEqual(parents(w.repo, pushed), [judged, moved], 'the moved base is merged into the head ci judged, and pushed');
  assert.ok(waits.message.includes(pushed.slice(0, 12)), waits.message);
  assert.equal(asked(brought.calls, 'pr', 'merge').length, 0, 'nothing is merged at the head ci judged');

  const waited = { ...TURNED, landed: { status: 'Unknown' as const, message: waits.message } };
  const behind = pass([run(w, 'r-1', '00', waited)], rules(judged), STEADY);
  assert.deepEqual(
    stateOf(only(behind)),
    ['landed', 'Unknown', 'AwaitingPush'],
    'GitHub still showing the head before the push is waited on, not refused',
  );
  const absent = pass([run(w, 'r-1', '00', waited)], rules(pushed, viewsWith([])), STEADY);
  assert.deepEqual(stateOf(only(absent)), ['landed', 'Unknown', 'AwaitingCi'], 'a head no ci is reported at yet is waited on');
  const running = viewsWith([{ name: 'ci', status: 'IN_PROGRESS' }]);
  assert.deepEqual(
    stateOf(only(pass([run(w, 'r-1', '00', waited)], rules(pushed, running), STEADY))),
    ['landed', 'Unknown', 'AwaitingCi'],
    'a ci still running is waited on',
  );
  for (const r of [behind, absent]) assert.equal(asked(r.calls, 'pr', 'merge').length, 0);

  const green = pass([run(w, 'r-1', '00', waited)], rules(pushed), STEADY);
  const landed = only(green);
  assert.deepEqual(stateOf(landed), ['landed', 'True', 'Merged'], landed.message);
  const merges = asked(green.calls, 'pr', 'merge');
  assert.equal(merges.length, 1);
  assert.equal(merges[0].argv[5], pushed, 'merged at the head the landing pushed, which ci judged');
});

test('a red ci at a head that holds the base writes landed Unknown, CiRed, for ci to be judged again there, never False, and nothing is merged', () => {
  const w = world('held');
  const tip = w.runs['r-1'].tip;
  const red = viewsWith([{ name: 'ci', status: 'COMPLETED', conclusion: 'FAILURE' }]);
  const r = pass([run(w, 'r-1', '00', TURNED)], [BASE_RULE, ...red, { when: 'pr list', out: JSON.stringify([listed('r-1', tip)]) }]);
  const landed = only(r);
  assert.deepEqual(stateOf(landed), ['landed', 'Unknown', 'CiRed']);
  assert.deepEqual(aboutOf(landed), PULL);
  assert.equal(asked(r.calls, 'pr', 'merge').length, 0, 'nothing is merged');
  assert.equal(gitIn(w.bare, 'rev-parse', resultOf('r-1')).trim(), tip, 'nothing is pushed');
});

test('REFUSED: a ci only cancelled at the head writes False for a recheck, and nothing is merged', () => {
  const w = world('held');
  const tip = w.runs['r-1'].tip;
  const cancelled = viewsWith([{ name: 'ci', status: 'COMPLETED', conclusion: 'CANCELLED' }]);
  const r = pass([run(w, 'r-1', '00', TURNED)], [BASE_RULE, ...cancelled, { when: 'pr list', out: JSON.stringify([listed('r-1', tip)]) }]);
  const landed = only(r);
  assert.deepEqual([...stateOf(landed), landed.unblock], ['landed', 'False', 'CiCancelled', 'recheck']);
  assert.equal(asked(r.calls, 'pr', 'merge').length, 0, 'nothing is merged');
});

test('a run whose pull request a person merged by hand reads as landed, and nothing is merged', () => {
  const w = world('held');
  const oid = mergedBy(w, 'r-1');
  const merged = listed('r-1', w.runs['r-1'].tip, 'UNKNOWN', { state: 'MERGED', mergeCommit: { oid } });
  const r = pass([run(w, 'r-1', '00', TURNED)], [BASE_RULE, ...VIEWS, { when: 'pr list', out: JSON.stringify([merged]) }]);
  const landed = only(r);
  assert.deepEqual(stateOf(landed), ['landed', 'True', 'Merged']);
  assert.ok(saysMerged(landed) && landed.message.endsWith(PULL[1]), landed.message);
  assert.ok(r.err.includes(oid.slice(0, 12)), `the log names the merge commit:\n${r.err}`);
  assert.equal(asked(r.calls, 'pr', 'merge').length, 0);
});

test('a restart lands nothing twice: the pull request the first pass merged reads as merged in the next, and a landed condition is left alone', () => {
  const w = world('held');
  const oid = mergedBy(w, 'r-1');
  const open = listed('r-1', w.runs['r-1'].tip);
  const merged = listed('r-1', w.runs['r-1'].tip, 'UNKNOWN', { state: 'MERGED', mergeCommit: { oid } });
  const rules = [BASE_RULE, ...VIEWS, { when: 'pr list', outs: [JSON.stringify([open]), JSON.stringify([merged])] }];
  const first = pass([run(w, 'r-1', '00', TURNED)], rules);
  assert.deepEqual(stateOf(only(first)), ['landed', 'True', 'Merged']);
  assert.equal(asked(first.calls, 'pr', 'merge').length, 1);
  const again = pass([run(w, 'r-1', '00', TURNED)], rules, {}, first.gh);
  assert.deepEqual(stateOf(only(again)), ['landed', 'True', 'Merged'], 'the restart reads it as landed');
  assert.equal(asked(again.calls, 'pr', 'merge').length, 1, 'one merge across both passes');

  const decided = pass([run(w, 'r-1', '00', { ...TURNED, landed: { status: 'True', message: 'by hand' } })], rules);
  const rewritten = decided.written.filter(({ name }) => name === 'landed');
  assert.deepEqual(
    [rewritten, asked(decided.calls, 'pr', 'merge')],
    [[], []],
    'a condition written by hand is left alone: no write, no merge',
  );
});

test('a merge GitHub declines writes False, naming the pull request and the retry, and lands nothing', () => {
  const w = world('held');
  const rules = [
    BASE_RULE,
    ...VIEWS,
    { when: 'pr list', out: JSON.stringify([listed('r-1', w.runs['r-1'].tip)]) },
    { when: 'pr merge', status: 1, err: 'the base branch policy prohibits the merge' },
  ];
  const r = pass([run(w, 'r-1', '00', TURNED)], rules);
  const landed = only(r);
  assert.deepEqual([...stateOf(landed), landed.unblock], ['landed', 'False', 'MergeDeclined', 'person']);
  assert.deepEqual(aboutOf(landed), PULL);
  assert.ok(landed.message.includes('#7'), landed.message);
  assert.deepEqual(commandsOf(landed), ['nemia retry r-1 land --recheck']);
  assert.ok(landed.message.includes('prohibits the merge'), 'GitHub’s own words are said');
});

test('a pull request another hand merges between the check and the merge reads as landed', () => {
  const w = world('held');
  const open = listed('r-1', w.runs['r-1'].tip);
  const merged = listed('r-1', w.runs['r-1'].tip, 'UNKNOWN', { state: 'MERGED', mergeCommit: { oid: mergedBy(w, 'r-1') } });
  const lists = { when: 'pr list', outs: [open, merged].map((one) => JSON.stringify([one])) };
  const r = pass([run(w, 'r-1', '00', TURNED)], [BASE_RULE, ...VIEWS, lists, { when: 'pr merge', status: 1, err: 'already merged' }], {
    parallel: true,
  });
  assert.equal(asked(r.calls, 'pr', 'merge').length, 1);
  assert.deepEqual(stateOf(only(r)), ['landed', 'True', 'Merged']);
});

test('a base that moves once the head was read to hold it is seen under the lock, in the same process, and the head is not merged', () => {
  const w = world('held');
  const moved = gitIn(w.repo, 'commit-tree', 'origin/main^{tree}', '-p', 'origin/main', '-m', 'another landing').trim();
  gitIn(w.repo, 'push', '-q', 'origin', `${moved}:refs/heads/aside`);
  const served = path.join(scratch('wf-land-moves-'), 'upload-pack');
  const once = `[ -e "$0.done" ] || { touch "$0.done"; git -C '${w.bare}' update-ref refs/heads/main ${moved}; }`;
  fs.writeFileSync(served, `#!/bin/sh\ngit-upload-pack "$@"\n${once}\n`, { mode: 0o755 });
  gitIn(w.repo, 'config', 'remote.origin.uploadpack', served);
  const rules = [BASE_RULE, ...VIEWS, { when: 'pr list', out: JSON.stringify([listed('r-1', w.runs['r-1'].tip)]) }];
  const r = pass([run(w, 'r-1', '00', TURNED)], rules, STEADY);
  assert.equal(asked(r.calls, 'pr', 'merge').length, 0);
  assert.deepEqual(stateOf(only(r)), ['landed', 'Unknown', 'Refreshed']);
});

test("the merge's message is the pull request's title and description, read as GitHub holds them", () => {
  const w = world('held');
  const rules = [BASE_RULE, ...VIEWS, { when: 'pr list', out: JSON.stringify([listed('r-1', w.runs['r-1'].tip)]) }];
  const r = pass([run(w, 'r-1', '00', TURNED)], rules);
  assert.deepEqual(stateOf(only(r)), ['landed', 'True', 'Merged']);
  const [merge] = asked(r.calls, 'pr', 'merge');
  assert.deepEqual(merge.argv.slice(6), ['--subject', TITLE.title, '--body', TITLE.body]);
});

test('a pull request that is a draft is refused with False and merged by no one', () => {
  const w = world('held');
  const draft = listed('r-1', w.runs['r-1'].tip, 'MERGEABLE', { isDraft: true });
  const r = pass([run(w, 'r-1', '00', TURNED)], [BASE_RULE, ...VIEWS, { when: 'pr list', out: JSON.stringify([draft]) }]);
  assert.deepEqual([...stateOf(only(r)), only(r).unblock], ['landed', 'False', 'NotOwn', 'person']);
  assert.equal(asked(r.calls, 'pr', 'merge').length, 0);
});

test('a commit made after the pull request’s last push is pushed at the turn, waited on until GitHub shows it, and landed at that head once ci is green', () => {
  const w = world('held');
  const old = w.runs['r-1'].tip;
  const later = commit(w.runs['r-1'].run, { 'later.txt': 'moved\n' }, 'a fix made after the push');
  const rules = (head: string) => [BASE_RULE, ...VIEWS, { when: 'pr list', out: JSON.stringify([listed('r-1', head)]) }];
  assert.equal(gitIn(w.bare, 'rev-parse', resultOf('r-1')).trim(), old, 'origin holds the reviewed head only');

  const first = pass([run(w, 'r-1', '00')], rules(old));
  const pushedNow = only(first);
  assert.deepEqual(stateOf(pushedNow), ['turn', 'Unknown', 'AwaitingPush'], pushedNow.message);
  assert.equal(gitIn(w.bare, 'rev-parse', resultOf('r-1')).trim(), later, 'the tip is pushed, never forced');
  assert.equal(asked(first.calls, 'pr', 'merge').length, 0);

  const waiting = { turn: { status: 'Unknown' as const, message: pushedNow.message, reason: 'AwaitingPush' } };
  const second = pass([run(w, 'r-1', '00', waiting)], rules(old));
  assert.deepEqual(
    stateOf(only(second)),
    ['turn', 'Unknown', 'AwaitingPush'],
    'GitHub still showing the old head is waited on, not refused',
  );
  assert.equal(gitIn(w.bare, 'rev-parse', resultOf('r-1')).trim(), later, 'nothing is pushed again');

  const third = only(pass([run(w, 'r-1', '00', waiting)], rules(later)));
  assert.deepEqual(stateOf(third), ['turn', 'True', 'Slot'], third.message);

  const last = pass([run(w, 'r-1', '00', TURNED)], rules(later));
  assert.deepEqual(stateOf(only(last)), ['landed', 'True', 'Merged'], last.err);
  const merges = asked(last.calls, 'pr', 'merge');
  assert.equal(merges.length, 1);
  assert.equal(merges[0].argv[5], later, 'merged at the head ci was read at');
});

const AHEAD = (w: World) => {
  const old = w.runs['r-1'].tip;
  const later = commit(w.runs['r-1'].run, { 'later.txt': 'moved\n' }, 'a fix made after the push');
  const rules = (head: string) => [BASE_RULE, ...VIEWS, { when: 'pr list', out: JSON.stringify([listed('r-1', head)]) }];
  return { old, later, rules };
};

test('a tip past the pull request head is pushed under landingParallel and a derived path', () => {
  const w = world('held');
  const { old, later, rules } = AHEAD(w);
  const r = pass([run(w, 'r-1', '00')], rules(old), { parallel: true, derives: DERIVED });
  const turned = only(r);
  assert.deepEqual([turned.name, turned.status, turned.reason], ['turn', 'Unknown', 'AwaitingPush'], turned.message);
  assert.equal(gitIn(w.bare, 'rev-parse', resultOf('r-1')).trim(), later, 'the tip is pushed, never forced');
  assert.equal(asked(r.calls, 'pr', 'merge').length, 0);
});

test('an ancestry read git fails writes nothing and is read again on the next pass, which pushes', () => {
  const w = world('held');
  const { old, later, rules } = AHEAD(w);
  const flags = { parallel: true, derives: DERIVED };
  const failed = pass([run(w, 'r-1', '00')], rules(old), { ...flags, ancestryFails: 'merge-base' });
  assert.equal(failed.code, 0, failed.err);
  assert.deepEqual(failed.written, []);
  assert.ok(failed.err.includes('merge-base'), failed.err);
  assert.equal(gitIn(w.bare, 'rev-parse', resultOf('r-1')).trim(), old, 'nothing is pushed');
  const next = only(pass([run(w, 'r-1', '00')], rules(old), flags));
  assert.deepEqual([next.status, next.reason], ['Unknown', 'AwaitingPush']);
  assert.equal(gitIn(w.bare, 'rev-parse', resultOf('r-1')).trim(), later);
});

test('an absent-head read git fails, or a folder that is not the repository, writes nothing and says which read', () => {
  const w = world('held');
  const { old, rules } = AHEAD(w);
  const flags = { parallel: true, derives: DERIVED };
  const failed = pass([run(w, 'r-1', '00')], rules(old), { ...flags, ancestryFails: 'cat-file' });
  assert.equal(failed.code, 0, failed.err);
  assert.deepEqual(failed.written, []);
  assert.ok(failed.err.includes('cat-file'), failed.err);
  const elsewhere = served('r-1', {
    repo: scratch('wf-land-notrepo-'),
    workspace: scratch('wf-land-notrepo-'),
    startedAt: '2026-11-27T10:00:00Z',
    github: true,
    land: {},
  });
  const apart = pass([elsewhere], rules(old), flags);
  assert.equal(apart.code, 0, apart.err);
  assert.deepEqual(apart.written, []);
  assert.ok(apart.err.length > 0, 'the read that failed is said');
});

test('REFUSED: a tip that does not descend from the pull request head, or a head this checkout lacks, is NotOwn and nothing is pushed', () => {
  const w = world('held');
  const old = w.runs['r-1'].tip;
  const dir = w.runs['r-1'].run;
  gitIn(dir, 'reset', '-q', '--hard', 'HEAD~1');
  commit(dir, { 'other.txt': 'diverged\n' }, 'something else');
  const rules = (head: string) => [BASE_RULE, ...VIEWS, { when: 'pr list', out: JSON.stringify([listed('r-1', head)]) }];
  for (const head of [old, 'f'.repeat(40)]) {
    const r = pass([run(w, 'r-1', '00')], rules(head), { parallel: true, derives: DERIVED });
    const refused = only(r);
    assert.deepEqual([refused.status, refused.reason, refused.unblock], ['False', 'NotOwn', 'person'], refused.message);
    assert.equal(gitIn(w.bare, 'rev-parse', resultOf('r-1')).trim(), old, 'nothing is pushed');
  }
});

test('a branch origin already holds at the head GitHub shows is not pushed again: the turn is given as before', () => {
  const w = world('held');
  const tipNow = w.runs['r-1'].tip;
  const r = pass([run(w, 'r-1', '00')], [BASE_RULE, ...VIEWS, { when: 'pr list', out: JSON.stringify([listed('r-1', tipNow)]) }]);
  assert.deepEqual(stateOf(only(r)), ['turn', 'True', 'Slot']);
  assert.deepEqual(aboutOf(only(r)), PULL);
  assert.equal(gitIn(w.bare, 'rev-parse', resultOf('r-1')).trim(), tipNow);
});

test('with no remote, the result is merged in the checkout once the local check passes: one merge commit, the brief’s line and the commits’ subjects', () => {
  const w = world('held');
  const before = gitIn(w.repo, 'rev-parse', 'main').trim();
  const r = pass([run(w, 'r-1', '00', {}, false)], [], { github: false, localCheck: 'true' });
  const landed = only(r);
  assert.deepEqual(stateOf(landed), ['landed', 'True', 'Merged']);
  const head = gitIn(w.repo, 'rev-parse', 'main').trim();
  assert.notEqual(head, before);
  assert.deepEqual(parents(w.repo, head), [before, w.runs['r-1'].tip], 'a merge commit of the base and the result');
  assert.equal(gitIn(w.repo, 'log', '-1', '--format=%s', head).trim(), 'Add the thing', 'the subject is the brief’s first line');
  assert.equal(gitIn(w.repo, 'log', '-1', '--format=%b', head).trim(), '- work of r-1', 'the body is the result’s commit subjects');
  assert.ok(saysMerged(landed), landed.message);
  assert.ok(r.err.includes(head.slice(0, 12)), `the log names the merge commit:\n${r.err}`);
  assert.deepEqual(aboutOf(landed), [head.slice(0, 12), null], 'it is about the merge commit, which has no address');
  assert.equal(r.calls.length, 0, 'no gh');
  assert.deepEqual(stands(w.repo), { branch: 'main', head, clean: true, merging: false });
  const again = pass([run(w, 'r-1', '00', {}, false)], [], { github: false, localCheck: 'true' });
  assert.deepEqual(stateOf(only(again)), ['landed', 'True', 'Merged'], 'a second pass reads it as landed, and merges nothing');
  assert.ok(saysMerged(only(again)), only(again).message);
  assert.equal(gitIn(w.repo, 'rev-parse', 'main').trim(), head);
  commit(w.repo, { 'c.ts': 'export const c = 3;\n' }, 'another landing');
  const later = only(pass([run(w, 'r-1', '00', {}, false)], [], { github: false, localCheck: 'true' }));
  assert.deepEqual(aboutOf(later), [head.slice(0, 12), null], 'the commit that brought the run in, not the tip of the base');
});

test('with no remote, a result the base was fast-forwarded to is landed about no commit, whatever merge lands on top of it', () => {
  const w = world('held');
  const again = () => only(pass([run(w, 'r-1', '00', {}, false)], [], { github: false, localCheck: 'true' }));
  gitIn(w.repo, 'merge', '-q', '--ff-only', w.runs['r-1'].tip);
  const landed = again();
  assert.deepEqual(
    [stateOf(landed), aboutOf(landed)],
    [
      ['landed', 'True', 'Merged'],
      [null, null],
    ],
  );
  gitIn(w.repo, 'switch', '-q', '-c', 'other', w.base);
  commit(w.repo, { 'o.txt': 'o\n' }, 'other work');
  gitIn(w.repo, 'switch', '-q', 'main');
  gitIn(w.repo, 'merge', '-q', '--no-ff', '-m', 'Merge other work', 'other');
  assert.deepEqual(aboutOf(again()), [null, null], 'a later merge onto the result did not bring it in');
});

test('with no remote, a local check that fails writes False, takes the merge back and leaves the base where it was', () => {
  const w = world('held');
  const before = gitIn(w.repo, 'rev-parse', 'main').trim();
  const r = pass([run(w, 'r-1', '00', {}, false)], [], { github: false, localCheck: 'echo broke the build >&2; exit 1' });
  const landed = only(r);
  assert.deepEqual([...stateOf(landed), landed.unblock], ['landed', 'False', 'Failed', 'person']);
  assert.ok(landed.message.includes('broke the build'), landed.message);
  assert.deepEqual(commandsOf(landed), ["nemia refresh r-1 --base --message '<what to fix>'", 'nemia retry r-1 land --recheck']);
  assert.deepEqual(stands(w.repo), { branch: 'main', head: before, clean: true, merging: false });
});

test('REFUSED: the program never runs the local check itself: where `nemia exec` cannot, landed says so and the merge is taken back', () => {
  const w = world('held');
  const before = gitIn(w.repo, 'rev-parse', 'main').trim();
  const marker = path.join(scratch('wf-land-checked-'), 'ran');
  const flags = { github: false, localCheck: `touch '${marker}'`, localCheckMemory: '2560Mi' } as const;
  const unrun = only(pass([run(w, 'r-1', '00', {}, false)], [], { ...flags, execEnds: 'NotStarted' }));
  assert.deepEqual(stateOf(unrun), ['landed', 'Unknown', 'NotRun']);
  assert.ok(unrun.message.includes('2560Mi (landingCheckMemoryRequest)'), unrun.message);
  const slow = only(pass([run(w, 'r-1', '00', {}, false)], [], { ...flags, execEnds: 'DeadlineExceeded' }));
  assert.deepEqual([...stateOf(slow), slow.unblock], ['landed', 'False', 'Failed', 'person']);
  assert.equal(fs.existsSync(marker), false);
  assert.deepEqual(stands(w.repo), { branch: 'main', head: before, clean: true, merging: false });
});

test('with no remote, a local check that waits for the machine says so of landed, asks the memory it is set, and lands once it ran', () => {
  const w = world('held');
  const flags = { github: false, localCheck: 'true', localCheckMemory: '2560Mi', execHeld: 1 } as const;
  const r = pass([run(w, 'r-1', '00', {}, false)], [], flags);
  assert.deepEqual(r.written.map(stateOf), [
    ['landed', 'Unknown', 'AwaitingRoom'],
    ['landed', 'True', 'Merged'],
  ]);
  assert.ok(r.written[0]?.message.includes(HELD_WORDS), r.written[0]?.message);
  for (const { options } of r.execs) assert.equal(options.memoryRequest, '2560Mi');
});

test.each([75, 123])('with no remote, a local check that itself exits %i has failed: it is run once, and never read as waiting', (code) => {
  const w = world('held');
  const r = pass([run(w, 'r-1', '00', {}, false)], [], { github: false, localCheck: `echo no good >&2; exit ${code}` });
  assert.deepEqual(stateOf(only(r)), ['landed', 'False', 'Failed']);
  assert.equal(r.execs.length, 1);
});

test('with no remote, a conflict is taken back and sent back to the implementer, naming the path', () => {
  const w = world('other');
  const before = gitIn(w.repo, 'rev-parse', 'main').trim();
  const r = pass([run(w, 'r-1', '00', {}, false)], [], { github: false, localCheck: 'true' });
  const landed = only(r);
  assert.deepEqual([landed.status, landed.reason, landed.unblock], ['Unknown', 'SentBack', null]);
  assert.ok(landed.message.includes('other.txt'), landed.message);
  assert.deepEqual(r.asked.at(-1), ['refresh', 'r-1', '--base']);
  assert.deepEqual(stands(w.repo), { branch: 'main', head: before, clean: true, merging: false });
  const again = pass([run(w, 'r-1', '00', { landed: { status: 'Unknown', reason: 'SentBack', message: landed.message } }, false)], [], {
    github: false,
    localCheck: 'true',
  });
  assert.deepEqual([again.written, again.asked], [[], []], 'a condition sent back is left alone until its try is moved behind');
});

test('with no remote, a run sent back twice already is refused its third conflict: False for a person, naming the path and the merges asked', () => {
  const w = world('other');
  const before = gitIn(w.repo, 'rev-parse', 'main').trim();
  const r = pass([run(w, 'r-1', '00', {}, false)], [], { github: false, localCheck: 'true', merges: 2 });
  const landed = only(r);
  assert.deepEqual([landed.status, landed.reason, landed.unblock], ['False', 'Conflicting', 'person']);
  assert.ok(landed.message.includes('other.txt'), landed.message);
  assert.deepEqual(commandsOf(landed), ['nemia refresh r-1 --base', 'nemia retry r-1 land --recheck']);
  assert.deepEqual(
    r.asked.map((a) => a[0]),
    ['step'],
    'the merges asked are read, and none is asked',
  );
  assert.deepEqual(stands(w.repo), { branch: 'main', head: before, clean: true, merging: false });
});

test('with no remote, a merge a stopped program left staged is taken back, written of nothing, and landed on the next pass', () => {
  const w = world('held');
  const before = gitIn(w.repo, 'rev-parse', 'main').trim();
  gitIn(w.repo, 'merge', '-q', '--no-ff', '--no-commit', w.runs['r-1'].tip);
  assert.equal(stands(w.repo).merging, true);
  const one = pass([run(w, 'r-1', '00', {}, false)], [], { github: false, localCheck: 'true' });
  assert.deepEqual(one.written, [], one.err);
  assert.deepEqual(stands(w.repo), { branch: 'main', head: before, clean: true, merging: false }, 'taken back, never committed unjudged');
  const two = pass([run(w, 'r-1', '00', {}, false)], [], { github: false, localCheck: 'true' });
  assert.deepEqual(stateOf(only(two)), ['landed', 'True', 'Merged']);
});

test('with no remote, a merge git does not start and a commit it refuses are each False for a person, the base left as it was', () => {
  const refused = (w: World) => {
    const before = gitIn(w.repo, 'rev-parse', 'main').trim();
    const landed = only(pass([run(w, 'r-1', '00', {}, false)], [], { github: false, localCheck: 'true' }));
    assert.deepEqual(stands(w.repo), { branch: 'main', head: before, clean: true, merging: false });
    return [...stateOf(landed), landed.unblock];
  };
  const held = world('held');
  fs.writeFileSync(path.join(held.repo, 'r-1.ts'), 'a file of the person’s, tracked by nobody\n');
  assert.deepEqual(refused(held), ['landed', 'False', 'Unstarted', 'person']);

  const unsigned = world('held');
  gitIn(unsigned.repo, 'config', 'commit.gpgsign', 'true');
  gitIn(unsigned.repo, 'config', 'gpg.program', 'false');
  assert.deepEqual(refused(unsigned), ['landed', 'False', 'Uncommitted', 'person']);
});

test('with no remote, a checkout that is a person’s is waited on and left as it is: another merge in progress, or another branch', () => {
  const w = world('held');
  gitIn(w.repo, 'switch', '-q', '-c', 'other', 'main');
  commit(w.repo, { 'o.txt': 'o\n' }, 'other work');
  gitIn(w.repo, 'switch', '-q', 'main');
  gitIn(w.repo, 'merge', '-q', '--no-ff', '--no-commit', 'other');
  const r = pass([run(w, 'r-1', '00', {}, false)], [], { github: false, localCheck: 'true' });
  const waiting = only(r);
  assert.deepEqual(stateOf(waiting), ['landed', 'Unknown', 'Busy']);
  assert.equal(stands(w.repo).merging, true, "the person's merge is left as it is");
  gitIn(w.repo, 'merge', '--abort');
  gitIn(w.repo, 'switch', '-q', 'other');
  const moved = pass([run(w, 'r-1', '00', {}, false)], [], { github: false, localCheck: 'true' });
  assert.deepEqual(stateOf(only(moved)), ['landed', 'Unknown', 'Busy']);
  assert.equal(stands(w.repo).branch, 'other');
});

test('a run whose land step has not reached the condition is left alone', () => {
  const w = world('held');
  const notDue = run(w, 'r-1', '00', { turn: { status: 'Unknown' } });
  notDue.status.steps[1].status = 'queued';
  const r = pass([notDue], [BASE_RULE, { when: 'pr list', out: '[]' }]);
  assert.deepEqual([r.written, r.calls], [[], []]);
});

/** A pull request of `id` open at its branch's tip, as GitHub lists it, mergeable. */
const openRules = (w: World, ...ids: string[]) => [
  BASE_RULE,
  ...VIEWS,
  { when: 'pr list', out: JSON.stringify(ids.map((id, i) => listed(id, tipOf(w, id), 'MERGEABLE', { number: 7 + i }))) },
];

test('a conflict outside the derived paths at the turn is sent back to the implementer: the merge asked, the turn Unknown, nothing more until its try is moved behind', () => {
  const w = world('other');
  const rules = openRules(w, 'r-1');
  const r = pass([run(w, 'r-1', '00')], rules, REFRESH);
  const turn = only(r);
  assert.deepEqual([turn.name, turn.status, turn.reason, turn.unblock], ['turn', 'Unknown', 'SentBack', null]);
  assert.deepEqual(aboutOf(turn), PULL);
  assert.ok(turn.message.includes('other.txt'), turn.message);
  assert.deepEqual(r.asked.at(-1), ['refresh', 'r-1', '--base']);
  assert.equal(tipOf(w, 'r-1'), w.runs['r-1'].tip, 'nothing is pushed');

  const sent = { turn: { status: 'Unknown' as const, reason: 'SentBack', message: turn.message } };
  const again = pass([run(w, 'r-1', '00', sent)], rules, REFRESH);
  assert.deepEqual([again.written, again.asked], [[], []], 'a turn sent back is not read again, nor the merge asked twice');
});

test('a run sent back twice already waits on a person at its third conflict: False, saying how often it was sent back', () => {
  const w = world('other');
  const r = pass([run(w, 'r-1', '00')], openRules(w, 'r-1'), { ...REFRESH, merges: 2 });
  const turn = only(r);
  assert.deepEqual([turn.status, turn.reason, turn.unblock], ['False', 'RefreshRefused', 'person']);
  assert.ok(turn.message.includes('other.txt') && turn.message.includes('2 times'), turn.message);
  assert.deepEqual(commandsOf(turn), ['nemia refresh r-1 --base', 'nemia retry r-1 land --recheck']);
  assert.deepEqual(
    r.asked.map((a) => a[0]),
    ['step'],
  );
});

test('a merge already asked (the verb says Raced) is still a sent back turn: Unknown, not a person’s', () => {
  const w = world('other');
  const r = pass([run(w, 'r-1', '00')], openRules(w, 'r-1'), { ...REFRESH, refused: { reason: 'Raced', message: 'conflict' } });
  const turn = only(r);
  assert.deepEqual([turn.status, turn.reason], ['Unknown', 'SentBack']);
});

test('a base that moved past the head after the turn, in a file the work changed too, is sent back at landed, and the slot is free for the next run', () => {
  const w = world('other', ['r-1', 'r-2']);
  const rules = openRules(w, 'r-1', 'r-2');
  const r = pass([run(w, 'r-1', '00', TURNED), run(w, 'r-2', '05')], rules, REFRESH);
  assert.equal(r.code, 0, r.err);
  assert.deepEqual(
    r.written.map((it) => [it.run, it.name, it.status, it.reason]),
    [
      ['r-1', 'landed', 'Unknown', 'SentBack'],
      ['r-2', 'turn', 'Unknown', 'SentBack'],
    ],
    'r-2 is not made to wait behind r-1: its own turn is read, its conflict sent back too',
  );
  assert.deepEqual(
    r.asked.filter((a) => a[0] === 'refresh').map((a) => a[1]),
    ['r-1', 'r-2'],
  );
});

test('a landed served Unknown, sent back, holds no slot', () => {
  const w = world('held', ['r-1', 'r-2']);
  const rules = openRules(w, 'r-1', 'r-2');
  const sent = { ...TURNED, landed: { status: 'Unknown' as const, reason: 'SentBack', message: 'sent back' } };
  const r = pass([run(w, 'r-1', '00', sent), run(w, 'r-2', '05')], rules, REFRESH);
  assert.deepEqual(
    r.written.map((it) => [it.run, it.name, it.status, it.reason]),
    [['r-2', 'turn', 'True', 'Slot']],
    r.err,
  );
});

test('a pull request that is not one open merge to come is written with a state of its own at both conditions, about it where there is one', () => {
  const w = world('held');
  const tip = w.runs['r-1'].tip;
  const merged = (mergeCommit: { oid: string } | null) => listed('r-1', tip, 'UNKNOWN', { state: 'MERGED', mergeCommit });
  const rows = [
    { pulls: [], turn: ['Unknown', 'NoPullRequest'], landed: ['False', 'NoPullRequest'], about: [null, null] },
    {
      pulls: [listed('r-1', tip), listed('r-1', tip, 'MERGEABLE', { number: 8 })],
      turn: ['False', 'SeveralPullRequests'],
      landed: ['False', 'SeveralPullRequests'],
      about: [null, null],
    },
    {
      pulls: [merged({ oid: tip }), merged({ oid: tip })],
      turn: ['False', 'SeveralPullRequests'],
      landed: ['False', 'SeveralPullRequests'],
      about: [null, null],
      fix: 'nemia cancel r-1',
    },
    { pulls: [merged({ oid: tip })], turn: ['False', 'Squashed'], landed: ['False', 'Squashed'], about: PULL, fix: 'nemia cancel r-1' },
    { pulls: [merged(null)], turn: ['False', 'Missing'], landed: ['False', 'Missing'], about: PULL },
  ];
  for (const { pulls, turn, landed, about, fix = 'nemia retry r-1 land --recheck' } of rows) {
    const rules = [BASE_RULE, ...VIEWS, { when: 'pr list', out: JSON.stringify(pulls) }];
    const first = only(pass([run(w, 'r-1', '00')], rules));
    assert.deepEqual([stateOf(first), aboutOf(first)], [['turn', ...turn], about], first.message);
    const second = only(pass([run(w, 'r-1', '00', TURNED)], rules));
    assert.deepEqual([stateOf(second), aboutOf(second)], [['landed', ...landed], about], second.message);
    assert.deepEqual(commandsOf(second), [fix]);
  }
});

test('a mergeable GitHub has not computed is waited on, and a result branch the head leaves out is refused', () => {
  const w = world('held');
  const tip = w.runs['r-1'].tip;
  const unknown = [BASE_RULE, ...VIEWS, { when: 'pr list', out: JSON.stringify([listed('r-1', tip, 'UNKNOWN')]) }];
  assert.deepEqual(stateOf(only(pass([run(w, 'r-1', '00', TURNED)], unknown))), ['landed', 'Unknown', 'AwaitingMergeable']);

  gitIn(w.repo, 'switch', '-q', '-c', 'wf/r-1/other', w.base);
  commit(w.repo, { 'part.ts': 'export const part = 1;\n' }, 'a part the head lacks');
  gitIn(w.repo, 'switch', '-q', 'main');
  const r = pass([run(w, 'r-1', '00', TURNED)], openRules(w, 'r-1'));
  assert.deepEqual([...stateOf(only(r)), only(r).unblock], ['landed', 'False', 'LeftOut', 'person']);
  assert.equal(asked(r.calls, 'pr', 'merge').length, 0);
});

test('a push of the turn that origin rejects is False for a person, and origin holds what it held', () => {
  const w = world('held');
  const { old, rules } = AHEAD(w);
  fs.mkdirSync(path.join(w.bare, 'hooks'), { recursive: true });
  fs.writeFileSync(path.join(w.bare, 'hooks', 'pre-receive'), '#!/bin/sh\nexit 1\n', { mode: 0o755 });
  const turn = only(pass([run(w, 'r-1', '00')], rules(old)));
  assert.deepEqual([...stateOf(turn), turn.unblock], ['turn', 'False', 'PushRejected', 'person'], turn.message);
  assert.equal(gitIn(w.bare, 'rev-parse', resultOf('r-1')).trim(), old);
});

test('a condition served with the same words but no subject is written once more with it, and then left as it is', () => {
  const w = world('held');
  const views = viewsWith([{ name: 'ci', status: 'IN_PROGRESS' }]);
  const rules = [BASE_RULE, ...views, { when: 'pr list', out: JSON.stringify([listed('r-1', tipOf(w, 'r-1'))]) }];
  const waits = only(pass([run(w, 'r-1', '00', TURNED)], rules));
  const bare = { status: 'Unknown' as const, message: waits.message, reason: waits.reason ?? '' };
  const again = only(pass([run(w, 'r-1', '00', { ...TURNED, landed: bare })], rules));
  assert.deepEqual([stateOf(again), aboutOf(again)], [['landed', 'Unknown', 'AwaitingCi'], PULL]);
  const whole = { ...bare, subject: PULL[0], link: PULL[1] };
  assert.deepEqual(pass([run(w, 'r-1', '00', { ...TURNED, landed: whole })], rules).written, []);
});

/** What a gate serves of its files: read at `head`, asking about `items`, each with whether it is accepted, `kept` accepted before. */
const asks = (head: string | null, items: Record<string, boolean> = {}, kept: string[] = []) =>
  ({
    head,
    items: Object.entries(items).map(([at, accepted]) => ({ path: at, accepted })),
    kept: kept.map((at) => ({ path: at })),
  }) satisfies Files;

/** The world `w` with `r-1`'s doc changed at its first line and the base's at its last, both pushed: the run's new tip. */
function blendable(w: World) {
  const tip = commit(w.runs['r-1'].run, { [DOC]: docWith({ 1: 'the branch' }) }, 'change the doc');
  gitIn(w.runs['r-1'].run, 'push', '-q', 'origin', resultOf('r-1'));
  const moved = commit(w.repo, { [DOC]: docWith({ 9: 'the base' }) }, 'change the doc on main');
  gitIn(w.repo, 'push', '-q', 'origin', 'main');
  return { tip, moved };
}

/** What the stub `gh` answers for `r-1`'s pull request, green, at `head`. */
const green = (head: string) => [BASE_RULE, ...VIEWS, { when: 'pr list', out: JSON.stringify([listed('r-1', head)]) }];

test('a green head with a file still to be accepted is not merged and holds no slot, so the next run takes its turn; once accepted it is merged, with a file only shown', () => {
  const w = world('held', ['r-1', 'r-2']);
  const tip = tipOf(w, 'r-1');
  const rules = [
    BASE_RULE,
    ...VIEWS,
    { when: 'pr list', out: JSON.stringify([listed('r-1', tip), listed('r-2', tipOf(w, 'r-2'), 'MERGEABLE', { number: 8 })]) },
  ];
  const owed = pass([run(w, 'r-1', '00', TURNED, true, asks(tip, { 'other.txt': false })), run(w, 'r-2', '05')], rules);
  assert.deepEqual(
    owed.written.map((it) => [it.run, ...stateOf(it)]),
    [
      ['r-1', 'landed', 'Unknown', 'AwaitingFiles'],
      ['r-2', 'turn', 'True', 'Slot'],
    ],
    owed.err,
  );
  assert.ok(owed.written[0].message.includes('other.txt'), owed.written[0].message);
  assert.equal(asked(owed.calls, 'pr', 'merge').length, 0);

  const waiting = {
    ...TURNED,
    landed: { status: 'Unknown' as const, reason: 'AwaitingFiles', message: owed.written[0].message, subject: PULL[0], link: PULL[1] },
  };
  const still = pass([run(w, 'r-1', '00', waiting, true, asks(tip, { 'other.txt': false })), run(w, 'r-2', '05')], rules);
  assert.deepEqual(
    still.written.map((it) => [it.run, ...stateOf(it)]),
    [['r-2', 'turn', 'True', 'Slot']],
    'served as waiting on files, it holds no slot either',
  );

  const shown = { ...asks(tip, { 'other.txt': true }), unasked: [{ path: 'new.txt' }] };
  const yes = pass([run(w, 'r-1', '00', waiting, true, shown)], rules);
  assert.deepEqual(stateOf(only(yes)), ['landed', 'True', 'Merged']);
  assert.equal(asked(yes.calls, 'pr', 'merge').length, 1);
});

test('a head past the one the gate read, or a gate that read none, is not merged, whatever was accepted there', () => {
  const w = world('held');
  for (const head of [w.base, null]) {
    const r = pass([run(w, 'r-1', '00', TURNED, true, asks(head, { 'other.txt': true }))], green(tipOf(w, 'r-1')));
    assert.deepEqual(stateOf(only(r)), ['landed', 'Unknown', 'AwaitingFiles']);
    assert.equal(asked(r.calls, 'pr', 'merge').length, 0);
  }
});

test('an accepted file the landing derives again is asked again: the head the refresh pushed is merged only once the gate read it and it is accepted there', () => {
  const w = world('derived');
  const accepted = tipOf(w, 'r-1');
  const turn = pass([run(w, 'r-1', '00', {}, true, asks(accepted, { [DERIVED]: true }))], green(accepted), REFRESH);
  assert.deepEqual(stateOf(only(turn)), ['turn', 'True', 'Refreshed']);
  const pushed = tipOf(w, 'r-1');
  const landed = (files: Files) => pass([run(w, 'r-1', '00', TURNED, true, files)], green(pushed), REFRESH);
  for (const files of [asks(accepted, { [DERIVED]: true }), asks(pushed, { [DERIVED]: false })]) {
    const r = landed(files);
    assert.deepEqual(stateOf(only(r)), ['landed', 'Unknown', 'AwaitingFiles']);
    assert.equal(asked(r.calls, 'pr', 'merge').length, 0);
  }
  assert.deepEqual(stateOf(only(landed(asks(pushed, { [DERIVED]: true })))), ['landed', 'True', 'Merged']);
});

test('with landingParallel, an accepted text the base changed too, in other lines, takes the slot and is brought up to the base first', () => {
  const w = world('held');
  const { tip, moved } = blendable(w);
  const none = pass([run(w, 'r-1', '00', {}, true, asks(tip))], green(tip), { parallel: true });
  assert.deepEqual(stateOf(only(none)), ['turn', 'True', 'Parallel'], 'a file no gate asked about is merged as GitHub tests it');
  const r = pass([run(w, 'r-1', '00', {}, true, asks(tip, {}, [DOC]))], green(tip), { parallel: true });
  assert.deepEqual(stateOf(only(r)), ['turn', 'True', 'Refreshed']);
  assert.deepEqual(parents(w.repo, tipOf(w, 'r-1')), [tip, moved]);
});

test('with no remote, a result with a file still to be accepted, or a branch the gate did not read, is not merged; once accepted it is', () => {
  const w = world('held');
  const tip = tipOf(w, 'r-1');
  const land = (files: Files) => pass([run(w, 'r-1', '00', {}, false, files)], [], { github: false });
  const before = stands(w.repo);
  assert.deepEqual(stateOf(only(land(asks(tip, { 'other.txt': false })))), ['landed', 'Unknown', 'AwaitingFiles']);
  gitIn(w.repo, 'branch', 'wf/r-1/part', gitIn(w.repo, 'commit-tree', `${tip}^{tree}`, '-p', w.base, '-m', 'a part').trim());
  const unread = only(land(asks(tip, { 'other.txt': true })));
  assert.deepEqual(stateOf(unread), ['landed', 'Unknown', 'AwaitingFiles']);
  assert.ok(unread.message.includes('wf/r-1/part'), unread.message);
  assert.deepEqual(stands(w.repo), before, 'the base is as it was');
  gitIn(w.repo, 'branch', '-D', 'wf/r-1/part');
  assert.deepEqual(stateOf(only(land(asks(tip, { 'other.txt': true })))), ['landed', 'True', 'Merged']);
});

test('with no remote, an accepted text the base changed too is sent back to merge the base, named, with the base as it was', () => {
  const w = world('held');
  const { tip } = blendable(w);
  const before = stands(w.repo);
  const r = pass([run(w, 'r-1', '00', {}, false, asks(tip, { [DOC]: true }))], [], { github: false });
  assert.deepEqual(stateOf(only(r)), ['landed', 'Unknown', 'SentBack']);
  const refresh = r.asked.find(([verb]) => verb === 'refresh') ?? assert.fail('the work is sent back');
  assert.deepEqual(refresh.slice(0, 4), ['refresh', 'r-1', '--base', '--message'], 'a merge with nothing to resolve is asked with words');
  assert.ok(refresh[4]?.includes(DOC), refresh[4]);
  assert.deepEqual(stands(w.repo), before);
});
