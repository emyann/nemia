/**
 * The ways out of a step that stops on a person for itself (`stepWays`, proved by contracts/step-ways.contract.ts), and the blocker they
 * are served on (`stepBlocker`): why it stopped, and each way as a remedy. What the run takes is asked of the refusals each command's
 * handler asks (`waysTaken`), so a way offered is one accepted. Pure.
 */
import { ACT_WORDS, type Act, type Blocker, remediesServed, type Remedy, type StepBlock } from 'objects';
import type { StepWay, StepWaysOf, WaysTaken } from '../../contracts/step-ways.contract.ts';
import { isRemoteHarness } from '../harness/harness.ts';
import { refusedCallsOf } from '../keys/index.ts';
import { budgetWord } from '../money/money.ts';
import type { StepStatus } from '../record/record.ts';
import { allowHint, deniedSaid, type RetryHow, retryRefusal, signoffWhy, type StepRaise, stepRaise } from '../retry/index.ts';
import { acceptAsk, roundAsk } from '../round/round.ts';
import { capOf, loopOver, raiseOf, roundOf, spentWord } from '../status/status.ts';
import { stepMeaningOf } from '../step-meaning/step-meaning.ts';
import { isOmitted } from '../omitted/omitted.ts';
import type { StepSpec } from '../step/step.ts';
import type { AssessRead } from '../tick/assess.ts';

/** `way` alone where it is offered, else nothing. */
const where = (offered: boolean, way: StepWay) => (offered ? [way] : []) satisfies readonly StepWay[];

/**
 * The ways out offered of those the run takes, the one that keeps the most work first.
 * @param taken What the run takes of the step now.
 */
export const stepWays: StepWaysOf = (taken) => [
  ...where(taken.recheck, 'recheck'),
  ...where(taken.again, 'again'),
  ...where(taken.again && taken.session, 'tell'),
  ...where(taken.round, 'round'),
  ...where(taken.approve, 'approve'),
  ...where(taken.sendBack, 'send-back'),
  ...where(taken.fresh && (taken.session || !taken.again), 'fresh'),
  ...where(taken.ruled, 'allow'),
];

/** Why a step in each word stops for itself; a word left out stops for nothing, or for what has presses of its own. */
const BLOCKS: Readonly<Partial<Record<StepStatus, StepBlock>>> = {
  denied: 'Denied',
  unsigned: 'Unsigned',
  failed: 'Failed',
  lost: 'Failed',
  stopped: 'Stopped',
  'over budget': 'OverBudget',
  'budget exhausted': 'BudgetExhausted',
  exhausted: 'AwaitingRound',
};

/** What stands under a step's budget is no stop of its own: a gate, or a check, which says its own ways out. */
const elsewhere = (own: StepStatus) => {
  const { atGate, checkFailed } = stepMeaningOf(own);
  return atGate || checkFailed;
};

/** What the harness refused the step's current try. */
const refusedOf = ({ run, spendOf }: AssessRead, step: StepSpec) => {
  const taskId = run.steps[step.name]?.taskId;
  return refusedCallsOf(taskId ? spendOf(taskId) : undefined);
};

/** What the run says of a try of `step` as it stands: whether it takes the one asked `how`, by its handler's own refusal. */
const takes = (step: StepSpec, read: AssessRead) => (how: RetryHow) => {
  const { steps, run, phaseOf, signedOff, asked, verdictOf, asks, spendOf, checkKillOf, tipOf } = read;
  return (
    retryRefusal(steps, run, step.name, how, phaseOf, signedOff, asked, verdictOf, asks, () => false, spendOf, checkKillOf, tipOf) === null
  );
};

/**
 * What the run takes of a step as it stands: each command asked of its handler's own refusal, with an amount above the floor where the
 * step's cap has to be raised first.
 * @param step The step.
 * @param read The one read of the run.
 * @param own How the step ended on its own work, its budget aside.
 * @param raise The raise a try or a round has to carry, or null.
 * @param loop The loop the step's work can be sent back to, or null.
 */
