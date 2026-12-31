/**
 * A run's teardown (agent-orchestrator, src/teardown/teardown.ts): when an ended run gives back what it holds, and why it has not. It is
 * worked out by the daemon's sweep from the run's row, the disk and the run's place each time it looks, and what it found is written on
 * the run's row, apart from the run's result. `teardownDueAt` says when it is due, `teardownStanding` where it stands, `teardownDuty`
 * where one duty of it stands, and `teardownLook` when the sweep looks at the run again. A run's folders and its transcripts have each a
 * clock and a look of their own, by these same functions, and `teardownNext` says which of the two looks comes first.
 *
 * Nothing here names who holds a duty or what it gives back, so any holder's duty is said the same way (`run-setup.contract.ts`).
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** Whether `n` is a whole number of milliseconds well inside what a double holds exactly, so a sum of two is exact. */
const whole = (n: number) => Number.isInteger(n) && n >= 0 && n <= 2 ** 50;

/** How a run ended, as its row says it. */
export type TeardownEnding = 'succeeded' | 'failed' | 'cancelled';

/** What `teardownDueAt` reads: how the run ended, whether its work is on its base, its last activity, and the two delays, in ms. */
export type TeardownDueFacts = {
  /** Its worktrees were already taken back once (`pruned`): by a person's `nemia prune`, or by a removal a restart cut short. */
  readonly begun: boolean;
  readonly ending: TeardownEnding;
  readonly merged: boolean;
  readonly activeAt: number;
  readonly succeededMs: number;
  readonly failedMs: number;
};

const teardownDueAtSpec = spec<(facts: TeardownDueFacts) => number>({
  requires: ({ input: [f] }) => whole(f.activeAt) && whole(f.succeededMs) && whole(f.failedMs),
  ensures: {
    aTeardownBegunIsFinished: {
      description: 'A run a person tore down, or whose teardown was cut short, is due with no delay, however it ended',
      condition: ({ input: [f], output }) => !f.begun || output === f.activeAt,
    },
    aMergedRunIsDueAtOnce: {
      description: 'A run that succeeded and is merged is due from its last activity on, with no delay',
      condition: ({ input: [f], output }) => !(f.ending === 'succeeded' && f.merged) || output === f.activeAt,
    },
    anUnmergedRunWaitsItsDelay: {
      description: 'A run that succeeded and is not merged is due the succeeded delay after its last activity',
      condition: ({ input: [f], output }) => f.begun || !(f.ending === 'succeeded' && !f.merged) || output === f.activeAt + f.succeededMs,
    },
    aFailedOrCancelledRunWaitsItsDelay: {
      description: 'A run that failed or was cancelled is due the failed delay after its last activity, merged or not',
      condition: ({ input: [f], output }) => f.begun || f.ending === 'succeeded' || output === f.activeAt + f.failedMs,
    },
  },
});
export type TeardownDueAt = Implementation<typeof teardownDueAtSpec>;

/** Where a run's teardown stands: not due yet, kept for a reason a person or a process ends, owed now, or done. */
export type TeardownState = 'waiting' | 'kept' | 'owed' | 'done';

/**
 * Why a teardown is not done: its delay runs (`NotDue`); something of the run is still to settle (`NotSettled`); a hold stands on it
 * (`Held`); the store keeps every worktree (`KeepWorktrees`); a person locked it (`Locked`); a process works in it (`InUse`); what is
 * there could not be read (`Unread`); it holds work no branch has (`Unsaved`); removing it failed (`RemoveFailed`); it is ready to go and
 * waits for a duty that was asked (`DutyAsked`); or nothing is left on disk and a duty is still not done (`DutyOwed`).
 */
export type TeardownReason =
  | 'NotDue'
  | 'NotSettled'
  | 'Held'
  | 'KeepWorktrees'
  | 'Locked'
  | 'InUse'
  | 'Unread'
  | 'Unsaved'
  | 'RemoveFailed'
  | 'DutyAsked'
  | 'DutyOwed';

