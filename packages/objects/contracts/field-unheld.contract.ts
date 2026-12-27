/**
 * Whether a read of a step may name the fields it names (objects, src/run-tries.ts, `fieldUnheld`): `?fields=` names the fields of each
 * closeout's `output` to answer. A name no closeout of the answer knows is refused, naming what they hold, so an empty `output` never
 * stands for a name written wrong: a question read under a field that does not exist once read as "it asks none".
 *
 * A closeout knows a field it gave, and one it says it did not (its `missing`): a declared field it left out is answered as left out,
 * which is a fact about the closeout and no mistake of the reader. One its step declares only since the try was filed is neither. A
 * read of several tries is refused only for a name none of them knows, since a step's fields may have changed between two tries. Where
 * no try has signed off there is nothing to judge a name by: the answer says that there is no closeout.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** The name that asks for every field. */
const EVERY = '*';

/** Whether `name` is one of `names`. */
const among = (names: readonly string[], name: string) => names.some((n) => n === name);

/** Whether a name is one the read can answer: every field, or one a closeout knows. */
const answerable = (known: readonly (readonly string[])[], name: string) => name === EVERY || known.some((names) => among(names, name));

const fieldUnheldSpec = spec<(asked: readonly string[], known: readonly (readonly string[])[]) => string | null>({
  ensures: {
    refusedExactlyWhereNoCloseoutKnowsAName: {
      description: 'A read is refused exactly when some closeout is there to judge by and a name asked is known to none of them',
      condition: ({ input: [asked, known], output }) =>
        (output !== null) === (known.length > 0 && asked.some((name) => !answerable(known, name))),
    },
    refusalNamesTheFirst: {
      description: 'A refusal names the first name asked that no closeout knows, so its message says what to drop',
      condition: ({ input: [asked, known], output }) => output === null || output === asked.find((name) => !answerable(known, name)),
    },
  },
});

/** `fieldUnheld`'s type, which `src/run-tries.ts` takes: the names asked, and the fields each closeout of the answer knows. */
export type FieldUnheld = Implementation<typeof fieldUnheldSpec>;