function waysTaken(step: StepSpec, read: AssessRead, own: StepStatus, raise: StepRaise | null, loop: string | null) {
  const { steps, run, phaseOf, signedOff, asked, verdictOf, spendOf, roundAsks } = read;
  const amount = raise === null ? undefined : raise.above + 1;
  const taken = takes(step, read);
  const tried = (mode: 'continue' | 'fresh') => taken({ mode, ...(amount === undefined ? {} : { budget: amount }) });
  const loops = step.loop !== undefined;
  return {
    recheck: taken({ mode: 'recheck' }),
    again: tried('continue'),
    fresh: tried('fresh'),
    round: loops && !('refusal' in roundAsk(steps, run, step.name, phaseOf, signedOff, asked, roundAsks, spendOf, amount, verdictOf)),
    approve: loops && !('refusal' in acceptAsk(steps, run, step.name, 'why', phaseOf, signedOff, asked, roundAsks, spendOf, verdictOf)),
    sendBack: loop !== null,
    session: step.run === undefined && !isRemoteHarness(step.harness),
    ruled: stepMeaningOf(own).deniedACall && refusedOf(read, step).denied.length > 0,
  } satisfies WaysTaken;
}

/**
 * The remedy that sends the work of a loop back with what to fix, where a step past it failed.
 * @param runId The run.
 * @param loop The looping step whose loop does the work again.
 */
export const sendBackRemedy = (runId: string, loop: string) =>
  ({
    name: 'Send the work back with what to fix',
    acts: [
      {
        command: 'refresh',
        args: { runId: { value: runId }, step: { value: loop }, base: { value: true }, message: { open: 'what to fix' } },
      },
    ],
  }) satisfies Remedy;

/** What another try of work that keeps no session is called: there is nothing to go on from. */
const RUN_AGAIN = ['Run it again', 'Raise its budget and run it again'] as const;

/** The name of each way a command takes, beside the raise its command asks for where there is one. */
const NAMES: Readonly<Record<Exclude<StepWay, 'allow' | 'send-back'>, readonly [plain: string, raised: string]>> = {
  recheck: ['Run its check on the work as it stands', 'Run its check on the work as it stands'],
  again: ['Go on from where it stopped', 'Raise its budget and go on'],
  tell: ['Go on with a note', 'Raise its budget and go on with a note'],
  round: ['Go round once more', 'Raise the budget and go round once more'],
  approve: ['Approve the work as it stands', 'Approve the work as it stands'],
  fresh: ['Try again in a new session', 'Raise its budget and try in a new session'],
};

/** The command of each way but the two that are not the step's own. */
function actOf(way: keyof typeof NAMES, runId: string, step: string, raised: boolean) {
  const at: Act['args'] = { runId: { value: runId }, step: { value: step } };
  const cap: Act['args'] = raised ? { budget: { open: 'amount' } } : {};
  const acts: Readonly<Record<typeof way, Act>> = {
    recheck: { command: 'retry', args: { ...at, mode: { value: 'recheck' } } },
    again: { command: 'retry', args: { ...at, ...cap } },
    tell: { command: 'retry', args: { ...at, ...cap, message: { open: 'note' } } },
    round: { command: 'retry', args: { ...at, round: { value: true }, ...cap } },
    approve: { command: 'approve', args: { ...at, message: { open: 'reason' } } },
    fresh: { command: 'retry', args: { ...at, mode: { value: 'fresh' }, ...cap } },
  };
  return acts[way];
}

/** What the steps of a loop over their cap have cost, as a sentence goes on: empty where none is. */
const loopSpent = (step: StepSpec, { steps, run, spendOf }: AssessRead) =>
  (step.loop === undefined ? [] : loopOver(steps, step, run, spendOf))
    .map((o) => `${o.name} has cost ${spentWord(o.spent)} of its ${budgetWord(o.cap)} budget`)
    .join(', and ');

/** How a step ended on its own work, in words. */
function endedWords(step: StepSpec, own: StepStatus, read: AssessRead) {
  const { run, spendOf, verdictOf } = read;
  const work = step.run === undefined ? 'session' : 'command';
  const exit = step.run === undefined ? undefined : verdictOf(step.name);
  const cap = raiseOf(step, run, spendOf);
  const words: Readonly<Partial<Record<StepStatus, () => string>>> = {
    denied: () => deniedSaid(refusedOf(read, step)),
    unsigned: () => signoffWhy(run.steps[step.name], 'its session ended without the closeout it was asked for'),
    failed: () => (typeof exit === 'number' ? `its command exited ${exit}` : `its ${work} failed`),
    lost: () => `the engine no longer has its ${work}`,
    stopped: () => `its ${work} was stopped`,
    'budget exhausted': () =>
      cap === undefined
        ? 'its session was ended at its budget'
        : `its session was ended at its ${budgetWord(cap.cap)} budget, having cost ${spentWord(cap.spent)}`,
    exhausted: () => `it asked for round ${roundOf(run, step.name) + 1}, and its ${capOf(step)} rounds are spent`,
  };
  return words[own]?.() ?? null;
}

