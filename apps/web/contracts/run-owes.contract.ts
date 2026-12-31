/**
 * What a run's page says the run still owes (apps/web, src/lib/runOwes.ts): of an ended run's worktree, why it still stands
 * (`worktreeSaid`), and of one duty of its setup or its teardown, how it stands and whether a person may skip it there (`dutySaid`). A run
 * that owes nothing is said nothing of, so its page draws nothing new. The facts are the api's (`status.setup`, `status.teardown`,
 * `status.onDisk`), read as they are served; no word of a `message` is read.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { DutyPhase, RunTeardown, SetupDuty } from 'objects';

/** Why a teardown is not done, as the api serves it. */
type TeardownReason = NonNullable<RunTeardown['reason']>;

/** What is read of an ended run's worktree. */
export type WorktreeFacts = {
  readonly state: RunTeardown['state'];
  readonly reason: TeardownReason | null;
  /** Whether the daemon has looked at the ended run (`teardown.at` is there). */
  readonly looked: boolean;
  /** Whether a worktree of the run, or its work folder, is on disk (`onDisk.worktrees`, `onDisk.work`). */
  readonly onDisk: boolean;
};

/** Why a worktree still stands, as its row says it: every reason of a teardown but the two that are a program's duty's own row. */
export type WorktreeSaid = Exclude<TeardownReason, 'DutyAsked' | 'DutyOwed'>;

/** Whether `reason` is one a program's duty has its own row for. */
const ofADuty = (reason: TeardownReason) => reason === 'DutyAsked' || reason === 'DutyOwed';

const worktreeSaidSpec = spec<(facts: WorktreeFacts) => WorktreeSaid | null>({
  ensures: {
    nothingOfAWorktreeThatIsGone: {
      description: 'Nothing is said of a worktree that is not on disk, or of a teardown that is done',
      condition: ({ input: [facts], output }) => (facts.onDisk && facts.state !== 'done') || output === null,
    },
    nothingBeforeTheDaemonLooked: {
      description: 'Nothing is said of a run that has just ended and that the daemon has not looked at',
      condition: ({ input: [facts], output }) => facts.looked || output === null,
    },
    aDutyHasItsOwnRow: {
      description: 'A worktree that waits only for a program’s duty is not said again: the duty’s own row says who and why',
      condition: ({ input: [facts], output }) => facts.reason === null || !ofADuty(facts.reason) || output === null,
    },
    aStandingWorktreeSaysWhy: {
      description: 'A worktree still on disk once the daemon has looked says the reason it stands, and no other',
      condition: ({ input: [facts], output }) =>
        !(facts.onDisk && facts.looked && facts.state !== 'done') ||
        (facts.reason !== null && ofADuty(facts.reason)) ||
        output === facts.reason,
    },
  },
});
export type WorktreeSaidOf = Implementation<typeof worktreeSaidSpec>;

/** What is read of one duty of a run. */
export type DutyFacts = {
  readonly phase: DutyPhase;
  /** Whether the run has ended (`status.teardown` is there): it owes no duty of its setup then. */
  readonly ended: boolean;
  readonly state: SetupDuty['state'];
  /** A setup's reason, which a teardown's is one of. */
  readonly reason: SetupDuty['reason'];
  /** Whether a program was asked for it (`asked` is there): never so of Nemia's own. */
  readonly asked: boolean;
  /** Whether it is late (`asked.late`), false where nobody was asked. */
  readonly late: boolean;
};

/**
 * How a duty stands, as its row says it: `asked`, its program has not answered; `late`, it has not for long; `failed`, doing it failed and
 * it is tried again; `unheld`, no program of the factory takes it any more. `skip` says whether the row offers a person to skip it.
 */
export type DutySaid = { readonly how: 'asked' | 'late' | 'failed' | 'unheld'; readonly skip: boolean };

/** Whether the run owes the duty now: not done, and not of the setup of a run that ended. */
const stillOf = (facts: DutyFacts) => facts.state !== 'done' && !(facts.phase === 'setup' && facts.ended);

/** Whether making what the setup needs failed, which Nemia does itself. */
const makingFailed = (facts: DutyFacts) => facts.reason === 'MakeFailed' || facts.reason === 'SourceGone';

/** Whether the run owes a program's duty now. */
const programOwes = (facts: DutyFacts) => stillOf(facts) && facts.asked;

const dutySaidSpec = spec<(facts: DutyFacts) => DutySaid | null>({
  ensures: {
    saidExactlyWhereOwed: {
      description: 'A duty is said exactly where the run still owes it: a program was asked for it, or making what the setup needs failed',
      condition: ({ input: [facts], output }) => (output !== null) === (stillOf(facts) && (facts.asked || makingFailed(facts))),
    },
    nobodyHoldsIt: {
      description: 'A duty asked that no program takes any more says so, late or not',
      condition: ({ input: [facts], output }) =>
        !(programOwes(facts) && facts.reason === 'HolderGone') || (output !== null && output.how === 'unheld'),
    },
    lateIsSaidLate: {
      description: 'A late duty its program still takes says it is late, whether or not its last answer was a failure',
      condition: ({ input: [facts], output }) =>
        !(programOwes(facts) && facts.reason !== 'HolderGone' && facts.late) || (output !== null && output.how === 'late'),
    },
    failedIsSaidFailed: {
      description: 'A program’s duty that failed and is not late says it failed',
      condition: ({ input: [facts], output }) =>
        !(programOwes(facts) && facts.reason === 'Failed' && !facts.late) || (output !== null && output.how === 'failed'),
    },
    askedIsSaidAsked: {
      description: 'A program’s duty that is not answered and not late says it was asked',
      condition: ({ input: [facts], output }) =>
        !(programOwes(facts) && facts.reason !== 'HolderGone' && facts.reason !== 'Failed' && !facts.late) ||
        (output !== null && output.how === 'asked'),
    },
    makingFailedIsSaidFailed: {
      description: 'What Nemia could not make for a setup says it failed',
      condition: ({ input: [facts], output }) =>
        !(stillOf(facts) && !facts.asked && makingFailed(facts)) || (output !== null && output.how === 'failed'),
    },
    skipExactlyWhereStuck: {
      description: 'A person may skip exactly a program’s duty that is late or that no program takes any more, never one Nemia does itself',
      condition: ({ input: [facts], output }) =>
        output === null || output.skip === (facts.asked && (facts.late || facts.reason === 'HolderGone')),
    },
  },
});
export type DutySaidOf = Implementation<typeof dutySaidSpec>;
