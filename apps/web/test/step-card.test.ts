/**
 * A step's card (src/lib/stepCard.ts): each of its five states read from a run's row and its own answer, the hue of its frame, its
 * tag, its tries and rounds, its time, its five facts, its spend and its note.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import type { RunDetail } from '../src/lib/runView.ts';
import { kindOf, stepCardOf, type StepCardFacts, type StepKind } from '../src/lib/stepCard.ts';
import type { StepPhase } from 'objects';
import type { StepState } from '../src/lib/status.ts';
import { PERSON } from '../src/lib/words.ts';
import { coded, detail, givenAgent, step, summary, triedAs, type Word } from './run.fixture.ts';

type Step = RunDetail['steps'][number];

const NOW = new Date('2026-09-30T05:20:00.000Z');

/** A step of the answer, settled as `word` and its codes say, with nothing beside it but what `extra` puts. */
const quiet = (name: string, word: Word, extra: Partial<Step> = {}) =>
  step({
    name,
    ...coded(word),
    denied: null,
    check: null,
    gate: null,
    lastLine: null,
    needs: null,
    spent: { usd: 3.71, measured: 1, unmeasured: 0, said: '$3.71' },
    budget: { usd: 10, said: '$10', of: '$3.71 of $10', over: false },
    ...extra,
  }) satisfies Step;

/** One try of a step, of `round`. */
const aTry = (n: number, round = 1) =>
  ({
    try: n,
    round,
    cause: null,
    current: true,
    taskId: `t-${n}`,
    note: null,
    ...triedAs('running'),
    attempts: { count: 1, latest: null },
    check: null,
    closeout: null,
    asked: null,
    unreadable: null,
    answer: null,
  }) satisfies Step['tries'][number];

/** The card of `name` on a run of design, implement, review whose steps say `words`, its answer's steps `steps`. */
function cardOf(name: string, words: Record<string, Word>, steps: Step[], agent: string | null = 'Ada', unchecked?: () => boolean) {
  const listed = summary(Object.entries(words));
  const row = { ...listed, steps: listed.steps.map((s) => ({ ...s, spec: s.name === name && agent ? givenAgent(agent) : null })) };
  return stepCardOf({
    run: row,
    step: name,
    detail: detail({ steps }),
    agents: [{ name: 'Ada', role: 'Software engineer' }],
    unchecked,
    now: NOW,
  }) satisfies StepCardFacts;
}

const STATUSES: Record<string, Word> = { design: 'verified ✓', implement: 'running (working)', review: 'waiting' };

test('kindOf: the five kinds of a card, from the phase the api carries', () => {
  const cases: Array<[StepPhase, StepState, boolean, StepKind]> = [
    ['running', 'working', false, 'work'],
    ['running', 'checking', true, 'work'],
    ['waiting', 'awaiting-approval', true, 'gate'],
    ['waiting', 'asks-in-session', true, 'gate'],
    ['waiting', 'unsigned', true, 'gate'],
    ['succeeded', 'verified', true, 'done'],
    ['succeeded', 'unverified', true, 'done'],
    ['failed', 'failed-check', true, 'gate'],
    ['failed', 'unreadable', true, 'failed'],
    ['pending', 'waiting', false, 'come'],
    ['pending', 'waiting', true, 'done'],
    ['pending', 'unknown', false, 'come'],
    ['stopped', 'cancelled', false, 'come'],
    ['stopped', 'cancelled', true, 'done'],
  ];
  for (const [phase, state, ran, kind] of cases) assert.equal(kindOf(phase, state, ran), kind, `${phase} ${state}, ran ${ran}`);
  assert.equal(kindOf('waiting', 'held', false), 'come', "a gate a person's hold stops asks nothing: no gate, to come");
  assert.equal(kindOf('waiting', 'held', true), 'done', 'and done where a session of it ran');
  assert.equal(kindOf('pending', 'held', false), 'come');
  assert.equal(kindOf('waiting', 'awaiting-approval', false), 'gate', 'a gate held before its step is filed is a gate all the same');
});

