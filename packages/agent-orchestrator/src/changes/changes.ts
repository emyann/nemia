/**
 * The changes a step signs off with, as data: one shape any agent's `output:` schema may declare a field of (`"x-shape": "changes"`,
 * expanded by `expandShapes` in question.ts as `parts` is), decoded strictly (`changesOf`) and refused back to its agent where an applying
 * node cannot act on it (`changesRefusals`). Each item names what it acts on (`kind`), what it does to it (`action`: `create` files a card,
 * `patch` writes one, `delete` removes one) and its content. An applying node's `forEach: <step>.<field>` carries each item out in the
 * list's order, those a person did not decline at the gate before it (`choice.ts`).
 *
 * Pure.
 */
import { APPLY_AT_WORDS, CHANGE_VERB_WORDS, PROPOSABLE_KIND_WORDS, titleRefusal } from './proposal-words.ts';
import type { ApplyAt, ChangeAction, ProposedObject } from 'objects';
import type { Closeout } from '../closeout/index.ts';
import { parseLabelEdits } from '../label-spelling/label-spelling.ts';
import { fieldsMatchingOnce, fieldsOf, itemsOf, knownSchemas } from '../shape/index.ts';
import type { StepSpec } from '../step/step.ts';

/**
 * One item of the list: what it acts on and what it does (`kind`, `action`), its name (the item's name on `create`, from which the
 * card's name is derived; the card's own name on `patch` and `delete`), the `resourceVersion` the step read (null on `create`), its
 * whole body (null
 * where a `patch` keeps the body it has), its label edits (`key=value`, `key-`), the names of files the run's own card carries for it to
 * carry (none on a `patch` keeps its own) and the workflow it is for (null on a `create` leaves it to the node, and on a `patch` keeps the
 * card's own).
 */
export type ChangeItem = {
  kind: 'Card';
  action: ChangeAction;
  name: string;
  resourceVersion: string | null;
  body: string | null;
  labels: string[];
  files: string[];
  workflow: string | null;
};

/**
 * One definition item of the list: the proposal a yes at the gate files and approves (`ProposalCreate`'s body, `proposalBodyOf`), by its
 * name in the list, a title, a body, when it applies and the objects it changes, each with its spec read as an object.
 */
export type ProposalItem = {
  kind: 'Proposal';
  action: 'create';
  name: string;
  title: string;
  body: string | null;
  applyAt: ApplyAt;
  objects: ProposedObject[];
};

/** One item of the list, a card's or a definition's. */
export type ChangeEntry = ChangeItem | ProposalItem;

/** The card item's schema, one of the two an item of `CHANGES_SCHEMA` may be. */
const CARD_ITEM_SCHEMA = {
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
      description: "The card's whole body: what its run is asked to do. null to edit a card's labels and keep its body, or to remove one.",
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
    workflow: {
      type: ['string', 'null'],
      description:
        "The workflow the card is for, by its name: one the run's factory offers. null where you name none; on an edit, null keeps the card's own.",
    },
  },
  required: ['kind', 'action', 'name', 'resourceVersion', 'body', 'labels', 'files', 'workflow'],
  additionalProperties: false,
};

/** The definition item's schema: a proposal a yes at the gate files and approves, its objects' specs as JSON text since a strict schema
 * types no open object. */
