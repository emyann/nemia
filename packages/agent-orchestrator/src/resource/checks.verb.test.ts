/**
 * What each check of a step serves as its move (`unblock`) and whose memory ended it (`oomKilled`), read off its task's view
 * (`checksIn`): a kill of the machine's, a policy's `FailStep`, a plain exit, a pass, and a condition written False under a policy.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { checksIn } from './checks.verb.ts';
import type { Views } from '../summary/reads.verb.ts';
import type { StepRecord } from '../record/record.ts';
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

/** The served check of a step whose one check ran as `view`. */
const served = (view: ReturnType<typeof viewOf>, extra: Partial<StepSpec> = {}) => {
  const [check] = checksIn(stepOf(extra), { taskId: 'r-1-implement-check' }, new Map([['r-1-implement-check', view]]), new Map());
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
      conditions: {
        ci: {
          status: 'False',
          message: 'red',
          at: '2026-01-01T00:00:00Z',
          transitionedAt: '2026-01-01T00:00:00Z',
          ...(unblock ? { unblock } : {}),
        },
      },
    }) as unknown as StepRecord;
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
