/**
 * What a step needs from a person, as the board says it, and what the run's page offers to answer it with (lib/asks.ts): off the api's
 * `needs`, the codes `reason` and `via`, `lastLine`, `asked` and `waitingOnYou` alone.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import {
  answersAsk,
  answersOf,
  askedSaid,
  gateOffered,
  modeAt,
  modesOf,
  needLine,
  needNodeText,
  needOf,
  needsOf,
  needText,
  offersOf,
  raiseTo,
  stepAnchor,
  type Need,
} from '../src/lib/asks.ts';
import type { Blocker } from 'objects';
import { sentAt } from '../src/lib/sent.ts';
import type { RetryMode } from '../src/lib/api/asks.ts';
import type { Blocking } from '../src/lib/blocking.ts';
import type { RunToDecide } from '../src/lib/api/judged.ts';
import type { RunDetail } from '../src/lib/runView.ts';
import { coded, EXIT_1, UNFINISHED, type Word } from './run.fixture.ts';

const LOGIN =
  'Could not refresh your login because another Claude Code process is refreshing it (or exited mid-refresh) · Try again in a minute';
/** What the harness says such a session waits for, in the package's words, as the api gives them (`StepNeeds.waitingFor`). */
const WAIT = { words: 'waiting for a permission prompt', advice: 'answer it in Claude Code: claude agents, session ae/t-held/1' };

type Step = RunDetail['steps'][number];

/** A fix that runs the check again, and one that is only said. */
const RECHECKS: Blocker['remedies'][number] = {
  name: 'Check again',
  acts: [
    {
      command: 'retry',
      args: { runId: { value: 'r-1' }, step: { value: 'implement' }, mode: { value: 'recheck' } },
      line: 'nemia retry r-1 implement --recheck',
      call: null,
    },
  ],
};
const HINT: Blocker['remedies'][number] = { name: 'Free the disk', hint: 'Remove what the build left.' };

/** The check `check` stopping its step, with one way out. */
const stops = (check: string, fix: Blocker['remedies'][number]) =>
  ({ check, try: 1, blocker: { reason: 'CheckFailed', message: 'It stopped.', remedies: [fix], pressable: true } }) satisfies Blocking;

/** A step as a run's detail gives it, saying `word` with its codes, cut to what these read. */
const step = (name: string, word: Word, over: Partial<Step> = {}) =>
  ({
    name,
    ...coded(word),
    note: null,
    needs: null,
    waitingFor: null,
    approve: null,
    denied: null,
    sessionUnread: null,
    queuedFor: null,
    lastLine: null,
    asked: null,
    check: null,
    ...over,
  }) as Step;

/** A run of these steps, waiting on `waitingOnYou`. */
const run = (steps: Step[], waitingOnYou: string[], cancelledAt: string | null = null) => ({
  steps,
  waitingOnYou,
  cancelledAt,
  pruned: null,
});

