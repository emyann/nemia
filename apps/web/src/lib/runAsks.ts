/**
 * What a run asks of a person, a line each, as the top of its page lists them (`AsksOfYou`) and a step's node says one (`PartAsks` at
 * S): what there is to decide about its result, then each step whose part asks (`asksOf`), in the run's order, by what it asks — its
 * gate, its harness's wait, its questions, its need, the calls denied it, what it waits for, what stops it, else the answer
 * its state waits for; last, each ask that is sent and not picked up. The forms that answer each are in the step's own part; these
 * lines only name and point. Pure.
 */
import { needNodeText, needOf } from './asks.ts';
import { blockingOf } from './blocking.ts';
import { toDecideOf } from './factory.ts';
import { gateNodeLine, gateOfStep } from './gate.ts';
import type { RunDetail, StepView } from './runView.ts';
import { sentOf } from './sent.ts';
import { asksOf, waitsOnYou } from './stepPart.ts';
import { stepState } from './status.ts';
import { PERSON } from './words.ts';

/** What a line asks: the run's result to decide, else what its step asks, in the order `askOf` reads them. */
const RUN_ASK_KINDS = ['decide', 'gate', 'harness', 'questions', 'needs', 'denied', 'waiting', 'stop', 'offer', 'sent'] as const;

/** What a line of the run's asks asks. */
type RunAskKind = (typeof RUN_ASK_KINDS)[number];

/** One line of what the run asks: its kind, the step it is of (none for a result with no step), and its words. */
export type RunAsk = { kind: RunAskKind; step: string | null; line: string };

/** What a step's part asks, as its model has it. */
type Asks = Exclude<ReturnType<typeof asksOf>, 'none'>;

/** A count of questions in words. */
const questionsSaid = (n: number) => `asks ${n} question${n === 1 ? '' : 's'}`;

/**
 * What the step `step` of `run` asks (`asks`), in one line and its kind: its gate's, its harness's wait, the questions its closeout asks,
 * its need, the calls denied it, what it waits for, what stops it; else what its state means to a person.
 * @param run The run's detail.
 * @param step The step asked about, one of the run's.
 * @param asks What the step's part asks (`asksOf`), never none.
 */
export function askOf(run: RunDetail, step: StepView, asks: Asks) {
  const gate = gateOfStep(run, step);
  if (gate) return { kind: 'gate', line: gateNodeLine(gate) } satisfies { kind: Exclude<RunAskKind, 'decide'>; line: string };
  const need = needOf(step, run.waitingOnYou.includes(step.name), run.cancelledAt !== null);
  if (need?.kind === 'harness')
    return { kind: 'harness', line: needNodeText(need) } satisfies { kind: Exclude<RunAskKind, 'decide'>; line: string };
  const questions = asks.questions.reduce((n, a) => n + a.questions.length, 0);
  if (questions > 0)
    return { kind: 'questions', line: questionsSaid(questions) } satisfies { kind: Exclude<RunAskKind, 'decide'>; line: string };
  if (need)
    return { kind: need.kind === 'approve' ? 'gate' : 'needs', line: needNodeText(need) } satisfies {
      kind: Exclude<RunAskKind, 'decide'>;
      line: string;
    };
  if (asks.denied) return { kind: 'denied', line: asks.denied.words } satisfies { kind: Exclude<RunAskKind, 'decide'>; line: string };
  if (asks.waitingFor)
    return { kind: 'waiting', line: asks.waitingFor.words } satisfies { kind: Exclude<RunAskKind, 'decide'>; line: string };
  if (asks.needs) return { kind: 'needs', line: asks.needs } satisfies { kind: Exclude<RunAskKind, 'decide'>; line: string };
  const [stop] = blockingOf(step);
  if (stop) return { kind: 'stop', line: stop.blocker.message } satisfies { kind: Exclude<RunAskKind, 'decide'>; line: string };
  return { kind: 'offer', line: PERSON[stepState(step, run.cancelledAt !== null, run.holding != null)].meaning } satisfies {
    kind: Exclude<RunAskKind, 'decide'>;
    line: string;
  };
}

/**
 * The steps whose closeout a line of the run's asks may read: those the run says wait on you, and those whose state waits on a person.
 * @param run The run's detail, read alone.
 */
export const askingStepsOf = (run: RunDetail) =>
  run.steps
    .filter((step) => run.waitingOnYou.includes(step.name) || waitsOnYou(stepState(step, run.cancelledAt !== null, run.holding != null)))
    .map((step) => step.name);

/**
 * What an ask waits by, from a read to the next: its step, whatever it asks of the person, or the run's result where it has none.
 * @param ask One line of the run's asks.
 */
export const waitKeyOf = (ask: RunAsk) => ask.step ?? '';

/**
 * What of the run's asks waits on the person now (`waitKeyOf`): each but an ask that is sent, which waits on the run.
 * @param asks The run's asks (`runAsksOf`).
 */
export const waitKeysOf = (asks: readonly RunAsk[]) => asks.filter((ask) => ask.kind !== 'sent').map(waitKeyOf);

/**
 * Every line the run asks, top to bottom: what there is to decide about its result (`toDecide`), linked to its step where it is a
 * step's approval; then each step whose part asks, in the run's order, but the step the first line names already and a join none of whose
 * parts stopped, whose own words say how it stands; then each ask that is sent (`sentOf`), until the run picks it up. None on a run
 * called off: nobody waits for an answer any more.
 * @param run The run's detail, the steps `askingStepsOf` names opened (`useStepsRead`).
 */
export function runAsksOf(run: RunDetail) {
  if (run.cancelledAt !== null) return [] satisfies RunAsk[];
  const sent = sentOf(run);
  const isSent = (step: string | null) => sent.some((one) => one.step === step);
  const read = toDecideOf(run);
  const decide = read?.kind === 'approve' && isSent(read.step) ? null : read;
  const decided = decide?.kind === 'approve' ? decide.step : null;
  const top: RunAsk[] = decide ? [{ kind: 'decide', step: decided, line: decide.said }] : [];
  const held = run.holding != null;
  return [
    ...top,
    ...run.steps.flatMap((step) => {
      if (step.name === decided || (step.join && blockingOf(step).length === 0) || isSent(step.name)) return [] satisfies RunAsk[];
      const asks = asksOf(step, stepState(step, false, held), run.waitingOnYou.includes(step.name));
      return (asks === 'none' ? [] : [{ step: step.name, ...askOf(run, step, asks) }]) satisfies RunAsk[];
    }),
    ...sent.map(({ step, said }) => ({ kind: 'sent' as const, step, line: said })),
  ] satisfies RunAsk[];
}