describe("stepCardOf: a step's card in each of its states, its facts, its note and its words", () => {
  test('a step at work: alive, its try and round of the loop, how long since its session started, and no spend measured yet', () => {
    const card = cardOf('implement', STATUSES, [
      quiet('implement', 'running (working)', {
        tries: [aTry(1)],
        spent: null,
        denied: { words: '1 call denied: Bash(cd)', calls: ['Bash(cd)'], unchecked: [] },
      }),
      quiet('review', 'waiting', { spec: { ...step().spec!, loop: 'implement', rounds: 3 }, tries: [] }),
    ]);
    assert.equal(card.kind, 'work');
    assert.equal(card.hue, 'alive');
    assert.deepEqual(card.tag, { word: PERSON.working.rail, color: 'alive', variant: 'tonal' });
    assert.deepEqual(card.agent, { name: 'Ada', initial: 'A', role: 'Software engineer' });
    assert.equal(card.place, 'try 1 · round 1 of 3');
    assert.equal(card.time?.label, 'At work');
    assert.equal(card.time?.value, '18m');
    assert.match(card.time?.note ?? '', /^since /);
    assert.deepEqual(card.spend, { kind: 'words', label: 'Spent', said: 'not measured yet', note: 'of $10' });
    assert.deepEqual(card.note, { text: '1 call denied: Bash(cd)', icon: 'shield' });
  });
  test('a step at work is drawn with no meter, even where a spend was measured before its try', () => {
    const card = cardOf('implement', STATUSES, [quiet('implement', 'running (working)', { tries: [aTry(2)] })]);
    assert.equal(card.spend?.kind, 'words');
    assert.equal(card.spend?.kind === 'words' && card.spend.said, 'not measured yet');
  });
  test("a step at work whose session said what it has spent so far: so far, on its budget's meter, the earlier tries in it", () => {
    const live = { usd: 16.06, measured: 1, unmeasured: 0, live: { usd: 16.26, at: '2026-11-18T23:16:38.018Z' }, said: '$32.32 so far' };
    const metered = cardOf('implement', STATUSES, [quiet('implement', 'running (working)', { tries: [aTry(2)], spent: live })]);
    assert.deepEqual(metered.spend, { kind: 'meter', label: 'Spent', value: 32.32, max: 10, said: '$32.32 so far of $10' });
    const alone = cardOf('implement', STATUSES, [quiet('implement', 'running (working)', { tries: [aTry(2)], spent: live, budget: null })]);
    assert.deepEqual(alone.spend, { kind: 'words', label: 'Spent', said: '$32.32 so far', note: '' });
  });
  test('a step at its gate: yours, waiting since its session ended, its spend on a meter, and Read and approve', () => {
    const card = cardOf('design', { ...STATUSES, design: 'awaiting approval' }, [
      quiet('design', 'awaiting approval', {
        tries: [aTry(1)],
        spent: { usd: 2.39, measured: 1, unmeasured: 0, said: '$2.39' },
        gate: { awaiting: true, approval: null },
        needs: 'Nine questions for you, each with a recommendation.',
      }),
    ]);
    assert.equal(card.kind, 'gate');
    assert.equal(card.hue, 'yours');
    assert.deepEqual(card.tag, { word: PERSON['awaiting-approval'].rail, color: 'primary', variant: 'filled' });
    assert.equal(card.place, 'try 1');
    assert.equal(card.time?.label, 'Waiting');
    assert.equal(card.time?.value, '17m');
    assert.deepEqual(card.spend, { kind: 'meter', label: 'Spent', value: 2.39, max: 10, said: '$2.39 of $10' });
    assert.deepEqual(card.note, { text: 'Nine questions for you, each with a recommendation.', icon: 'info' });
  });
  test('a step done: no hue, its tries counted, when it ended and how long it ran, its spend on a meter', () => {
    const card = cardOf('design', STATUSES, [quiet('design', 'verified ✓', { tries: [aTry(1), aTry(2)] })]);
    assert.equal(card.kind, 'done');
    assert.equal(card.hue, 'none');
    assert.deepEqual(card.tag, { word: PERSON.verified.rail, color: 'neutral', variant: 'tonal' });
    assert.equal(card.place, '2 tries');
    assert.equal(card.time?.label, 'Done');
    assert.equal(card.time?.note, 'its last try ran 1m');
    assert.deepEqual(card.spend, { kind: 'meter', label: 'Spent', value: 3.71, max: 10, said: '$3.71 of $10' });
    assert.equal(card.note, null);
  });
  test('a step done by a try that answered: when that try ended and how long it ran itself, not its whole session', () => {
    const [first, second] = step().timeline;
    const timeline = [
      { ...first, session: { ...first.session!, endedAt: '2026-09-30T05:06:00.000Z', ranMs: 180_000, ran: '3m' } },
      {
        ...second,
        said: null,
        ran: { spawnedAt: '2026-09-30T05:04:00.000Z', endedAt: '2026-09-30T05:06:00.000Z', ms: 120_000, said: '2m' },
      },
    ];
    const card = cardOf('design', STATUSES, [quiet('design', 'verified ✓', { tries: [aTry(1), aTry(2)], timeline })]);
    assert.equal(card.time?.note, 'its last try ran 2m');
  });
  test('a step done with no budget says its spend alone, with no meter', () => {
    const card = cardOf('design', STATUSES, [quiet('design', 'verified ✓', { tries: [aTry(1)], budget: null })]);
    assert.deepEqual(card.spend, { kind: 'words', label: 'Spent', said: '$3.71', note: '' });
  });
  test('a step to come: no hue, the rounds it may run, after the steps it waits for, and its budget as words', () => {
    const card = cardOf('review', STATUSES, [
      quiet('review', 'waiting', {
        tries: [],
        taskId: null,
        timeline: [],
        attempts: { count: 0, latest: null },
        spent: null,
        budget: { usd: 16, said: '$16', of: null, over: false },
        spec: { ...step().spec!, after: ['implement'], loop: 'implement', rounds: 3 },
      }),
    ]);
    assert.equal(card.kind, 'come');
    assert.equal(card.hue, 'none');
    assert.deepEqual(card.tag, { word: PERSON.waiting.rail, color: 'neutral', variant: 'outlined' });
    assert.equal(card.place, 'up to 3 rounds');
    assert.deepEqual(card.time, { label: 'Starts', value: 'after implement', note: '', ink: 'muted' });
    assert.deepEqual(card.spend, { kind: 'words', label: 'Budget', said: '$16', note: '' });
  });
  test('a step whose check failed: waits on you, as a gate, and its check refusal as the note', () => {
    const card = cardOf('implement', { ...STATUSES, implement: 'failed ✗ check (exit 1)' }, [
      quiet('implement', 'failed ✗ check (exit 1)', {
        tries: [aTry(1)],
        spent: { usd: 0.52, measured: 1, unmeasured: 0, said: '$0.52' },
        check: step().check,
      }),
    ]);
    assert.equal(card.kind, 'gate');
    assert.equal(card.hue, 'yours');
    assert.deepEqual(card.tag, { word: PERSON['failed-check'].rail, color: 'primary', variant: 'filled' });
    assert.equal(card.time?.label, 'Waiting');
    assert.deepEqual(card.note, { text: 'It failed its check (exit 1).', icon: 'fail' });
  });
  test("the agent's last line comes first in the note, before the calls denied", () => {
    const card = cardOf('implement', STATUSES, [
      quiet('implement', 'running (working)', {
        tries: [aTry(1)],
        lastLine: 'Writing the e2e page.',
        denied: { words: '1 call denied', calls: ['Bash(cd)'], unchecked: [] },
      }),
    ]);
    assert.deepEqual(card.note, { text: 'Writing the e2e page.', icon: 'info' });
  });
  test('the five session facts, whole, from what the try was filed with', () => {
    const card = cardOf('implement', STATUSES, [
      quiet('implement', 'running (working)', {
        tries: [aTry(1)],
        spec: { ...step().spec!, harness: 'a2a:remote', context: 400_000, fence: 'auto' },
        filed: { ...step().filed!, effort: 'medium', contextTokens: 400_000, fence: 'auto' },
      }),
    ]);
    assert.deepEqual(card.facts, [
      { key: 'Harness', value: 'a2a:remote' },
      { key: 'Model', value: 'opus' },
      { key: 'Effort', value: 'medium', on: { scale: 'effort', harness: 'a2a:remote', model: 'opus' } },
      { key: 'Context', value: '400k tokens' },
      { key: 'Permission', value: 'auto', on: { scale: 'fence', harness: 'a2a:remote', model: 'opus' } },
    ]);
  });
  test("a permission or an effort nobody set names no scale, since its word is the board's and not a mode of the harness", () => {
    const card = cardOf('implement', STATUSES, [
      quiet('implement', 'running (working)', {
        tries: [aTry(1)],
        spec: { ...step().spec!, effort: null, fence: null, sandbox: null },
        filed: { ...step().filed!, effort: null, fence: null },
      }),
    ]);
    const ranked = card.facts?.filter((fact) => fact.key === 'Effort' || fact.key === 'Permission');
    assert.deepEqual(ranked, [
      { key: 'Effort', value: 'default' },
      { key: 'Permission', value: 'default' },
    ]);
  });
  test('the Model fact says the model the session ran on, with the one it was asked for beside it where they differ', () => {
    const modelOf = (model: string | null, asked: string | null = 'opus', unchecked?: () => boolean) =>
      cardOf(
        'implement',
        STATUSES,
        [
          quiet('implement', 'running (working)', {
            tries: [aTry(1)],
            spec: { ...step().spec!, model: asked },
            filed: { ...step().filed!, model: asked },
            attempts: {
              count: 1,
              latest: { startedAt: NOW.toISOString(), ended: null, endedAt: null, reason: null, release: null, harness: null, model },
            },
          }),
        ],
        undefined,
        unchecked,
      ).facts?.find((fact) => fact.key === 'Model')?.value;
    assert.equal(modelOf('claude-opus-5-5'), 'claude-opus-5-5 · asked opus');
    assert.equal(modelOf('claude-opus-5-5', 'claude-opus-5-5'), 'claude-opus-5-5');
    assert.equal(modelOf(null), 'opus', 'a session that said none shows what it was asked for');
    assert.equal(
      modelOf(null, 'opus', () => true),
      'opus · not checked',
      'a harness with no recorded list says its models are not checked',
    );
    assert.equal(
      modelOf(null, 'opus', () => false),
      'opus',
      'one whose list is recorded says nothing',
    );
  });
  test('no card says its place among the run\'s steps: "step x of y" is the rail\'s', () => {
    const cards = [
      cardOf('implement', STATUSES, [quiet('implement', 'running (working)', { tries: [aTry(1)] })]),
      cardOf('design', STATUSES, [quiet('design', 'verified ✓', { tries: [aTry(1), aTry(2)] })]),
    ];
    for (const card of cards) assert.doesNotMatch(JSON.stringify(card), /step \d+ of \d+|\(\d+ of \d+\)/);
  });
  test('while the run is read, the card says what the row knows and nothing it has not read', () => {
    const row = summary(Object.entries(STATUSES));
    const card = stepCardOf({ run: row, step: 'implement', now: NOW });
    assert.equal(card.hue, 'alive');
    assert.equal(card.tag.word, PERSON.working.rail);
    assert.equal(card.agent, null);
    assert.equal(card.facts, null);
    assert.equal(card.spend, null);
    assert.equal(card.time, null);
  });
});
