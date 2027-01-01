/**
 * What a box of a view says of the text typed in it, on the step's and the agent's form: one word and the refusals drawn under it
 * (`viewStandOf`, proved by contracts/view-check.contract.ts). The board judges no view: what it reads is the api's dry run of the save.
 */
import type { StatusCause } from 'objects';
import type { DraftAnswer, DraftCause, ViewKey, ViewStand, ViewStandOf } from '../../contracts/view-check.contract.ts';
import { problemOf } from './stepEdit.ts';
import type { JsonObject } from './api/viewJson.ts';

export type { ViewKey };

/**
 * What the api's dry run of a whole draft answered: it would be written, with the schema each step (by its name), or the agent (by its
 * own), signs off with, which a view's preview is filled from; it is refused; or it was not judged.
 */
export type DraftChecked =
  | { kind: 'clean'; outputs: Readonly<Record<string, JsonObject>> }
  | { kind: 'refused'; message: string; causes: readonly StatusCause[] }
  | { kind: 'unread' };

/** A draft's dry run as a form holds it: the last answer, null before the first, and whether it is of the draft as it is now. */
export type DraftCheck = { answer: DraftChecked | null; fresh: boolean };

/**
 * What a box of a view says: its word, and the refusals of the last answer about it, or, where none is, what stopped the check and
 * is about no view: the other view's are under its own box.
 * @param asked Whose view it is, whether anything is written in it, and the last answer of the dry run.
 */
export const viewStandOf: ViewStandOf = (asked) => {
  if (!asked.written) return { word: 'empty', says: [] };
  const causes = asked.answer !== null && asked.answer.kind === 'refused' ? asked.answer.causes : [];
  const own = causes.filter((cause) => cause.key === asked.key);
  const says = own.length > 0 ? own : causes.filter((cause) => cause.key !== 'view' && cause.key !== 'gateView');
  if (!asked.fresh || asked.answer === null) return { word: 'checking', says };
  if (asked.answer.kind === 'clean') return { word: 'valid', says };
  if (asked.answer.kind === 'unread') return { word: 'unread', says };
  return { word: own.length > 0 ? 'refused' : 'elsewhere', says };
};

/**
 * The refusals of a dry run as a form's boxes read them: each about a key of this step or agent, or, its key null, about anything else.
 * A refusal that names no cause is one of its whole message.
 * @param refusal The refusal's message and its causes.
 * @param step The step whose form it is; null on an agent's.
 */
export const draftCausesOf = (refusal: { message: string; causes: readonly StatusCause[] }, step: string | null) => {
  if (refusal.causes.length === 0) return [{ key: null, message: refusal.message }] satisfies DraftCause[] as DraftCause[];
  return refusal.causes.map((cause) => {
    const problem = problemOf(cause, step ?? '');
    return { key: problem.step === step ? problem.key : null, message: problem.message || refusal.message } satisfies DraftCause;
  });
};

/**
 * A dry run's answer as the boxes of one step's or one agent's form read it.
 * @param checked What the dry run answered; null before the first.
 * @param step The step whose form it is; null on an agent's.
 */
export const draftAnswerOf = (checked: DraftChecked | null, step: string | null) =>
  (checked?.kind === 'refused'
    ? { kind: 'refused', causes: draftCausesOf(checked, step) }
    : checked) satisfies DraftAnswer | null as DraftAnswer | null;

/**
 * The word under a box: none where nothing is written in it.
 * @param stand What the box says (`viewStandOf`).
 */
export const standWord = (stand: ViewStand) => {
  const { word, says } = stand;
  if (word === 'refused') return `${says.length} problem${says.length === 1 ? '' : 's'}`;
  return { empty: '', checking: 'Checking', valid: 'Valid', elsewhere: 'Not checked', unread: 'Not checked' }[word];
};
