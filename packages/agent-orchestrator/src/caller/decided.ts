/**
 * Whose decision an answer was, as its caller says it, judged before anything is written (`decidedInvalid`): objects' `decidedRefusal` is
 * the rule, and this its one wiring, for a run's approve and retry and a proposal's approve and decline alike.
 */
import { type Actor, type Decided, decidedRefusal, OWNER_USER } from 'objects';
import { Invalid } from '../refusal/refusal.ts';
import type { ProposalCaller } from './caller.ts';

/**
 * The refusal, `Invalid` on `payload.decided`, of a statement the call cannot carry: one on a call that answers nothing, and one where a
 * user passes on their own word. Null where it is taken, and where the caller does not say.
 * @param object What the call answers: its kind and its name.
 * @param answers Whether the call answers anything.
 * @param caller Who calls; absent for an in-process program, which is the user `owner`.
 * @param said What they say of whose decision it was; undefined where they do not.
 */
export const decidedInvalid = (
  object: { readonly kind: 'Run' | 'Proposal'; readonly name: string },
  answers: boolean,
  caller: ProposalCaller | undefined,
  said: Decided | undefined,
) => {
  const user = caller === undefined ? OWNER_USER : caller.kind === 'user' ? caller.name : null;
  const refused = decidedRefusal(answers, user, said ?? null);
  if (refused === null) return null;
  return new Invalid({
    message:
      refused === 'own-word'
        ? `you call as ${user}, so the word of ${user} is a decision of your own: say --own, or "decided": { "how": "own" } to the api. Nothing was written.`
        : 'decided says whose decision an answer was, and this call answers nothing: leave out --own and --word-of, or "decided" to the api, or answer with words or answers. Nothing was written.',
    details: { ...object, causes: [{ reason: 'FieldValueInvalid', field: 'payload.decided' }] },
  });
};

/**
 * Who gave an answer, and whose decision it was where they said, as an answer's record holds both: each key only where it has a value.
 * @param said The caller as the record names them, and their statement; either undefined where it is not known.
 */
export const givenBy = (said: { readonly actor?: Actor | undefined; readonly decided?: Decided | undefined }) => ({
  ...(said.actor === undefined ? {} : { actor: said.actor }),
  ...(said.decided === undefined ? {} : { decided: said.decided }),
});
