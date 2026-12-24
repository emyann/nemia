/**
 * How an edit of a factory's files made outside Nemia is told from one Nemia made (agent-orchestrator, src/audit/ledger.ts), two pure
 * decisions over the factory's ledger: what each file of its definitions held when Nemia last wrote them or last looked.
 *
 * - `fileChange`: what happened to one file, from the digest the ledger holds and the digest of the file now, none where there is none.
 * - `ledgerTurn`: what a look at a factory's files does. Nemia opens a write in the ledger before it touches a file and closes it after,
 *   taking what the files then hold, so a difference found with no write open was made outside. A look is the daemon's sweep, which
 *   waits until the files have been still for a while, so an editor's saves are one entry and no half-written file is read; or a
 *   writer's own, made as it opens its write, which waits for nothing, since the write it opens would hide what it leaves.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** What happened to a file: it is new, it holds something else, or it is gone. */
export type FileChange = 'added' | 'changed' | 'removed';

const fileChangeSpec = spec<(held: string | null, now: string | null) => FileChange | null>({
  ensures: {
    noneExactlyWhenTheSame: {
      description: 'A file is unchanged exactly when it holds what the ledger holds, none and none included',
      condition: ({ input: [held, now], output }) => (output === null) === (held === now),
    },
    addedWhereNoneWasHeld: {
      description: 'A file the ledger does not hold is added',
      condition: ({ input: [held, now], output }) => held !== null || now === null || output === 'added',
    },
    removedWhereNoneIsLeft: {
      description: 'A file the ledger holds that is no longer there is removed',
      condition: ({ input: [held, now], output }) => held === null || now !== null || output === 'removed',
    },
    changedWhereBothDiffer: {
      description: 'A file that holds something else than the ledger does is changed',
      condition: ({ input: [held, now], output }) => held === null || now === null || held === now || output === 'changed',
    },
  },
});

/** `fileChange`'s type, which `src/audit/ledger.ts` takes. */
export type FileChangeOf = Implementation<typeof fileChangeSpec>;

/** A look at a factory's files, as the ledger and the files stand in one transaction. */
export type LedgerLook = {
  /** Who looks: the daemon's sweep, or a writer of Nemia's as it opens its write. */
  readonly by: 'sweep' | 'writer';
  /** Whether the ledger holds the factory: false the first time it is looked at. */
  readonly known: boolean;
  /** Whether another write of Nemia's is open on the factory. */
  readonly writing: boolean;
  /** Whether a write was opened and never closed, its process having died: what it wrote cannot be told from an edit. */
  readonly abandoned: boolean;
  /** Whether any file differs from what the ledger holds (`fileChange`). */
  readonly differs: boolean;
  /** How long the files have been still, in milliseconds. */
  readonly stillFor: number;
  /** How long a sweep asks them to have been, in milliseconds. */
  readonly stillAsked: number;
};

/**
 * What a look does: `report` records the edits made outside and takes the files into the ledger; `take` takes them and records nothing;
 * `leave` does neither.
 */
export type LedgerTurn = 'report' | 'take' | 'leave';

/** Whether the ledger can say who changed a file: it holds the factory, and every write of Nemia's on it was closed. */
const tells = (look: LedgerLook) => look.known && !look.writing && !look.abandoned;

/** Whether the look waits no longer: a writer never does, a sweep until the files have been still. */
const waited = (look: LedgerLook) => look.by === 'writer' || look.stillFor >= look.stillAsked;

const ledgerTurnSpec = spec<(look: LedgerLook) => LedgerTurn>({
  ensures: {
    aWriteOfNemiasIsLeftAlone: {
      description: 'While Nemia writes a factory nothing is recorded or taken: the write takes what it made as it closes',
      condition: ({ input: [look], output }) => !look.writing || output === 'leave',
    },
    theFirstLookOnlyTakes: {
      description: 'A factory the ledger does not hold is taken as it stands and reported as no edit',
      condition: ({ input: [look], output }) => look.writing || look.known || output === 'take',
    },
    aWriteCutOffIsNoEdit: {
      description: 'What a write of Nemia’s that never closed left is taken and never reported as made outside',
      condition: ({ input: [look], output }) => look.writing || !look.abandoned || output === 'take',
    },
    anEditOutsideIsReported: {
      description: 'A difference found with no write of Nemia’s to explain it is reported, once a sweep has seen the files still',
      condition: ({ input: [look], output }) => !(tells(look) && look.differs && waited(look)) || output === 'report',
    },
    aSweepWaitsForStillFiles: {
      description: 'A sweep leaves files that differ and are still being written for a later one, which finds them again',
      condition: ({ input: [look], output }) => !(tells(look) && look.differs && !waited(look)) || output === 'leave',
    },
    noDifferenceNoEntry: {
      description: 'Files that hold what the ledger holds are left, and nothing is recorded',
      condition: ({ input: [look], output }) => !(tells(look) && !look.differs) || output === 'leave',
    },
  },
});

/** `ledgerTurn`'s type, which `src/audit/ledger.ts` takes: asked by the daemon's sweep and by each write as it opens. */
export type LedgerTurnOf = Implementation<typeof ledgerTurnSpec>;
