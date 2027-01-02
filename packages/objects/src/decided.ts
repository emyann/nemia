/**
 * Whose decision an answer was, as the one who answers says it: theirs, or a user's word they pass on (`Decided`), beside the `actor` a
 * write records, which the api proves. It is a statement and no proof, and one that is absent is not said: nothing fills it in. The words a
 * person reads of it (`decidedWords`), and why one is not taken (`decidedRefusal`). Plain Schemas of JSON. Pure.
 */
import { Schema } from 'effect';
import type { Decided as DecidedSaid, DecidedRefusalOf } from '../contracts/decided.contract.ts';
import { USER_NAME } from './token.ts';
import { DECIDED_HOW, type EventReason } from './words.ts';

export type { DecidedRefusal } from '../contracts/decided.contract.ts';

const [OWN, RELAYED] = DECIDED_HOW;

/** Whose decision an answer was, as the one who answered says: their own, or the word of the user `of`, passed on. */
export const Decided = Schema.Union([
  Schema.Struct({
    how: Schema.Literal(OWN).annotate({
      description: 'own: the one who answers decided it, under a standing consent included.',
    }),
    of: Schema.optionalKey(
      Schema.Never.annotate({
        description: 'Refused: a decision of their own is nobody else\'s word.',
        message: 'a decision of your own names no user: leave "of" out, or say "how": "relayed" for the word of the user it names',
      }),
    ),
  }),
  Schema.Struct({
    how: Schema.Literal(RELAYED).annotate({
      description: "relayed: the one who answers passed on a user's word.",
    }),
    of: Schema.String.annotate({
      description: 'The user whose word it was, by name; its form is checked, not that Nemia knows the user.',
    }).check(Schema.isPattern(USER_NAME, { message: "of takes a user's name: letters, digits, ., _ or -, 63 at most" })),
  }),
]).annotate({
  identifier: 'Decided',
  description:
    'Whose decision an answer was, as the one who answers says: their own, or the word of a user, passed on. It is their statement, not proof: Nemia checks neither that they decided nor that the user said so. Absent where they did not say, and never guessed.',
}) satisfies Schema.Schema<DecidedSaid>;
export type Decided = typeof Decided.Type;

/**
 * Why the statement an answer carries is not taken, null where it is. Proved by `contracts/decided.contract.ts`.
 * @param answers Whether the call that carries it answers anything.
 * @param user The caller's user name, null for an agent.
 * @param said What the caller says of whose decision it was, null where they do not say.
 */
export const decidedRefusal: DecidedRefusalOf = (answers, user, said) => {
  if (said === null) return null;
  if (!answers) return 'nothing-decided';
  return said.how === 'relayed' && user !== null && said.of === user ? 'own-word' : null;
};

/**
 * Whose decision an answer was, in the words a person reads: `own decision`, `on ann's word`, or `not said`.
 * @param said What the one who answered said; undefined where they did not say.
 */
export const decidedWords = (said: Decided | undefined) =>
  said === undefined ? 'not said' : said.how === 'own' ? 'own decision' : `on ${said.of}'s word`;

/** The reasons of a line that says an answer, a yes or a no. */
const ANSWER_REASONS: readonly (string | undefined)[] = ['Approved', 'Answered', 'Declined'] satisfies readonly EventReason[];

/**
 * Whose decision the answer a line of the feed says was, in words (`decidedWords`), `not said` among them; undefined for a line that says
 * no answer.
 * @param line The line's reason, and what the one who answered said of whose decision it was where the line carries it.
 */
export const lineDecidedWords = (line: { readonly reason?: string | undefined; readonly decided?: Decided | undefined }) =>
  ANSWER_REASONS.includes(line.reason) ? decidedWords(line.decided) : undefined;