/** Why the step stops, in one sentence: how it ended, then what it or its loop has cost where that holds it. */
function stopMessage(step: StepSpec, { status, own }: { status: StepStatus; own: StepStatus }, read: AssessRead) {
  const { run, spendOf } = read;
  const loop = loopSpent(step, read);
  const over = stepMeaningOf(status).budget === 'over';
  const spent = over ? raiseOf(step, run, spendOf) : undefined;
  const cost = loop || (spent ? `its tries have cost ${spentWord(spent.spent)} of its ${budgetWord(spent.cap)} budget` : '');
  const ended = endedWords(step, own, read) ?? (loop ? `it asked for round ${roundOf(run, step.name) + 1}` : null);
  const said = [ended, cost].filter(Boolean).join(', and ');
  return `${said.charAt(0).toUpperCase()}${said.slice(1)}.`;
}

/**
 * What stops a step that signed off on a question, beside the question: the failed check of the try before it, where the run takes it
 * again on the work as it stands, which costs no session. Undefined where it does not: the step is answered, and nothing else.
 */
const askBlocker = (step: StepSpec, read: AssessRead, namespace: string) =>
  takes(step, read)({ mode: 'recheck' })
    ? ({
        reason: 'CheckFailed',
        message: 'The check of the try before it did not pass, and its branch has not moved since.',
        remedies: remediesServed(
          ACT_WORDS,
          [{ name: NAMES.recheck[0], acts: [actOf('recheck', read.run.id, step.name, false)] }],
          namespace,
        ),
        pressable: true,
      } satisfies Blocker as Blocker)
    : undefined;

/**
 * What a step that stops on a person for itself answers as a blocker, or undefined where nothing of its own stops it, or the run takes no
 * command of it now, or the run goes on without it (`omitted`): a step at its gate is answered, one on its question too,
 * beside what its failed check still offers (`askBlocker`),
 * and one on a check has the check's own.
 * @param step The step.
 * @param stood Its word, and how it ended on its own work, its budget aside.
 * @param read The one read of the run, which each command's refusal is asked on.
 * @param at The namespace the remedies are served in, and the loop the step's work can be sent back to, null where there is none.
 */
export function stepBlocker(
  step: StepSpec,
  stood: { readonly status: StepStatus; readonly own: StepStatus },
  read: AssessRead,
  at: { readonly namespace: string; readonly loop: string | null },
) {
  if (isOmitted(stood.status)) return undefined;
  if (stepMeaningOf(stood.own).asks) return askBlocker(step, read, at.namespace);
  const { steps, run, phaseOf, signedOff, asked, verdictOf, spendOf } = read;
  const reason = BLOCKS[stood.status];
  if (reason === undefined || elsewhere(stood.own)) return undefined;
  const raise = stepRaise(step, run, steps, { phaseOf, closeoutOf: signedOff, askedCloseout: asked, verdictOf }, spendOf);
  const taken = waysTaken(step, read, stood.own, raise, at.loop);
  const ways = stepWays(taken);
  if (ways.every((way) => way === 'allow')) return undefined;
  const remedies = ways.map((way) => {
    if (way === 'allow')
      return {
        name: 'Allow the call in a new run',
        hint: allowHint(refusedOf(read, step), step, { cwd: run.steps[step.name]?.workspace, runId: run.id }),
      } satisfies Remedy;
    if (way === 'send-back') return sendBackRemedy(run.id, at.loop ?? step.name);
    const names = way === 'again' && !taken.session ? RUN_AGAIN : NAMES[way];
    return { name: names[raise === null ? 0 : 1], acts: [actOf(way, run.id, step.name, raise !== null)] } satisfies Remedy;
  });
  return {
    reason,
    message: stopMessage(step, stood, read),
    remedies: remediesServed(ACT_WORDS, remedies, at.namespace),
    pressable: true,
  } satisfies Blocker as Blocker;
}