/** What was read of the work an ended run holds: every change on a branch, some on none, or it could not be read. */
export type TeardownWork = 'saved' | 'unsaved' | 'unread';

/**
 * What the run's teardown duties that others than Nemia hold ask of it: none is left to do, one keeps what is on disk (`holding`), or one
 * is not done and keeps nothing (`owed`).
 */
export type TeardownOwes = 'none' | 'holding' | 'owed';

/** What `teardownStanding` reads of an ended run. */
export type TeardownFacts = {
  /** Something of the run is still on disk where its worktrees go. */
  readonly stands: boolean;
  readonly duties: TeardownOwes;
  /** Its delay has passed. */
  readonly due: boolean;
  /** No task of it runs, and no ask, hand-off or filing of it is owed. */
  readonly settled: boolean;
  readonly held: boolean;
  /** The store keeps the worktrees of every run (`WF_KEEP_WORKTREES`). */
  readonly keeps: boolean;
  readonly locked: boolean;
  readonly inUse: boolean;
  readonly work: TeardownWork;
  /** The last removal failed, and nothing has changed that since. */
  readonly failed: boolean;
};

/** Where a teardown stands, and why; no reason once it is done, nor while it is owed and nothing failed. */
export type TeardownStood = { readonly state: TeardownState; readonly reason: TeardownReason | null };

/** The run keeps what it holds whatever the clock says: a person's hold, or the store's setting. */
const keptByAPerson = (f: TeardownFacts) => f.held || f.keeps;

/** Something is left to do: a folder on disk, or a duty not done. */
const left = (f: TeardownFacts) => f.stands || f.duties !== 'none';

/** Nothing stands in the way of finishing but what is read of the worktree itself. */
const askable = (f: TeardownFacts) => left(f) && !keptByAPerson(f) && f.due && f.settled;

/** It may be finished now: nothing of it is on disk, or what is there may go. */
const free = (f: TeardownFacts) => askable(f) && (!f.stands || (!f.locked && !f.inUse && f.work === 'saved'));

const teardownStandingSpec = spec<(facts: TeardownFacts) => TeardownStood>({
  ensures: {
    doneExactlyWhenNothingIsLeft: {
      description: 'A teardown is done exactly when nothing of the run is left where its worktrees go and no duty of it is left to do',
      condition: ({ input: [f], output }) => (output.state === 'done') === !left(f),
    },
    owedExactlyWhenNothingKeepsIt: {
      description:
        'A teardown is owed, and so its duties asked, only once it is due and settled, its work saved, and nobody holds, locks or works in it',
      condition: ({ input: [f], output }) => (output.state === 'owed') === free(f),
    },
    unsavedWorkIsNeverRemoved: {
      description: 'A run with work no branch has, or whose work could not be read, is never owed a removal',
      condition: ({ input: [f], output }) => !f.stands || f.work === 'saved' || output.state !== 'owed',
    },
    aDutyThatHoldsKeepsTheWorktree: {
      description: 'An owed run with a worktree waits for a duty exactly while one holds it, and says so; past that the worktree goes',
      condition: ({ input: [f], output }) =>
        !(output.state === 'owed' && f.stands) || (output.reason === 'DutyAsked') === (f.duties === 'holding'),
    },
    aDutyLeftIsStillOwed: {
      description:
        'A run whose teardown may finish, with nothing on disk and a duty not done, says that duty is owed, and no other run says so',
      condition: ({ input: [f], output }) => (output.reason === 'DutyOwed') === (free(f) && !f.stands),
    },
    aPersonsHoldIsSaidWhateverTheClockSays: {
      description: 'A run held, or in a store that keeps its worktrees, is kept and says which, before and after its delay',
      condition: ({ input: [f], output }) =>
        !(left(f) && keptByAPerson(f)) || (output.state === 'kept' && output.reason === (f.held ? 'Held' : 'KeepWorktrees')),
    },
    beforeItIsDueItWaits: {
      description: 'A run nobody keeps waits exactly while its delay runs or something of it is still to settle, and says which',
      condition: ({ input: [f], output }) =>
        (output.state === 'waiting') === (left(f) && !keptByAPerson(f) && !(f.due && f.settled)) &&
        (output.state !== 'waiting' || output.reason === (f.due ? 'NotSettled' : 'NotDue')),
    },
    whatKeepsADueRunIsSaid: {
      description: 'A due run that is kept says the first of: locked, in use, unread, unsaved',
      condition: ({ input: [f], output }) =>
        !(askable(f) && output.state === 'kept') ||
        output.reason === (f.locked ? 'Locked' : f.inUse ? 'InUse' : f.work === 'unread' ? 'Unread' : 'Unsaved'),
    },
    aFailureIsSaidWhileItIsOwed: {
      description:
        'A teardown whose worktree is to go says its last removal failed exactly while that failure stands, and a done one gives no reason',
      condition: ({ input: [f], output }) =>
        (output.state !== 'owed' || !f.stands || f.duties === 'holding' || output.reason === (f.failed ? 'RemoveFailed' : null)) &&
        (output.state !== 'done' || output.reason === null),
    },
  },
});
export type TeardownStanding = Implementation<typeof teardownStandingSpec>;

