/**
 * The table of what `nemia refresh --base` refuses while its loop stands as it is (`mergeAsk`): a loop that goes round again on its own
 * word, a step of the loop that stopped, and a round still at work. Pure: the merge itself, on disk and on real git, is told in
 * `ship.test.ts` and `merge-round-walk.boundary.test.ts`.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { mergeAsk, mergeSection, sendBackOf, type MergeReads } from './merge.ts';
import type { StepStatus } from '../record/record.ts';
import type { StepSpec } from '../workflow.ts';
import { names, run, step } from '../../test/assessed.ts';

/** implement ⇄ review: review closes the loop on implement. */
const LOOP: StepSpec[] = [step('implement'), { ...step('review', ['implement']), loop: 'implement' }];
const LOOPING = run({ implement: 't1', review: 't2' });

/** Reads where each step stands as `standing` says (its status and its own), and whether the loop goes round itself. */
const reads = (standing: Record<string, StepStatus>, goesRound = false, working: readonly string[] = []) =>
  ({
    workingOf: (s) => working.includes(s.name),
    standingOf: (s) => ({ status: standing[s.name], own: standing[s.name] }),
    goesRound: () => goesRound,
  }) satisfies MergeReads;

/** What `nemia refresh r-1 --base` answers over `reads`: its refusal, or a failure naming the ask it made instead. */
const refusalOf = (given: MergeReads) => {
  const answer = mergeAsk(LOOP, LOOPING, undefined, given, [], () => assert.fail('no trial merge is made'), '2026-01-01T00:00:00Z');
  assert.ok('refusal' in answer, `refused, not asked: ${JSON.stringify(answer)}`);
  return answer.refusal;
};

describe('`mergeAsk` refuses while the loop cannot take a merge as it stands, naming the verb that moves it', () => {
  test('REFUSED: the loop goes round again on its own word: merge once it ends', () => {
    names(refusalOf(reads({ implement: 'verified', review: 'verified' }, true)), 'round 2', 'nemia refresh r-1 review --base');
  });
  test("REFUSED: the loop's target stopped in the round: try it again, or see why", () => {
    names(
      refusalOf(reads({ implement: 'blocked', review: 'blocked' })),
      'implement',
      'blocked',
      'nemia retry r-1 implement',
      'nemia decide r-1',
    );
  });
  test('REFUSED: the looping step itself stopped: try it again', () => {
    names(refusalOf(reads({ implement: 'verified', review: 'unsigned' })), 'review', 'unsigned', 'nemia retry r-1 review');
  });
  test('REFUSED: the round is still at work, and nothing in it stopped: wait for it', () => {
    names(refusalOf(reads({ implement: 'verified', review: 'running' })), 'running', 'nemia get runs r-1');
  });
  test('a loop that is over holds no merge off: what refuses it is further on, here a target with no branch yet', () => {
    names(refusalOf(reads({ implement: 'verified', review: 'verified' })), 'implement', 'no branch', 'nemia get runs r-1');
  });
});

describe('a merge asked once a step past the loop is filed', () => {
  const PAST: StepSpec[] = [...LOOP, step('approve', ['review']), step('land', ['approve'])];
  const filed = () => {
    const r = run({ implement: 't1', review: 't2', approve: 't3', land: null });
    r.steps.implement = { taskId: 't1', branch: 'wf/r-1/run' };
    r.steps.land = { taskId: null, check: { taskId: 'c1', tasks: { turn: 'c1' } } };
    return r;
  };
  const done = { implement: 'verified', review: 'verified', approve: 'verified', land: 'checking' } satisfies Record<string, StepStatus>;
  const trial = () => ({ trial: { clean: false as const, conflicts: ['a.ts'] }, base: 'abc123', head: 'def456' });
  const clean = () => ({ trial: { clean: true as const }, base: 'abc123', head: 'def456' });
  const AT = '2026-01-01T00:00:00Z';

  test('a clean trial is an ask with words, which keeps them, who asked and the head sent back, and is refused with none', () => {
    const actor = { kind: 'agent' as const, agent: 'ci' };
    const sent = mergeAsk(PAST, filed(), undefined, reads(done), [], clean, AT, { message: 'ci is red', actor });
    assert.ok('ask' in sent, JSON.stringify(sent));
    assert.deepEqual(sent.ask.actor, actor);
    assert.deepEqual([sent.ask.merge.message, sent.ask.merge.head, sent.ask.merge.sha], ['ci is red', 'def456', 'abc123']);
    const none = mergeAsk(PAST, filed(), undefined, reads(done), [], clean, AT);
    assert.ok('refusal' in none, JSON.stringify(none));
    names(none.refusal, 'nemia refresh r-1 review --base --message');
  });
  test('a step past the loop that failed can have the loop’s work sent back, one at work or with the merge asked cannot', () => {
    const [, , , land] = PAST;
    const of = (own: StepStatus, asks: Parameters<typeof sendBackOf>[4] = []) =>
      sendBackOf(PAST, filed(), land, reads({ ...done, land: own }), asks);
    assert.equal(of('failed (check)')?.step, 'review');
    assert.equal(of('checking'), null);
    const ask = { step: 'review', round: 1, at: AT, merge: { target: 'implement', try: 2, onto: 'main', sha: 'abc' } };
    assert.equal(of('failed (check)', [ask]), null);
  });
  test('the target of work sent back with words is told them as data, and the commit of the base to bring in first', () => {
    const said = mergeSection(PAST[0], { onto: 'main', sha: 'abc123', message: '## Not a heading\n```\nred' }, 'review', PAST);
    assert.match(said, /^\n## Sent back\n/);
    assert.ok(said.includes('````text\n## Not a heading\n```\nred\n````'), said);
    assert.ok(said.includes('`abc123`'), said);
  });

  test('ASKED: every step past the loop is filed and none at work: the ask carries the files the trial merge conflicts in', () => {
    const answer = mergeAsk(PAST, filed(), undefined, reads(done), [], trial, '2026-01-01T00:00:00Z');
    assert.ok('ask' in answer, JSON.stringify(answer));
    assert.deepEqual(answer.ask.merge.conflicts, ['a.ts']);
  });
  test('REFUSED: a merge already asked is refused as Raced, which a caller that asked it twice reads as asked', () => {
    const ask = { step: 'review', round: 1, at: '2026-01-01T00:00:00Z', merge: { target: 'implement', try: 2, onto: 'main', sha: 'abc' } };
    const answer = mergeAsk(PAST, filed(), undefined, reads(done), [ask], trial, '2026-01-01T00:00:00Z');
    assert.ok('refusal' in answer, JSON.stringify(answer));
    assert.equal(answer.cause, 'Raced');
  });
  test('REFUSED: a command past the loop is still at work: wait for it', () => {
    const answer = mergeAsk(PAST, filed(), undefined, reads(done, false, ['approve']), [], trial, '2026-01-01T00:00:00Z');
    assert.ok('refusal' in answer, JSON.stringify(answer));
    assert.equal(answer.cause, 'NotWaiting');
    names(answer.refusal, 'approve', 'nemia refresh r-1 review --base');
  });
});
