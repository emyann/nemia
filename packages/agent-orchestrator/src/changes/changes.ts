/**
 * The changes a step signs off with, as data: one shape any agent's `output:` schema may declare a field of (`"x-shape": "changes"`,
 * expanded by `expandShapes` in question.ts as `parts` is), decoded strictly (`changesOf`) and refused back to its agent where an applying
 * node cannot act on it (`changesRefusals`). Each item names what it acts on (`kind`), what it does to it (`action`: `create` files a card,
 * `patch` writes one, `delete` removes one) and its content. An applying node's `forEach: <step>.<field>` carries each item out in the
 * list's order, those a person did not decline at the gate before it (`choice.ts`).
 *
 * Pure.
 */
import type { ChangeAction, ChangeKind } from 'objects';
import type { Closeout } from '../closeout/index.ts';
import { parseLabelEdits } from '../label-spelling/label-spelling.ts';
import { fieldsOf, itemsOf, knownSchemas, sameSchema } from '../shape/shape.ts';
import type { StepSpec } from '../step/step.ts';

/**
 * One item of the list: what it acts on and what it does (`kind`, `action`), its name (the item's name on `create`, from which the
 * card's name is derived; the card's own name on `patch` and `delete`), the `resourceVersion` the step read (null on `create`), its
 * whole body (null
 * where a `patch` keeps the body it has), its label edits (`key=value`, `key-`) and the names of files the run's own card carries for it to
 * carry (none on a `patch` keeps its own).
 */
export type ChangeItem = {
  kind: ChangeKind;
  action: ChangeAction;
  name: string;
  resourceVersion: string | null;
  body: string | null;
  labels: string[];
  files: string[];
};

