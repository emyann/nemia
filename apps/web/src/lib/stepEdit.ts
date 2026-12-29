/**
 * What the board decides while a person edits a step's file: what Save offers (`saveOffer`) and where each problem Nemia's check
 * answered is drawn (`problemsPlaced`), both proved by contracts/step-edit.contract.ts. The board checks nothing itself: a problem is a
 * cause of the api's dry run, read by `problemOf`, and what it suggests is the api's, written in the text by `fixWritten`.
 */
import { stepOfField, wordAt, type DefinitionOrigin, type StatusCause } from 'objects';
import type { EditPress, EditPressOf, Placed, Problem, ProblemsPlaced, SaveOffer, SaveWord } from '../../contracts/step-edit.contract.ts';
import { byLine } from './byLine';

export type { EditPress, Placed, Problem, SaveWord };

/**
 * What the edit page's press does with a clean text: yours is saved, a factory's own is saved as an approved proposal or, where the
 * api's read says someone else approves it, proposed; a builtin's or the repository's is never written.
 * @param origin Where the workflow is read from.
 * @param savesApproved Whether the api's read says the caller's own save would be approved (`status.savesApproved`); absent for none.
 */
export const editPress: EditPressOf = (origin, savesApproved) => {
  if (origin === 'user') return 'save';
  if (origin !== 'factory') return 'none';
  return savesApproved === false ? 'propose' : 'save';
};

/**
 * What Save offers where an edit stands: only `save` turns it on, for a changed text the last check answered clean.
 * @param state Whether the workflow is writable, the text as read, the text as typed, the last check and whether a save is out.
 */
export const saveOffer: SaveOffer = (state) => {
  if (!state.editable) return 'readOnly';
  if (state.text === state.base) return 'unchanged';
  if (state.saving) return 'saving';
  const checked = state.checked;
  if (checked === null || checked.text !== state.text) return 'checking';
  if (checked.conflict) return 'conflict';
  if (checked.problems > 0) return 'problems';
  return 'save';
};

/**
 * Each problem of a check put on a line of the file `step`, from the first line down, or above the file where it is about another
 * step, has no line, or a line the file lacks.
 * @param problems What the check answered.
 * @param step The step whose file is edited.
 * @param lines How many lines the text has.
 */
export const problemsPlaced: ProblemsPlaced = (problems, step, lines) => {
  const placed = byLine(problems.filter((p) => p.step === step && p.line !== null && p.line >= 1 && p.line <= lines));
  const above = problems.filter((p) => !(p.step === step && p.line !== null && p.line >= 1 && p.line <= lines));
  return { placed, above };
};

/**
 * One cause of the api's refusal as a problem: the step and the key its field names, its line and column, its code, its words, and the
 * fix or the hint it carries.
 * A cause with no field is about the one file a dry run changes, which the caller names.
 * @param cause The api's cause.
 * @param step The step whose file was sent.
 */
export const problemOf = (cause: StatusCause, step: string) =>
  ({
    step: cause.field === undefined ? step : (stepOfField(cause.field) ?? null),
    key: cause.field?.split('.').at(-1) ?? null,
    line: cause.line ?? null,
    column: cause.column ?? null,
    reason: cause.reason,
    message: cause.message ?? '',
    fix: cause.fix ?? null,
    hint: cause.hint ?? null,
  }) satisfies Problem;

/**
 * The text with a problem's fix written in place of the word at its line and column (objects' `wordAt`), every other character kept; the
 * text as it is for a problem with no fix, or no word at its place.
 * @param text The step's file as typed.
 * @param problem The problem, of the check of this very text.
 */
export const fixWritten = (text: string, problem: Pick<Problem, 'line' | 'column' | 'fix'>) => {
  const { line, column, fix } = problem;
  if (line === null || column === null || fix === null) return text;
  const lines = text.split('\n');
  const was = lines[line - 1] ?? '';
  const word = wordAt(was, column);
  if (word === '') return text;
  lines[line - 1] = `${was.slice(0, column - 1)}${fix}${was.slice(column - 1 + word.length)}`;
  return lines.join('\n');
};

/** What each word of Save says in the check's status. */
const SAVE_WORDS = {
  readOnly: 'Read only',
  unchanged: 'Nothing changed',
  checking: 'Checking',
  problems: 'Problems',
  conflict: 'Conflict',
  saving: 'Saving',
  save: 'Valid',
} as const satisfies Record<SaveWord, string>;

/**
 * The words of the check's status: how many problems stand, or the word of what Save offers.
 * @param offer What Save offers.
 * @param problems How many problems the last check answered.
 */
export const statusWord = (offer: SaveWord, problems: number) =>
  offer === 'problems' ? `${problems} problem${problems === 1 ? '' : 's'}` : SAVE_WORDS[offer];

/** Why a workflow of each origin is or is not edited here: the line the page says, one for each press a factory's own offers. */
export const EDIT_WAYS = {
  user: { line: 'Yours: Save writes it.' },
  builtin: { line: 'Comes with Nemia: read only.' },
  repo: { line: "The repository's file: edit it there." },
  factory: { line: 'Saved as an approved proposal.', proposeLine: 'Propose files it for another to approve.' },
} as const satisfies Record<DefinitionOrigin, { line: string; proposeLine?: string }>;