describe('needOf: what a step needs from a person — its question, its blocked session, its approval', () => {
  test("a step's need is its question while it waits on you, or that the harness blocked its session, with what that harness waits for and what it said last where the api read it — none once asked, and none on a run called off", () => {
    const steps = [
      step('implement', 'succeeded · BLOCKED', { needs: 'Which database?' }),
      step('theme', 'failed ✗ check (exit 1)'),
      step('held', 'needs-human', { lastLine: LOGIN, waitingFor: WAIT }),
      step('silent', 'needs-human', {}),
      step('plan', 'succeeded · BLOCKED', {
        needs: 'Which plan?',
        note: 'try 2 asked (--continue, with your answer) — the next tick files it',
      }),
      step('review', 'waiting'),
    ];
    const needs = needsOf(run(steps, ['implement', 'theme']));
    assert.deepEqual(
      needs,
      [
        { step: 'implement', kind: 'asks', needs: 'Which database?' },
        { step: 'held', kind: 'harness', waitingFor: WAIT, lastLine: LOGIN },
        { step: 'silent', kind: 'harness', waitingFor: null, lastLine: null },
      ],
      "silent, blocked by a harness that said nothing, has the harness's need with nothing under it; plan, whose next try a person asked, is out of `waitingOnYou` and has none",
    );
    assert.deepEqual(needsOf(run(steps, [], '2026-09-14T07:00:00.000Z')), []);
    assert.equal(needOf(steps[0], false, false), null, 'asked already: no question to show');
    assert.equal(needOf(steps[2], false, true), null, 'called off: nobody waits for the session');

    assert.deepEqual(
      needs.map(needLine),
      ['implement asks: Which database?', `held is blocked by the harness: ${WAIT.words} · ${LOGIN}`, 'silent is blocked by the harness'],
      'the wait before the last line: it is why the session has not moved',
    );
    assert.deepEqual(needs.map(needText), [
      'asks: Which database?',
      `blocked by the harness: ${WAIT.words} · ${LOGIN}`,
      'blocked by the harness',
    ]);
    for (const line of [...needs.map(needLine), ...needs.map(needText)])
      assert.doesNotMatch(line, /answer it in Claude Code/, 'what a person does about it is in neither: the banner says it');

    assert.deepEqual(
      needs.map(needNodeText),
      ['asks: Which database?', WAIT.words, 'blocked by the harness'],
      "a step's node has one narrow line: it says the wait alone, and every other need as it reads anywhere else",
    );

    const listed = needOf(
      { name: 'held', needs: null, reason: 'AwaitingAnswer', via: 'session', waitingFor: WAIT, approve: null },
      false,
      false,
    );
    assert.deepEqual(listed, { step: 'held', kind: 'harness', waitingFor: WAIT, lastLine: null });
    assert.equal(
      needLine(listed),
      `held is blocked by the harness: ${WAIT.words}`,
      'as the list gives a step the harness blocked, with no last line: the card names the harness and what it waits for, and quotes nothing',
    );
  });
  test("a step at its gate needs its approval, in `wf get runs`'s words, while it waits on you — none once approved or sent back, and none on a run called off; the Decide section offers it nothing, since Approve is in its section", () => {
    const plan = step('plan', 'awaiting approval', { approve: 'approve plan' });
    const steps = [plan, step('implement', 'waiting'), step('theme', 'failed ✗ check (exit 1)')];
    const needs = needsOf(run(steps, ['plan', 'theme']));
    assert.deepEqual(needs, [{ step: 'plan', kind: 'approve', said: 'approve plan' }]);
    assert.equal(needLine(needs[0]), 'approve plan', 'the words name the step already: the card says them as they are');
    assert.equal(needText(needs[0]), 'approve plan', 'the words name the step already: the node says them as they are');
    assert.equal(needOf(plan, false, false), null, 'sent back, the api waits on nobody for it: nothing to approve');
    assert.equal(
      needOf({ ...plan, approve: null }, true, false),
      null,
      'approved, it carries no `approve`: no need the api does not carry',
    );
    assert.deepEqual(needsOf(run(steps, ['plan'], '2026-09-16T22:00:00.000Z')), [], 'nothing on a run called off');
    const ship = step('ship', 'awaiting approval', { approve: 'approve ship' });
    const ending = {
      ...run([step('implement', 'unverified · done'), ship], ['ship']),
      toDecide: {
        kind: 'approve',
        step: 'ship',
        back: ['implement'],
        onto: 'main',
        said: 'Merge it. — wf approve r ship',
        command: 'wf approve r ship',
      } satisfies RunToDecide,
    };
    assert.deepEqual(
      needsOf(ending),
      [],
      "an ending step at its gate is the run's to-decide line, which names it and the command: not asked for twice, as `wf get runs` prints it",
    );
    const both = { ...ending, steps: [...ending.steps, plan], waitingOnYou: ['ship', 'plan'] };
    assert.deepEqual(
      needsOf(both),
      [{ step: 'plan', kind: 'approve', said: 'approve plan' }],
      "another step's own gate, mid-workflow, is still asked for beside it",
    );
    const ahead = {
      ...run(steps, ['plan']),
      toDecide: {
        kind: 'result',
        branches: ['wf/r/implement'],
        said: 'wf/r/implement is ahead of main, and nothing has merged it — wf decide r',
        command: 'wf decide r',
      } satisfies RunToDecide,
    };
    assert.deepEqual(
      needsOf(ahead),
      [{ step: 'plan', kind: 'approve', said: 'approve plan' }],
      'a branch nobody merged names no step, so nothing is left out',
    );
    assert.deepEqual(
      offersOf(run(steps, ['plan', 'theme'])),
      [{ step: 'theme', case: 'try-again', kind: 'retry', recheck: true, unfinished: false, blocking: [] }],
      "a gate's step is answered where its closeout is, not among the answers",
    );
    const note = 'try 2 asked (--continue, with your answer) — the next tick files it';
    const sent = step('plan', 'awaiting approval', {
      note,
      pendingAsk: { act: 'retry', at: '2026-12-25T10:00:00.000Z' },
      asked: { try: 2, mode: 'continue', model: null, message: 'Store it first.', stopFirst: false },
    });
    assert.deepEqual(answersOf(run([sent], [])), [], 'sent back, its try is asked: nothing left to offer');
    assert.equal(sentAt(run([sent], []), 'plan')?.face, 'Send back', 'its button says it was sent back');
    assert.equal(stepAnchor('plan'), 'step-plan');
  });
});

