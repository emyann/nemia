/**
 * A person's ask the run has not picked up yet (`pendingAsk`), as the board draws it wherever it offered the act: the step, the verb on the
 * face of the button that was pressed, and what is said beside it. Which step has one is the api's word. Pure.
 */
import type { RunView } from './api/judged.ts';
import { fixedBy } from './blocking.ts';
import { waitActionOf } from './waitAction.ts';
import { waitOf } from './runWords.ts';
import { OFFERS, PERSON, WAIT_ACTIONS } from './words.ts';

/** The verb of work gone back to a loop, or to the step at its gate. */
const SEND_BACK = OFFERS['send-back'].button;

/** A step as its sent ask is read off it: its codes, its check, and the ask. */
type SentStep = Pick<RunView['steps'][number], 'name' | 'phase' | 'reason' | 'on' | 'via' | 'verdict' | 'pendingAsk'> &
  Partial<Pick<RunView['steps'][number], 'check' | 'checks'>>;

/** A run as its sent asks are read off it: nothing is picked up on one called off, and a held one says its hold. */
type SentRun = Pick<RunView, 'cancelledAt'> & { holding?: RunView['holding']; steps: readonly SentStep[] };

/** An ask that is sent: its step, the verb that was pressed, and what it means. */
export type Sent = { step: string; face: string; said: string };

/**
 * Whether the step `step` has an ask of a person's the run has not picked up yet.
 * @param steps The run's steps, each with its ask.
 * @param step The step's name.
 */
export const isSent = (steps: readonly { readonly name: string; readonly pendingAsk?: object | undefined }[], step: string) =>
  steps.some((one) => one.name === step && one.pendingAsk !== undefined);

/**
 * The verb a sent ask was pressed by: Approve for an approval, Send back for work gone back to a loop or to the step at
 * its gate, Fix it where a check that stopped it has a fix, else the verb the step's wait offers, which its codes still say.
 */
const faceOf = ({ pendingAsk, ...step }: SentStep) => {
  if (pendingAsk?.act === 'approve') return WAIT_ACTIONS.approve.face;
  if (pendingAsk?.act === 'round' || pendingAsk?.act === 'merge') return SEND_BACK;
  const action = waitActionOf(waitOf({ cancelledAt: null, holding: null, waiting: null, waitingOnYou: [step.name], steps: [step] }));
  if (action?.verb === 'approve') return SEND_BACK;
  if (action) return WAIT_ACTIONS[action.verb].face;
  return fixedBy(step) ? WAIT_ACTIONS.fix.face : OFFERS['try-again'].button;
};

/**
 * The asks of `run` that are sent and not picked up, a step each, in the run's order.
 * @param run The run: its steps with their asks, its calling off and its hold.
 */
export const sentOf = (run: SentRun) =>
  (run.cancelledAt !== null || run.holding != null
    ? []
    : run.steps
        .filter((step) => step.pendingAsk !== undefined)
        .map((step) => ({ step: step.name, face: faceOf(step), said: PERSON['answer-sent'].meaning }))) satisfies Sent[];

/**
 * The ask of the step `step` of `run` that is sent and not picked up, or null where none is.
 * @param run The run: its steps with their asks, its calling off and its hold.
 * @param step The step's name.
 */
export const sentAt = (run: SentRun, step: string) => sentOf(run).find((sent) => sent.step === step) ?? null;
