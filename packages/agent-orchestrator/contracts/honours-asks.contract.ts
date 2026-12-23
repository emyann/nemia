/**
 * What a person's marks on a run leave of it (agent-orchestrator, src/record/record.ts): `honoursAsks`, whether a pass acts on a person's
 * asks of the run, and asks anything of a person; `setAside`, whether the run needs nothing kept for it; and `takesAsks`, whether a verb
 * takes a new ask of it, and a page offers one.
 *
 * Three marks stop a run's asks: it was called off (`nemia cancel`, `Run.cancelledAt`), pruned (`nemia prune`, `Run.pruned`, its
 * worktrees gone) or held (`nemia hold`, `Run.hold`). A call-off is never undone. A hold lifts by itself. A prune is taken back by the
 * next ask a person makes of the run, which brings its worktrees back, unless its files went with them. So a read that says what the run
 * does on this pass (a try or a round due, a step waiting on you) reads `honoursAsks`; a read that says what is kept for a run a hold
 * stops (a task kept open for a person's word, the collisions its landing owes, the pins its next filing takes) reads `setAside`; and a
 * verb that takes an ask, or a word that offers one, reads `takesAsks`.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/**
 * The marks of a run the two read, as `readRun` composes them on the record: `cancelledAt`, the moment `nemia cancel` wrote; `pruned`,
 * what `nemia prune` recorded; `hold`, the hold a person put. Each absent while it is not so. Of `pruned` and `hold` only the moment
 * each was written is named (`at`, which `Pruned` and `Hold` both carry): the verifier models no bare `object`.
 */
export type RunMarks = {
  readonly cancelledAt?: string | undefined;
  readonly pruned?: { readonly at: string } | undefined;
  readonly hold?: { readonly at: string } | undefined;
};

/**
 * The marks as `takesAsks` reads them: `RunMarks`, with whether the prune took the run's files too (`nemia prune --artifacts`), which
 * nothing brings back.
 */
export type AskedMarks = RunMarks & { readonly filesGone: boolean };

/**
 * The run was called off: a moment is written in `cancelledAt`. Read by truthiness, as every other guard of a cancellation reads it
 * (`holdsOpen`'s laws, `gate.contract.ts`), so the two predicates stand in for those guards on every record, an empty one included.
 */
const calledOff = (r: RunMarks) => !!r.cancelledAt;

/** The run was pruned: its worktrees are gone. */
const pruned = (r: RunMarks) => r.pruned !== undefined;

/** A hold stands on the run. */
const held = (r: RunMarks) => r.hold !== undefined;

const endedForGoodSpec = spec<(run: RunMarks) => boolean>({
  ensures: {
    aCalledOffRunIsEndedForGood: {
      description: 'A run called off will never file anything again, whatever else is so of it',
      condition: ({ input: [run], output }) => !calledOff(run) || output,
    },
    aPrunedRunIsEndedForGood: {
      description: 'A pruned run will never file anything again: its worktrees are gone',
      condition: ({ input: [run], output }) => !pruned(run) || output,
    },
    aHoldEndsNothing: {
      description: 'A run neither called off nor pruned is not ended for good, held or not: a hold lifts, and the run files on after it',
      condition: ({ input: [run], output }) => calledOff(run) || pruned(run) || !output,
    },
  },
});
export type EndedForGood = Implementation<typeof endedForGoodSpec>;

const honoursAsksSpec = spec<(run: RunMarks) => boolean>({
  ensures: {
    aHeldRunHonoursNoAsk: {
      description: 'A held run honours no ask and asks nothing of a person until its hold lifts',
      condition: ({ input: [run], output }) => !held(run) || !output,
    },
    aCalledOffRunHonoursNoAsk: {
      description: 'A run called off honours no ask: nothing of it is filed again',
      condition: ({ input: [run], output }) => !calledOff(run) || !output,
    },
    aPrunedRunHonoursNoAsk: {
      description: 'A pruned run honours no ask: an ask written by hand is no try due, its worktrees being gone',
      condition: ({ input: [run], output }) => !pruned(run) || !output,
    },
    anUnmarkedRunHonoursAsks: {
      description: 'A run nobody called off, pruned or held honours a person’s asks',
      condition: ({ input: [run], output }) => calledOff(run) || pruned(run) || held(run) || output,
    },
  },
});
export type HonoursAsks = Implementation<typeof honoursAsksSpec>;

const setAsideSpec = spec<(run: RunMarks) => boolean>({
  ensures: {
    aCalledOffRunIsSetAside: {
      description: 'A run called off is set aside, whatever else is so of it: nothing is kept for it',
      condition: ({ input: [run], output }) => !calledOff(run) || output,
    },
    aTornDownRunIsSetAside: {
      description: 'A pruned run is set aside until an ask takes the prune back: nothing is kept for it meanwhile',
      condition: ({ input: [run], output }) => !pruned(run) || output,
    },
    aHoldSetsNothingAside: {
      description: 'A run neither called off nor pruned is not set aside, held or not: a hold lifts, and the run files on after it',
      condition: ({ input: [run], output }) => calledOff(run) || pruned(run) || !output,
    },
  },
});
export type SetAside = Implementation<typeof setAsideSpec>;

const takesAsksSpec = spec<(run: AskedMarks) => boolean>({
  ensures: {
    aCalledOffRunTakesNoAsk: {
      description: 'A run called off takes no ask: a call-off is never undone',
      condition: ({ input: [run], output }) => !calledOff(run) || !output,
    },
    aHeldRunTakesNoAsk: {
      description: 'A held run takes no ask until its hold lifts',
      condition: ({ input: [run], output }) => !held(run) || !output,
    },
    aRunWhoseFilesAreGoneTakesNoAsk: {
      description: 'A run pruned with its files takes no ask: what its steps handed on cannot be made again',
      condition: ({ input: [run], output }) => !(pruned(run) && run.filesGone) || !output,
    },
    aTornDownRunTakesAsks: {
      description: 'A run pruned of its worktrees alone takes an ask, which brings them back, unless it is called off or held',
      condition: ({ input: [run], output }) => !pruned(run) || run.filesGone || calledOff(run) || held(run) || output,
    },
    anUnmarkedRunTakesAsks: {
      description: 'A run nobody called off, pruned or held takes a person’s asks',
      condition: ({ input: [run], output }) => calledOff(run) || pruned(run) || held(run) || output,
    },
  },
});
export type TakesAsks = Implementation<typeof takesAsksSpec>;
