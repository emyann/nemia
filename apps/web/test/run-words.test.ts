/**
 * The runs page's plain words (src/lib/runWords.ts): one sentence per kind of wait, how a finished run ended (`ENDED`), how long ago and
 * what the rail says, each over a row as the light answer gives it.
 */
import { describe, test } from 'vitest';
import { isConditionReason, RUN_OUTCOMES, type Blocker, type WaitOn } from 'objects';
import assert from 'node:assert/strict';
import type { RunView } from '../src/lib/api/judged.ts';
import type { StepState } from '../src/lib/status.ts';
import { ENDED, NOW_WORDS, PAUSED, PERSON, RUN_WAITS } from '../src/lib/words.ts';
import {
  agoWords,
  barSaid,
  JUST_NOW,
  nowOf,
  openWord,
  presentWait,
  railSaid,
  sentenceOf,
  WAIT_KINDS,
  waitKindOf,
  waitOf,
  waitSentence,
  waitTag,
  whenWords,
  type WaitKind,
} from '../src/lib/runWords.ts';
import { markInHand, nowMark } from '../src/lib/stepMark.ts';
import { joiningOf, JOINS } from '../.storybook/fixtures/join.ts';
import { givenAgent, joinStep, summary, type Word } from './run.fixture.ts';

/** A command, as the api's advice can carry one: no sentence repeats it. */
const COMMAND = 'nemia approve r-1 land --message "go" && git merge wf/r-1/land';

/** The state a condition's writer gives, and the offer to write it by hand. */
const CODE = (() => {
  const code = 'Running';
  if (!isConditionReason(code)) throw new Error('the fixture names a code objects refuses');
  return code;
})();
const BY_HAND = { reason: 'Overdue', program: 'test-watch', message: 'read the program', command: COMMAND } as const;

const DONE = [
  ['design', 'verified ✓'],
  ['implement', 'verified ✓'],
  ['review', 'verified ✓'],
] as const;

/** A row of three done steps and `land` saying `word` with its codes, which waits on a person. */
const landing = (word: Word, extra: Partial<RunView> = {}) =>
  summary([...DONE, ['land', word]], {
    status: 'failed',
    moving: false,
    waitingOnYou: ['land'],
    waitingOnYouWords: [COMMAND],
    ...extra,
  }) satisfies RunView;

const holding = { at: '2026-09-30T05:00:00.000Z', runs: [], word: `held: ${COMMAND}`, blockers: [], message: COMMAND, waitingOnYou: true };
const waiting = {
  runs: [{ run: 'r-0', missing: false, cancelledAt: '2026-09-30T05:00:00.000Z', failed: false }],
  word: 'waiting on r-0 (cancelled)',
  blockers: [],
  message: COMMAND,
  waitingOnYou: true,
};

/** `row` with its step `name` waiting on the condition `tests`, written Unknown with a state, past its hour where `overdue`. */
const awaiting = (row: RunView, name: string, overdue = false) =>
  ({
    ...row,
    steps: row.steps.map((one) => {
      if (one.name !== name) return one;
      const condition = {
        name: 'tests',
        try: 1,
        status: 'Unknown',
        message: 'build 142 is still at work. It began at noon.',
        writtenAt: null,
        lastTransitionTime: null,
        reason: CODE,
        subject: 'build 142',
        link: 'https://builds.example.com/142',
        unblock: null,
        ...(overdue && { byHand: BY_HAND }),
      } as const;
      const check = {
        name: 'tests',
        command: 'condition: tests',
        started: null,
        ended: null,
        taskId: null,
        verdict: null,
        unblock: null,
        oomKilled: null,
        refused: null,
        condition,
      };
      const codes = overdue ? ({ phase: 'waiting', reason: 'AwaitingCondition' } as const) : ({ checking: 'condition' } as const);
      return { ...one, ...codes, checks: [check], check, now: 'waits on tests (Running, build 142): build 142 is still at work.' };
    }),
  }) satisfies RunView;

/** A run whose join asks the person about a part that failed. */
const stopped = summary([], {
  steps: [joinStep('failed')],
  moving: false,
  waitingOnYou: ['join'],
  waitingOnYouWords: [JOINS.failed.words],
  joining: joiningOf(JOINS.failed),
});

