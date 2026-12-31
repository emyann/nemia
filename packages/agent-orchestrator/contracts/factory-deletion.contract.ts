/**
 * A factory's delete (agent-orchestrator, src/factory/deletion/deletion.ts): what an ask does (`factoryDeletionAsked`), and what a pass
 * does next of one under way (`factoryDeletionStep`). The ask writes one row, `removing`; a pass reads the store afresh, does one step
 * and asks again, so a delete cut short anywhere goes on from what is left, and the row says `removed` once nothing is.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/**
 * What an ask reads, in the transaction that writes it: whether a delete of the factory is under way and, if so, whether it already
 * cancels; whether any run of the factory is not finished; and whether this ask cancels them.
 */
export type DeletionAskedOf = {
  readonly underway: 'none' | 'waits' | 'cancels';
  readonly unfinished: boolean;
  readonly cancelRuns: boolean;
};

/**
 * What the ask does: the delete starts (`start`); the one under way now cancels what is not finished (`cancelToo`); it is answered as it
 * stands (`already`), so a call sent again changes nothing; or it is refused for the runs not finished (`refused`), nothing written.
 */
export type DeletionAnswer = 'start' | 'cancelToo' | 'already' | 'refused';

const factoryDeletionAskedSpec = spec<(asked: DeletionAskedOf) => DeletionAnswer>({
  ensures: {
    unfinishedRefused: {
      description: 'A delete not yet under way is refused exactly where a run is not finished and nobody asked to cancel it',
      condition: ({ input: [{ underway, unfinished, cancelRuns }], output }) =>
        (output === 'refused') === (underway === 'none' && unfinished && !cancelRuns),
    },
    startsOnce: {
      description: 'A delete starts exactly where none is under way and no unfinished run stands against it',
      condition: ({ input: [{ underway, unfinished, cancelRuns }], output }) =>
        (output === 'start') === (underway === 'none' && (!unfinished || cancelRuns)),
    },
    cancelCanBeAddedLater: {
      description: 'A delete under way that does not cancel does so once asked to, and nothing takes the cancelling back',
      condition: ({ input: [{ underway, cancelRuns }], output }) => (output === 'cancelToo') === (underway === 'waits' && cancelRuns),
    },
  },
});

/** `factoryDeletionAsked`'s type, which `src/factory/deletion/deletion.ts` takes. */
export type FactoryDeletionAsked = Implementation<typeof factoryDeletionAskedSpec>;

/** What is left of a factory being deleted, as a pass reads it before each step. */
export type DeletionLeft = {
  /** Whether the delete cancels the runs not finished. */
  readonly cancelRuns: boolean;
  /** Whether a run is not finished and nobody has called it off. */
  readonly uncancelled: boolean;
  /** Whether a run is finished and this pass has not tried to remove it. */
  readonly removable: boolean;
  /** Whether a run is still there that this pass can do nothing more for: called off and settling, or its removal refused. */
  readonly waitedOn: boolean;
  /** Whether the factory's own row is there. */
  readonly factoryThere: boolean;
  /** Whether anything of the factory outside its row is there: its secrets, its folder. */
  readonly leftovers: boolean;
};

/**
 * The next step: call off a run not finished (`cancelRun`), remove a finished one (`removeRun`), leave the rest to a later pass (`wait`),
 * drop the factory's row, its kept files given their new place in the same write (`removeFactory`), take its secrets and its folder away
 * (`clear`), or say the delete is over (`done`).
 */
export type DeletionStep = 'cancelRun' | 'removeRun' | 'wait' | 'removeFactory' | 'clear' | 'done';

/** Whether any run of the factory is still there. */
const runsLeft = (left: DeletionLeft) => left.uncancelled || left.removable || left.waitedOn;

const factoryDeletionStepSpec = spec<(left: DeletionLeft) => DeletionStep>({
  ensures: {
    cancelsOnlyWhereAsked: {
      description: 'A run is called off exactly where the delete cancels and one is neither finished nor called off, before any other step',
      condition: ({ input: [left], output }) => (output === 'cancelRun') === (left.cancelRuns && left.uncancelled),
    },
    finishedRunsGo: {
      description: 'A finished run is removed once none is left to call off, another still settling or not',
      condition: ({ input: [left], output }) => (output === 'removeRun') === (left.removable && !(left.cancelRuns && left.uncancelled)),
    },
    waitsOnRunsAlone: {
      description: 'A pass stops for a later one exactly where runs are left and it can neither call off nor remove one',
      condition: ({ input: [left], output }) =>
        (output === 'wait') === (runsLeft(left) && !left.removable && !(left.cancelRuns && left.uncancelled)),
    },
    factoryAfterItsRuns: {
      description: "The factory's row goes exactly where it is there and no run of it is",
      condition: ({ input: [left], output }) => (output === 'removeFactory') === (left.factoryThere && !runsLeft(left)),
    },
    folderAfterTheRow: {
      description: "The factory's secrets and folder go exactly where they are there, its row and its runs gone",
      condition: ({ input: [left], output }) => (output === 'clear') === (left.leftovers && !left.factoryThere && !runsLeft(left)),
    },
  },
});

/** `factoryDeletionStep`'s type, which `src/factory/deletion/deletion.ts` takes. */
export type FactoryDeletionStep = Implementation<typeof factoryDeletionStepSpec>;
