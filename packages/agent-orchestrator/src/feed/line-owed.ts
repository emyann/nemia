/**
 * Whether the feed owes a line for a run or a step, by what it said of it last (`lineOwed`, proved by contracts/line-owed.contract.ts),
 * read off two words of the feed as it keeps them (`owed`). Pure.
 */
import type { EventBlocker } from 'objects';
import type { LineOwed } from '../../contracts/line-owed.contract.ts';
import type { AnswerVia, WaitOn } from '../phase/phase.ts';
import { unpruned, type Reason } from './reason.ts';

/**
 * Whether a line is owed: where the word is new, but for a run at rest whose state is the one said last; else by what blocks, where both
 * lines say it, whatever the note and at rest or not; else by a note that moved, while the run is not at rest.
 * @param last What the feed said of it last, or null where it has said nothing.
 * @param now What the pass judged of it.
 * @param atRest Whether the pass found the run at rest, whose notes, or words for the same state, moving alone are a change of
 *   wording.
 * @public Read by the verifier, which proves an exported function.
 */
export const lineOwed: LineOwed = (last, now, atRest) => {
  if (last === null) return true;
  const sameState = atRest && last.code !== null && last.code === now.code;
  if (last.word !== now.word && !sameState) return true;
  if (last.blockers !== null && now.blockers !== null) return last.blockers !== now.blockers;
  return !atRest && last.note !== now.note;
};

/**
 * What blocks as one text, its fields in a fixed order, so a line read back compares equal to the line written; null where nothing does.
 */
const blockersText = (blockers: readonly EventBlocker[] | undefined) =>
  blockers === undefined || blockers.length === 0
    ? null
    : JSON.stringify(blockers.map(({ reason, message, remedy }) => [reason ?? null, message, remedy ?? null]));

/** A word the feed keeps, as this choice reads it: its note, what blocks, and the codes of the state it stands for. */
type Said = {
  readonly word: string;
  readonly note?: string;
  readonly blockers?: readonly EventBlocker[];
  readonly reason?: Reason;
  readonly on?: WaitOn;
  readonly via?: AnswerVia;
};

/** The codes of a said as one text, null where it names no reason this version knows. */
const codeText = ({ reason, on, via }: Said) =>
  reason === undefined || reason === 'Unknown' ? null : JSON.stringify([reason, on ?? null, via ?? null]);

/**
 * `said` as `lineOwed` compares it. A run's word is compared without its `(pruned)`, since a prune is no news of how the run ended; its
 * code is left out, its word being its status.
 */
const comparedOf = (said: Said, kind: 'Run' | 'Step') => ({
  word: kind === 'Run' ? unpruned(said.word) : said.word,
  note: said.note ?? null,
  blockers: blockersText(said.blockers),
  code: kind === 'Step' ? codeText(said) : null,
});

/**
 * Whether the feed owes a line for `now`, having said `last` of the same thing last (`lineOwed`).
 * @param last What the feed keeps of it, or undefined where it has said nothing.
 * @param now What the pass judged of it.
 * @param atRest Whether the pass found the run at rest.
 * @param kind Whether it is said of a run or of a step.
 */
export const owed = (last: Said | undefined, now: Said, atRest: boolean, kind: 'Run' | 'Step') =>
  lineOwed(last === undefined ? null : comparedOf(last, kind), comparedOf(now, kind), atRest);
