/**
 * How a key of an answer stands to the keys a read asks (objects, src/keys-asked.ts, `keyStanding`): `?keys=` of a run's read and a
 * step's names the keys to answer, each a dotted path from the answer's root (`status.steps.check`, `tries.checks`), a list on the way
 * read through to each of its items. The answer is walked key by key, and each is kept whole, opened, or left out by this verdict.
 *
 * To ask for a key is to ask for all it holds. A key above one asked is there only to reach it. Anything else was not asked, and a key
 * that merely begins with the letters of another is another key: `status.phases` is no part of `status.phase`.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** How a key stands: `whole`, answered with all it holds; `part`, opened for a key asked beneath it; `out`, not answered. */
export type KeyStanding = 'whole' | 'part' | 'out';

/** Whether the key at `path` is beneath the one at `above`. Joined with `+`: the verifier does not read what a template string holds. */
const beneath = (path: string, above: string) => path.startsWith(above + '.');

/** Whether `asked` names `path` or a key above it. */
const covered = (path: string, asked: readonly string[]) => asked.some((key) => key === path || beneath(path, key));

/** Whether `asked` names a key beneath `path`. */
const reached = (path: string, asked: readonly string[]) => asked.some((key) => beneath(key, path));

const keyStandingSpec = spec<(path: string, asked: readonly string[]) => KeyStanding>({
  ensures: {
    askedWithAllItHolds: {
      description: 'A key is answered whole exactly where it, or a key above it, is asked',
      condition: ({ input: [path, asked], output }) => (output === 'whole') === covered(path, asked),
    },
    openedToReachOneAsked: {
      description: 'A key not asked itself is opened exactly where a key beneath it is asked',
      condition: ({ input: [path, asked], output }) => (output === 'part') === (!covered(path, asked) && reached(path, asked)),
    },
    nothingElseIsAnswered: {
      description: 'A key that no key asked is, is above or is beneath is left out',
      condition: ({ input: [path, asked], output }) => covered(path, asked) || reached(path, asked) || output === 'out',
    },
  },
});

/** `keyStanding`'s type, which `src/keys-asked.ts` takes. */
export type KeyStandingOf = Implementation<typeof keyStandingSpec>;
