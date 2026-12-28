/**
 * What each check of a step serves as its move (`unblock`) and whose memory ended it (`oomKilled`), read off its task's view
 * (`checksIn`): a kill of the machine's, a policy's `FailStep`, a plain exit, a pass, and a condition written False under a policy; and
 * what blocks with its ways out (`blocker`): Nemia's own, the writer's in their place, and none of a check that blocks nothing. And what
 * a step's line of the feed says of it (`blockersSaid`).
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { blockersSaid, checksIn, type TryRead } from './checks.verb.ts';
import type { Views } from '../summary/reads.verb.ts';
import type { Run } from '../record/record.ts';
import type { StepSpec } from '../step/step.ts';

const GI = 1024 ** 3;
const FAIL_ONE = { rules: [{ action: 'FailStep', onExitCodes: { operator: 'In', values: [1] } }] } as const;

/** A check task's view, settled `settled`, its one attempt exiting `exitCode`, with `memory` where the kernel killed one. */
const viewOf = (settled: 'failed' | 'succeeded', exitCode: number, memory?: Record<string, number>) =>
  ({
    phase: settled,
    state: {
      brief: 'b',
      settled,
      attempts: [{ startedAt: '2026-01-01T00:00:00Z', endedAt: '2026-01-01T00:01:00Z', exitCode, ...(memory ? { memory } : {}) }],
    },
  }) as unknown as Views extends ReadonlyMap<string, infer V> ? V : never;

const stepOf = (extra: Partial<StepSpec>) => ({ name: 'implement', check: 'npm test', ...extra }) as unknown as StepSpec;

/** The first try of a run, waiting on a person, with nothing written of its conditions. */
const FIRST: TryRead = {
  try: 1,
  conditions: undefined,
  offered: { runId: 'r-1', namespace: 'shop', current: true, waitsOnPerson: true, pastCap: false, loop: null },
};

/** The served check of a step whose one check ran as `view`. */
const served = (view: ReturnType<typeof viewOf>, extra: Partial<StepSpec> = {}) => {
  const [check] = checksIn(stepOf(extra), { taskId: 'r-1-implement-check' }, new Map([['r-1-implement-check', view]]), new Map(), FIRST);
  return { unblock: check?.unblock, oomKilled: check?.oomKilled };
};

describe('a command check serves the move that unblocks it, and whose memory ran out', () => {
  test('a kill of the machine, under the limit the cgroup never reached: recheck, the machine’s', () =>
    assert.deepEqual(served(viewOf('failed', 137, { limitBytes: 8 * GI, peakBytes: 3 * GI, oomKills: 1, oom: 0 })), {
      unblock: 'recheck',
      oomKilled: 'machine',
    }));
  test('a kill at the check’s own limit: its limit', () =>
    assert.equal(served(viewOf('failed', 137, { limitBytes: 4 * GI, peakBytes: 4 * GI, oomKills: 1 })).oomKilled, 'limit'));
  test('an exit its policy names FailStep: a person', () =>
    assert.deepEqual(served(viewOf('failed', 1), { checkFailurePolicy: FAIL_ONE }), { unblock: 'person', oomKilled: null }));
  test('a plain exit: the step is tried again', () => assert.deepEqual(served(viewOf('failed', 1)), { unblock: 'retry', oomKilled: null }));
  test('a check that passed unblocks nothing', () => assert.deepEqual(served(viewOf('succeeded', 0)), { unblock: null, oomKilled: null }));
});

