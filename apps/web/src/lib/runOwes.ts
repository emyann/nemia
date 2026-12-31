/**
 * What a run still owes, as its page says it (`components/run/RunOwes.tsx`): of an ended run, why its worktree still stands
 * (`worktreeSaid`); of each duty of its setup or its teardown, how it stands and whether a person may skip it there (`dutySaid`), both
 * proved by `contracts/run-owes.contract.ts`; and the rows the page draws of them (`owesOf`), none for a run that owes nothing. Off the
 * run as the api serves it, no fact read out of a `message`. Pure.
 */
import type { SetupDuty, TeardownDuty } from 'objects';
import type { DutySaidOf, WorktreeSaidOf } from '../../contracts/run-owes.contract.ts';
import { instantWords } from 'ui/facts/instant';
import type { Hue } from 'ui/facts/meaning';
import type { RunDetail } from './runView.ts';
import { DUTY_OWED, goesAt, WORKTREE_OWED } from './words.ts';

/**
 * Why an ended run's worktree still stands, or null where there is nothing to say of it.
 * @param facts Where the teardown stands and why, whether the daemon has looked at the run, and whether a worktree is on disk.
 * @public tsverify proves it through this export.
 */
export const worktreeSaid: WorktreeSaidOf = (facts) => {
  if (!facts.onDisk || !facts.looked || facts.state === 'done') return null;
  return facts.reason === 'DutyAsked' || facts.reason === 'DutyOwed' ? null : facts.reason;
};

/**
 * How a duty the run still owes stands, and whether a person may skip it, or null where the run owes it no more or nobody was asked yet.
 * @param facts The duty's phase, where it stands and why, whether the run has ended, and whether it was asked and is late.
 * @public tsverify proves it through this export.
 */
export const dutySaid: DutySaidOf = (facts) => {
  if (facts.state === 'done' || (facts.phase === 'setup' && facts.ended)) return null;
  if (!facts.asked) return facts.reason === 'MakeFailed' || facts.reason === 'SourceGone' ? { how: 'failed', skip: false } : null;
  if (facts.reason === 'HolderGone') return { how: 'unheld', skip: true };
  if (facts.late) return { how: 'late', skip: true };
  return { how: facts.reason === 'Failed' ? 'failed' : 'asked', skip: false };
};

/** One row of what a run owes: the worktree or the work folder, its sessions' transcripts, or a duty of its setup or its teardown. */
export type OwesRow = {
  /** What tells the row from another, and one asking of a duty from the next. */
  readonly key: string;
  readonly name: string;
  /** The program that holds it; null for what Nemia sees to itself, and where no program holds it any more. */
  readonly program: string | null;
  readonly word: string;
  readonly hue: Hue;
  /** When the worktree, the work folder or the transcripts go, an ISO 8601 time; null for any other row. */
  readonly goes: string | null;
  /** What stands under the row: the api's sentence of it, or, of a late duty that failed, the words of that answer; null for neither. */
  readonly message: string | null;
  /** The asking of the duty a person may skip; null where the row offers no Skip. */
  readonly skip: number | null;
};

/** The row of the duty `duty` of the run's `phase`, none where the page says nothing of it. */
const dutyRow = (duty: SetupDuty | TeardownDuty, phase: 'setup' | 'teardown', ended: boolean) => {
  const { name, holder, state, reason, message, asked } = duty;
  const said = dutySaid({ phase, ended, state, reason, asked: asked !== undefined, late: asked?.late ?? false });
  if (said === null) return [];
  const { word, hue, says } = DUTY_OWED[said.how];
  const failure = said.how === 'late' && reason === 'Failed' ? (asked?.message ?? null) : null;
  return [
    {
      key: `${phase}/${name}/${asked?.try ?? 0}`,
      name,
      program: asked === undefined || said.how === 'unheld' ? null : holder,
      word,
      hue,
      goes: null,
      message: says ? message : failure,
      skip: said.skip && asked !== undefined ? asked.try : null,
    },
  ] satisfies OwesRow[];
};

/**
 * The duty of the transcripts of an ended run's sessions, which Nemia holds itself, or undefined where the run has none.
 * @param teardown The run's teardown, null for a run not over.
 */
export const transcriptsDuty = (teardown: RunDetail['teardown']) =>
  teardown?.duties.find((duty) => duty.holder === 'nemia' && duty.name === 'transcripts');

/** The row of the transcripts `duty`: the day they go, or that they could not be removed; none where they are gone or have no day. */
const transcriptsRow = (duty: TeardownDuty | undefined, now: Date) => {
  if (duty === undefined || duty.state === 'done') return [];
  const row = { key: 'transcripts', name: 'transcripts', program: null, skip: null };
  if (duty.state === 'failed') {
    const { word, hue } = WORKTREE_OWED.RemoveFailed;
    return [{ ...row, word, hue, goes: null, message: duty.message }] satisfies OwesRow[];
  }
  if (duty.dueAt === undefined) return [];
  const word = goesAt(instantWords(new Date(duty.dueAt), now));
  return [{ ...row, word, hue: WORKTREE_OWED.NotDue.hue, goes: duty.dueAt, message: null }] satisfies OwesRow[];
};

/**
 * The rows of what `run` owes, in the order its page draws them: while it goes, each duty of its setup; once it has ended, its worktree or
 * its work folder, its transcripts, then each duty of its teardown as the api serves them.
 * @param run The run's setup, its teardown, and what it has on disk.
 * @param now The instant it is now, which sets how much of a date is said.
 */
export const owesOf = (run: Pick<RunDetail, 'setup' | 'teardown' | 'onDisk'>, now: Date) => {
  const { teardown } = run;
  if (teardown === null) return run.setup.flatMap((duty) => dutyRow(duty, 'setup', false)) satisfies OwesRow[];
  const { state, reason, at, dueAt, message } = teardown;
  const folder = run.onDisk.work === true;
  const stands = worktreeSaid({ state, reason, looked: at !== null, onDisk: run.onDisk.worktrees || folder });
  const own = stands === null ? null : WORKTREE_OWED[stands];
  const goes = stands === 'NotDue' ? dueAt : null;
  const worktree: OwesRow[] =
    own === null
      ? []
      : [
          {
            key: 'worktree',
            name: folder ? 'work folder' : 'worktree',
            program: null,
            word: goes === null ? own.word : goesAt(instantWords(new Date(goes), now)),
            hue: own.hue,
            goes,
            message: own.says ? message : null,
            skip: null,
          },
        ];
  return [
    ...worktree,
    ...transcriptsRow(transcriptsDuty(teardown), now),
    ...teardown.duties.flatMap((duty) => dutyRow(duty, 'teardown', true)),
  ] satisfies OwesRow[];
};
