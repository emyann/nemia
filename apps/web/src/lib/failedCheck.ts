/**
 * A failed check as a run's card and row say it: which check, why in a few words, whose failure it is, and the move that unblocks it
 * (`failedCheckOf`, proved by contracts/failed-check.contract.ts). Read from the codes the store serves on a step's `check`; the board
 * decides no move, it shows the store's. Pure.
 */
import type { StepCheck } from 'objects';
import type { FailedCheckInput, FailedCheckOf } from '../../contracts/failed-check.contract.ts';
import { CAUSE_MAX, CAUSE_WORDS } from './words.ts';

export type { FailedCheck } from '../../contracts/failed-check.contract.ts';

/** The word of whose a failure is, by the move that unblocks it. */
const wordOf = (move: FailedCheckInput['unblock']) => (move === 'recheck' ? 'machine' : move === 'retry' ? 'change' : 'person');

/** The whole cause a check says: its memory kill, its not finishing, its writer's whole words, its last refused line, else its exit. */
const wholeOf = (c: FailedCheckInput) => {
  if (c.oomKilled !== null) return CAUSE_WORDS.memory;
  if (c.result === 'unfinished') return CAUSE_WORDS.unfinished;
  if (c.message !== null) return c.message;
  if (c.lastLine !== null) return c.lastLine;
  return c.exit === null ? CAUSE_WORDS.failed : `exit ${c.exit}`;
};

/**
 * A check that did not pass as the card says it: its name, its cause cut to `CAUSE_MAX` with the whole beside it, whose failure it is and
 * the move the store says unblocks it; null where the store says nothing unblocks it. Pure.
 * @param check The deciding check's codes and words, null where the step has none.
 */
export const failedCheckOf: FailedCheckOf = (check) => {
  if (check === null || check.unblock === null) return null;
  const whole = wholeOf(check);
  const lead = check.oomKilled === null && check.result !== 'unfinished' && check.lead !== null ? check.lead : whole;
  return {
    check: check.name,
    cause: lead.length > CAUSE_MAX ? lead.slice(0, CAUSE_MAX) : lead,
    whole,
    word: wordOf(check.unblock),
    move: check.unblock,
  };
};

/** The last non-blank line of a log, trimmed, or null where it has none. */
const lastLineOf = (lines: readonly string[] | undefined) =>
  lines
    ?.map((line) => line.trim())
    .filter((line) => line !== '')
    .at(-1) ?? null;

/**
 * The line a refused check ends on: the last non-blank line of its errors, else of its output, trimmed; null where it printed none.
 * @param refused What the failed check printed, null where it did not fail.
 */
export const lastSaidLine = (refused: Pick<NonNullable<StepCheck['refused']>, 'stdout' | 'stderr'> | null) =>
  refused === null ? null : (lastLineOf(refused.stderr.lines) ?? lastLineOf(refused.stdout?.lines));

/**
 * A writer's message cut at its first sentence: its first line, ended at its first full stop, question or exclamation mark followed by a
 * space; null where it says nothing.
 * @param message The writer's words, null where none were written.
 */
export const firstSentence = (message: string | null) => {
  const line = message
    ?.split('\n')
    .find((l) => l.trim() !== '')
    ?.trim();
  if (line === undefined) return null;
  const stop = line.search(/[.!?](\s|$)/);
  const said = stop < 0 ? line : line.slice(0, stop);
  return said.replace(/[.!?]+$/, '') || line;
};

/**
 * What the card reads of a step's deciding check: its codes and its words, in the shape `failedCheckOf` takes. A check that waits on a
 * condition has no verdict of its own: written False it failed, in the writer's words.
 * @param check The step's deciding check, null where it has none.
 */
export const failedInputOf = (check: StepCheck | null) => {
  if (check === null) return null;
  const said = check.condition?.message?.trim() || null;
  return {
    name: check.name,
    result: check.condition?.status === 'False' ? 'failed' : (check.verdict?.result ?? null),
    exit: check.verdict?.exit ?? null,
    unblock: check.unblock,
    oomKilled: check.oomKilled,
    message: said,
    lead: firstSentence(said),
    lastLine: lastSaidLine(check.refused),
  } satisfies FailedCheckInput;
};
