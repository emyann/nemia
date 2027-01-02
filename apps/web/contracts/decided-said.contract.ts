/**
 * What the board says of whose decision an answer is, as the person who gives it has it chosen beside the press (`decidedSaid`,
 * src/lib/decidedSaid.ts): theirs, or someone else's, whom they name. What is sent is what is drawn chosen, never a guess: an answer
 * said to be someone else's with nobody readable named is not sent, neither as the person's own nor as unsaid. Whether the one named
 * may be the caller is the api's to refuse (objects, `decidedRefusal`). Pure.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { Decided } from 'objects';

/** Whose the decision is chosen to be: the person's who answers (`mine`), or another's whose word they pass on (`theirs`). */
export type Whose = 'mine' | 'theirs';

const decidedSaidSpec = spec<(whose: Whose, user: string | null) => Decided | null>({
  ensures: {
    mineIsTheirOwn: {
      description:
        "A decision chosen as the person's own is sent as their own and names nobody, whatever name was typed before they chose it",
      condition: ({ input: [whose], output }) =>
        whose === 'mine' ? output !== null && output.how === 'own' && output.of === undefined : true,
    },
    theirsNamesWhoDecided: {
      description: "A decision chosen as someone else's is sent as the word of the user named, and of no other",
      condition: ({ input: [whose, user], output }) =>
        whose === 'theirs' && user !== null ? output !== null && output.how === 'relayed' && output.of === user : true,
    },
    theirsWithNobodyNamedWaits: {
      description: "A decision chosen as someone else's with nobody named is not said, and the press waits",
      condition: ({ input: [whose, user], output }) => (whose === 'theirs' && user === null ? output === null : true),
    },
  },
});

/**
 * Whose decision an answer is said to be, null where the press waits for a name: what the person chose, and the name they typed, null where
 * it is empty or not written as a user's name.
 */
export type DecidedSaidOf = Implementation<typeof decidedSaidSpec>;