describe('offersOf: what the Decide section offers a step, and nothing on a run held or called off', () => {
  test('what the Decide section offers: an answer to a step that asks, Try again for a refused check — recheck first where it did not finish — or an unsigned step, and approve for a loop out of rounds', () => {
    const steps = [
      step('implement', 'succeeded · BLOCKED', { needs: 'Which database?' }),
      step('quiet', 'succeeded · BLOCKED'),
      step('theme', 'failed ✗ check (exit 1)', {
        check: {
          name: 'check',
          command: 'npm test',
          started: null,
          ended: null,
          taskId: 't-c',
          verdict: EXIT_1,
          unblock: null,
          oomKilled: null,
          refused: null,
        },
      }),
      step('lint', 'failed ✗ check (unfinished)', {
        check: {
          name: 'check',
          command: 'npm run lint',
          started: null,
          ended: null,
          taskId: 't-l',
          verdict: UNFINISHED,
          unblock: null,
          oomKilled: null,
          refused: null,
        },
      }),
      step('docs', 'unsigned'),
      step('notes', 'denied', { denied: { words: 'denied: Write(/tmp/w/notes.md)', calls: ['Write(/tmp/w/notes.md)'], unchecked: [] } }),
      step('unjudged', 'denied', {
        denied: { words: 'not checked: Bash(make)', calls: [], unchecked: [{ call: 'Bash(make)', reason: 'NoVerdict' }] },
      }),
      step('plan', 'succeeded · BLOCKED', {
        needs: 'Which plan?',
        note: 'try 2 asked (--fresh, with your answer) — the next tick files it',
        pendingAsk: { act: 'retry', at: '2026-12-25T10:00:00.000Z' },
        asked: { try: 2, mode: 'fresh', model: null, message: 'The small one.', stopFirst: false },
      }),
      step('review', 'rounds exhausted'),
      step('tokens', 'unverified · done'),
    ];
    const waiting = ['implement', 'quiet', 'theme', 'lint', 'docs', 'notes', 'unjudged', 'review'];
    assert.deepEqual(
      offersOf(run(steps, waiting)),
      [
        { step: 'implement', case: 'answer', kind: 'retry', needs: 'Which database?', questions: [] },
        { step: 'quiet', case: 'answer', kind: 'retry', needs: null, questions: [] },
        { step: 'theme', case: 'try-again', kind: 'retry', recheck: true, unfinished: false, blocking: [] },
        { step: 'lint', case: 'try-again', kind: 'retry', recheck: true, unfinished: true, blocking: [] },
        { step: 'docs', case: 'try-again', kind: 'retry', recheck: false, unfinished: false, blocking: [] },
        { step: 'notes', case: 'denied', kind: 'retry', calls: 'denied: Write(/tmp/w/notes.md)', judged: true },
        { step: 'unjudged', case: 'denied', kind: 'retry', calls: 'not checked: Bash(make)', judged: false },
        { step: 'review', case: 'enough', kind: 'approve' },
      ],
      'a step denied a call under `denials: fail` is offered a try in a new session, with the calls the api named; review, out of rounds, its approval as it stands; plan, its try asked, nothing; and tokens, done, waits on nobody',
    );
    assert.equal(sentAt(run(steps, waiting), 'plan')?.face, 'Answer', "plan's answer is sent: its button says so, and offers nothing");
    assert.equal(sentAt(run(steps, waiting), 'implement'), null, 'none for a step nobody answered');
    assert.equal(sentAt(run(steps, waiting, '2026-09-14T07:00:00.000Z'), 'plan'), null, 'nor on a run called off');
    assert.deepEqual(
      offersOf(run([steps[0]], [])),
      [],
      "a blocked step the api does not name as waiting on you is offered nothing: what waits is the api's word",
    );
    assert.deepEqual(offersOf(run(steps, waiting, '2026-09-14T07:00:00.000Z')), [], 'nothing on a run called off');
    const kinds = (needs: Need[]) => needs.map((n) => n.kind);
    assert.deepEqual(kinds(needsOf(run(steps, waiting))), ['asks'], 'the banner names the step that asks');
  });
  test("a step that signed off blocked asking questions as data is offered them to answer, every field's in the schema's order — and one whose closeout asks in words, none", () => {
    const asking = (title: string) => ({
      title,
      body: 'Why it matters.',
      options: [{ label: 'a', meaning: 'This.' }],
      recommended: 'a',
      multiple: false,
    });
    const closeout = {
      questions: [
        { field: 'open', questions: [asking('Which cut?'), asking('Which name?')] },
        { field: 'later', questions: [asking('When?')] },
      ],
    } as unknown as Step['closeout'];
    const design = step('design', 'succeeded · BLOCKED', { needs: 'Three questions.', closeout });
    const worded = step('spec', 'succeeded · BLOCKED', {
      needs: 'Postgres or MySQL?',
      closeout: { questions: [] } as unknown as Step['closeout'],
    });
    assert.deepEqual(offersOf(run([design, worded], ['design', 'spec'])), [
      {
        step: 'design',
        case: 'answer',
        kind: 'retry',
        needs: 'Three questions.',
        questions: [asking('Which cut?'), asking('Which name?'), asking('When?')],
      },
      { step: 'spec', case: 'answer', kind: 'retry', needs: 'Postgres or MySQL?', questions: [] },
    ]);
  });
  test("a session the harness blocked is offered Continue, whether or not the api names it as waiting on you — and once asked, the note of its try, in the Decide section too; Continue itself is the banner's", () => {
    const held = step('held', 'needs-human', { lastLine: LOGIN });
    const implement = step('implement', 'succeeded · BLOCKED', { needs: 'Which database?' });
    assert.deepEqual(
      offersOf(run([held], [])),
      [{ step: 'held', case: 'continue', kind: 'retry' }],
      "it asked nothing, so the package's `waitingOnYou` does not name it; the package takes a try of it all the same",
    );
    assert.deepEqual(offersOf(run([held], ['held'])), [{ step: 'held', case: 'continue', kind: 'retry' }]);
    assert.deepEqual(offersOf(run([implement, held], ['implement'])), [
      { step: 'implement', case: 'answer', kind: 'retry', needs: 'Which database?', questions: [] },
      { step: 'held', case: 'continue', kind: 'retry' },
    ]);
    assert.deepEqual(answersOf(run([implement, held], ['implement'])), [
      { step: 'implement', case: 'answer', kind: 'retry', needs: 'Which database?', questions: [] },
    ]);
    assert.deepEqual(answersOf(run([held], [])), [], 'no Decide section for it until its try is asked');

    const note = 'try 2 asked (--continue) — stopping its blocked session, then the tick files it';
    const asked = step('held', 'needs-human', {
      lastLine: LOGIN,
      note,
      pendingAsk: { act: 'retry', at: '2026-12-25T10:00:00.000Z' },
      asked: { try: 2, mode: 'continue', model: null, message: null, stopFirst: true },
    });
    assert.deepEqual(offersOf(run([asked], [])), [], 'once asked, nothing is left to offer');
    assert.equal(sentAt(run([asked], []), 'held')?.face, 'Try again', 'its ask is sent, as any');
    assert.deepEqual(
      needsOf(run([asked], [])),
      [{ step: 'held', kind: 'harness', waitingFor: null, lastLine: LOGIN }],
      'the need stays for as long as the harness keeps the session blocked: no tick has stopped it yet',
    );
  });
  test('a torn-down run, whose steps the api names none of as waiting on you, is offered its failed check again by the state of its step', () => {
    const pruned = { at: '2026-09-30T06:00:00.000Z', worktrees: [], artifacts: null, said: 'pruned' };
    const offered = offersOf({
      ...run([step('implement', 'failed ✗ check (exit 1)'), step('review', 'waiting')], []),
      pruned,
    });
    assert.deepEqual(
      offered.map((o) => [o.step, o.case]),
      [['implement', 'try-again']],
    );
  });

  test('REFUSED: no Continue for a session still at work, which the harness did not block, nor for one it blocked on a run called off', () => {
    assert.deepEqual(offersOf(run([step('working', 'running (working)')], [])), []);
    assert.deepEqual(offersOf(run([step('working', 'running (working)')], ['working'])), []);
    const held = step('held', 'needs-human', { lastLine: LOGIN });
    assert.deepEqual(offersOf(run([held], [], '2026-09-14T07:00:00.000Z')), []);
  });
  test('a try the api has just taken, as the board says it until the run is read again: what the tick does next — stopping a blocked session first, where the package says so', () => {
    assert.equal(askedSaid({ try: 2, stopFirst: false }), 'try 2 asked — the next tick files it');
    assert.equal(askedSaid({ try: 3, stopFirst: true }), 'try 3 asked — stopping its blocked session, then the tick files it');
  });
  test('REFUSED: nothing is offered on a run a person holds — not Continue for a session the harness blocked, which the api names whatever waits on you, nor anything the api would still name — since the package refuses every one of these verbs on a held run', () => {
    const holding = {
      at: '2026-09-23T07:00:00.000Z',
      runs: [],
      word: 'held until a-1 succeeds',
      advice: 'wf hold r --off',
      waitingOnYou: false,
    };
    const held = step('held', 'needs-human', {});
    const blocked = step('implement', 'succeeded · BLOCKED', { needs: 'Which database?' });
    assert.equal(
      offersOf(run([held, blocked], ['implement'])).length,
      2,
      'unheld, each is offered: the hold is the only thing refusing them',
    );
    assert.deepEqual(offersOf({ ...run([held, blocked], ['implement']), holding }), []);
    assert.deepEqual(answersOf({ ...run([held, blocked], ['implement']), holding }), []);
    assert.equal(offersOf({ ...run([held], []), holding: null }).length, 1, 'a run nobody holds, `holding: null`, is offered');
  });
});

