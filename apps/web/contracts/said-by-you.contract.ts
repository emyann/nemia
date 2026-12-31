/**
 * Whether a person's words to a step are the viewer's own (`saidByYou`, src/lib/say.ts), so the session's page says `You said` of theirs
 * and names whoever else said the rest. Judged by who said them as the api serves it (`Said.actor`), never by a sentence that names them.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import { OWNER_USER, type Actor } from 'objects';

/** The user an actor is, by name: the owner where the record names none. */
const nameOf = (actor: Actor) => actor.user ?? OWNER_USER;

const saidByYouSpec = spec<(actor: Actor | null, me: string | null) => boolean>({
  ensures: {
    yoursUnderAnyTokenOfYours: {
      description: 'Words said by the user the viewer is signed in as are theirs, whatever token they were said on',
      condition: ({ input: [actor, me], output }) => actor === null || actor.kind !== 'user' || nameOf(actor) !== me || output,
    },
    anothersAreNeverYours: {
      description: 'Words said by another user are never the viewer’s',
      condition: ({ input: [actor, me], output }) =>
        actor === null || me === null || actor.kind !== 'user' || nameOf(actor) === me || !output,
    },
    anAgentsAreNeverYours: {
      description: 'Words an agent said are never the viewer’s, one that bears their name included',
      condition: ({ input: [actor], output }) => actor === null || actor.kind !== 'agent' || !output,
    },
    aFactorysAreNeverYours: {
      description: 'Words a factory said are never the viewer’s, whoever they are and whether or not the api has named them',
      condition: ({ input: [actor], output }) => actor === null || actor.kind !== 'factory' || !output,
    },
    yoursWhereNobodyIsNamed: {
      description: 'A person’s words with nobody named on them, or read by a viewer the api has not named, read as the viewer’s',
      condition: ({ input: [actor, me], output }) => (actor !== null && (me !== null || actor.kind !== 'user')) || output,
    },
  },
});

/** `saidByYou`'s type, which src/lib/say.ts takes. */
export type SaidByYou = Implementation<typeof saidByYouSpec>;
