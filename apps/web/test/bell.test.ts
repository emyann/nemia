/**
 * Home's list of what waits on you (src/lib/bell.ts): the rows of the runs that wait on a person across every factory, in what order,
 * what each waits for and where its row opens. Which runs wait is the api's to say (`bellRows` filters none): the rows
 * are read here over the board's own rule (`waitsOnYou`), which the pages still on the whole list keep.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import type { RunView } from '../src/lib/api/judged.ts';
import { blocked, listedStep, summary } from './run.fixture.ts';
import { bellHash, bellRows } from '../src/lib/bell.ts';
import { waitsOnYou } from '../src/lib/factory.ts';

/** A run of the default factory with a step per name in `steps`, nobody waited on, and `extra` over it. */
const run = (id: string, extra: Partial<RunView> = {}, steps: readonly string[] = ['plan', 'build', 'ship']) =>
  summary([], {
    id,
    brief: `# ${id}'s brief\n\nMore.`,
    createdAt: '2026-10-01T00:00:00.000Z',
    startedAt: '2026-10-01T00:00:00.000Z',
    steps: steps.map((name, i) => listedStep(name, 'waiting', i, { taskId: `t-${name}` })),
    ...extra,
  }) satisfies RunView;

/** A run whose second step waits at its gate. */
const atGate = (id: string, extra: Partial<RunView> = {}) => {
  const base = run(id, {
    status: 'awaiting approval',
    moving: false,
    waitingOnYou: ['build'],
    waitingOnYouWords: ['approve build'],
  });
  return {
    ...base,
    steps: base.steps.map((step) => (step.name === 'build' ? { ...step, approve: 'approve build' } : step)),
    ...extra,
  } satisfies RunView;
};

/** The bell's rows of those of `runs` the board's own rule says wait on a person. */
const bellRuns = (runs: readonly RunView[]) => bellRows(runs.filter(waitsOnYou));

/** A hold on a run until `p` lands: one a person lifts alone when `onYou`. */
const holdOn = (onYou: boolean) =>
  ({
    at: '2026-10-01T00:00:00.000Z',
    runs: [{ run: 'p', missing: onYou, cancelledAt: null, failed: false, released: false }],
    word: onYou ? 'held until p succeeds (no such run)' : 'held until p succeeds',
    blockers: [],
    message: 'wf hold r --off',
    waitingOnYou: onYou,
  }) satisfies RunView['holding'];

/** What a run started after `p` waits on: a run that never lands without a person when `onYou`. */
const waitOn = (onYou: boolean) =>
  ({
    runs: [{ run: 'p', missing: false, cancelledAt: onYou ? '2026-10-01T00:00:00.000Z' : null, failed: false }],
    word: onYou ? 'waiting on p (cancelled)' : 'waiting on p',
    blockers: [],
    message: 'nothing to decide yet',
    waitingOnYou: onYou,
  }) satisfies RunView['waiting'];

