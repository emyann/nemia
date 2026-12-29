/**
 * What the run of a part of a split is on now (`partOn`, proved by contracts/part-on.contract.ts), off what its status says of its steps.
 * Pure.
 */
import type { PartOnOf, PartStep } from '../../contracts/part-on.contract.ts';

/** Something of the step runs on this machine: its session, once started, or a command of its check. */
const runs = ({ reason, queued, checking }: PartStep) => (reason === 'Checking' ? checking === 'command' : reason === 'Running' && !queued);

/** Work of the step's own is held back: its session waits to start or is paused, or a command of its check has yet to start. */
const heldBack = ({ reason, queued, checking }: PartStep) =>
  reason === 'Checking' ? checking === null || checking === 'start' : reason === 'Paused' || queued;

/**
 * What the run of a part is on: `work` while something of it runs on this machine, `condition` once all that is left of what it has
 * started is a condition another writes, null for anything else.
 * @param steps The run's steps, each by its reason, whether a task of it waits to start and what its checks are on.
 */
export const partOn: PartOnOf = (steps) => {
  if (steps.some(runs)) return 'work';
  if (steps.some(heldBack)) return null;
  return steps.some((step) => step.reason === 'Checking' && step.checking === 'condition') ? 'condition' : null;
};
