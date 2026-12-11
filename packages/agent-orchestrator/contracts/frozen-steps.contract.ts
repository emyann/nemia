/**
 * Where a run's steps are read from (agent-orchestrator, src/steps/steps.ts). A run's record names its parsed steps by the digest of
 * their content (`stepsFiles`), kept once in the frozen store (`<WF_ROOT>/frozen/<hex>/steps.json`), never in the record itself.
 *
 * A record that names none is read from its workflow's folder as the folder stands, but only while the run has filed nothing: a run
 * that has filed keeps the steps it was filed on, so its steps are never taken from a folder anybody may have edited since. The laws
 * speak of the verdict, never of how the store is read.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** A run as the read of its steps sees it: whether its record names frozen steps, and whether any step of it has filed. */
export type StepsHeld = { readonly frozen: boolean; readonly filed: boolean };

/**
 * Where a run's steps are read from: the frozen store (`frozen`), the workflow's folder as it stands (`folder`), or nowhere, the run
 * refused (`refused`): it has filed and names no frozen steps, so no folder may stand in for what it was filed on.
 */
export type StepsRead = 'frozen' | 'folder' | 'refused';

const stepsReadSpec = spec<(run: StepsHeld) => StepsRead>({
  ensures: {
    frozenStepsAreRead: {
      description: 'A record that names frozen steps is read from the frozen store, filed or not',
      condition: ({ input: [run], output }) => (run.frozen ? output === 'frozen' : true),
    },
    anUnfiledRunTakesTheFolder: {
      description: 'A run that names no frozen steps and has filed nothing takes the folder as it stands',
      condition: ({ input: [run], output }) => (!run.frozen && !run.filed ? output === 'folder' : true),
    },
    aFiledRunNeverReadsTheFolder: {
      description: 'A run that has filed is never read from the folder: what it was filed on is what it keeps',
      condition: ({ input: [run], output }) => (run.filed ? output !== 'folder' : true),
    },
    aFiledRunWithNothingFrozenIsRefused: {
      description: 'A run that has filed and names no frozen steps is refused',
      condition: ({ input: [run], output }) => (run.filed && !run.frozen ? output === 'refused' : true),
    },
    refusedOnlyWhenNothingIsFrozen: {
      description: 'A run is refused only where it has filed and names no frozen steps',
      condition: ({ input: [run], output }) => (output === 'refused' ? run.filed && !run.frozen : true),
    },
  },
});

/** `stepsReadOf`'s type, which `src/steps/steps.ts` takes. */
export type StepsReadOf = Implementation<typeof stepsReadSpec>;
