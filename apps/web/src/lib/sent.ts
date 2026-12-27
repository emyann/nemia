/**
 * A person's ask the run has not picked up yet (`pendingAsk`), as the board draws it wherever it offered the act: the step, and what
 * is said beside it. Which step has one is the api's word. Pure.
 */
import type { RunView } from './api/judged.ts';
import { PERSON } from './words.ts';

/** A step as its sent ask is read off it. */
type SentStep = Pick<RunView['steps'][number], 'name' | 'pendingAsk'>;

/** A run as its sent asks are read off it: nothing is picked up on one called off, and a held one says its hold. */
type SentRun = Pick<RunView, 'cancelledAt'> & { holding?: RunView['holding']; steps: readonly SentStep[] };

/** An ask that is sent: its step, and what it means. */
export type Sent = { step: string; said: string };

/**
 * Whether the step `step` has an ask of a person's the run has not picked up yet.
 * @param steps The run's steps, each with its ask.
 * @param step The step's name.
 */
export const isSent = (steps: readonly { readonly name: string; readonly pendingAsk?: object | undefined }[], step: string) =>
  steps.some((one) => one.name === step && one.pendingAsk !== undefined);

/**
 * The asks of `run` that are sent and not picked up, a step each, in the run's order.
 * @param run The run: its steps with their asks, its calling off and its hold.
 */
export const sentOf = (run: SentRun) =>
  (run.cancelledAt !== null || run.holding != null
    ? []
    : run.steps
        .filter((step) => step.pendingAsk !== undefined)
        .map((step) => ({ step: step.name, said: PERSON['answer-sent'].meaning }))) satisfies Sent[];

/**
 * The ask of the step `step` of `run` that is sent and not picked up, or null where none is.
 * @param run The run: its steps with their asks, its calling off and its hold.
 * @param step The step's name.
 */
export const sentAt = (run: SentRun, step: string) => sentOf(run).find((sent) => sent.step === step) ?? null;