/** One row of the light answer per kind of wait, the sentence it says, and the words of its card's button. */
const ROWS: Record<WaitKind, { row: RunView; says: string; opens: string }> = {
  approve: { row: landing('awaiting approval'), says: 'Three steps are done. Land waits for your approval.', opens: 'Read the land' },
  answer: { row: landing('succeeded · BLOCKED'), says: 'Land stopped and needs your word to go on.', opens: 'Read the question' },
  check: {
    row: landing('failed ✗ check (exit 1)'),
    says: 'Land failed its check.',
    opens: 'Read the check',
  },
  unfinished: {
    row: landing('failed ✗ check (unfinished)'),
    says: "Land's check did not finish. Run it again.",
    opens: 'Read the check',
  },
  unsigned: { row: landing('unsigned'), says: 'Land ended without signing its work. Try it again.', opens: 'Open the run' },
  denied: { row: landing('denied'), says: 'Land was refused a tool it called. Try it again.', opens: 'Open the run' },
  rounds: { row: landing('rounds exhausted'), says: 'Land is out of rounds.', opens: 'Open the run' },
  budget: {
    row: landing('over budget $4.25 of $3'),
    says: 'Land is past its budget.',
    opens: 'Open the run',
  },
  condition: {
    row: awaiting(landing('checking'), 'land', true),
    says: 'Land has waited over an hour on a condition.',
    opens: 'Open the run',
  },
  hold: {
    row: summary([['design', 'waiting']], { moving: false, holding }),
    says: 'Held until a run succeeds. Lift or release it.',
    opens: 'Open the run',
  },
  after: {
    row: summary([['design', 'waiting on r-0 (cancelled)']], { moving: false, waiting }),
    says: 'Waits on a run that needs you.',
    opens: 'Open the run',
  },
  part: { row: stopped, says: 'A part of it stopped and needs you.', opens: 'Open the run' },
};

/** `row` with the task of its step `name` set to `taskId`. */
const tasked = (row: RunView, name: string, taskId: string | null) =>
  ({
    ...row,
    steps: row.steps.map((step) => (step.name === name ? { ...step, taskId } : step)),
  }) satisfies RunView;

test('a join says its count and names the part that needs the person, linked to its run, with a fix of it to press', () => {
  assert.equal(waitOf(stopped)?.fixes, true, 'the failed part has a fix to press');
  const need = { part: 'chapter-4', words: 'failed', run: 'chapter-4-r4' };
  assert.deepEqual(nowOf(stopped)?.words, ['3 of 5 done', '·', need]);
  assert.equal(nowOf(stopped)?.step, 'join');
  const waits = summary([], { steps: [joinStep('waiting')], on: 'parts', joining: joiningOf(JOINS.waiting) });
  assert.deepEqual([nowOf(waits)?.step, nowOf(waits)?.words], ['join', ['3 of 5 done']]);
  const docs = { ...summary([['docs', 'working']]).steps[0], now: 'writing the index' };
  const beside = summary([], { steps: [joinStep('waiting'), docs], moving: true, joining: joiningOf(JOINS.waiting) });
  assert.deepEqual(
    [nowOf(beside)?.step, nowOf(beside)?.words],
    ['docs', ['writing the index']],
    'a step at work beside an open join is said',
  );
  const queued = { ...summary([['index', 'checking']]).steps[0], checking: 'start' as const };
  const awaits = summary([['proof', 'checking, on a condition']]).steps[0];
  const inOrder = [
    [joinStep('waiting'), queued, awaits, docs],
    [joinStep('waiting'), queued, awaits],
    [joinStep('waiting'), queued],
  ].map((steps) => nowOf(summary([], { steps, moving: true, joining: joiningOf(JOINS.waiting) }))?.step);
  assert.deepEqual(inOrder, ['docs', 'proof', 'index'], 'at work first, then on a condition, then queued');
  assert.match(railSaid([joinStep('failed')], false, false), /3 of 5 done, chapter-4 failed/);
});

test('an approval is said with what its step asks besides, by the counts served for that step, and alone where it asks nothing', () => {
  const gate = landing('awaiting approval');
  const asking = [{ step: 'land', waits: 1, toDo: 0, toFile: 2 }];
  assert.deepEqual(nowOf({ ...gate, asking })?.words, ['approve land · 1 wait, 2 to file']);
  assert.deepEqual(nowOf({ ...gate, asking: [{ ...asking[0], step: 'design' }] })?.words, ['approve land']);
  assert.deepEqual(nowOf(gate)?.words, ['approve land']);
});

