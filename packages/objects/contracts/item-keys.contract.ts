/**
 * Which keys of a list's objects name one of them, and which one is its tag (`itemKeysOf`, src/item-keys.ts), chosen from the items' JSON
 * Schema alone: never from what an item holds, and never from what a key is called, since the keys are each workflow's own. A schema says
 * no text's length, so its order stands for it: an author writes first the key an object is known by. The name is the first text the schema
 * declares, with the number declared right after it (a file and its line); the tag is the first string that lists the words it may take.
 * Pure.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { FieldWidget } from './field-widget.contract.ts';

/**
 * A key the items' schema declares, in its order: its name, and the widget its own schema picks (`widgetOf`, whose laws say which: a string
 * is prose, one that lists the words it may take is words, its null aside).
 */
export type ItemKey = { readonly name: string; readonly widget: FieldWidget };

/** The keys whose values name an item, joined in this order (empty where none can), and the key whose value is its tag (null for none). */
export type ItemKeys = { readonly name: readonly string[]; readonly tag: string | null };

/** Whether a key holds a text: a string that lists no words. */
const isText = (key: ItemKey) => key.widget === 'prose';

/** Whether a key holds one of the words its schema lists. */
const isWord = (key: ItemKey) => key.widget === 'words';

/** Whether a key holds a number. */
const isNumber = (key: ItemKey) => key.widget === 'number';

/** The place of the first text among the keys, -1 for none. */
const firstText = (keys: readonly ItemKey[]) => keys.findIndex(isText);

/** The key declared right after the first text, where it holds a number. */
const numberAfter = (keys: readonly ItemKey[]) => {
  const next = firstText(keys) === -1 ? undefined : keys.at(firstText(keys) + 1);
  return next !== undefined && isNumber(next) ? next : undefined;
};

const itemKeysOfSpec = spec<(keys: readonly ItemKey[]) => ItemKeys>({
  ensures: {
    namedByItsFirstText: {
      description: 'An item is named first by the first text its schema declares',
      condition: ({ input: [keys], output }) => firstText(keys) === -1 || output.name.at(0) === keys.at(firstText(keys))?.name,
    },
    aNumberBesideItJoins: {
      description: 'A number declared right after that text joins the name, and nothing after it does',
      condition: ({ input: [keys], output }) => {
        const beside = numberAfter(keys);
        return beside === undefined || (output.name.length === 2 && output.name.at(1) === beside.name);
      },
    },
    nothingElseJoins: {
      description: 'With no number right after it, the text names the item alone',
      condition: ({ input: [keys], output }) => firstText(keys) === -1 || numberAfter(keys) !== undefined || output.name.length === 1,
    },
    noTextNoName: {
      description: 'An item whose schema declares no text has no key that names it',
      condition: ({ input: [keys], output }) => firstText(keys) !== -1 || output.name.length === 0,
    },
    taggedByItsFirstWords: {
      description: 'The tag is the first string that lists the words it may take, and there is none where no key does',
      condition: ({ input: [keys], output }) => output.tag === (keys.find(isWord)?.name ?? null),
    },
  },
});

/** `itemKeysOf`'s type, which src/item-keys.ts takes. */
export type ItemKeysOf = Implementation<typeof itemKeysOfSpec>;
