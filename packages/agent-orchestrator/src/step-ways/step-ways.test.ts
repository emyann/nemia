/**
 * Each fix a stopped step offers, handed back to the refusal its command asks: accepted, for every way a step stops on a person. Which ways
 * are offered of those the run takes is proved (contracts/step-ways.contract.ts); this holds the wiring, that what is offered is what the
 * run takes, and that no fix is lost on its way out.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { ACT_WORDS, actWith, type Blocker, type ServedAct } from 'objects';
import type { Closeout } from '../closeout/closeout.ts';
import type { RefusedCalls } from '../keys/index.ts';
import type { Run, TaskPhase } from '../record/record.ts';
import { retryRefusal, type RetryMode } from '../retry/index.ts';
import { acceptAsk, roundAsk } from '../round/round.ts';
import type { SpendOf } from '../status/status.ts';
import type { StepSpec } from '../step/step.ts';
import type { AssessRead } from '../tick/assess.ts';
import { signoffWhy } from '../retry/index.ts';
import { aRead, run, step, stopOf } from '../../test/assessed.ts';

const said = (output?: object) =>
  ({ outcome: 'done', summary: 's', artifacts: [], needs: undefined, ...(output ? { output } : {}) }) as Closeout;
/** What each task cost in dollars, and what the harness refused it. */
const spends = (usd: Record<string, number>, refused: Partial<RefusedCalls> = {}, budgetEnded = false) =>
  ((id) =>
    id in usd ? { usd: usd[id], measured: 1, unmeasured: 0, budgetEnded, denied: [], unchecked: [], ...refused } : undefined) as SpendOf;

const ONE: StepSpec[] = [{ ...step('implement'), denials: 'fail' }, step('review', ['implement'])];
const CAPPED: StepSpec[] = [{ ...step('implement'), budget: 3 }, step('review', ['implement'])];
const LOOP: StepSpec[] = [step('implement'), { ...step('review', ['implement']), loop: 'implement', rounds: 1 }, step('ship', ['review'])];
const CAPPED_LOOP: StepSpec[] = [{ ...LOOP[0], budget: 3 }, { ...LOOP[1], rounds: 3 }, LOOP[2]];
const looped = run({ implement: 't1', review: 'r1', ship: null });
const again = (name: string) => (name === 'review' ? said({ findings: [], again: true }) : said());

type Row = {
  why: string;
  steps: StepSpec[];
  of?: string;
  phase?: TaskPhase;
  signedOff?: (name: string) => Closeout | undefined;
  spendOf?: SpendOf;
  record?: Run;
  reason: Blocker['reason'];
  floor?: number;
  fixes: number;
};

const rows: Row[] = [
  { why: 'denied by a rule', steps: ONE, spendOf: spends({ t1: 1 }, { denied: ['Bash(pytest)'] }), reason: 'Denied', fixes: 4 },
  {
    why: 'a call refused unchecked',
    steps: ONE,
    spendOf: spends({ t1: 1 }, { unchecked: [{ call: 'Bash(make)', why: 'no verdict' }] as unknown as RefusedCalls['unchecked'] }),
    reason: 'Denied',
    fixes: 3,
  },
  { why: 'no sign-off', steps: ONE, signedOff: () => undefined, reason: 'Unsigned', fixes: 3 },
  { why: 'a failed session', steps: ONE, phase: 'failed', signedOff: () => undefined, reason: 'Failed', fixes: 3 },
  { why: 'a stopped session', steps: ONE, phase: 'stopped', signedOff: () => undefined, reason: 'Stopped', fixes: 3 },
  {
    why: 'past its budget, unsigned',
    steps: CAPPED,
    signedOff: () => undefined,
    spendOf: spends({ t1: 4 }),
    reason: 'OverBudget',
    floor: 4,
    fixes: 3,
  },
  {
    why: 'cut off at its budget',
    steps: CAPPED,
    phase: 'failed',
    signedOff: () => undefined,
    spendOf: spends({ t1: 3.02 }, {}, true),
    reason: 'BudgetExhausted',
    floor: 3.02,
    fixes: 3,
  },
  { why: 'out of rounds', steps: LOOP, of: 'review', record: looped, signedOff: again, reason: 'AwaitingRound', fixes: 2 },
  {
    why: 'a round held on a budget',
    steps: CAPPED_LOOP,
    of: 'review',
    record: looped,
    signedOff: again,
    spendOf: spends({ t1: 4, r1: 1 }),
    reason: 'OverBudget',
    floor: 4,
    fixes: 1,
  },
];