describe("bellRows, bellHash: the rows of Home's list of what waits on you, their order, what each waits for and where it opens", () => {
  test('REFUSED: a run held until a run that may still succeed waits on nobody, and is not on the bell', () => {
    const held = run('held', { holdUntil: ['p'], holding: holdOn(false) });
    assert.equal(bellRuns([held]).length, 0);
    const lifted = run('stuck', { holdUntil: ['p'], holding: holdOn(true) });
    assert.deepEqual(
      bellRuns([held, lifted]).map((row) => [row.run, row.waitsFor]),
      [['stuck', ['held until p succeeds (no such run)']]],
      'a hold only a person lifts is',
    );
  });
  test('REFUSED: a cancelled run waits on nobody, whatever its steps last said', () => {
    assert.equal(bellRuns([atGate('gone', { cancelledAt: '2026-10-02T00:00:00.000Z' })]).length, 0);
    assert.equal(bellRuns([atGate('here')]).length, 1, 'the same run not cancelled is on the bell');
  });
  test('REFUSED: a finished run whose branch nobody merged is the floor’s to decide, not the bell’s', () => {
    const unmerged = run('done', {
      status: 'succeeded',
      moving: false,
      toDecide: { kind: 'result', branches: ['wf/done/ship'], said: 'merge or drop wf/done/ship', command: 'git merge wf/done/ship' },
    });
    assert.equal(bellRuns([unmerged]).length, 0);
  });
  test('a run waiting on a run that never lands without a person is on the bell, with its word; one that may still land is not', () => {
    const never = run('never', { after: ['p'], waiting: waitOn(true), moving: false });
    const may = run('may', { after: ['p'], waiting: waitOn(false) });
    assert.deepEqual(
      bellRuns([never, may]).map((row) => [row.run, row.waitsFor]),
      [['never', ['waiting on p (cancelled)']]],
    );
  });
  test("REFUSED: a row's gate is the step that waits at its gate, wherever it stands, and its hash is that step's section", () => {
    const [row] = bellRuns([atGate('r-g')]);
    assert.equal(row.gate, 'build');
    assert.equal(bellHash(row), 'step-build');
    assert.deepEqual(row.waitsFor, ['approve build']);
    assert.equal(row.title, "r-g's brief");
  });
  test('a run that asks and is at no gate opens its page at its top, and says each step by name where the api gives no words', () => {
    const asks = run('asks', { status: 'failed', moving: false, waitingOnYou: ['plan'] });
    const [row] = bellRuns([asks]);
    assert.equal(row.gate, null);
    assert.equal(bellHash(row), undefined);
    assert.deepEqual(row.waitsFor, ['plan']);
  });
  test('a run stopped on a check opens at that step, with the whole of why and the name of its first fix', () => {
    const base = run('stopped', { status: 'failed', moving: false, waitingOnYou: ['plan', 'build'] });
    const why = 'Two jobs failed.\n\ntest: a total of no lines is 0';
    const steps = base.steps.map((step) => (step.name === 'build' ? blocked(step, why, 'Check again') : step));
    const [row] = bellRuns([{ ...base, steps }]);
    assert.deepEqual(row.blocks, [{ step: 'build', message: why, fix: 'Check again' }]);
    assert.equal(bellHash(row), 'step-build');
  });
  test('REFUSED: a run at an approval opens at its approval, whatever stops a step before it', () => {
    const base = atGate('both');
    const [row] = bellRuns([
      { ...base, steps: base.steps.map((step) => (step.name === 'plan' ? blocked(step, 'It failed.', null) : step)) },
    ]);
    assert.equal(row.gate, 'build');
    assert.deepEqual(row.blocks, [{ step: 'plan', message: 'It failed.', fix: null }], 'and still says what stops the other');
  });
  test('each check of a step that stops it is said, and none that can no longer be acted on, nor of a step whose answer is sent', () => {
    const base = run('checks', { status: 'failed', moving: false, waitingOnYou: ['build'] });
    const checkOf = (message: string, pressable = true) =>
      blocked(listedStep('build', 'failed ✗ check (exit 1)', 1), message, null, pressable).check;
    const having = (extra: Partial<RunView['steps'][number]>) => [
      { ...base, steps: base.steps.map((step) => (step.name === 'build' ? { ...step, ...extra } : step)) },
    ];
    const checks = [checkOf('one'), checkOf('gone', false), checkOf('two')];
    const saidOf = (runs: readonly RunView[]) => bellRuns(runs)[0].blocks.map(({ message }) => message);
    assert.deepEqual(saidOf(having({ check: checks[0], checks })), ['one', 'two']);
    assert.deepEqual(saidOf(having({ check: checks[1] })), []);
    assert.deepEqual(saidOf(having({ check: checks[0], pendingAsk: { act: 'retry', at: '2026-10-02T00:00:00.000Z' } })), []);
  });
  test('REFUSED: the bell lists its runs oldest first, whatever order the api answers', () => {
    const newer = atGate('b-new', { createdAt: '2026-10-03T00:00:00.000Z' });
    const older = atGate('a-old', { createdAt: '2026-10-01T00:00:00.000Z' });
    const middle = atGate('c-mid', { createdAt: '2026-10-02T00:00:00.000Z' });
    assert.deepEqual(
      bellRuns([newer, middle, older]).map((row) => row.run),
      ['a-old', 'c-mid', 'b-new'],
    );
  });
  test('REFUSED: the bell lists every run it is handed: which runs wait is the api’s to say, and no rule of the board drops one', () => {
    const called = atGate('called', { cancelledAt: '2026-10-02T00:00:00.000Z' });
    const quiet = run('quiet');
    assert.deepEqual(
      bellRows([called, quiet]).map((row) => row.run),
      ['called', 'quiet'],
    );
  });
  test('a row names its factory: the one the run names, or default for one naming none', () => {
    assert.deepEqual(
      bellRuns([atGate('d'), atGate('n', { factory: 'nemia' })]).map((row) => row.factory),
      ['default', 'nemia'],
    );
  });
});