/** Where one duty of a teardown stands, in the words a setup's duty has (`run-setup.contract.ts`). */
export type TeardownDutyState = 'pending' | 'done' | 'failed';

/** Why a duty is not done: it was not asked yet (`NotAsked`), it was asked and is not answered (`Asked`), or doing it failed (`Failed`). */
export type TeardownDutyReason = 'NotAsked' | 'Asked' | 'Failed';

/** Where one duty stands, and why; no reason once done. */
export type TeardownDutyStood = { readonly state: TeardownDutyState; readonly reason: TeardownDutyReason | null };

/** What `teardownDuty` reads: where the teardown stands, whether the duty itself is done, and whether its last attempt failed. */
export type TeardownDutyFacts = { readonly teardown: TeardownState; readonly done: boolean; readonly failed: boolean };

const teardownDutySpec = spec<(facts: TeardownDutyFacts) => TeardownDutyStood>({
  ensures: {
    aDutyDoneStaysDone: {
      description: 'A duty is done exactly when what it gives back is given back, wherever the teardown stands, and then gives no reason',
      condition: ({ input: [f], output }) => (output.state === 'done') === f.done && (output.reason === null) === f.done,
    },
    noDutyIsAskedBeforeTheTeardownIsOwed: {
      description: 'A duty of a run that waits or is kept is not asked, whatever failed before',
      condition: ({ input: [f], output }) =>
        f.done || !(f.teardown === 'waiting' || f.teardown === 'kept') || (output.state === 'pending' && output.reason === 'NotAsked'),
    },
    anAskedDutySaysWhetherItFailed: {
      description: 'A duty asked and not done is failed exactly when its last attempt failed, else it is asked',
      condition: ({ input: [f], output }) =>
        f.done ||
        f.teardown === 'waiting' ||
        f.teardown === 'kept' ||
        (f.failed ? output.state === 'failed' && output.reason === 'Failed' : output.state === 'pending' && output.reason === 'Asked'),
    },
  },
});
export type TeardownDuty = Implementation<typeof teardownDutySpec>;

/** What `teardownLook` reads: where the teardown stands, when it is due, the time now, the backstop and the wait after a failure, in ms. */
export type TeardownLookFacts = {
  readonly state: TeardownState;
  readonly dueAt: number;
  readonly now: number;
  /** The longest the sweep goes without looking: what no write says, a merge on the base or a worktree a person cleaned. */
  readonly againMs: number;
  /** The wait after the removals that failed so far. */
  readonly retryMs: number;
  /** Where a duty is what is left, the next moment the clock alone changes it: it is late, or it stops holding; null where none is. */
  readonly dutyAt: number | null;
};

