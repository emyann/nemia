/** What a question shows as answered, whatever its state: the one part that draws a question reads its choices and its words from here. */
import type { QuestionSaidOf } from '../../../contracts/question-said.contract.ts';

/**
 * The choices, words and way out a question shows, proved by `contracts/question-said.contract.ts`.
 * @param stand How the question stands, and whether the viewer may answer it.
 * @param draft What the viewer has said of it so far.
 * @param given What the approval recorded for it, null where it recorded nothing.
 */
export const questionSaidOf: QuestionSaidOf = (stand, draft, given) => {
  if (stand.answer) return draft;
  if (stand.state !== 'settled' || given === null) return { chose: [], own: '', way: null };
  return { chose: given.chose, own: given.own ?? '', way: given.none === true ? 'none' : null };
};
