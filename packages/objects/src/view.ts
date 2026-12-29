/**
 * A closeout's default view (`defaultViewOf`): each field of a step's output that holds something as a node of the part its
 * widget picks (`widgetOf`, field-widget.ts), under one stack. A node names its field and carries no copy of what the field
 * holds: a prop the field fills is bound to it (`{ "$state": "/output/<field>" }`, json-render's own form), and whoever draws
 * the node reads it from the closeout's `output` (`partPropsOf`). It is a view like one a step's author would write, built of
 * the catalog's parts alone (`VIEW_PARTS`, words-view.ts; `ViewPartProps`, the props each takes), so the orchestrator checks and
 * serves it as it would theirs, and every surface draws a field the same way. A part of a shaped field names the field and
 * leaves what the machinery made of it (its questions, the gate's changes and budgets) to the surface, which reads it where it
 * is served. Pure.
 */
import { escapeToken, unescapeToken } from 'effect/JsonPointer';
import { isObject } from 'effect/Predicate';
import { fieldReadOf, widgetOf, type FieldWidget } from './field-widget.ts';
import { itemKeysOf, keysDeclared } from './item-keys.ts';
import type { FieldShape } from './words.ts';
import type { ViewPart } from './words-view.ts';

/** One part a step cut its work into: its name, its title, and the parts it waits on. */
type CutPart = { name: string; title: string; after: readonly string[] };

/** One change a step lists, as it wrote it: its action, its name, a line saying it, and its label edits. */
type ListedChange = { name: string; action: string; title: string; labels: readonly string[] };

/**
 * The props each part takes. A stack holds nodes and takes none, a group holds them under a title; `Changes` takes the step's own list
 * where it reads as one, null where it does not; `Items` takes the list and the keys of its objects that name one (`name`) and tag it
 * (`tag`, null for none), chosen from the items' schema (`itemKeysOf`, item-keys.ts); `Count` takes the list it counts and the words for
 * one item and for any other number; `First` takes the list's title, the list whole and the most items it shows; `Questions` and `Asks`
 * name the field they were asked under; `Budgets` takes none: the gate holds them; `Files` takes its title alone, and the surface reads the
 * files the step handed on where the closeout serves them, beside its output; `ChangedFiles` takes none: the gate lists those it asks a yes
 * for.
 */
export type ViewPartProps = {
  Stack: Record<string, never>;
  Group: { title: string };
  Prose: { text: string };
  Tag: { word: string };
  Figure: { value: string };
  YesNo: { value: boolean; note: string | null };
  List: { items: readonly unknown[] };
  Count: { items: readonly unknown[]; one: string; many: string };
  First: { title: string; items: readonly unknown[]; most: number };
  Items: { items: readonly Readonly<Record<string, unknown>>[]; name: readonly string[]; tag: string | null };
  Table: { rows: readonly unknown[] };
  Rows: { value: Record<string, unknown> };
  Link: { href: string };
  CopyId: { id: string };
  Parts: { parts: readonly CutPart[] };
  Changes: { items: readonly ListedChange[] | null };
  Questions: { field: string };
  Budgets: Record<string, never>;
  Asks: { field: string };
  Files: { title: string };
  ChangedFiles: Record<string, never>;
  Json: { value: unknown };
};

/** A prop bound to a value of the closeout's output: its path is a JSON Pointer, `/output/<field>` or one under it. */
type Bound = { $state: string };

/** A node of a view: a part, its props, each written out or bound to the output, and the keys of the nodes it holds. */
export type ViewElement = {
  [K in ViewPart]: { type: K; props: { [P in keyof ViewPartProps[K]]: ViewPartProps[K][P] | Bound }; children: string[] };
}[ViewPart];

/** A field of a step's output as its part is picked from: its name, its JSON Schema, the shape its `x-shape` named, what it holds. */
export type ViewField = { name: string; schema: unknown; shape: FieldShape | null; value: unknown };

/**
 * The key of the node that draws a field.
 * @param name The field's name.
 */
export const fieldKey = (name: string) => `field:${name}`;

/**
 * A name written by a machine as lower-case words, a field's name or a reason code: split before a capital that follows a lower-case letter
 * or a digit, and before the last capital of a run of capitals that a lower-case letter follows. No contract proves it: the verifier does
 * not read `replace` or `toLowerCase`, so the rows of test/view.test.ts hold it.
 * @param name The name.
 */
export const fieldWords = (name: string) =>
  name
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .toLowerCase();

/** A value as one line of text: a string as it is, anything else as its JSON. */
const textOf = (value: unknown) => (typeof value === 'string' ? value : JSON.stringify(value));

/** The strings of a list, none where it is no list. */
const strings = (value: unknown) => (Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : []);

/** What a field's schema says of it, null where it says nothing. */
const noteOf = (schema: unknown) => (isObject(schema) && typeof schema.description === 'string' ? schema.description : null);