const PROPOSAL_ITEM_SCHEMA = {
  type: 'object',
  properties: {
    kind: { type: 'string', enum: ['Proposal'], description: 'What the change acts on. Proposal: a change to definitions.' },
    action: { type: 'string', enum: ['create'], description: 'Always create: a yes at the gate files the proposal and approves it.' },
    name: { type: 'string', description: 'A lowercase word (letters, digits, dashes) naming the item among the others, once each.' },
    title: { type: 'string', description: 'One line that says what the proposal changes.' },
    body: { type: ['string', 'null'], description: 'What it is and why, as Markdown; null where the title says it.' },
    applyAt: { type: 'string', enum: [...APPLY_AT_WORDS], description: 'When it applies: at approval, or at the end of the run.' },
    objects: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          kind: { type: 'string', enum: [...PROPOSABLE_KIND_WORDS], description: 'The kind of the object.' },
          name: { type: 'string', description: "The object's name." },
          resourceVersion: { type: ['string', 'null'], description: 'The resourceVersion you read it at; null to create one.' },
          verb: {
            type: ['string', 'null'],
            enum: [...CHANGE_VERB_WORDS, null],
            description: 'create, update or delete; null reads create without a resourceVersion and update with one.',
          },
          spec: { type: ['string', 'null'], description: "The object's spec as JSON text, as nemia explain says it; null to delete." },
        },
        required: ['kind', 'name', 'resourceVersion', 'verb', 'spec'],
        additionalProperties: false,
      },
      description: 'The objects the proposal changes, each once.',
    },
  },
  required: ['kind', 'action', 'name', 'title', 'body', 'applyAt', 'objects'],
  additionalProperties: false,
};

/** The shape a field of changes is, as its schema; strict, as every schema handed to a harness is. An item is a card's or a
 * definition's. */
export const CHANGES_SCHEMA = {
  type: 'array',
  items: { anyOf: [CARD_ITEM_SCHEMA, PROPOSAL_ITEM_SCHEMA] },
};

/** `CHANGES_SCHEMA` as a run started before a card item named its `workflow` froze it: what its step signs is judged as any other's. */
const changesSchemaBefore = () => {
  const { workflow: _workflow, ...properties } = CARD_ITEM_SCHEMA.properties;
  const card = { ...CARD_ITEM_SCHEMA, properties, required: CARD_ITEM_SCHEMA.required.filter((key) => key !== 'workflow') };
  return { ...CHANGES_SCHEMA, items: { anyOf: [card, PROPOSAL_ITEM_SCHEMA] } };
};

/** `CHANGES_SCHEMA`, and the one frozen before `workflow`, written out once (`knownSchemas`). */
const CHANGES_SCHEMAS = knownSchemas([CHANGES_SCHEMA, changesSchemaBefore()]);

/** A filed card's item name, and a workflow's: a lowercase word. */
const NAME = /^[a-z0-9][a-z0-9-]*$/;

/** The keys an item of the list has, sorted. */
const ITEM_KEYS = ['action', 'body', 'files', 'kind', 'labels', 'name', 'resourceVersion', 'workflow'];

/** The keys of an item signed off under the schema frozen before `workflow`, sorted: it names none. */
const ITEM_KEYS_BEFORE = ITEM_KEYS.filter((key) => key !== 'workflow');

/** The keys an item may have, each set written as one text. */
const TAKEN_KEYS = [ITEM_KEYS.join(), ITEM_KEYS_BEFORE.join()];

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
export const changeFields = fieldsMatchingOnce(CHANGES_SCHEMAS);

/** Why the fields of an item, as text and lists, are not the types a change has, or null. */
function fieldsRefusal(c: Record<string, unknown>, at: string) {
  const { name, resourceVersion, body, labels } = c;
  if (typeof name !== 'string' || !name.trim()) return `${at}'s \`name\` is not text`;
  if (resourceVersion !== null && typeof resourceVersion !== 'string') return `${at}'s \`resourceVersion\` is neither text nor null`;
  if (body !== null && typeof body !== 'string') return `${at}'s \`body\` is neither text nor null`;
  if (!itemsOf(labels)) return `${at}'s \`labels\` is not a list of label edits`;
  if (!textsOf(labels)) return `${at}'s \`labels\` holds something that is not text`;
  if (c.files !== undefined && !textsOf(c.files)) return `${at}'s \`files\` is not a list of file names`;
  if (c.workflow !== undefined && c.workflow !== null && typeof c.workflow !== 'string')
    return `${at}'s \`workflow\` is neither text nor null`;
  return null;
}

