/**
 * What the run of a part of a split is on now (`partOn`, src/run-status/part-on.ts), the word a join serves of the part as `on`: whether
 * something of the run runs on this machine, or whether all that is left of what it has started is a condition somebody else writes. A
 * run's steps may stand side by side, so the word is of them all: what runs is said first, since it holds memory and processor here; and a
 * condition only where no work of the run's own is held back before it, as a step's own word says it (`checkingOn`,
 * contracts/checking-on.contract.ts). Neither for a run that waits on a person, on another run or for room, or that is over.
 *
 * It reads what the run's status says of each step, never a step's name, nor a condition's.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { CheckingOn, PartOn, StepReason } from 'objects';

/**
 * A step of the part's run as this choice reads it: its reason, whether a task of it waits to start (`queued`), and what its checks are on
 * (`checking`), null for a step under none.
 */
export type PartStep = { readonly reason: StepReason; readonly queued: boolean; readonly checking: CheckingOn | null };

/** Something of the step runs on this machine: its session, once started, or a command of its check. */
const runs = (s: PartStep) => (s.reason === 'Running' && !s.queued) || (s.reason === 'Checking' && s.checking === 'command');

/** The step's check waits on a condition another writes, and on nothing of the step's own. */
const awaits = (s: PartStep) => s.reason === 'Checking' && s.checking === 'condition';

/** Work of the step's own is held back: its session waits to start or is paused, or a command of its check has yet to start. */
const heldBack = (s: PartStep) =>
  s.reason === 'Paused' || (s.reason === 'Checking' ? s.checking === 'start' || s.checking === null : s.queued);

const partOnSpec = spec<(steps: readonly PartStep[]) => PartOn | null>({
  ensures: {
    workExactlyWhileSomethingRunsHere: {
      description: 'A part is on work exactly while a session or a check’s command of its run runs on this machine',
      condition: ({ input: [steps], output }) => (output === 'work') === steps.some(runs),
    },
    aConditionExactlyWhenNoWorkOfItsOwnIsLeft: {
      description: 'A part is on a condition exactly when a step of its run awaits one, and no work of the run runs or is held back',
      condition: ({ input: [steps], output }) =>
        (output === 'condition') === (steps.some(awaits) && !steps.some(runs) && !steps.some(heldBack)),
    },
  },
});

/** `partOn`'s type, which src/run-status/part-on.ts takes. */
export type PartOnOf = Implementation<typeof partOnSpec>;
