/**
 * The cards a step signs off with, as data: one shape any agent's `output:` schema may declare a field of (`"x-shape": "cards"`,
 * expanded by `expandShapes` in question.ts as `parts` is), decoded strictly (`cardsOf`) and refused back to its agent where a card node
 * cannot act on it (`cardsRefusals`). A card node's `forEach: <step>.<field>` acts on each card in the list's order: `create` files it,
 * `patch` writes it, `delete` removes it.
 *
 * Pure.
 */
import type { Closeout } from '../closeout/index.ts';
import { parseLabelEdits } from '../label-spelling/label-spelling.ts';
import { fieldsOf, itemsOf, knownSchemas, sameSchema } from '../shape/shape.ts';
import type { NodeCard, StepSpec } from '../step/step.ts';

/**
 * One card of the list: its name (the item's name on `create`, from which the card's name is derived; the card's own name on `patch` and
 * `delete`), the `resourceVersion` the step read (null on `create`), its whole body (null where a `patch` keeps the body it has), its
 * label edits (`key=value`, `key-`) and the names of files the run's own card carries for it to carry (none on a `patch` keeps its own).
 */
export type CardItem = { name: string; resourceVersion: string | null; body: string | null; labels: string[]; files: string[] };

/** The shape a field of cards is, as its schema; strict, as every schema handed to a harness is. */
export const CARDS_SCHEMA = {
  type: 'array',
  items: {
    type: 'object',
    properties: {
      name: {
        type: 'string',
        description:
          'To file a card: a lowercase word (letters, digits, dashes) naming it among the others, once each. To edit or remove one: the name of the card, as nemia get cards lists it.',
      },
      resourceVersion: {
        type: ['string', 'null'],
        description: 'To edit or remove a card: the resourceVersion you read it at. null to file a card.',
      },
      body: {
        type: ['string', 'null'],
        description:
          "The card's whole body: what its run is asked to do. null to edit a card's labels and keep its body, or to remove one.",
      },
      labels: {
        type: 'array',
        items: { type: 'string' },
        description: "The card's label edits: key=value sets a key, key- removes it. Empty for none.",
      },
      files: {
        type: 'array',
        items: { type: 'string' },
        description:
          "Files for the card to carry: the names of files the card this run was started from carries, as nemia get cards lists them, and no other file. Empty for none; on an edit, empty keeps the card's files and a name replaces them.",
      },
    },
    required: ['name', 'resourceVersion', 'body', 'labels', 'files'],
    additionalProperties: false,
  },
};

/** `CARDS_SCHEMA` as a run frozen before a card could carry files holds it, with no `files`: such a run's fields still read as cards. */
const FORMER_CARDS_SCHEMAS = [
  {
    ...CARDS_SCHEMA,
    items: {
      ...CARDS_SCHEMA.items,
      properties: (({ files: _files, ...rest }) => rest)(CARDS_SCHEMA.items.properties),
      required: ['name', 'resourceVersion', 'body', 'labels'],
    },
  },
];

/** `CARDS_SCHEMA` and the former ones, written out once (`knownSchemas`). */
const CARDS_SCHEMAS = knownSchemas([CARDS_SCHEMA, ...FORMER_CARDS_SCHEMAS]);

/** A filed card's item name: a lowercase word. */
const NAME = /^[a-z0-9][a-z0-9-]*$/;

/** The keys a card of the list has, sorted. */
const CARD_KEYS = ['body', 'files', 'labels', 'name', 'resourceVersion'];

/** The keys a card of a closeout frozen before `files` has, sorted: its `files` read as none. */
const FORMER_CARD_KEYS = ['body', 'labels', 'name', 'resourceVersion'];

/** The texts of `value` where it is a list of text, or undefined. */
const textsOf = (value: unknown) => {
  const items = itemsOf(value);
  if (!items) return undefined;
  const texts = items.flatMap((e) => (typeof e === 'string' ? [e] : []));
  return texts.length === items.length ? texts : undefined;
};

/**
 * The fields a step's `output:` declares whose schema is `CARDS_SCHEMA`, in the schema's order: none for a step without `output:`.
 * @param step The step whose `output:` is read, or undefined where there is none, which declares no field.
 */
export const cardFields = (step: StepSpec | undefined) =>
  Object.entries(step?.output?.schema.properties ?? {})
    .filter(([, schema]) => sameSchema(schema, CARDS_SCHEMAS))
    .map(([name]) => name);

