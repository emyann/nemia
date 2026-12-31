/** What the Run door's lists are narrowed by, and a run as they answer it by its columns (`run-pages.store.ts`). Pure. */
import type { RunOutcome, TeardownReason, TeardownState } from 'objects';
import type { RunPhase } from '../phase/phase.ts';
import type { RunDuty } from '../duty/index.ts';
import type { LetGo, PrunedFiles } from '../record/record.ts';

/** What a read of runs is narrowed by, every part given held: each is a filter of the `runs` table. */
export type RunWhere = {
  /** Started from this card. */
  readonly card?: string;
  /** Started by this run. */
  readonly parent?: string;
  /** Started from any card. */
  readonly fromCard?: true;
  /** Started from a card, or by another run. */
  readonly inWork?: true;
  /** Not finished, not yet judged, or opened again by a write since. */
  readonly inPlay?: true;
  readonly uncancelled?: true;
  readonly unpruned?: true;
  /** Of these ids. */
  readonly among?: readonly string[];
  /** Observed by the run controller. */
  readonly observed?: true;
  /** Waiting on the person, as the run controller observed it. */
  readonly waiting?: true;
  /** Naming this text in its record or its hold: a coarse net, whose catch the caller reads. */
  readonly naming?: string;
};

/**
 * A run by its row's columns alone: its id, the card it was started from, the run that started it and for which of its steps, when it was
 * made, and the phase the run controller last observed it in, none where it has observed none.
 */
export type RunRef = {
  readonly id: string;
  readonly from?: { readonly inbox: string };
  readonly startedBy?: { readonly run: string; readonly node: string; readonly part?: string };
  readonly createdAt: string;
  readonly phase?: RunPhase;
};

/** What the teardown sweep found of an ended run, as the run's row keeps it (`teardown`). */
export type TeardownFound = {
  readonly state: TeardownState;
  readonly reason: TeardownReason | null;
  /** Since when it stands so. */
  readonly at: string;
  readonly message: string | null;
  /** When it is due, an ISO 8601 time, while its delay runs. */
  readonly dueAt?: string;
  /** How many removals failed in a row, while the last one stands. */
  readonly failures?: number;
  /** The bytes its worktrees took when they were found to hold unsaved work, or its work folder when its going was announced. */
  readonly bytes?: number;
  /** When its work folder's going was announced, an ISO 8601 time: only where the run was given a date. */
  readonly announced?: string;
  /** Where its transcripts stand, a clock and a look of their own; absent for a run that has none. */
  readonly transcripts?: TranscriptsFound;
};

/** What the teardown sweep found of an ended run's transcripts. */
export type TranscriptsFound = {
  readonly state: TeardownState;
  readonly reason: TeardownReason | null;
  readonly message: string | null;
  readonly dueAt?: string;
  readonly failures?: number;
  /** What they take, or took when they went; absent where none was measured. */
  readonly bytes?: number;
  readonly announced?: string;
  /** When the sweep looks at them again, in epoch milliseconds, null once they are gone. */
  readonly again: number | null;
};

/** A transcript of a session of a run, by its row: the session, the task it is held for, its size where measured, whether it is there. */
export type TranscriptRow = {
  readonly session: string;
  readonly task: string | null;
  readonly size: number | null;
  readonly there: boolean;
};

/** An ended run by its row's columns alone, as the teardown reads it: no record is read. */
export type EndedRow = {
  readonly id: string;
  /** The stamp the row is at: what is found is written only while it holds. */
  readonly stamp: string;
  readonly outcome: RunOutcome | null;
  /** The run is finished and at rest: the run controller closed its row. */
  readonly closed: boolean;
  readonly held: boolean;
  readonly cancelled: boolean;
  readonly pruned: boolean;
  /** The run's last activity, in epoch milliseconds. */
  readonly activeAt: number;
  readonly found: TeardownFound | null;
  /** The factory whose programs hold its duties, `default` for a run that names none. */
  readonly factory: string;
  /** The duties of its teardown. */
  readonly duties: readonly RunDuty[];
  /** Its work folder's mark, put before the folder is removed; null where it has none. */
  readonly work: PrunedFiles | null;
  /** What its work folder and its cache take, null where one is there and was not measured. */
  readonly workBytes: number | null;
  readonly transcripts: readonly TranscriptRow[];
  readonly letGo: LetGo | null;
  /** The moment before which none of its folders goes, for a run that had ended before they had a clock; null for any other. */
  readonly notBefore: number | null;
};

/** What a look of the teardown sweep writes of a run: what it found, at the stamp it judged, and when it looks again, null for never. */
export type TeardownLooked = {
  readonly id: string;
  readonly stamp: string;
  readonly found: TeardownFound;
  readonly again: number | null;
};
