/**
 * Whether what an answer says of whose decision it was can be taken with the call that carries it (objects, src/decided.ts,
 * `decidedRefusal`): a yes or a no at a gate, the answers to a blocked step, or the approval or decline of a proposal.
 *
 * The one who answers may say that they decided (`own`), a standing consent they act under included, or that they passed on a user's word
 * (`relayed`, `of` that user). It is their statement and no proof: nothing here, and nothing that calls it, checks that the user said so.
 * So only two statements are refused: one on a call that answers nothing (an approval taken back, a check run again), which would be a
 * statement about no decision, and one where a user passes on their own word, which is a decision of their own under another name and would
 * be missed by who lists those. Saying nothing is always taken, and stays unsaid. That `of` is written as a user's name is the schema's
 * to refuse, not this function's. Pure.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** Whose decision an answer was, as the one who answers says: their own, or the word of the user `of`, passed on. */
export type Decided = { readonly how: 'own' } | { readonly how: 'relayed'; readonly of: string };

/** Why the statement is not taken: the call answers nothing (`nothing-decided`), or the word passed on is the caller's own (`own-word`). */
export type DecidedRefusal = 'nothing-decided' | 'own-word';

/** Whether `said` passes on the word of `user`, the caller's own name; never where the caller is no user. */
const passesOnOwn = (user: string | null, said: Decided) => user !== null && said.how === 'relayed' && said.of === user;

const decidedRefusalSpec = spec<(answers: boolean, user: string | null, said: Decided | null) => DecidedRefusal | null>({
  ensures: {
    unsaidIsTaken: {
      description: 'An answer that does not say whose decision it was is taken, and so is a call that answers nothing and says nothing',
      condition: ({ input: [, , said], output }) => (said === null ? output === null : true),
    },
    nothingDecidedIsRefused: {
      description: 'A statement on a call that answers nothing is refused as that, whatever it says',
      condition: ({ input: [answers, , said], output }) => (said !== null && !answers ? output === 'nothing-decided' : true),
    },
    ownWordIsRefused: {
      description: 'On an answer, a user who passes on their own word is refused: that is a decision of theirs',
      condition: ({ input: [answers, user, said], output }) =>
        said !== null && answers && passesOnOwn(user, said) ? output === 'own-word' : true,
    },
    anyOtherIsTaken: {
      description: "On an answer, a decision of one's own is taken, and so is the word of anyone else, from a user or an agent",
      condition: ({ input: [answers, user, said], output }) =>
        said !== null && answers && !passesOnOwn(user, said) ? output === null : true,
    },
  },
});

/**
 * Why the statement an answer carries is not taken, null where it is: whether the call answers anything, the caller's user name (null for
 * an agent), and what the caller says of whose decision it was, null where they do not say.
 */
export type DecidedRefusalOf = Implementation<typeof decidedRefusalSpec>;