describe("waitOf, waitSentence, openWord, waitTag: the one sentence and the button's words of each kind of wait", () => {
  test('each kind of wait says its one sentence, over a row of the light answer', () => {
    for (const kind of WAIT_KINDS) {
      const { row, says } = ROWS[kind];
      assert.equal(waitOf(row)?.kind, kind, `the row of ${kind} is read as that kind`);
      assert.equal(waitSentence(row), says, kind);
    }
  });
  test("each kind of wait says its button's words: what there is to read where there is one thing, else that it opens the run", () => {
    for (const kind of WAIT_KINDS) assert.equal(openWord(ROWS[kind].row), ROWS[kind].opens, kind);
    assert.equal(openWord(summary([['plan', 'running']], { waitingOnYou: ['plan'] })), 'Open the run', 'a wait the board has no kind for');
  });
  test("REFUSED: a gate's button names the step whose work there is to read: the gated step's own, or the one done before it", () => {
    const steps = [
      ['review', 'verified ✓'],
      ['land', 'awaiting approval'],
    ] as const;
    const gate = summary(steps, { waitingOnYou: ['land'] });
    assert.equal(openWord(tasked(gate, 'land', 't-9')), 'Read the land', 'a gated step that has run is what there is to read');
    assert.equal(openWord(tasked(gate, 'land', null)), 'Read the review', 'a gate held before its step is filed reads the step before');
    const design = summary([['design', 'awaiting approval'], ...steps.slice(0, 1)], { waitingOnYou: ['design'] });
    assert.equal(openWord(design), 'Read the design');
    assert.equal(openWord(tasked(design, 'design', null)), 'Open the run', 'no work of its own and none done before it: nothing to name');
    const skipped = summary(
      [
        ['design', 'unverified'],
        ['implement', 'waiting'],
        ['land', 'awaiting approval'],
      ],
      { waitingOnYou: ['land'] },
    );
    assert.equal(openWord(tasked(skipped, 'land', null)), 'Read the design', 'the last step done before it, not the step beside it');
  });
  test('the states whose words carry a sentence are exactly those the api lists a step in as waiting on a person, each with a kind', () => {
    const waits: StepState[] = [
      'blocked',
      'awaiting-approval',
      'failed-check',
      'unsigned',
      'denied',
      'exhausted',
      'over-budget',
      'budget-exhausted',
    ];
    for (const state of Object.keys(PERSON) as StepState[]) {
      assert.equal(PERSON[state].sentence !== null, waits.includes(state), state);
      assert.equal(waitKindOf[state] !== null, waits.includes(state), state);
    }
    assert.equal(
      sentenceOf({ kind: 'budget', step: 'land', done: 0, fixes: false }),
      PERSON['budget-exhausted'].sentence!({ step: 'land', done: 0 }),
    );
    assert.equal(waitKindOf['budget-exhausted'], 'budget');
    assert.equal(waitOf(landing('budget exhausted'))?.kind, 'budget');
  });
  test('REFUSED: a check that did not finish is said as no refusal, and nobody is told to call the run off', () => {
    const row = landing('failed ✗ check (unfinished)');
    assert.deepEqual(waitOf(row), { kind: 'unfinished', step: 'land', done: 3, failed: null, fixes: false });
    assert.doesNotMatch(waitSentence(row), /refused|call the run off/);
    assert.equal(waitOf(landing('failed ✗ check (exit 1)'))?.kind, 'check', 'a numeric exit is the refusal');
    assert.equal(waitOf(landing('failed ✗ check (exit 137)'))?.kind, 'check');
  });
  test('a check has a fix to press by what the api serves of it, never by its word', () => {
    const fix = { name: 'Check again', acts: [] };
    const hint = { name: 'Free the disk', hint: 'Remove what the build left.' };
    const fixes = (blocker?: Blocker) => {
      const row = landing('failed ✗ check (exit 1)');
      const check = {
        name: 'turn',
        command: 'npm test',
        started: null,
        ended: null,
        taskId: null,
        verdict: { result: 'failed', exit: 1 },
        unblock: 'person',
        oomKilled: null,
        refused: null,
        ...(blocker && { blocker }),
      } as const;
      return waitOf({ ...row, steps: row.steps.map((one) => (one.name === 'land' ? { ...one, check, checks: [check] } : one)) })?.fixes;
    };
    const stopped = (over: Partial<Blocker>) => ({
      reason: 'CheckFailed' as const,
      message: 'It stopped.',
      remedies: [fix],
      pressable: true,
      ...over,
    });
    assert.equal(fixes(stopped({})), true);
    assert.equal(fixes(stopped({ remedies: [hint] })), false, 'a hint is read, not pressed');
    assert.equal(fixes(stopped({ pressable: false })), false, 'a record');
    assert.equal(fixes(), false);
  });
  test('a check that did not finish is read off its verdict, never off the words beside it', () => {
    const said = (row: RunView, message: string, verdict: RunView['steps'][number]['verdict']) =>
      ({
        ...row,
        steps: row.steps.map((step) => (step.name === 'land' ? { ...step, message, verdict } : step)),
      }) satisfies RunView;
    const unfinished = landing('failed ✗ check (unfinished)');
    assert.equal(waitOf(said(unfinished, 'failed ✗ check (exit 1)', { result: 'unfinished', exit: null }))?.kind, 'unfinished');
    assert.equal(waitOf(said(unfinished, 'failed ✗ check (unfinished)', { result: 'failed', exit: 1 }))?.kind, 'check');
  });
  test("REFUSED: a held run at its gate, as the api lists it with no step waiting, says the hold's sentence, not an approval's", () => {
    const atGate = summary([...DONE, ['land', 'awaiting approval']], { status: 'running', moving: false, holding, waitingOnYou: [] });
    assert.deepEqual(waitOf(atGate), { kind: 'hold', step: null, done: 3, fixes: false });
    assert.equal(waitSentence(atGate), ROWS.hold.says);
    assert.doesNotMatch(waitSentence(atGate), /you hold/i, "the hold is said, never as the reader's");
    const liftsItself = { ...atGate, holding: { ...holding, waitingOnYou: false } };
    assert.equal(waitOf(liftsItself), null, 'a hold the tick lifts waits on nobody');
    assert.equal(waitOf({ ...liftsItself, waiting })?.kind, 'after', 'and such a run that waits on a run nobody will ship says that');
  });
  test("a run whose session asks while another step waits says the waiting step's sentence: the api lists no asking step", () => {
    const both = summary(
      [
        ['design', 'needs-human'],
        ['plan', 'awaiting approval'],
      ],
      { waitingOnYou: ['plan'] },
    );
    assert.equal(waitSentence(both), 'Plan waits for your approval.');
    assert.equal(waitOf(summary([['design', 'needs-human']])), null, 'a run that only asks is in flight, and no row of the waiting');
  });
  test('the first waiting step in the run’s order is the one said, and only a step the api says waits', () => {
    const two = summary(
      [
        ['design', 'verified ✓'],
        ['implement', 'unsigned'],
        ['review', 'awaiting approval'],
      ],
      { waitingOnYou: ['review', 'implement'] },
    );
    assert.equal(waitSentence(two), 'Implement ended without signing its work. Try it again.');
    assert.equal(waitSentence({ ...two, waitingOnYou: ['review'] }), 'One step is done. Review waits for your approval.');
    assert.equal(waitSentence(summary([['plan', 'awaiting approval']], { waitingOnYou: ['plan'] })), 'Plan waits for your approval.');
  });
  test('REFUSED: a wait on runs that may still ship is no wait on a person, and a step that waits comes before a run waited on', () => {
    const onRuns = summary([['design', 'waiting on r-0']], { moving: true, waiting: { ...waiting, waitingOnYou: false } });
    assert.equal(waitOf(onRuns), null);
    assert.equal(waitOf(landing('unsigned', { waiting }))?.kind, 'unsigned');
    assert.equal(waitOf(landing('unsigned', { waiting, holding }))?.kind, 'hold');
  });
  test('REFUSED: a waiting row whose step stands where the board has no kind of wait says it waits on you, never nothing', () => {
    const unknown = summary([['plan', 'running']], { waitingOnYou: ['plan'] });
    assert.equal(waitOf(unknown), null);
    assert.match(waitSentence(unknown), /waits on you/);
  });
  test('REFUSED: no sentence says a word of git or of a command line, though the row carries a command', () => {
    const words = /\bgit\b|\bbranch|\bmerge|\bcommit|worktree|`|--|\bwf |\bnemia /i;
    assert.match(COMMAND, words, 'the pattern finds the command the rows carry');
    for (const kind of WAIT_KINDS) assert.doesNotMatch(waitSentence(ROWS[kind].row), words, kind);
    for (const kind of WAIT_KINDS) assert.doesNotMatch(waitTag(ROWS[kind].row), words, `the tag of ${kind}`);
    for (const kind of WAIT_KINDS) {
      const said = (nowOf(ROWS[kind].row)?.words ?? []).map((part) => (typeof part === 'string' ? part : part.run)).join(' ');
      assert.doesNotMatch(said, words, `the words of ${kind}`);
    }
    const unknown = summary([['plan', 'running']], { waitingOnYou: ['plan'] });
    assert.doesNotMatch(`${waitSentence(unknown)} ${waitTag(unknown)}`, words);
    for (const outcome of RUN_OUTCOMES) {
      assert.doesNotMatch(`${ENDED[outcome].word} ${ENDED[outcome].title}`, words, outcome);
    }
  });
  test("a waiting card's tag names the step where the person acts on one, and says a wait the board has no kind for", () => {
    assert.equal(waitTag(ROWS.approve.row), 'approve land');
    assert.equal(waitTag(ROWS.answer.row), 'answer land');
    assert.equal(waitTag(summary([['plan', 'running']], { waitingOnYou: ['plan'] })), PERSON['awaiting-approval'].rail);
  });
});

/** No character but printable ASCII: a narrow no-break space before AM or PM is refused. */
const PLAIN = /^[ -~]+$/;

describe('ENDED, whenWords, presentWait: how a run ended, and when, in plain words', () => {
  test("how a finished run ended is drawn in its outcome's hue, and a run called off is said as its steps are", () => {
    assert.deepEqual(
      RUN_OUTCOMES.map((outcome) => ENDED[outcome].hue),
      ['sage', 'failure', 'grey', 'yours', 'grey'],
    );
    assert.equal(ENDED.cancelled.word, PERSON.cancelled.rail);
  });
  test('the present wait is said since the instant it began, to the minute, and not at all where none is dated', () => {
    const asOf = new Date('2026-10-12T12:00:00.000Z');
    const since = (ms: number) => ({ waitingSince: new Date(asOf.getTime() - ms).toISOString() });
    assert.equal(presentWait(since(150_000), asOf), '2m');
    assert.equal(presentWait(since(30_000), asOf), 'under 1m');
    assert.equal(
      presentWait(since(-300_000), asOf),
      'under 1m',
      'an instant after the answer was read is under a minute, as `durationWords` says any figure below one to the minute',
    );
    assert.equal(presentWait({ waitingSince: null }, asOf), null);
  });
  test('when something happened: the time alone on the same day, the day before it on another, the day and its year in another year', () => {
    const now = new Date('2026-10-11T17:38:00.000Z');
    const said = [
      [whenWords(new Date('2026-10-11T17:11:59.000Z'), now, 'America/Montreal'), '1:11 PM'],
      [whenWords(new Date('2026-10-11T03:59:00.000Z'), now, 'America/Montreal'), '10 Oct 11:59 PM'],
      [whenWords(new Date('2026-08-03T13:05:00.000Z'), now, 'UTC'), '3 Aug 1:05 PM'],
      [whenWords(new Date('2025-12-31T23:05:00.000Z'), now, 'UTC'), '31 Dec 2025'],
      [whenWords(new Date('2026-10-11T12:00:00.000Z'), now, 'UTC'), '12:00 PM'],
      [whenWords(new Date('2026-10-11T00:05:00.000Z'), now, 'UTC'), '12:05 AM'],
    ];
    for (const [words, want] of said) {
      assert.equal(words, want);
      assert.match(words, PLAIN, 'plain spaces only');
    }
  });
  test("a finished row's Created and Finished columns say how long ago, in one unit, with no `about` in any of them", () => {
    const now = new Date('2026-10-11T17:38:00.000Z');
    const [S, M, H, D] = [1_000, 60_000, 3_600_000, 86_400_000];
    const ago = (ms: number) => agoWords(new Date(now.getTime() - ms), now);
    assert.equal(ago(0), JUST_NOW, 'under a minute there is no room for seconds');
    assert.equal(ago(59 * S), JUST_NOW);
    assert.equal(ago(3 * M), '3 minutes ago');
    assert.equal(ago(M), '1 minute ago');
    assert.equal(ago(2 * H), '2 hours ago');
    assert.equal(ago(3 * D), '3 days ago');
    assert.equal(ago(120 * D), '4 months ago');
    assert.equal(ago(730 * D), '2 years ago');
    for (let hour = 0; hour < 24 * 365 * 3; hour += 7) {
      const words = ago(hour * H);
      assert.match(words, PLAIN, words);
      assert.doesNotMatch(words, /about/, 'REFUSED: `about`, which formatDistance writes and formatDistanceStrict does not');
      assert.ok(words === JUST_NOW || /^\d+ \w+ ago$/.test(words), words);
    }
  });
});

describe('railSaid, barSaid, nowOf: what the rail and a run in flight say of its steps', () => {
  test('a run at its gate in someone’s hand says its ask, then who has it, and is drawn as theirs, not yours', () => {
    const gate = summary([['land', 'awaiting approval']], { waitingOnYou: ['land'] });
    const assignee = { at: '2026-11-01T00:00:00.000Z', forMs: 3_600_000, comesBackAt: null, word: 'ann has it in hand', name: 'ann' };
    const inHand = nowOf({ ...gate, assignee });
    assert.deepEqual(inHand?.words, [...(nowOf(gate)?.words ?? []), NOW_WORDS.inHand('ann')], 'the ask as it was, and who has it');
    assert.notEqual(inHand?.tone, nowOf(gate)?.tone, 'drawn apart from a step that waits on you');
  });
  test('a run both held until a person lifts it and in someone’s hand is theirs too: its chip is outlined, never yellow, and says who has it', () => {
    const assignee = { at: '2026-11-01T00:00:00.000Z', forMs: 3_600_000, comesBackAt: null, word: 'ann has it in hand', name: 'ann' };
    const held = summary([['design', 'waiting']], { moving: false, holding, waitingOnYou: [] });
    assert.equal(nowOf(held)?.tone, 'yours', 'held by a person alone, it is yours');
    const inHand = nowOf({ ...held, assignee });
    assert.equal(inHand?.tone, 'waits', 'held and assigned, it is theirs');
    assert.deepEqual(inHand?.words.at(-1), NOW_WORDS.inHand('ann'));
  });
  test('a run in someone’s hand draws the step that waits on a person outlined, not yellow, on its graph and in its mark: the chip and the graph agree', () => {
    const gate = summary([['land', 'awaiting approval']], { waitingOnYou: ['land'] });
    const assignee = { at: '2026-11-01T00:00:00.000Z', forMs: 3_600_000, comesBackAt: null, word: 'ann has it in hand', name: 'ann' };
    assert.equal(nowMark(gate), 'yours');
    assert.equal(nowMark({ ...gate, assignee }), 'waits');
    assert.deepEqual(
      [markInHand('yours', true), markInHand('yours', false), markInHand('alive', true), markInHand('done', true)],
      ['waits', 'yours', 'alive', 'done'],
    );
  });
  test('the rail says each step and its word, in the run’s order', () => {
    const mixed = summary([
      ['design', 'verified ✓'],
      ['implement', 'unverified'],
      ['land', 'awaiting approval'],
    ]).steps;
    assert.equal(railSaid(mixed, false, false), 'design verified, implement done, land waiting', 'a check is told from a word');
    assert.equal(railSaid(mixed, false, true), 'design verified, implement done, land held');
    assert.equal(
      railSaid(
        summary([
          ['a', 'running (working)'],
          ['b', 'waiting'],
        ]).steps,
        false,
        false,
      ),
      'a working, b pending',
    );
    assert.equal(railSaid(summary([['a', 'waiting on the pause']]).steps, false, false), `a ${PAUSED.rail}`);
    assert.equal(
      railSaid(
        summary([
          ['design', 'waiting'],
          ['implement', 'waiting'],
        ]).steps,
        false,
        true,
      ),
      'design pending, implement pending',
      'a held run whose steps have not started: each said as any step to come, the run itself saying it is held',
    );
  });
  test('what a run in flight does now: the step it is on, its tone, and no duration at all', () => {
    const working = summary([...DONE.slice(0, 1), ['implement', 'running (working)'], ['review', 'waiting'], ['land', 'waiting']]);
    assert.deepEqual(nowOf(working), { step: 'implement', tone: 'alive', budget: null, words: [], wait: null, cause: null });
    const checking = summary([...DONE.slice(0, 1), ['implement', 'checking']]);
    assert.deepEqual(nowOf(checking)?.words, [PERSON.checking.rail]);
    assert.equal(nowOf(checking)?.tone, 'alive');
    const queued = summary([['design', 'waiting']]);
    assert.deepEqual(nowOf(queued), { step: 'design', tone: 'waits', budget: null, words: [], wait: null, cause: null });
    const paused = summary([...DONE.slice(0, 1), ['implement', 'waiting on the pause']]);
    assert.deepEqual(nowOf(paused)?.words, [PAUSED.rail], 'a check the pause holds says so, as its chip does');
    assert.equal(nowOf(paused)?.tone, 'rest');
    assert.equal(nowOf(summary([...DONE])), null, 'every step done: nothing to say');
    const DURATION = /\b\d+[dhms]\b|under (a minute|1m)/;
    assert.match(`implement, 2m`, DURATION, 'the pattern finds a duration');
    for (const row of [working, checking, queued, paused])
      assert.doesNotMatch(nowOf(row)!.words.join(' '), DURATION, 'REFUSED: a duration in NOW, read as one with the Clock');
  });
  test("NOW's budget against what it spent", () => {
    const spec = givenAgent('Implementer');
    const at = summary([['implement', 'running (working)']]);
    const step = {
      ...at.steps[0],
      spec,
      current: { try: 1, round: 2, phase: 'running', reason: 'Running', outcome: null, summary: null, verdict: null },
      budget: { usd: 12, said: '$12', of: '$2.40 of $12', over: false },
      spent: { usd: 2.4, measured: 1, unmeasured: 0, said: '$2.40' },
    } as const;
    const now = nowOf({ ...at, steps: [step] });
    assert.deepEqual(now?.budget, { spent: 2.4, cap: 12, capSaid: '$12', over: false });
    const over = nowOf({ ...at, steps: [{ ...step, budget: { ...step.budget, over: true }, spent: { ...step.spent, usd: 13 } }] });
    assert.deepEqual(over?.budget, { spent: 13, cap: 12, capSaid: '$12', over: true });
    assert.equal(nowOf({ ...at, steps: [{ ...step, budget: null }] })?.budget, null, 'a step with no budget: no ring');
    assert.equal(nowOf({ ...at, steps: [{ ...step, spent: null }] })?.budget?.spent, 0, 'nothing measured yet: none spent');
  });
  test('what a wait says in NOW: the run it waits on, the checkout and its holder, a run slot, a hold until a run succeeds', () => {
    const onRun = summary([['land', 'waiting on r-0']], {
      waiting: {
        runs: [
          { run: 'r-gone', missing: true, cancelledAt: null, failed: false },
          { run: 'r-0', missing: false, cancelledAt: null, failed: false },
        ],
        word: '',
        blockers: [],
        message: '',
        waitingOnYou: false,
      },
    });
    assert.deepEqual(nowOf(onRun)?.words, [NOW_WORDS.waitsOn, { run: 'r-0' }], 'the first run it waits on the store has');
    assert.equal(nowOf(onRun)?.tone, 'waits');
    const slot = summary([['implement', 'waiting for a run slot']]);
    assert.deepEqual(nowOf(slot)?.words, [NOW_WORDS.slot]);
    assert.equal(nowOf(slot)?.tone, 'waits');
    const checking = summary([['implement', 'checking']]);
    const memory = { for: 'memory', needBytes: 4 * 2 ** 30, roomBytes: 248 * 2 ** 20, keptBytes: 2 * 2 ** 30 } as const;
    const queuedFor = { task: 'check', wait: memory } as const;
    const queued = { ...checking, steps: checking.steps.map((s) => ({ ...s, checking: 'start' as const, queuedFor })) };
    assert.deepEqual(nowOf(checking)?.words, [PERSON.checking.rail], 'a check at work says checking');
    const about = nowOf(awaiting(checking, 'implement'));
    assert.deepEqual(about?.words, [], 'a check waiting on a condition says no sentence');
    assert.equal(about?.wait?.line.tag, CODE, 'its line does, with the state its writer gave');
    assert.equal(about?.wait?.byHand, null);
    assert.equal(about?.tone, 'waits', 'outlined, never the colour of work');
    const onOne = awaiting(checking, 'implement');
    assert.equal(railSaid(onOne.steps, false, false), 'implement waits on tests', 'the graph names the condition');
    const beside = { ...onOne, steps: onOne.steps.map((s) => ({ ...s, checking: 'command' as const })) };
    assert.deepEqual(
      [nowOf(beside)?.words, nowOf(beside)?.wait],
      [[PERSON.checking.rail], null],
      'a command that runs beside it is said first',
    );
    const parallel = summary([
      ['docs', 'checking, on a condition'],
      ['implement', 'running (working)'],
    ]);
    assert.deepEqual([nowOf(parallel)?.step, nowOf(parallel)?.tone], ['implement', 'alive'], 'what runs is drawn before what waits');
    const unnamed = summary([['implement', 'checking, on a condition']]);
    assert.deepEqual(nowOf(unnamed)?.words, [PERSON['waiting-on-condition'].rail], 'no condition left to name');
    const overdue = nowOf(ROWS.condition.row);
    assert.deepEqual([overdue?.words, overdue?.wait?.byHand], [[], BY_HAND], 'past its hour the line carries the command');
    assert.equal(waitOf(ROWS.condition.row)?.kind, 'condition');
    const again = summary([['implement', 'running (working)']]);
    const sentBack = { ...again, steps: again.steps.map((s) => ({ ...s, now: 'sent back: the build failed.' })) };
    assert.deepEqual(nowOf(sentBack)?.words, ['sent back: the build failed.'], 'work sent back says what for');
    assert.deepEqual(nowOf(queued)?.words, [PERSON.queued.rail, 'for memory: its check needs 4Gi, 248Mi free, 2Gi kept']);
    assert.equal(nowOf(queued)?.tone, 'rest', 'a check waiting for room is at rest, never alive');
    const hold = { at: '2026-11-01T00:00:00.000Z', word: '', blockers: [], message: '', waitingOnYou: false };
    const held = summary([['design', 'waiting']], {
      holding: { ...hold, runs: [{ run: 'r-9', missing: false, cancelledAt: null, failed: false, released: false }] },
    });
    assert.deepEqual(nowOf(held)?.words, [PERSON.held.rail, NOW_WORDS.until, { run: 'r-9' }, NOW_WORDS.succeeds]);
    assert.equal(nowOf(held)?.tone, 'waits', 'a held run is drawn as not started, never grey');
    const onCard = summary([['design', 'waiting']], { holding: { ...hold, runs: [], cards: ['fix-k2q9'] } });
    assert.deepEqual(nowOf(onCard)?.words, [PERSON.held.rail, NOW_WORDS.until, 'card fix-k2q9', NOW_WORDS.succeeds]);
    const landed = summary([['design', 'waiting']], {
      holding: { ...hold, runs: [{ run: 'r-9', missing: false, cancelledAt: null, failed: false, released: true }] },
    });
    assert.deepEqual(nowOf(landed)?.words, [PERSON.held.rail], 'a hold whose run landed names none');
    const never = (run: Partial<{ missing: boolean; cancelledAt: string | null; failed: boolean }>) =>
      summary([['design', 'waiting']], {
        holding: {
          ...hold,
          waitingOnYou: true,
          runs: [{ run: 'r-9', missing: false, cancelledAt: null, failed: false, released: false, ...run }],
        },
      });
    const calledOff = never({ cancelledAt: '2026-11-02T00:00:00.000Z' });
    assert.equal(nowOf(calledOff)?.tone, 'yours', 'a hold that waits on you is yellow');
    const neverSucceeds = [PERSON.held.rail, NOW_WORDS.until, { run: 'r-9' }, NOW_WORDS.calledOff, NOW_WORDS.succeeds];
    assert.deepEqual(nowOf(calledOff)?.words, neverSucceeds);
    assert.deepEqual(nowOf(never({ missing: true }))?.words.at(3), NOW_WORDS.missing);
    assert.deepEqual(nowOf(never({ failed: true }))?.words.at(3), NOW_WORDS.failed);
  });
  test('a node that sent, or that its route passed by, is never the step a later one hides behind; what was sent is said until then', () => {
    const at = '2026-12-28T10:00:00.000Z';
    const row = (sent: RunView['steps'][number]['sent'], next: Word, reason: 'Sent' | 'Skipped' = 'Sent') => {
      const [design, node, implement] = summary([
        ['design', 'verified ✓'],
        ['file-cards', 'verified ✓'],
        ['implement', next],
      ]).steps;
      return { ...summary([]), steps: [design, { ...node, reason, sent }, implement] };
    };
    const said = (...given: Parameters<typeof row>) => {
      const now = nowOf(row(...given));
      return [now?.step, now?.words];
    };
    const one = { cards: [{ card: 'a', act: 'create' as const }], at };
    assert.deepEqual(said({ cards: [], at }, 'running (working)'), ['implement', []], 'nothing filed, implement at work');
    assert.deepEqual(said(one, 'checking'), ['implement', [PERSON.checking.rail]], 'a card filed: the later step still says its own fact');
    assert.deepEqual(said(undefined, 'running (working)', 'Skipped'), ['implement', []], 'a node passed by');
    assert.deepEqual(said({ cards: [], at }, 'waiting'), ['implement', []], 'nothing filed, nothing said');
    assert.deepEqual(said(one, 'waiting'), ['implement', ['filed 1 card']]);
    assert.deepEqual(said({ run: 'r-2', at }, 'waiting'), ['implement', ['started', { run: 'r-2' }]]);
    assert.deepEqual(said({ card: 'fix-k2q9', at }, 'waiting'), ['implement', ['sent', 'card fix-k2q9']]);
    assert.equal(nowOf(row(one, 'verified ✓')), null, 'every step done: how the run ended says it');
  });
  test('a row that waits on you says its wait, in the yellow tone, and a failure its word, in red', () => {
    assert.deepEqual(nowOf(ROWS.check.row)?.words, [waitTag(ROWS.check.row)]);
    assert.equal(nowOf(ROWS.check.row)?.tone, 'yours');
    assert.equal(nowOf(ROWS.check.row)?.step, 'land');
    const failed = summary([['implement', 'failed']]);
    assert.deepEqual(nowOf(failed)?.words, [PERSON.failed.rail]);
    assert.equal(nowOf(failed)?.tone, 'failure');
  });
  test('a row that waits on a run nobody will ship names the run, then how many more the store has, and a bare run where it has none', () => {
    const waited = (run: string, codes: Partial<{ missing: boolean; cancelledAt: string | null; failed: boolean }> = {}) => ({
      run,
      missing: false,
      cancelledAt: null,
      failed: false,
      ...codes,
    });
    const onRuns = (runs: ReturnType<typeof waited>[]) => ({ ...ROWS.after.row, waiting: { ...waiting, runs } });
    assert.deepEqual(nowOf(ROWS.after.row)?.words, [NOW_WORDS.waitsOn, { run: 'r-0' }], 'one run known: its id');
    assert.equal(nowOf(ROWS.after.row)?.tone, 'yours');
    const three = onRuns([waited('r-1'), waited('r-2', { failed: true }), waited('r-3')]);
    assert.deepEqual(nowOf(three)?.words, [NOW_WORDS.waitsOn, { run: 'r-2' }, '+2'], 'the one that will not finish first, then the rest');
    const twoKnown = onRuns([
      waited('r-gone', { missing: true }),
      waited('r-1'),
      waited('r-2', { cancelledAt: '2026-09-30T05:00:00.000Z' }),
    ]);
    assert.deepEqual(
      nowOf(twoKnown)?.words,
      [NOW_WORDS.waitsOn, { run: 'r-2' }, '+1'],
      'a run the store does not have is neither named nor counted',
    );
    const none = [RUN_WAITS.after.tag({ step: null, done: 0 })];
    assert.deepEqual(nowOf(onRuns([waited('r-gone', { missing: true })]))?.words, none, 'no run known: the bare words');
    assert.deepEqual(nowOf(onRuns([]))?.words, none);
  });
  test("a bar as a button says its step's name and the rail's word for its state", () => {
    const bar = (name: string, state: StepState, on: WaitOn | null) => ({ name, state, on, awaits: null });
    assert.equal(barSaid(bar('implement', 'working', null), false), 'implement, working');
    assert.equal(barSaid(bar('design', 'awaiting-approval', null), false), 'design, waiting');
    assert.equal(barSaid(bar('land', 'failed-check', null), false), 'land, retry');
    assert.equal(barSaid(bar('review', 'waiting', 'run'), false), 'review, pending');
    assert.equal(barSaid(bar('theme', 'waiting', 'pause'), false), `theme, ${PAUSED.rail}`, 'a check the pause holds');
    assert.equal(barSaid(bar('review', 'waiting', 'run'), true), 'review, pending', 'not started on a held run: pending');
  });
  test('a card node says what it did to its cards, on the rail and on its button, and any other node its word', () => {
    const at = '2026-12-24T10:00:00.000Z';
    const said = (sent: RunView['steps'][number]['sent']) => {
      const step = { name: 'shelve', phase: 'succeeded', reason: 'Sent', on: null, via: null, sent } as const;
      return [railSaid([step], false, false), barSaid({ name: 'shelve', state: 'sent', on: null, awaits: null }, false, sent)];
    };
    assert.deepEqual(said({ cards: [], at }), ['shelve no card', 'shelve, no card']);
    assert.deepEqual(said({ cards: [{ card: 'a', act: 'create' }], at }), ['shelve filed 1 card', 'shelve, filed 1 card']);
    assert.deepEqual(said({ run: 'r-2', at }), ['shelve sent', 'shelve, sent']);
  });
});
