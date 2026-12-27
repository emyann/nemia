/**
 * What a try of a step says it asked of a person, as counts (agent-orchestrator, src/resource/try-asked.ts, `tryAskedOf`): the `asked` of
 * each try the step read serves, kept beside whatever keys a reader asked, so a narrow read cannot conclude "none" from what it left out.
 *
 * A zero is a claim: this try asked nothing. It is made only of a closeout that was read and whose questions and asks were read too. A
 * try that has not signed off, one whose closeout does not read, and one whose question or ask fields the run refuses (nobody can count
 * what does not decode) say null: not known, never none.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** What a try asked of a person: how many questions, and how many things only a person can do outside Nemia. */
export type TryAsked = { readonly questions: number; readonly toDo: number };

/**
 * What is read of a try: whether its closeout is there and reads (`read`), whether the run refuses its question or ask fields (`refused`),
 * and how many questions and things to do were decoded from them.
 */
export type TryRead = { readonly read: boolean; readonly refused: boolean; readonly questions: number; readonly toDo: number };

const tryAskedSpec = spec<(of: TryRead) => TryAsked | null>({
  requires: ({ input: [of] }) => of.questions >= 0 && of.toDo >= 0,
  ensures: {
    unknownIsNeverNone: {
      description: 'A try whose closeout, questions or asks were not read says nothing of what it asked, and never zero',
      condition: ({ input: [of], output }) => (of.read && !of.refused) || output === null,
    },
    whatWasReadIsCounted: {
      description: 'A try whose closeout, questions and asks were read says how many of each it asked, zero where none',
      condition: ({ input: [of], output }) =>
        !of.read || of.refused || (output !== null && output.questions === of.questions && output.toDo === of.toDo),
    },
  },
});

/** `tryAskedOf`'s type, which `src/resource/try-asked.ts` takes. */
export type TryAskedOf = Implementation<typeof tryAskedSpec>;