describe('raiseTo, answersOf, gateOffered: a raise and its answers, and a gate offered only for the words wf get runs asks with', () => {
  test("a raise of a step that signed off blocked asking questions as data carries them, every field's in the schema's order, as an answer does", () => {
    const asking = (title: string) => ({
      title,
      body: 'Why it matters.',
      options: [{ label: 'a', meaning: 'This.' }],
      recommended: null,
      multiple: false,
    });
    const closeout = {
      questions: [
        { field: 'open', questions: [asking('Which cut?')] },
        { field: 'later', questions: [asking('When?')] },
      ],
    } as unknown as Step['closeout'];
    const blocked = {
      by: 'retry' as const,
      above: 1.5,
      said: '$1.50',
      modes: ['continue', 'fresh'] as RetryMode[],
      own: 'blocked' as const,
    };
    const palette = step('palette', 'over budget $1.50 of $1', { raise: blocked, needs: 'Two questions.', closeout });
    const offers = offersOf(run([palette], ['palette']));
    assert.equal(offers.length, 1);
    assert.equal(offers[0].case, 'raise');
    assert.deepEqual(offers[0].case === 'raise' && offers[0].questions, [asking('Which cut?'), asking('When?')]);
  });
  test("a step the api carries a raise for is offered it — with its try, or its loop's round — whatever its word, with its question where it signed off blocked, and whether its check did not finish", () => {
    const byTry = {
      by: 'retry' as const,
      above: 4.25,
      said: '$4.25',
      modes: ['continue', 'fresh', 'recheck'] as RetryMode[],
      own: 'failed (check)' as const,
    };
    const byRound = { by: 'round' as const, above: 2.1, said: '$2.10', modes: [] as RetryMode[], own: null };
    const ended = {
      by: 'retry' as const,
      above: 3.02,
      said: '$3.02',
      modes: ['continue', 'fresh'] as RetryMode[],
      own: 'budget exhausted' as const,
    };
    const blocked = {
      by: 'retry' as const,
      above: 1.5,
      said: '$1.50',
      modes: ['continue', 'fresh'] as RetryMode[],
      own: 'blocked' as const,
    };
    const unfinished = { ...byTry, above: 3.5, said: '$3.50' };
    const steps = [
      step('tokens', 'over budget $4.25 of $3', {
        raise: byTry,
        check: {
          name: 'check',
          command: 'npm test',
          started: null,
          ended: null,
          taskId: 't-c',
          verdict: EXIT_1,
          unblock: null,
          oomKilled: null,
          refused: null,
        },
      }),
      step('review', 'over budget — implement $2.10 of $2', { raise: byRound }),
      step('lint', 'budget exhausted $3.02 of $3', { raise: ended }),
      step('palette', 'over budget $1.50 of $1', { raise: blocked, needs: 'Warm colours, or cool ones?' }),
      step('types', 'failed ✗ check (unfinished)', {
        raise: unfinished,
        check: {
          name: 'check',
          command: 'npm run typecheck',
          started: null,
          ended: null,
          taskId: 't-t',
          verdict: UNFINISHED,
          unblock: null,
          oomKilled: null,
          refused: null,
        },
      }),
    ];
    const worded = steps.map((each) => each.message);
    const raised = [
      {
        step: 'tokens',
        case: 'raise',
        blocking: [],
        kind: 'retry',
        message: worded[0],
        needs: null,
        unfinished: false,
        questions: [],
        ...byTry,
      },
      {
        step: 'review',
        case: 'raise',
        blocking: [],
        kind: 'retry',
        message: worded[1],
        needs: null,
        unfinished: false,
        questions: [],
        ...byRound,
      },
      {
        step: 'lint',
        case: 'raise',
        blocking: [],
        kind: 'retry',
        message: worded[2],
        needs: null,
        unfinished: false,
        questions: [],
        ...ended,
      },
      {
        step: 'palette',
        case: 'raise',
        blocking: [],
        kind: 'retry',
        message: worded[3],
        needs: 'Warm colours, or cool ones?',
        unfinished: false,
        questions: [],
        ...blocked,
      },
      {
        step: 'types',
        case: 'raise',
        blocking: [],
        kind: 'retry',
        message: worded[4],
        needs: null,
        unfinished: true,
        questions: [],
        ...unfinished,
      },
    ];
    assert.deepEqual(
      offersOf(run(steps, ['tokens', 'review', 'lint', 'palette', 'types'])),
      raised,
      "palette, signed off blocked past its budget, keeps its word `over budget` and the closeout's question; types, whose check did not finish past its budget, keeps a check's word and a session refused without the raise all the same",
    );
    assert.deepEqual(
      answersOf(run(steps, ['tokens'])).map((o) => o.case),
      ['raise'],
      'a raise is an answer the Decide section offers',
    );
    assert.deepEqual(
      [raiseTo(4.25), raiseTo(3), raiseTo(2.1), raiseTo(0.004)],
      [5, 4, 3, 1],
      'the first whole dollar above what the package says the cap has to pass: never the amount itself, which it refuses',
    );
  });
  test('REFUSED: no raise for a step past its budget the package takes none of, nor one not waiting on you, nor one whose raise is asked, nor on a run called off — and none for a check that did not finish within its budget', () => {
    const byTry = {
      by: 'retry' as const,
      above: 4.25,
      said: '$4.25',
      modes: ['continue', 'fresh', 'recheck'] as RetryMode[],
      own: 'failed (check)' as const,
    };
    assert.deepEqual(
      offersOf(run([step('implement', 'over budget $2.10 of $2', { raise: null })], ['implement'])),
      [],
      "the loop's target goes again with its looping step's round, whose row that is",
    );
    assert.deepEqual(offersOf(run([step('tokens', 'over budget $4.25 of $3', { raise: byTry })], [])), []);
    const note = 'try 3 asked (--continue, --budget 5) — the next tick files it';
    const asked = step('tokens', 'over budget $4.25 of $3', {
      raise: byTry,
      note,
      pendingAsk: { act: 'retry', at: '2026-12-25T10:00:00.000Z' },
      asked: { try: 3, mode: 'continue', model: null, message: null, stopFirst: false },
    });
    assert.deepEqual(offersOf(run([asked], [])), [], 'once its raise is asked, nothing is left to offer');
    assert.equal(sentAt(run([asked], []), 'tokens')?.face, 'Try again');
    assert.deepEqual(
      offersOf(run([step('tokens', 'over budget $4.25 of $3', { raise: byTry })], ['tokens'], '2026-09-15T07:00:00.000Z')),
      [],
    );
    const lint = step('lint', 'failed ✗ check (unfinished)', {
      raise: null,
      check: {
        name: 'check',
        command: 'npm run lint',
        started: null,
        ended: null,
        taskId: 't-l',
        verdict: UNFINISHED,
        unblock: null,
        oomKilled: null,
        refused: null,
      },
    });
    assert.deepEqual(
      offersOf(run([lint], ['lint'])),
      [{ step: 'lint', case: 'try-again', kind: 'retry', recheck: true, unfinished: true, blocking: [] }],
      'a check that did not finish within its budget: the api carries no raise, and the board offers a try again, its recheck first',
    );
  });
  test("REFUSED: a step's section offers its gate only for the words `wf get runs` asks with — not for a step with none, not for a detail that carries no `approve` at all, and not on a run called off", () => {
    assert.equal(gateOffered({ approve: 'approve plan' }, false), true);
    assert.equal(gateOffered({ approve: null }, false), false, 'approved, sent back, or never gated');
    assert.equal(
      gateOffered({} as Pick<Step, 'approve'>, false),
      false,
      'a field the api did not send: no approval to ask for, and an api that does not send it has no approve route',
    );
    assert.equal(gateOffered({ approve: '' }, false), false);
    assert.equal(gateOffered({ approve: 'approve plan' }, true), false, 'nobody waits for an approval on a run called off');
  });
});

