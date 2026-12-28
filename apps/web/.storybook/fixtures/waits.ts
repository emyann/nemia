/**
 * What a step waits on, a state each, as the api serves it (`WAITING`): a condition whose writer gave a state, met or refused, one that
 * gave none, one not written yet, the four reasons its command is offered to be written by hand, and one whose words are long. Then a
 * step and a run whose checks wait on one: `waitingStep` and `waitingRun`.
 */
import type { ConditionByHand, Run } from 'objects';
import { waitLineOf } from '@/lib/waitLine';
import { TARGET_RUNS } from './runs';
import { CODES, conditionCheck, type ConditionSaid, stepOf, tryOf } from './steps';

const BUILD = { subject: 'build 142', link: 'https://builds.example.com/acme/shop/builds/142' };
const RUNNING = {
  reason: 'Running',
  message: `The unit and page tests of build 142 at 0a1b2c3d4e5f are still at work: ${BUILD.link}`,
  ...BUILD,
} satisfies ConditionSaid;

/** `RUNNING` with its offer to write it by hand, for `reason`. */
const offered = (reason: ConditionByHand['reason'], message: string) =>
  ({
    ...RUNNING,
    byHand: {
      reason,
      program: reason === 'Absent' ? null : 'test-watch',
      message,
      command: 'nemia condition shop-the-basket-keeps-its-items-lgll design tests --status True',
    },
  }) satisfies ConditionSaid;

/** Each state of a wait: the condition's status, and what its writer said with it. */
const STATES = {
  running: ['Unknown', RUNNING],
  met: ['True', { ...RUNNING, reason: 'Passed', message: 'Every test of build 142 passed.' }],
  refused: ['False', { ...RUNNING, reason: 'Failed', message: 'Two page tests of build 142 failed: basket and checkout.' }],
  plain: ['Unknown', { reason: null, message: 'waiting for the deploy to finish. It began at noon and takes about ten minutes.' }],
  unwritten: [null, undefined],
  down: ['Unknown', offered('Down', 'its last run failed: read why with the program')],
  pending: ['Unknown', offered('Pending', 'the daemon has not started it yet')],
  absent: ['Unknown', offered('Absent', 'add a program that writes it')],
  overdue: ['Unknown', offered('Overdue', 'its writer runs, and has not decided it')],
  long: [
    'Unknown',
    {
      reason: 'WaitingForTheSlowestOfTheRunners',
      subject: 'build 142 of the storefront on the release branch',
      link: `${BUILD.link}/attempts/3/logs/the-storefront-and-the-basket-and-the-checkout-of-the-release-branch`,
      message: `The logs are at ${BUILD.link}/attempts/3/logs/the-storefront-and-the-basket-and-the-checkout-of-the-release-branch and nothing in them failed yet.`,
    },
  ],
} as const satisfies Record<string, readonly ['True' | 'False' | 'Unknown' | null, ConditionSaid | undefined]>;

/** A state of a wait, by its name. */
export type WaitState = keyof typeof STATES;

/** The check that waits on the condition at `state`. */
const checkAt = (state: WaitState) => {
  const [status, said] = STATES[state];
  return conditionCheck(state === 'long' ? 'the-tests-of-every-storefront-and-basket' : 'tests', status, said);
};

/** The condition at `state` as `ConditionLine` takes it. */
export const lineAt = (state: WaitState) => {
  const { condition } = checkAt(state);
  return { line: waitLineOf(condition.name, condition), byHand: ('byHand' in condition && condition.byHand) || null };
};

/** The codes of a step whose check waits on the condition at `state`: waiting on a person past the hour, else being checked. */
const codesAt = (state: WaitState) =>
  state === 'overdue'
    ? ({ phase: 'waiting', reason: 'AwaitingCondition', status: 'blocked', message: 'awaiting condition' } as const)
    : ({ phase: 'running', reason: 'Checking', status: 'running', message: 'checking', checking: 'condition' } as const);

/** A step that signed off and whose check waits on the condition at `state`, as its run's page has it. */
export const waitingStep = (state: WaitState) => {
  const check = checkAt(state);
  const { status: _, ...codes } = codesAt(state);
  return { ...stepOf(CODES.checking, [tryOf(1, CODES.checking, true, null)]), ...codes, checks: [check], check };
};

/** `step` with nothing of it running: what its check's command held is gone, and so is what it was on. */
const settled = ({ inUse: _, checking: __, ...step }: Run['status']['steps'][number]) => step;

/** A run whose step waits on the condition at `state`, on a person where it is past the hour. */
export const waitingRun = (state: WaitState) => {
  const run = TARGET_RUNS.lgll;
  const check = checkAt(state);
  const steps = run.status.steps.map((step) =>
    step.reason === 'Checking' ? { ...settled(step), ...codesAt(state), checks: [check], check } : step,
  );
  const yours = state === 'overdue' ? { waitingOnYou: ['land'], moving: false, state: 'waiting' as const } : {};
  return { ...run, status: { ...run.status, ...yours, steps } } satisfies Run;
};