/** The keys a definition item has, sorted. */
const PROPOSAL_ITEM_KEYS = ['action', 'applyAt', 'body', 'kind', 'name', 'objects', 'title'];

/** The keys an object of a definition item has, sorted. */
const PROPOSAL_OBJECT_KEYS = ['kind', 'name', 'resourceVersion', 'spec', 'verb'];

/** Why the fields of an object of a definition item are not the types it has, or null. */
function objectFieldsRefusal(o: Record<string, unknown>, at: string) {
  const { kind, name, resourceVersion, spec, verb } = o;
  if (typeof kind !== 'string' || !(PROPOSABLE_KIND_WORDS as readonly string[]).includes(kind))
    return `${at}'s \`kind\` is none of ${PROPOSABLE_KIND_WORDS.join(', ')}`;
  if (typeof name !== 'string' || !name.trim()) return `${at}'s \`name\` is not text`;
  if (resourceVersion !== null && typeof resourceVersion !== 'string') return `${at}'s \`resourceVersion\` is neither text nor null`;
  if (verb !== null && !(CHANGE_VERB_WORDS as readonly unknown[]).includes(verb))
    return `${at}'s \`verb\` is none of ${CHANGE_VERB_WORDS.join(', ')}, nor null`;
  if (spec !== null && typeof spec !== 'string') return `${at}'s \`spec\` is neither JSON text nor null`;
  return null;
}

/** A spec given as JSON text read as an object, or why it is not one. */
function specRead(text: string, at: string) {
  let read: unknown;
  try {
    read = JSON.parse(text);
  } catch {
    return `${at}'s \`spec\` is not JSON text: write the spec as one JSON object in a string`;
  }
  const object = fieldsOf(read);
  return object ?? `${at}'s \`spec\` is not a JSON object: write the spec as one JSON object in a string`;
}

/** One object of a definition item read as the object a proposal carries, or why it is not one. */
function proposalObjectOf(value: unknown, at: string) {
  const o = fieldsOf(value);
  if (!o) return `${at} is not an object`;
  // oxlint-disable-next-line unicorn/no-useless-spread -- the verifier sees only a spread as allocated here (`fieldsOf`)
  const keys = [...Object.keys(o)];
  keys.sort();
  if (keys.join() !== PROPOSAL_OBJECT_KEYS.join())
    return `${at} has the keys ${keys.join(', ') || 'none'}, and an object has ${PROPOSAL_OBJECT_KEYS.join(', ')}`;
  const refused = objectFieldsRefusal(o, at);
  if (refused !== null) return refused;
  const { kind, name, resourceVersion, spec, verb } = o;
  const parsedSpec = typeof spec === 'string' ? specRead(spec, at) : undefined;
  if (typeof parsedSpec === 'string') return parsedSpec;
  return {
    kind: kind as ProposedObject['kind'],
    metadata: { name: String(name), ...(typeof resourceVersion === 'string' ? { resourceVersion } : {}) },
    ...(parsedSpec === undefined ? {} : { spec: parsedSpec }),
    ...(typeof verb === 'string' ? { verb: verb as ProposedObject['verb'] } : {}),
  } satisfies ProposedObject;
}

/** One definition item read, or why it is not one. */
function proposalItemOf(c: Record<string, unknown>, at: string) {
  // oxlint-disable-next-line unicorn/no-useless-spread -- the verifier sees only a spread as allocated here (`fieldsOf`)
  const keys = [...Object.keys(c)];
  keys.sort();
  if (keys.join() !== PROPOSAL_ITEM_KEYS.join())
    return `${at} has the keys ${keys.join(', ') || 'none'}, and a definition change has ${PROPOSAL_ITEM_KEYS.join(', ')}`;
  if (c.action !== 'create') return `${at}'s \`action\` is not create: a definition change files its proposal, and a yes approves it`;
  const { name, title, body, applyAt } = c;
  if (typeof name !== 'string' || !name.trim()) return `${at}'s \`name\` is not text`;
  if (typeof title !== 'string') return `${at}'s \`title\` is not text`;
  if (body !== null && typeof body !== 'string') return `${at}'s \`body\` is neither text nor null`;
  if (applyAt !== 'approval' && applyAt !== 'run-end') return `${at}'s \`applyAt\` is neither approval nor run-end`;
  const listed = itemsOf(c.objects);
  if (!listed) return `${at}'s \`objects\` is not a list`;
  const objects: ProposedObject[] = [];
  for (const [i, o] of listed.entries()) {
    const one = proposalObjectOf(o, `${at}'s object ${i + 1}`);
    if (typeof one === 'string') return one;
    objects.push(one);
  }
  return {
    kind: 'Proposal',
    action: 'create',
    name,
    title,
    body: body === null ? null : String(body),
    applyAt,
    objects,
  } satisfies ProposalItem;
}