describe('answersAsk: whether the try of a raise answers the question a step asked', () => {
  test('only a step that signed off blocked, never another word nor a round', () => {
    assert.equal(answersAsk('blocked'), true);
    for (const own of ['failed', 'lost', 'over budget', 'budget exhausted', 'failed (check)', 'unsigned'] as const) {
      assert.equal(answersAsk(own), false, own);
    }
    assert.equal(answersAsk(null), false, 'a loop round has no word of its own');
  });
});

describe('modesOf, modeAt: the ways an answer’s box offers under the fixes, and the one it starts on', () => {
  const again = (over: { recheck?: boolean; unfinished?: boolean; blocking?: readonly Blocking[] } = {}) => ({
    step: 'implement',
    case: 'try-again' as const,
    kind: 'retry' as const,
    recheck: true,
    unfinished: false,
    blocking: [],
    ...over,
  });
  const denied = { step: 'implement', case: 'denied', kind: 'retry', calls: null, judged: false } as const;
  test('the check runs again from the box only where no fix runs it, and a denied step starts on a new session', () => {
    assert.deepEqual(modesOf(again()), ['continue', 'fresh', 'recheck']);
    assert.deepEqual(modesOf(again({ recheck: false })), ['continue', 'fresh']);
    assert.deepEqual(modesOf(again({ blocking: [stops('turn', RECHECKS)] })), ['continue', 'fresh']);
    assert.deepEqual(modesOf(again({ blocking: [stops('turn', HINT)] })), ['continue', 'fresh', 'recheck']);
    assert.deepEqual(modesOf(denied), ['fresh', 'continue']);
  });
  test('it starts on the check run again only where the check did not finish and the box offers it', () => {
    assert.equal(modeAt(again()), 'continue');
    assert.equal(modeAt(again({ unfinished: true })), 'recheck');
    assert.equal(modeAt(again({ unfinished: true, blocking: [stops('turn', RECHECKS)] })), 'continue');
    assert.equal(modeAt(denied), 'fresh');
  });
});

