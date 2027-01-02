/**
 * The answers people gave on a run, as the one-shots a pass offers (`answerActs`): a yes at a gate, a loop accepted, a retry with words
 * and a no at a gate of files, each with who gave it and whose decision they say it was; a retry with no words, a round, a merge that
 * sends no files back and a pause's own ask are no answer; and a second pass over the same run writes no line.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import type { Actor, Decided } from 'objects';
import type { RetryAsk } from '../retry/index.ts';
import type { RoundAsk } from '../status/status.ts';
import { run as aRun } from '../../test/assessed.ts';
import { answerActs } from './answer-acts.ts';
import { feedChanges, foldFeed, freshFold, isRunLine } from './feed.ts';

const AT = '2026-12-01T10:00:00.000Z';
const ANN = { kind: 'user', user: 'ann' } as const satisfies Actor;
const OWN = { how: 'own' } as const satisfies Decided;
const RELAYED = { how: 'relayed', of: 'bo' } as const satisfies Decided;

const retry = (more: Partial<RetryAsk>) => ({ step: 'plan', try: 2, mode: 'continue', at: AT, actor: ANN, ...more }) satisfies RetryAsk;
const merge = (more: Partial<NonNullable<RoundAsk['merge']>>) =>
  ({
    step: 'review',
    round: 1,
    at: AT,
    actor: ANN,
    decided: OWN,
    merge: { target: 'implement', try: 2, onto: 'main', sha: 'abc', ...more },
  }) satisfies RoundAsk;
const offered = (run: Parameters<typeof answerActs>[0], answers: RetryAsk[] = [], roundAsks: RoundAsk[] = []) =>
  answerActs(run, { answers, roundAsks });

const ANSWERED = {
  ...aRun({}),
  approvals: [{ step: 'plan', try: 1, at: AT, actor: ANN, decided: OWN }],
  acceptances: [{ step: 'review', try: 3, at: AT, message: 'Enough.', actor: ANN, decided: RELAYED }],
};
const NO_FILES = merge({ files: { gate: 'pictures', accepted: [] } });

test('each answer is offered once, of the try it answered, with who gave it and whose decision they say it was', () => {
  const acts = offered(ANSWERED, [retry({ message: 'Smaller.', decided: RELAYED })], [NO_FILES]);
  assert.deepEqual(
    acts.map(({ note, ...act }) => ({ ...act, when: note.includes(AT) })),
    [
      { step: 'plan', word: 'approved', try: 1, actor: ANN, decided: OWN, when: true },
      { step: 'review', word: 'approved', try: 3, actor: ANN, decided: RELAYED, when: true },
      { step: 'plan', word: 'answered', try: 1, actor: ANN, decided: RELAYED, when: true },
      { step: 'pictures', word: 'answered', try: 1, actor: ANN, decided: OWN, when: true },
    ],
  );
});

test('an answer that did not say whose decision it was is offered with none', () => {
  const [act] = offered(aRun({}), [retry({ message: 'Smaller.' })]);
  assert.ok(act && !('decided' in act), 'nothing fills it in');
});

test("a retry with no words, a recheck, a round, a merge that sends no files back and a pause's own ask are no answer", () => {
  const none = [retry({}), retry({ mode: 'recheck' }), retry({ message: 'Go on.', interrupted: 't-1' })];
  assert.deepEqual(offered(aRun({}), none, [{ step: 'review', round: 2, at: AT }, merge({})]), []);
});

test('a second pass over the same answers writes no line', () => {
  const fold = freshFold();
  const acts = offered(ANSWERED, [retry({ message: 'Smaller.', decided: RELAYED })], [NO_FILES]);
  const pass = () => {
    const lines = feedChanges(fold, new Map([['r-1', { run: { word: 'running' }, steps: [], acts }]]), AT, new Set());
    foldFeed(fold, lines);
    return lines.filter(isRunLine).flatMap((l) => (l.step === undefined ? [] : [[l.step, l.reason, l.decided?.how]]));
  };
  assert.deepEqual(pass(), [
    ['plan', 'Approved', 'own'],
    ['review', 'Approved', 'relayed'],
    ['plan', 'Answered', 'relayed'],
    ['pictures', 'Answered', 'own'],
  ]);
  assert.deepEqual(pass(), []);
});
