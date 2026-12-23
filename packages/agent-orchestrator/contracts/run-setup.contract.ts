/**
 * A run's setup (agent-orchestrator, src/setup/setup.ts): what must be ready before a step of it is filed, as a list of duties worked out
 * on each pass and each read, and never written. `dutyStanding` says where one duty stands, `setupHolds` whether the duties keep the run
 * from filing, and `workspaceMove` what the pass does for a workspace a filing needs. Only the last failure of a duty is recorded, since
 * nothing else can say it afterwards; the rest is read from the run's record and the disk.
 *
 * Nothing here names who holds a duty or what it makes: a duty is ready or not, for whoever holds it.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** Where a duty stands: still to be done, done, or failed and tried again by itself. */
export type SetupState = 'pending' | 'done' | 'failed';

/**
 * What is there of what a duty makes: nothing `yet`; `ready`, there now; or `removed`, made once and gone since.
 */
export type SetupFound = 'yet' | 'ready' | 'removed';

/** Why a duty failed: what it was to be made from is gone (`SourceGone`), or making it failed (`MakeFailed`). */
export type SetupFailure = 'SourceGone' | 'MakeFailed';

/** Why a duty stands where it does; null once it is done. */
export type SetupReason = 'NotMade' | 'Removed' | SetupFailure;

/** What `dutyStanding` reads: what is there, and the last failure no success has cleared, or null. */
export type SetupFacts = { readonly found: SetupFound; readonly failed: SetupFailure | null };

/** Where a duty stands, and why. */
export type SetupStanding = { readonly state: SetupState; readonly reason: SetupReason | null };

const dutyStandingSpec = spec<(facts: SetupFacts) => SetupStanding>({
  ensures: {
    aFailureStandsUntilASuccessClearsIt: {
      description: 'A duty is failed exactly while its last failure stands, and says that failure',
      condition: ({ input: [facts], output }) =>
        (output.state === 'failed') === (facts.failed !== null) && (facts.failed === null || output.reason === facts.failed),
    },
    doneExactlyWhenReady: {
      description: 'A duty with no failure is done exactly when what it makes is there',
      condition: ({ input: [facts], output }) => facts.failed !== null || (output.state === 'done') === (facts.found === 'ready'),
    },
    aDoneDutyGivesNoReason: {
      description: 'A duty gives no reason exactly when it is done',
      condition: ({ output }) => (output.reason === null) === (output.state === 'done'),
    },
    whatWasRemovedSaysSo: {
      description: 'A duty with no failure whose work was made and is gone says it was removed, and one never done says it is not made',
      condition: ({ input: [facts], output }) =>
        facts.failed !== null || facts.found === 'ready' || output.reason === (facts.found === 'removed' ? 'Removed' : 'NotMade'),
    },
  },
});
export type DutyStanding = Implementation<typeof dutyStandingSpec>;

/** What `setupHolds` reads of a duty: whether the run needs it before it files, and where it stands. */
export type HeldBy = { readonly required: boolean; readonly state: SetupState };

/** The duty keeps the run from filing. */
const holds = (duty: HeldBy) => duty.required && duty.state !== 'done';

const setupHoldsSpec = spec<(duties: readonly HeldBy[]) => boolean>({
  ensures: {
    heldExactlyByARequiredDutyNotDone: {
      description: 'A setup holds its run exactly while a duty the run needs is not done: one it does not need never holds it',
      condition: ({ input: [duties], output }) => output === duties.some(holds),
    },
  },
});
export type SetupHolds = Implementation<typeof setupHoldsSpec>;

/**
 * What the pass reads of a workspace a filing needs: whether the run's record names it, whether it stands on disk, and whether the wait
 * after its last failure is still running.
 */
export type WorkspaceNeed = { readonly recorded: boolean; readonly stands: boolean; readonly waiting: boolean };

/**
 * What the pass does for it: file on it (`use`), cut it new (`cut`), make it again from its branch (`remake`), or nothing until the wait
 * is over (`wait`).
 */
export type WorkspaceMove = 'use' | 'cut' | 'remake' | 'wait';

const workspaceMoveSpec = spec<(need: WorkspaceNeed) => WorkspaceMove>({
  ensures: {
    usedExactlyWhenItStands: {
      description: 'A recorded workspace that stands is used at once, whatever failed before',
      condition: ({ input: [need], output }) => (output === 'use') === (need.recorded && need.stands),
    },
    oneThatFailedWaitsItsTurn: {
      description: 'A workspace not ready is left alone exactly while the wait after its last failure runs',
      condition: ({ input: [need], output }) => (output === 'wait') === (!(need.recorded && need.stands) && need.waiting),
    },
    onlyARecordedOneIsMadeAgain: {
      description: 'A workspace is made again from its branch only where the record names it, and cut new only where it does not',
      condition: ({ input: [need], output }) => (output !== 'remake' || need.recorded) && (output !== 'cut' || !need.recorded),
    },
  },
});
export type WorkspaceMoved = Implementation<typeof workspaceMoveSpec>;