describe('the blockers an offer carries', () => {
  const check = (name: string, blocker?: Blocker) => ({
    name,
    command: 'npm test',
    started: null,
    ended: null,
    taskId: null,
    verdict: EXIT_1,
    unblock: 'person' as const,
    oomKilled: null,
    refused: null,
    ...(blocker && { blocker }),
  });
  const blockingIn = (checks: ReturnType<typeof check>[]) =>
    offersOf(run([step('implement', 'failed ✗ check (exit 1)', { check: checks[0], checks })], ['implement'])).map((offer) =>
      'blocking' in offer ? offer.blocking.map((one) => one.check) : null,
    );
  test('every check that can be acted on, and none that passed or is a record', () => {
    const { blocker } = stops('turn', RECHECKS);
    assert.deepEqual(
      blockingIn([check('turn', blocker), check('ci'), check('lint', blocker), check('old', { ...blocker, pressable: false })]),
      [['turn', 'lint']],
    );
  });
  test('a try sent of a step whose check had a fix says Fix it, though its fixes are a record by then; with no fix, Try again', () => {
    const { blocker } = stops('turn', RECHECKS);
    const face = (checks: ReturnType<typeof check>[]) => {
      const pendingAsk = { act: 'retry' as const, at: '2026-12-25T10:00:00.000Z' };
      return sentAt(run([step('implement', 'failed ✗ check (exit 1)', { check: checks[0], checks, pendingAsk })], []), 'implement')?.face;
    };
    assert.equal(face([check('ci'), check('turn', { ...blocker, pressable: false })]), 'Fix it');
    assert.equal(face([check('ci')]), 'Try again');
  });
  test('REFUSED: the word on a check offers nothing by itself', () => assert.deepEqual(blockingIn([check('turn')]), [[]]));
});