describe('a condition written False serves the move retries: reads, the step’s policy on its check’s exit included', () => {
  const written = (unblock?: 'recheck' | 'retry' | 'person') =>
    ({
      ...FIRST,
      conditions: {
        ci: {
          step: 'implement',
          name: 'ci',
          try: 1,
          by: null,
          status: 'False',
          message: 'red',
          at: '2026-01-01T00:00:00Z',
          transitionedAt: '2026-01-01T00:00:00Z',
          ...(unblock ? { unblock } : {}),
        },
      },
    }) satisfies TryRead;
  const conditional = (extra: Partial<StepSpec>, unblock?: 'recheck' | 'retry' | 'person') =>
    checksIn(
      stepOf({ check: undefined, checks: [{ name: 'ci', condition: 'ci', after: [] }], ...extra }),
      { taskId: 'r-1-implement-ci', tasks: { ci: 'r-1-implement-ci' } },
      new Map([['r-1-implement-ci', viewOf('failed', 1)]]),
      new Map(),
      written(unblock),
    )[0]?.unblock;
  test('with no policy, and no word of its writer: the step is tried again', () => assert.equal(conditional({}), 'retry'));
  test('a policy that names its check’s exit FailStep: a person, as retries: leaves it', () =>
    assert.equal(conditional({ checkFailurePolicy: FAIL_ONE }), 'person'));
  test('its writer’s word: what it says', () => assert.equal(conditional({}, 'recheck'), 'recheck'));
});

describe('a check that did not pass serves what blocks and the ways out of it', () => {
  const failed = new Map([['r-1-implement-check', viewOf('failed', 1)]]);
  const filed = { taskId: 'r-1-implement-check' };
  const linesOf = (check: ReturnType<typeof checksIn>[number] | undefined) =>
    check?.blocker?.remedies.map((r) => ('acts' in r ? r.acts.map((a) => a.line) : r.hint));

  test('a command that failed: the step tried again first, then its check, each a command whole', () => {
    const [check] = checksIn(stepOf({}), filed, failed, new Map(), FIRST);
    assert.equal(check?.blocker?.reason, 'CheckFailed');
    assert.deepEqual(linesOf(check), [['nemia retry r-1 implement'], ['nemia retry r-1 implement --recheck']]);
    assert.equal(check?.blocker?.pressable, true);
  });
  test('a step at its cap: another try asks the new one', () => {
    const [check] = checksIn(stepOf({}), filed, failed, new Map(), { ...FIRST, offered: { ...FIRST.offered, pastCap: true } });
    assert.deepEqual(linesOf(check)?.[0], ["nemia retry r-1 implement --budget '<amount>'"]);
  });
  test('a command that passed blocks nothing', () => {
    const [check] = checksIn(stepOf({}), filed, new Map([['r-1-implement-check', viewOf('succeeded', 0)]]), new Map(), FIRST);
    assert.equal(check && 'blocker' in check, false);
  });

  const waits = stepOf({
    check: undefined,
    waitsFor: ['ci', 'pushed'],
    checks: ['ci', 'pushed'].map((c) => ({ name: c, condition: c })),
  } as never);
  const written = (remedies?: NonNullable<TryRead['conditions']>[string]['remedies']) =>
    ({
      ...FIRST,
      conditions: {
        ci: {
          step: 'implement',
          name: 'ci',
          try: 1,
          status: 'False',
          message: 'No release label.',
          at: '2026-01-01T00:00:00Z',
          transitionedAt: '2026-01-01T00:00:00Z',
          by: null,
          ...(remedies === undefined ? {} : { remedies }),
        },
      },
    }) satisfies TryRead;
  const label = {
    name: 'Label it',
    acts: [{ command: 'label', args: { resource: { value: 'runs/r-1' }, labels: { choice: ['release=minor', 'release=patch'] } } }],
  };

  test('a wait node: its check run again alone, named where the node has others, and nothing of the one not written', () => {
    const [ci, pushed] = checksIn(waits, undefined, new Map(), new Map(), written());
    assert.deepEqual(linesOf(ci), [['nemia retry r-1 implement --recheck --check ci']]);
    assert.equal(ci?.blocker?.message, 'No release label.');
    assert.equal(pushed && 'blocker' in pushed, false);
  });
  test('a condition written False with no message: that it says nothing, and never how its check’s task ended, which ran nothing', () => {
    const { ci } = written().conditions;
    const [check] = checksIn(waits, undefined, new Map(), new Map(), { ...FIRST, conditions: { ci: { ...ci, message: '' } } });
    assert.equal(check?.blocker?.reason, 'CheckFailed');
    assert.match(check?.blocker?.message ?? '', /written False/);
    assert.doesNotMatch(check?.blocker?.message ?? '', /unfinished/);
  });
  test('its writer’s ways out in place of Nemia’s, one whose command is no more left out', () => {
    const gone = { name: 'Gone', acts: [{ command: 'no-such-command', args: {} }] };
    const [ci] = checksIn(waits, undefined, new Map(), new Map(), written([gone, label]));
    assert.deepEqual(linesOf(ci), [["nemia label runs/r-1 '<release=minor|release=patch>'"]]);
    const [left] = checksIn(waits, undefined, new Map(), new Map(), written([gone]));
    assert.deepEqual(linesOf(left), [['nemia retry r-1 implement --recheck --check ci']]);
  });
  test('an earlier try: what was written for it, a record that offers nothing, and no condition where none was written', () => {
    const offered = { ...FIRST.offered, current: false, waitsOnPerson: false };
    const [ci, pushed] = checksIn(waits, undefined, new Map(), new Map(), { ...written([label]), offered });
    assert.deepEqual([ci?.condition?.message, ci?.blocker?.pressable], ['No release label.', false]);
    assert.equal(pushed && 'condition' in pushed, false);
  });
});

