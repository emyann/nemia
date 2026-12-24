/**
 * Where a change filed to a factory stands (`factoryApply`, src/lib/api/factoryApply.ts), off the factory's object as the api answers
 * it: what the board draws from the press that filed an upgrade or an add-on until the daemon's pass has merged it. It is Kubernetes' own
 * reading: a spec whose `metadata.generation` the controller has not observed (`status.observedGeneration`) is still being applied, and
 * once it has, the `Applied` condition says how it ended. A factory made from no template has no controller, and nothing to wait for.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** What of a factory's object says where its last change stands. */
export type FactoryApplyRead = {
  /** Whether it is made from a template, the factories the controller brings to their spec. */
  readonly templated: boolean;
  /** The count of changes to its spec (`metadata.generation`). */
  readonly generation: number;
  /** The generation the controller last read (`status.observedGeneration`), null where its status names none. */
  readonly observed: number | null;
  /** The status of its `Applied` condition, null where the controller has written none. */
  readonly applied: 'True' | 'False' | null;
};

/**
 * Where it stands: `applying`, the controller has not read the last change; `held`, it has and left the factory as it was, a conflict or
 * a broken workflow in the way; `applied`, nothing is out.
 */
export type FactoryApply = 'applying' | 'held' | 'applied';

/** Whether the controller has never written of this factory: no generation read, no condition. */
const unread = (read: FactoryApplyRead) => read.observed === null && read.applied === null;

/** Whether the controller's last read is of an older spec than the one filed. */
const behind = (read: FactoryApplyRead) => read.observed !== null && read.observed < read.generation;

const factoryApplySpec = spec<(read: FactoryApplyRead) => FactoryApply>({
  requires: ({ input: [read] }) =>
    Number.isInteger(read.generation) &&
    read.generation >= 1 &&
    (read.observed === null || (Number.isInteger(read.observed) && read.observed >= 0)),
  ensures: {
    applyingUntilObserved: {
      description: 'A change is still being applied exactly where a templated factory has a spec its controller has not read',
      condition: ({ input: [read], output }) => (output === 'applying') === (read.templated && (unread(read) || behind(read))),
    },
    heldOnceReadAndNotApplied: {
      description: 'A change is held exactly where the controller has read it and says the template is not applied',
      condition: ({ input: [read], output }) => (output === 'held') === (read.templated && !behind(read) && read.applied === 'False'),
    },
    handMadeWaitsForNothing: {
      description: 'A factory made from no template never shows a change under way',
      condition: ({ input: [read], output }) => (read.templated ? true : output === 'applied'),
    },
  },
});

/** `factoryApply`'s type, which src/lib/api/factoryApply.ts takes. */
export type FactoryApplyOf = Implementation<typeof factoryApplySpec>;