/** The shape a field of changes is, as its schema; strict, as every schema handed to a harness is. */
export const CHANGES_SCHEMA = {
  type: 'array',
  items: {
    type: 'object',
    properties: {
      kind: { type: 'string', enum: ['Card'], description: 'What the change acts on. Always Card.' },
      action: {
        type: 'string',
        enum: ['create', 'patch', 'delete'],
        description: 'What the change does to the card: create files a new one, patch edits one, delete removes one.',
      },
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
    required: ['kind', 'action', 'name', 'resourceVersion', 'body', 'labels', 'files'],
    additionalProperties: false,
  },
};

/** `CHANGES_SCHEMA`, written out once (`knownSchemas`). */
const CHANGES_SCHEMAS = knownSchemas([CHANGES_SCHEMA]);

/** A filed card's item name: a lowercase word. */
const NAME = /^[a-z0-9][a-z0-9-]*$/;

/** The keys an item of the list has, sorted. */
const ITEM_KEYS = ['action', 'body', 'files', 'kind', 'labels', 'name', 'resourceVersion'];

/**
 * The keys an item of a closeout a run froze under a card node's `card:` has, sorted, with and without `files`: such an item names no
 * `kind` and no `action`, and the node's own verb (`former`) is its action.
 */
const FORMER_ITEM_KEYS = [
  ['body', 'files', 'labels', 'name', 'resourceVersion'],
  ['body', 'labels', 'name', 'resourceVersion'],
];

/** The texts of `value` where it is a list of text, or undefined. */
const textsOf = (value: unknown) => {
  const items = itemsOf(value);
  if (!items) return undefined;
  const texts = items.flatMap((e) => (typeof e === 'string' ? [e] : []));
  return texts.length === items.length ? texts : undefined;
};

/**
 * The fields a step's `output:` declares whose schema is `CHANGES_SCHEMA`, in the schema's order: none for a step without `output:`.
 * @param step The step whose `output:` is read, or undefined where there is none, which declares no field.
 */
export const changeFields = (step: StepSpec | undefined) =>
  Object.entries(step?.output?.schema.properties ?? {})
    .filter(([, schema]) => sameSchema(schema, CHANGES_SCHEMAS))
    .map(([name]) => name);

/** Why the fields of an item, as text and lists, are not the types a change has, or null. */
function fieldsRefusal(c: Record<string, unknown>, at: string) {
  const { name, resourceVersion, body, labels } = c;
  if (typeof name !== 'string' || !name.trim()) return `${at}'s \`name\` is not text`;
  if (resourceVersion !== null && typeof resourceVersion !== 'string') return `${at}'s \`resourceVersion\` is neither text nor null`;
  if (body !== null && typeof body !== 'string') return `${at}'s \`body\` is neither text nor null`;
  if (!itemsOf(labels)) return `${at}'s \`labels\` is not a list of label edits`;
  if (!textsOf(labels)) return `${at}'s \`labels\` holds something that is not text`;
  if (c.files !== undefined && !textsOf(c.files)) return `${at}'s \`files\` is not a list of file names`;
  return null;
}

/** One item of the list read, or why it is not one. */
function oneItem(value: unknown, at: string, former: ChangeAction | undefined) {
  const c = fieldsOf(value);
  if (!c) return `${at} is not an object`;
  // oxlint-disable-next-line unicorn/no-useless-spread -- the verifier sees only a spread as allocated here (`fieldsOf`)
  const keys = [...Object.keys(c)];
  keys.sort();
  const isFormer = former !== undefined && FORMER_ITEM_KEYS.some((k) => k.join() === keys.join());
  if (keys.join() !== ITEM_KEYS.join() && !isFormer)
    return `${at} has the keys ${keys.join(', ') || 'none'}, and a change has ${ITEM_KEYS.join(', ')}`;
  const action = isFormer ? former : c.action;
  if (action !== 'create' && action !== 'patch' && action !== 'delete') return `${at}'s \`action\` is not create, patch or delete`;
  if (!isFormer && c.kind !== 'Card') return `${at}'s \`kind\` is not Card`;
  const why = fieldsRefusal(c, at);
  if (why !== null) return why;
  const { name, resourceVersion, body } = c;
  return {
    kind: 'Card',
    action,
    name: String(name),
    resourceVersion: resourceVersion === null ? null : String(resourceVersion),
    body: body === null ? null : String(body),
    labels: textsOf(c.labels) ?? [],
    files: c.files === undefined ? [] : (textsOf(c.files) ?? []),
  } satisfies ChangeItem;
}

/**
 * A field's value read as changes, strictly, or why it is not: an array of items, each with exactly the keys of `CHANGES_SCHEMA`, or, of
 * a closeout a frozen card node reads, the keys the list had before `action` (`former`, the node's own verb). What each action needs of an
 * item is `changesRefusals`'. Read afresh from `value`.
 * @param value The field's value as the closeout gave it, of any shape.
 * @param former The verb a frozen card node was written with, which an item with no `action` takes; undefined for any other node.
 */
export function changesOf(value: unknown, former?: ChangeAction) {
  const items = itemsOf(value);
  if (!items) return { error: 'the changes are not a list' };
  const changes: ChangeItem[] = [];
  for (const [i, item] of items.entries()) {
    const c = oneItem(item, `change ${i + 1}`, former);
    if (typeof c === 'string') return { error: c };
    changes.push(c);
  }
  return changes;
}

/**
 * Why `item` is no change its action can carry out, or null: a label edit `nemia label` would refuse, and what the action needs of it — a
 * name that is a word, a body and no version to file; a version to edit or remove.
 */
function itemRefusal(item: ChangeItem, at: string) {
  const parsed = parseLabelEdits(item.labels);
  if ('refused' in parsed) return `${at}'s \`labels\` ${parsed.refused}`;
  if (item.action === 'create') {
    if (!NAME.test(item.name)) return `${at}'s \`name\` is not a lowercase word (letters, digits, dashes) to file a card under`;
    if (item.body === null || !item.body.trim())
      return `${at}'s \`body\` is empty: a card's body is its run's brief, so write what the run is asked to do`;
    if (item.resourceVersion !== null) return `${at}'s \`resourceVersion\` is set, and a card to file has none yet: write null`;
    if (parsed.edits.some((e) => e.op === 'remove'))
      return `${at}'s \`labels\` removes a key, and a card to file has none to remove: write key=value edits`;
    return null;
  }
  if (/[\\/\0]/.test(item.name) || item.name.startsWith('.'))
    return `${at}'s \`name\` is no card's name: a name has no slash and does not start with a dot, as nemia get cards lists it`;
  if (item.resourceVersion === null)
    return `${at}'s \`resourceVersion\` is null: write the version you read the card at, so a card written since is left alone`;
  return null;
}

/**
 * Why the run does not take a closeout's changes fields, each a sentence that names the field, says why and what to do: a field that does
 * not decode, one whose names are given twice, or an item its action cannot carry out (`itemRefusal`). An empty list is taken. None for a
 * closeout not there or unreadable, nor of a field it did not give.
 * @param step The step that closed out, or undefined where it is not in the workflow, which refuses nothing.
 * @param said The step's closeout, an error where it did not read, or undefined where none is there.
 */
export function changesRefusals(step: StepSpec | undefined, said: Closeout | { error: string } | undefined) {
  if (!step || !said || 'error' in said) return [];
  return changeFields(step).flatMap((field) => {
    const value = said.output?.[field];
    if (value === undefined) return [];
    const mend = 'Mend the field and sign off again.';
    const items = changesOf(value);
    if (!Array.isArray(items)) return [`\`${field}\` cannot be acted on as changes: ${items.error}. ${mend}`];
    const twice = items.find((c, i) => items.some((d, j) => j < i && d.name === c.name));
    if (twice !== undefined)
      return [
        `\`${field}\` cannot be acted on as changes: ${JSON.stringify(twice.name)} names two changes: give each change a name of its own. ${mend}`,
      ];
    for (const [i, item] of items.entries()) {
      const why = itemRefusal(item, `change ${i + 1}`);
      if (why !== null) return [`\`${field}\` cannot be acted on as changes: ${why}. ${mend}`];
    }
    return [];
  });
}