/**
 * The body of the proposal a definition item files: what `ProposalCreate` takes.
 * @param item The definition item of the list.
 */
export const proposalBodyOf = (item: ProposalItem) => ({
  objects: item.objects,
  title: item.title,
  applyAt: item.applyAt,
  ...(item.body === null ? {} : { body: item.body }),
});

/** One item of the list read, or why it is not one. */
function oneItem(value: unknown, at: string, former: ChangeAction | undefined) {
  const c = fieldsOf(value);
  if (!c) return `${at} is not an object`;
  if (c.kind === 'Proposal') return proposalItemOf(c, at);
  // oxlint-disable-next-line unicorn/no-useless-spread -- the verifier sees only a spread as allocated here (`fieldsOf`)
  const keys = [...Object.keys(c)];
  keys.sort();
  const isFormer = former !== undefined && FORMER_ITEM_KEYS.some((k) => k.join() === keys.join());
  if (!isFormer && !TAKEN_KEYS.includes(keys.join()))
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
    workflow: typeof c.workflow === 'string' ? c.workflow : null,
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
  const changes: ChangeEntry[] = [];
  for (const [i, item] of items.entries()) {
    const c = oneItem(item, `change ${i + 1}`, former);
    if (typeof c === 'string') return { error: c };
    changes.push(c);
  }
  return changes;
}

/** Why a definition item is no change a gate can file as a proposal, or null: a name that is no word, a title the machinery refuses, no
 * objects. */
function proposalRefusal(item: ProposalItem, at: string) {
  if (!NAME.test(item.name)) return `${at}'s \`name\` is not a lowercase word (letters, digits, dashes) to file a proposal under`;
  const title = titleRefusal(item.title);
  if (title !== undefined) return `${at}'s \`title\`: ${title}`;
  if (item.objects.length === 0) return `${at}'s \`objects\` is empty: a proposal changes one object at least`;
  return null;
}

/**
 * Why `item` is no change its action can carry out, or null: a label edit `nemia label` would refuse, and what the action needs of it — a
 * name that is a word, a body and no version to file; a version to edit or remove; and a workflow, where it names one, that is a word.
 */
function itemRefusal(item: ChangeEntry, at: string) {
  if (item.kind === 'Proposal') return proposalRefusal(item, at);
  const parsed = parseLabelEdits(item.labels);
  if ('refused' in parsed) return `${at}'s \`labels\` ${parsed.refused}`;
  if (item.workflow !== null && !NAME.test(item.workflow))
    return `${at}'s \`workflow\` is not a workflow's name, a lowercase word (letters, digits, dashes): name one the factory offers, or write null`;
  if (item.action === 'create') {
    if (!NAME.test(item.name)) return `${at}'s \`name\` is not a lowercase word (letters, digits, dashes) to file a card under`;
    if (item.body === null || !item.body.trim())
      return `${at}'s \`body\` is empty: a card's body is its run's brief, so write what the run is asked to do`;
    if (item.resourceVersion !== null)
      return `${at}'s \`resourceVersion\` is set, and a card to file has none yet: to edit that card, write \`action\` patch and the card's own \`name\`; to file a new one, write null`;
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