const valueOf = (act: ServedAct, key: string) => {
  const arg = act.args[key];
  return arg !== undefined && 'value' in arg ? arg.value : undefined;
};

/** Why the run would not take `act` now, as the handler of its command judges it; null where it would. */
const refusalOf = (read: AssessRead, act: ServedAct) => {
  const { steps, run: r, phaseOf, signedOff, asked, verdictOf, asks, spendOf, checkKillOf, tipOf, roundAsks } = read;
  const at = String(valueOf(act, 'step'));
  const budget = valueOf(act, 'budget') as number | undefined;
  const words = valueOf(act, 'message') as string | undefined;
  if (act.command === 'approve') {
    const taken = acceptAsk(steps, r, at, words, phaseOf, signedOff, asked, roundAsks, spendOf, verdictOf);
    return 'refusal' in taken ? taken.refusal : null;
  }
  assert.equal(act.command, 'retry');
  if (valueOf(act, 'round')) {
    const taken = roundAsk(steps, r, at, phaseOf, signedOff, asked, roundAsks, spendOf, budget, verdictOf);
    return 'refusal' in taken ? taken.refusal : null;
  }
  const how = {
    mode: (valueOf(act, 'mode') ?? 'continue') as RetryMode,
    ...(budget === undefined ? {} : { budget }),
    ...(words === undefined ? {} : { message: words }),
  };
  return retryRefusal(steps, r, at, how, phaseOf, signedOff, asked, verdictOf, asks, () => false, spendOf, checkKillOf, tipOf);
};

describe('every fix a stop offers is one the run takes, once its open arguments are given', () => {
  for (const { why, steps, of = 'implement', phase = 'succeeded', signedOff = () => said(), spendOf, record, reason, floor, fixes } of rows)
    test(why, () => {
      const read = aRead(steps, record ?? run({ implement: 't1', review: null }), {
        phaseOf: (id) => (id === 't1' ? phase : 'succeeded'),
        signedOff,
        asked: () => true,
        verdictOf: () => undefined,
        ...(spendOf ? { spendOf } : {}),
      });
      const stop = stopOf(read, of);
      assert.equal(stop?.reason, reason);
      const { remedies, message } = stop.blocker;
      assert.equal(remedies.length, fixes, JSON.stringify(remedies));
      assert.doesNotMatch(message, /nemia /, 'the message says why, never a command');
      for (const act of remedies.flatMap((r) => ('acts' in r ? r.acts : []))) {
        const asksAmount = 'budget' in act.args;
        if (floor !== undefined) assert.ok(asksAmount, `${act.line} would be refused with no amount`);
        const filled = actWith(ACT_WORDS, act, {
          ...(asksAmount ? { budget: (floor ?? 0) + 1 } : {}),
          ...('message' in act.args ? { message: 'a reason' } : {}),
        });
        assert.equal(refusalOf(read, filled as ServedAct), null, act.line);
      }
    });
});

test('a step whose work is not handed off stops on why, and so is its try refused while the run asks one itself', () => {
  const why = "it is on another run's branch: switch it back";
  const record = run({ implement: 't1', review: null });
  record.steps.implement = { ...record.steps.implement, handOffRefused: { taskId: 't1', message: why } };
  const over = { phaseOf: () => 'succeeded' as const, signedOff: () => said(), asked: () => true, verdictOf: () => undefined };
  const stop = stopOf(aRead(ONE, record, over), 'implement');
  assert.equal(stop?.reason, 'Unsigned');
  assert.ok(stop.blocker.message.includes(why), stop.blocker.message);
  const due = signoffWhy(record.steps.implement, 'no closeout');
  assert.ok(due.includes(why), due);
});
