/**
 * Where a run's steps are read from, and when the store's file is shrunk after the steps left the records (agent-orchestrator,
 * src/steps/steps.ts and src/frozen/steps-converted.verb.ts). A run's record names its parsed steps by the digest of their content
 * (`stepsFiles`), kept once in the frozen store (`<WF_ROOT>/frozen/<hex>/steps.json`), never in the record itself.
 *
 * A record that names none is read from its workflow's folder as the folder stands, but only while the run has filed nothing: a run
 * that has filed keeps the steps it was filed on, so its steps are never taken from a folder anybody may have edited since.
 *
 * Records written before held their steps inline (`workflow`). The conversion moves them into the store once, and the file of the
 * keyspace keeps the space they took until it is rebuilt (SQLite's `VACUUM`): once, after the conversion is done and the keyspace's
 * compaction has passed every row the conversion superseded. The laws speak of the verdict, never of how the store is read.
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

/**
 * What the store knows of the steps' conversion, as the shrink reads it: the keyspace's head when the conversion was done (`convertedAt`,
 * undefined while it is not), the revision the keyspace has compacted up to (`compacted`), and whether the file was shrunk already
 * (`shrunk`).
 */
export type StepsShrink = { readonly convertedAt: number | undefined; readonly compacted: number; readonly shrunk: boolean };

/** Whether `n` is a whole revision: an integer, never below zero. */
const whole = (n: number) => Number.isInteger(n) && n >= 0;

const shrinkDueSpec = spec<(store: StepsShrink) => boolean>({
  requires: ({ input: [store] }) => whole(store.compacted) && (store.convertedAt === undefined || whole(store.convertedAt)),
  ensures: {
    notBeforeConverted: {
      description: 'The file is not shrunk while the conversion is not done: its rows still hold the steps',
      condition: ({ input: [store], output }) => (store.convertedAt === undefined ? output === false : true),
    },
    notBeforeCompacted: {
      description:
        'The file is not shrunk before the compaction has passed the conversion: the rows it superseded are still kept for a watch',
      condition: ({ input: [store], output }) =>
        store.convertedAt !== undefined && store.compacted < store.convertedAt ? output === false : true,
    },
    onlyOnce: {
      description: 'A file shrunk once is not shrunk again: the conversion leaves nothing more to give back',
      condition: ({ input: [store], output }) => (store.shrunk ? output === false : true),
    },
    dueOnceCompacted: {
      description: 'A conversion done, compacted past and not yet shrunk is due',
      condition: ({ input: [store], output }) =>
        store.convertedAt !== undefined && store.compacted >= store.convertedAt && !store.shrunk ? output === true : true,
    },
  },
});

/** `shrinkDue`'s type, which `src/frozen/frozen-keys.ts` takes. */
export type ShrinkDue = Implementation<typeof shrinkDueSpec>;
