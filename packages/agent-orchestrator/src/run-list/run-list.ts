/**
 * The pure parts of a run's list on the generic path: a run's namespace (`runNamespace`, proved by contracts/run-namespace.contract.ts),
 * the factory its record names, `default` for one that names none, as a card's is; the list's `?fieldSelector=`, one term on `status.state`
 * (`runStateSelector`, proved by contracts/run-state-selector.contract.ts) or on a finished run's `status.outcome` (`runOutcomeSelector`,
 * proved by contracts/run-outcome-selector.contract.ts); and the `continue` token that names a place in the finished runs' list, which the
 * database orders newest first (`finishedToken`, `finishedAfter`).
 */
import { DEFAULT_NAMESPACE, RUN_OUTCOMES, RUN_STATES } from 'objects';
import type { RunNamespace } from '../../contracts/run-namespace.contract.ts';
import type { RunOutcomeSelectorOf, RunSelector } from '../../contracts/run-outcome-selector.contract.ts';
import type { RunOwesSelectorOf } from '../../contracts/run-owes-selector.contract.ts';
import type { RunStateSelectorOf } from '../../contracts/run-state-selector.contract.ts';
import { Invalid } from '../refusal/refusal.ts';

export type { RunSelector };

/**
 * The namespace of a run whose record names `factory`: that factory, or `default` for none.
 * @param factory The factory the run's record names, or undefined where it names none.
 */
export const runNamespace: RunNamespace = (factory) => factory ?? DEFAULT_NAMESPACE;

/** The field a run's list is selected by. */
const FIELD = 'status.state';

/** `word` as a run's state, or null where it is none. */
const stateOf = (word: string) => RUN_STATES.find((s) => s === word) ?? null;

/**
 * The selector `text` spells (`RunStateSelector`): `status.state`, then `==`, `!=` or `=`, then a run's state; null for anything else.
 * @param text The selector's text, as a list was asked it.
 */
export const runStateSelector: RunStateSelectorOf = (text) => {
  if (!text.startsWith(FIELD)) return null;
  const rest = text.slice(FIELD.length);
  const operator = rest.startsWith('==') ? '==' : rest.startsWith('!=') ? '!=' : rest.startsWith('=') ? '=' : null;
  if (operator === null) return null;
  const state = stateOf(rest.slice(operator.length));
  return state === null ? null : { state, equal: operator !== '!=' };
};

/** The field a run's list is selected by on a finished run's outcome. */
const OUTCOME_FIELD = 'status.outcome';

/** `word` as a finished run's outcome, or null where it is none. */
const outcomeOf = (word: string) => RUN_OUTCOMES.find((o) => o === word) ?? null;

/**
 * The selector `text` spells on a finished run's outcome (`RunOutcomeSelector`): `status.outcome`, then `==`, `!=` or `=`, then an
 * outcome; null for anything else.
 * @param text The selector's text, as a list was asked it.
 */
export const runOutcomeSelector: RunOutcomeSelectorOf = (text) => {
  if (!text.startsWith(OUTCOME_FIELD)) return null;
  const rest = text.slice(OUTCOME_FIELD.length);
  const operator = rest.startsWith('==') ? '==' : rest.startsWith('!=') ? '!=' : rest.startsWith('=') ? '=' : null;
  if (operator === null) return null;
  const outcome = outcomeOf(rest.slice(operator.length));
  return outcome === null ? null : { outcome, equal: operator !== '!=' };
};

/** Each way the duty a run owes is asked by, the longer first: `status.owes=` opens the text of `status.owes==` too. */
const OWES_EQUAL_TWICE = 'status.owes==';
const OWES_UNEQUAL = 'status.owes!=';
const OWES_EQUAL = 'status.owes=';

/**
 * The selector `text` spells on what a run owes (`RunOwesSelector`): `status.owes`, then `==`, `!=` or `=`, then a duty's name; null for
 * anything else.
 * @param text The selector's text, as a list was asked it.
 */
export const runOwesSelector: RunOwesSelectorOf = (text) => {
  const spelled = text.startsWith(OWES_EQUAL_TWICE)
    ? { owes: text.slice(OWES_EQUAL_TWICE.length), equal: true }
    : text.startsWith(OWES_UNEQUAL)
      ? { owes: text.slice(OWES_UNEQUAL.length), equal: false }
      : text.startsWith(OWES_EQUAL)
        ? { owes: text.slice(OWES_EQUAL.length), equal: true }
        : null;
  if (spelled === null || spelled.owes === '' || spelled.owes.startsWith('=') || spelled.owes.includes(',')) return null;
  return spelled;
};

/** A finished run's place in its list: its name, and when its work stopped (ISO), as its status says `finishedAt`. */
export type Finished = { readonly name: string; readonly finishedAt: string };

/** The finished order's mark on a `continue` token: a name-order token is base64url alone, which holds no `.`. */
const FINISHED_MARK = 'f.';

/**
 * The `continue` token that asks for the finished runs after `run`: `f.`, then the base64url of `[finishedAt, name]` as JSON.
 * @param run The last finished run a page answered: its name and when its work stopped.
 */
export const finishedToken = (run: Finished) =>
  FINISHED_MARK + Buffer.from(JSON.stringify([run.finishedAt, run.name]), 'utf8').toString('base64url');

/** The token's refusal: it names the fix. */
const badFinishedToken = (token: string) =>
  new Invalid({
    details: { causes: [{ reason: 'FieldValueInvalid', field: 'query.continue' }] },
    message: `continue ${JSON.stringify(token)} is no token of the finished runs' list (fieldSelector=status.state=finished, or status.outcome=<outcome>): pass the continue its last page's metadata answered, as it is, or leave continue out to read from the newest`,
  });

/**
 * The place `token` was made of (`finishedToken`), or `Invalid` where it is none: a name-order token among them.
 * @param token The `continue` token a page's metadata answered.
 */
export const finishedAfter = (token: string) => {
  const body = token.slice(FINISHED_MARK.length);
  if (!token.startsWith(FINISHED_MARK) || !/^[A-Za-z0-9_-]+$/.test(body)) return badFinishedToken(token);
  let read: unknown;
  try {
    read = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
  } catch {
    return badFinishedToken(token);
  }
  if (!Array.isArray(read) || read.length !== 2) return badFinishedToken(token);
  const [finishedAt, name]: unknown[] = read;
  if (typeof finishedAt !== 'string' || typeof name !== 'string' || !Number.isFinite(Date.parse(finishedAt)))
    return badFinishedToken(token);
  const place = { name, finishedAt };
  return finishedToken(place) === token ? place : badFinishedToken(token);
};