/** One card of the list read, or why it is not one. */
function oneCard(value: unknown, at: string) {
  const c = fieldsOf(value);
  if (!c) return `${at} is not an object`;
  // oxlint-disable-next-line unicorn/no-useless-spread -- the verifier sees only a spread as allocated here (`fieldsOf`)
  const keys = [...Object.keys(c)];
  keys.sort();
  if (keys.join() !== CARD_KEYS.join() && keys.join() !== FORMER_CARD_KEYS.join())
    return `${at} has the keys ${keys.join(', ') || 'none'}, and a card has ${CARD_KEYS.join(', ')}`;
  const { name, resourceVersion, body, labels } = c;
  if (typeof name !== 'string' || !name.trim()) return `${at}'s \`name\` is not text`;
  if (resourceVersion !== null && typeof resourceVersion !== 'string') return `${at}'s \`resourceVersion\` is neither text nor null`;
  if (body !== null && typeof body !== 'string') return `${at}'s \`body\` is neither text nor null`;
  if (!itemsOf(labels)) return `${at}'s \`labels\` is not a list of label edits`;
  const texts = textsOf(labels);
  if (!texts) return `${at}'s \`labels\` holds something that is not text`;
  const files = c.files === undefined ? [] : textsOf(c.files);
  if (!files) return `${at}'s \`files\` is not a list of file names`;
  return { name, resourceVersion, body, labels: texts, files } satisfies CardItem;
}

/**
 * A field's value read as cards, strictly, or why it is not: an array of cards, each with exactly the keys of `CARDS_SCHEMA`. What each
 * verb needs of them is `cardsRefusals`'. Read afresh from `value`.
 * @param value The field's value as the closeout gave it, of any shape.
 */
export function cardsOf(value: unknown) {
  const items = itemsOf(value);
  if (!items) return { error: 'the cards are not a list' };
  const cards: CardItem[] = [];
  for (const [i, item] of items.entries()) {
    const c = oneCard(item, `card ${i + 1}`);
    if (typeof c === 'string') return { error: c };
    cards.push(c);
  }
  return cards;
}

/**
 * Why `card`, as the nodes of `verbs` read it, is no card they can act on, or null: a name that is no name (a lowercase word to file one),
 * a label edit `nemia label` would refuse, and what each verb needs of it — a body and no version to file, a version to edit or remove.
 */
function cardRefusal(card: CardItem, at: string, verbs: readonly NodeCard[]) {
  const parsed = parseLabelEdits(card.labels);
  if ('refused' in parsed) return `${at}'s \`labels\` ${parsed.refused}`;
  if (verbs.includes('create')) {
    if (!NAME.test(card.name)) return `${at}'s \`name\` is not a lowercase word (letters, digits, dashes) to file a card under`;
    if (card.body === null || !card.body.trim())
      return `${at}'s \`body\` is empty: a card's body is its run's brief, so write what the run is asked to do`;
    if (card.resourceVersion !== null) return `${at}'s \`resourceVersion\` is set, and a card to file has none yet: write null`;
    if (parsed.edits.some((e) => e.op === 'remove'))
      return `${at}'s \`labels\` removes a key, and a card to file has none to remove: write key=value edits`;
  }
  if (verbs.includes('patch') || verbs.includes('delete')) {
    if (/[\\/\0]/.test(card.name) || card.name.startsWith('.'))
      return `${at}'s \`name\` is no card's name: a name has no slash and does not start with a dot, as nemia get cards lists it`;
    if (card.resourceVersion === null)
      return `${at}'s \`resourceVersion\` is null: write the version you read the card at, so a card written since is left alone`;
  }
  return null;
}

/**
 * Why the run does not take a closeout's cards fields, each a sentence that names the field, says why and what to do: a field that does
 * not decode, one whose names are given twice, or a card the nodes that read the field cannot act on (`cardRefusal`). An empty list is
 * taken. None for a closeout not there or unreadable, nor of a field it did not give.
 * @param step The step that closed out, or undefined where it is not in the workflow, which refuses nothing.
 * @param said The step's closeout, an error where it did not read, or undefined where none is there.
 * @param steps The workflow's steps, whose card nodes say what each field's cards are for.
 */
export function cardsRefusals(step: StepSpec | undefined, said: Closeout | { error: string } | undefined, steps: readonly StepSpec[]) {
  if (!step || !said || 'error' in said) return [];
  return cardFields(step).flatMap((field) => {
    const value = said.output?.[field];
    if (value === undefined) return [];
    const mend = 'Mend the field and sign off again.';
    const cards = cardsOf(value);
    if (!Array.isArray(cards)) return [`\`${field}\` cannot be acted on as cards: ${cards.error}. ${mend}`];
    const twice = cards.find((c, i) => cards.some((d, j) => j < i && d.name === c.name));
    if (twice !== undefined)
      return [
        `\`${field}\` cannot be acted on as cards: ${JSON.stringify(twice.name)} names two cards: give each card a name of its own. ${mend}`,
      ];
    const verbs = steps.flatMap((s) => (s.card !== undefined && s.forEach === `${step.name}.${field}` ? [s.card] : []));
    for (const [i, card] of cards.entries()) {
      const why = cardRefusal(card, `card ${i + 1}`, verbs);
      if (why !== null) return [`\`${field}\` cannot be acted on as cards: ${why}. ${mend}`];
    }
    return [];
  });
}