/** One part of a list of parts as the closeout gave it; null where it is none. */
const cutOf = (value: unknown) =>
  isObject(value) && typeof value.name === 'string' && typeof value.title === 'string'
    ? { name: value.name, title: value.title, after: strings(value.after) }
    : null;

/** One change of a closeout's list: its action, name, the first line of its body (or what it changes) and its label edits; else null. */
const listedOf = (value: unknown) => {
  if (!isObject(value) || typeof value.name !== 'string') return null;
  const labels = strings(value.labels);
  const line = typeof value.body === 'string' ? (value.body.trim().split('\n')[0] ?? '') : '';
  const action = typeof value.action === 'string' ? value.action : '';
  return { name: value.name, action, title: line || (labels.length ? 'labels only' : 'no change'), labels };
};

/** Each item of a list read by `read`; null where the value is no list or any item reads as none. */
const each = <T>(value: unknown, read: (item: unknown) => T | null) => {
  const items = Array.isArray(value) ? value.map(read) : [null];
  return items.every((item): item is T => item !== null) ? items : null;
};

/** `props` where `fits` holds of what a part needs, null where it does not. */
const when = <T>(fits: boolean, props: () => T) => (fits ? props() : null);

/** Whether `value` is something: not null, not left out. */
const held = (value: unknown) => value !== null && value !== undefined;

/** What each part takes, read from its props once their bindings are read; null where they are not what the part takes. */
const READS: { [K in ViewPart]: (given: Readonly<Record<string, unknown>>) => ViewPartProps[K] | null } = {
  Stack: () => ({}),
  Group: ({ title }) => (typeof title === 'string' ? { title } : null),
  Prose: ({ text }) => (typeof text === 'string' ? { text } : null),
  Tag: ({ word }) => when(held(word), () => ({ word: textOf(word) })),
  Figure: ({ value }) => when(held(value), () => ({ value: textOf(value) })),
  YesNo: ({ value, note }) => when(held(value), () => ({ value: Boolean(value), note: typeof note === 'string' ? note : null })),
  List: ({ items }) => (Array.isArray(items) ? { items } : null),
  Count: ({ items, one, many }) =>
    Array.isArray(items) && typeof one === 'string' && typeof many === 'string' ? { items, one, many } : null,
  First: ({ title, items, most }) =>
    Array.isArray(items) && typeof title === 'string' && typeof most === 'number' ? { title, items, most } : null,
  Items: ({ items, name, tag }) => {
    const objects = each(items, (item) => (isObject(item) ? { ...item } : null));
    const named = each(name, (key) => (typeof key === 'string' ? key : null));
    return objects && named && (tag === null || typeof tag === 'string') ? { items: objects, name: named, tag } : null;
  },
  Table: ({ rows }) => (Array.isArray(rows) ? { rows } : null),
  Rows: ({ value }) => (isObject(value) ? { value: { ...value } } : null),
  Link: ({ href }) => (typeof href === 'string' ? { href } : null),
  CopyId: ({ id }) => (typeof id === 'string' ? { id } : null),
  Parts: ({ parts }) => {
    const read = each(parts, cutOf);
    return read && { parts: read };
  },
  Changes: ({ items }) => ({ items: each(items, listedOf) }),
  Questions: ({ field }) => (typeof field === 'string' ? { field } : null),
  Budgets: () => ({}),
  Asks: ({ field }) => (typeof field === 'string' ? { field } : null),
  Files: ({ title }) => (typeof title === 'string' ? { title } : null),
  ChangedFiles: () => ({}),
  Json: ({ value }) => ({ value }),
};

/** The value at the JSON Pointer `path` of `{ output }`; undefined where there is none. */
const readAt = (path: string, output: Readonly<Record<string, unknown>>) =>
  path
    .split('/')
    .slice(1)
    .map(unescapeToken)
    .reduce<unknown>(
      (at, token) =>
        typeof at === 'object' && at !== null && Object.hasOwn(at, token) ? (at as Record<string, unknown>)[token] : undefined,
      { output },
    );

/**
 * Whether a value a closeout gave holds nothing: null, not given, a blank text, an empty list, an object with no keys. A zero and a no
 * hold something.
 * @param value The value, as the closeout's output holds it.
 */
export const holdsNothing = (value: unknown) =>
  value === null ||
  value === undefined ||
  (typeof value === 'string' && value.trim() === '') ||
  (Array.isArray(value) && value.length === 0) ||
  (typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length === 0);

/**
 * What each bound prop of a node finds in the closeout's output, in the props' order; empty for a node whose props are all written out.
 * @param props The node's props, each written out or bound.
 * @param output The closeout's output, by field.
 */
export const boundValuesOf = (props: object, output: Readonly<Record<string, unknown>>) =>
  Object.values(props).flatMap((prop: unknown) => {
    const path = pathOf(prop);
    return path === undefined ? [] : [readAt(path, output)];
  });