const teardownLookSpec = spec<(facts: TeardownLookFacts) => number | null>({
  requires: ({ input: [f] }) =>
    (f.dutyAt === null || whole(f.dutyAt)) &&
    whole(f.dueAt) &&
    whole(f.now) &&
    whole(f.againMs) &&
    whole(f.retryMs) &&
    f.againMs > 0 &&
    f.retryMs > 0 &&
    f.retryMs <= f.againMs,
  ensures: {
    aRunTornDownIsNeverLookedAtAgain: {
      description: 'The sweep looks again at every run whose teardown is not done, and at none whose is',
      condition: ({ input: [f], output }) => (output === null) === (f.state === 'done'),
    },
    neverAtOnceNorPastTheBackstop: {
      description: 'A run looked at is looked at again later, and within the backstop',
      condition: ({ input: [f], output }) => output === null || (output > f.now && output <= f.now + f.againMs),
    },
    aWaitingRunComesDueByItself: {
      description: 'A run still in its delay is looked at no later than the moment it is due',
      condition: ({ input: [f], output }) => output === null || f.state !== 'waiting' || f.dueAt <= f.now || output <= f.dueAt,
    },
    aFailedRemovalIsTriedAfterItsWait: {
      description: 'An owed run whose removal did not finish is tried again after the wait its failures call for',
      condition: ({ input: [f], output }) => f.state !== 'owed' || f.dutyAt !== null || output === f.now + f.retryMs,
    },
    aDutyIsLookedAtWhenItsTimeComes: {
      description:
        'An owed run a duty is left of is looked at when that duty is late or stops holding, or at the backstop, whichever is first',
      condition: ({ input: [f], output }) =>
        f.state !== 'owed' ||
        f.dutyAt === null ||
        output === (f.dutyAt > f.now && f.dutyAt < f.now + f.againMs ? f.dutyAt : f.now + f.againMs),
    },
    aKeptRunWaitsTheBackstop: {
      description: 'A kept run is looked at again at the backstop, since what keeps it writes nothing',
      condition: ({ input: [f], output }) => f.state !== 'kept' || output === f.now + f.againMs,
    },
    aWaitingRunIsLeftUntilItMatters: {
      description: 'A waiting run is looked at at its due moment or at the backstop, whichever comes first, and at no other time',
      condition: ({ input: [f], output }) =>
        f.state !== 'waiting' || output === f.now + f.againMs || (f.dueAt > f.now && output === f.dueAt),
    },
  },
});
export type TeardownLook = Implementation<typeof teardownLookSpec>;

const teardownNextSpec = spec<(folders: number | null, transcripts: number | null) => number | null>({
  requires: ({ input: [folders, transcripts] }) => (folders === null || whole(folders)) && (transcripts === null || whole(transcripts)),
  ensures: {
    aRunIsLeftOnceBothAreDone: {
      description: 'The sweep looks at a run again exactly while its folders or its transcripts are left',
      condition: ({ input: [folders, transcripts], output }) => (output === null) === (folders === null && transcripts === null),
    },
    neitherWaitsForTheOther: {
      description: 'A run is looked at no later than the first moment either of them asks for',
      condition: ({ input: [folders, transcripts], output }) =>
        output === null || ((folders === null || output <= folders) && (transcripts === null || output <= transcripts)),
    },
    atAMomentOneOfThemAsks: {
      description: 'A run is looked at at a moment one of them asks for, and at no other',
      condition: ({ input: [folders, transcripts], output }) => output === null || output === folders || output === transcripts,
    },
  },
});
/** When the sweep looks at a run again, over when its folders and its transcripts, each a look of its own, ask for it (no code yet). */
export type TeardownNext = Implementation<typeof teardownNextSpec>;