describe('a waiting step’s line of the feed says what blocks it, each reason whole with the name of the first way out', () => {
  const START = '2026-01-01T00:00:00Z';
  const SAID = 'The build runs.\n\nIt is queued behind another.';
  const condition = (status: 'False' | 'Unknown', extra: object = {}) => ({
    step: 'implement',
    name: 'ci',
    try: 1,
    status,
    message: SAID,
    at: START,
    transitionedAt: START,
    by: null,
    ...extra,
  });
  const runOf = (step: object) => ({ id: 'r-1', steps: { implement: step } }) as unknown as Run;
  const waitsOnCi = (extra: Partial<StepSpec> = {}) =>
    stepOf({ check: undefined, checks: [{ name: 'ci', condition: 'ci', after: [] }], ...extra });

  test('two failed checks are two, in the step’s order', () => {
    const tasks = { lint: 'r-1-lint', unit: 'r-1-unit' };
    const step = stepOf({
      check: undefined,
      checks: [
        { name: 'lint', run: 'npm run lint', after: [] },
        { name: 'unit', run: 'npm test', after: [] },
      ],
    });
    const views = new Map(Object.values(tasks).map((id) => [id, viewOf('failed', 1)]));
    const said = blockersSaid(runOf({ check: { taskId: 'r-1-lint', tasks } }), step, views, undefined, []);
    assert.deepEqual(
      said.map(({ reason, remedy }) => [reason, remedy]),
      [
        ['CheckFailed', 'Try the step again'],
        ['CheckFailed', 'Try the step again'],
      ],
    );
    assert.match(said[0]?.message ?? '', /lint/);
    assert.match(said[1]?.message ?? '', /unit/);
  });
  test('a condition Unknown past its hour is its whole message, with no fix; within it, nothing', () => {
    const run = runOf({ conditions: { ci: condition('Unknown', { reason: 'Queued' }) } });
    const start = Date.parse(START);
    assert.deepEqual(blockersSaid(run, waitsOnCi(), new Map(), start + 3_600_000, []), [{ reason: 'Queued', message: SAID }]);
    assert.deepEqual(blockersSaid(run, waitsOnCi(), new Map(), start + 60_000, []), []);
    const [silent] = blockersSaid(
      runOf({ conditions: { ci: condition('Unknown', { message: '' }) } }),
      waitsOnCi(),
      new Map(),
      start * 2,
      [],
    );
    assert.match(silent?.message ?? '', /\bci\b/);
  });
  test('a condition written False names the same fix before its check’s task ends and after, under a policy on its exit', () => {
    const step = waitsOnCi({ checkFailurePolicy: FAIL_ONE });
    const run = runOf({ check: { taskId: 'r-1-ci', tasks: { ci: 'r-1-ci' } }, conditions: { ci: condition('False') } });
    const said = blockersSaid(run, step, new Map(), undefined, []);
    assert.deepEqual(said, blockersSaid(run, step, new Map([['r-1-ci', viewOf('failed', 1)]]), undefined, []));
    assert.deepEqual(said, [{ reason: 'CheckFailed', message: SAID, remedy: 'Check again once it is mended' }]);
  });
});
