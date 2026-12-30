/**
 * Whether a person's words to a step are the viewer's own (`saidByYou`, src/lib/say.ts), so the session's page says `You said` of theirs
 * and names whoever else said the rest. Asked only of a person's words: an agent's stand under its name (`from`).
 *
 * `by` is who said them as the api serves it (`Said.by`, `actorWords` of `objects`): the user's name, or the name, `, on ` and the token
 * they presented.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** What stands between a user's name and their token in `actorWords`; joined with `+`, since the verifier reads no template string. */
const ON_A_TOKEN = ', on ';

const saidByYouSpec = spec<(by: string | null, me: string | null) => boolean>({
  ensures: {
    yoursUnderAnyTokenOfYours: {
      description: 'Words said under the viewer’s name, with a token or with none, are theirs',
      condition: ({ input: [by, me], output }) => by === null || me === null || !(by === me || by.startsWith(me + ON_A_TOKEN)) || output,
    },
    anothersAreNeverYours: {
      description: 'Words said under another name are never the viewer’s, one that only begins as theirs does included',
      condition: ({ input: [by, me], output }) => by === null || me === null || by === me || by.startsWith(me + ON_A_TOKEN) || !output,
    },
    yoursWhereNobodyIsNamed: {
      description: 'Words with nobody named on them, as the page’s own just sent, or a viewer the api has not named, read as the viewer’s',
      condition: ({ input: [by, me], output }) => (by !== null && me !== null) || output,
    },
  },
});

/** `saidByYou`'s type, which src/lib/say.ts takes. */
export type SaidByYou = Implementation<typeof saidByYouSpec>;