describe('a failed step that a loop can take back', () => {
  test('a failed step whose work can go back to a loop is offered the send-back, with why it failed, and no session of its own', () => {
    const sendBack = { step: 'review', command: 'nemia refresh r-1 review --base --message "<what to fix>"' };
    const failed = step('publish', 'failed ✗ check (exit 1)', { note: 'condition tests is False: unit failed.', sendBack });
    assert.deepEqual(offersOf(run([failed], ['publish'])), [
      { step: 'publish', case: 'send-back', blocking: [], kind: 'retry', loop: 'review', said: 'condition tests is False: unit failed.' },
    ]);
    assert.deepEqual(
      offersOf(run([{ ...failed, sendBack: undefined }], ['publish'])).map((o) => o.case),
      ['try-again'],
    );
  });
  test('a step past a loop is offered the send-back for a refused check alone: a session or command that failed none, one over its budget its raise', () => {
    const sendBack = { step: 'review', command: 'nemia refresh r-1 review --base --message "<what to fix>"' };
    const raise = { by: 'retry' as const, above: 4.25, said: '$4.25', modes: ['recheck'] as RetryMode[], own: null };
    const crashed = step('approve', 'failed', { sendBack });
    const over = step('publish', 'failed ✗ check (exit 1)', { sendBack, raise });
    assert.deepEqual(
      offersOf(run([crashed, over], ['approve', 'publish'])).map((o) => [o.step, o.case]),
      [['publish', 'raise']],
    );
  });
});