/**
 * The path a prop is bound to; undefined for a prop written out.
 * @param prop The prop, as the node gives it.
 */
export const pathOf = (prop: unknown) =>
  isObject(prop) && '$state' in prop && typeof prop.$state === 'string' && Object.keys(prop).length === 1 ? prop.$state : undefined;

/**
 * What the part of `node` takes, each bound prop read from the closeout's output; null where the output does not hold it, or holds what
 * the part does not take, which a surface draws as the JSON of the node's field.
 * @param node The node, as the view serves it.
 * @param output The closeout's output, by field.
 */
export function partPropsOf(node: { type: ViewPart; props: object }, output: Readonly<Record<string, unknown>>) {
  const given = Object.entries(node.props).map(([name, prop]: [string, unknown]) => {
    const path = pathOf(prop);
    return [name, path === undefined ? prop : readAt(path, output)];
  });
  return READS[node.type](Object.fromEntries(given) as Record<string, unknown>);
}

/** Each widget's part and the prop its field fills; `questions`, `budgets` and `asks` are read where the machinery serves them. */
const PICKS = {
  prose: ['Prose', 'text'],
  words: ['Tag', 'word'],
  number: ['Figure', 'value'],
  yesNo: ['YesNo', 'value'],
  list: ['List', 'items'],
  items: ['Items', 'items'],
  record: ['Rows', 'value'],
  link: ['Link', 'href'],
  commit: ['CopyId', 'id'],
  parts: ['Parts', 'parts'],
  changes: ['Changes', 'items'],
  json: ['Json', 'value'],
} as const satisfies Record<Exclude<FieldWidget, 'questions' | 'budgets' | 'asks'>, readonly [ViewPart, string]>;

/** The node of the part `widget` picks for `field`, the field's value bound and never copied. */
const pickedNode = (widget: FieldWidget, { name, schema }: ViewField) => {
  if (widget === 'questions') return { type: 'Questions', props: { field: name }, children: [] } satisfies ViewElement;
  if (widget === 'budgets') return { type: 'Budgets', props: {}, children: [] } satisfies ViewElement;
  if (widget === 'asks') return { type: 'Asks', props: { field: name }, children: [] } satisfies ViewElement;
  const [type, prop] = PICKS[widget];
  const bound = { [prop]: { $state: `/output/${escapeToken(name)}` } };
  const beside = type === 'YesNo' ? { note: noteOf(schema) } : type === 'Items' ? itemKeysOf(keysDeclared(schema)) : {};
  return { type, props: { ...bound, ...beside }, children: [] } as unknown as ViewElement;
};

/**
 * The part a field of the shape `shape` is drawn by where it holds a value of that shape: one that holds something else is drawn as its
 * JSON (`fieldPartOf`).
 * @param shape The shape the field's `x-shape` names.
 */
export const shapePartOf = (shape: FieldShape) =>
  pickedNode(widgetOf(fieldReadOf({}, shape)), { name: '', schema: {}, shape, value: null }).type;

/**
 * The node that draws `field` by `widget`: the widget's part bound to the field, or the JSON part where the field holds what that part
 * does not take.
 * @param widget The widget the field's schema picked (`widgetOf`).
 * @param field The field: its name, its schema, what it holds.
 * @param asked The fields the closeout's questions were read from.
 */
export const fieldPartOf = (widget: FieldWidget, field: ViewField, asked: readonly string[]) => {
  const node = pickedNode(widget, field);
  const read = widget !== 'questions' || asked.includes(field.name);
  return read && partPropsOf(node, { [field.name]: field.value }) !== null ? node : pickedNode('json', field);
};

/**
 * The node Nemia draws `field` by: the part its widget picks, null where the field holds nothing.
 * @param field The field: its name, its schema, its shape, what it holds.
 * @param asked The fields the closeout's questions were read from.
 */
export function fieldNodeOf(field: ViewField, asked: readonly string[]) {
  if (field.value === null || field.value === undefined) return null;
  const shape = field.shape ?? (asked.includes(field.name) ? 'questions' : null);
  return fieldPartOf(widgetOf(fieldReadOf(field.schema, shape)), field, asked);
}

/**
 * The view of a closeout whose step wrote none: a stack of its fields that hold something, each the node `field:<name>` of the part
 * its widget picks, in the order given.
 * @param fields The declared fields the closeout gave, in the schema's order.
 * @param asked The fields the closeout's questions were read from.
 */
export function defaultViewOf(fields: readonly ViewField[], asked: readonly string[]) {
  const held = fields.filter((field) => fieldNodeOf(field, asked) !== null);
  const elements: Record<string, ViewElement> = { root: { type: 'Stack', props: {}, children: held.map((field) => fieldKey(field.name)) } };
  for (const field of held) {
    const node = fieldNodeOf(field, asked);
    if (node) elements[fieldKey(field.name)] = node;
  }
  return { root: 'root', elements };
}
