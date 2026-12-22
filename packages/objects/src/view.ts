/**
 * A closeout's default view (`defaultViewOf`): each field of a step's output that holds something as a node of the part its widget
 * picks (`widgetOf`, field-widget.ts), with the part's props filled, under one stack. It is a view like one a step's author would
 * write, built of the catalog's parts alone (`VIEW_PARTS`, words.ts; `ViewPartProps`, the props each takes), so the orchestrator
 * checks and serves it as it would theirs, and every surface draws a field the same way. A part of a shaped field names the field
 * and leaves what the machinery made of it (its questions, the gate's changes and budgets) to the surface, which reads it where it
 * is served. Pure.
 */
import { isObject } from 'effect/Predicate';
import { fieldReadOf, widgetOf, type FieldWidget } from './field-widget.ts';
import type { FieldShape, ViewPart } from './words.ts';

/** One part a step cut its work into: its name, its title, and the parts it waits on. */
type CutPart = { name: string; title: string; after: readonly string[] };

/** One change a step lists, as it wrote it: its action, its name, a line saying it, and its label edits. */
type ListedChange = { name: string; action: string; title: string; labels: readonly string[] };

/**
 * The props each part takes. A stack holds nodes and takes none, a group holds them under a title; `Changes` takes the step's own list
 * where it reads as one, null where it does not; `Questions` names the field they were asked under; `Budgets` takes none: the gate
 * holds them.
 */
export type ViewPartProps = {
  Stack: Record<string, never>;
  Group: { title: string };
  Prose: { text: string };
  Tag: { word: string };
  Figure: { value: string };
  YesNo: { value: boolean; note: string | null };
  List: { items: readonly unknown[] };
  Table: { rows: readonly unknown[] };
  Rows: { value: Record<string, unknown> };
  Link: { href: string };
  CopyId: { id: string };
  Parts: { parts: readonly CutPart[] };
  Changes: { items: readonly ListedChange[] | null };
  Questions: { field: string };
  Budgets: Record<string, never>;
  Json: { value: unknown };
};

/** A node of a view: a part, its props, and the keys of the nodes it holds. */
export type ViewElement = { [K in ViewPart]: { type: K; props: ViewPartProps[K]; children: string[] } }[ViewPart];

/** A field of a step's output as its part is picked from: its name, its JSON Schema, the shape its `x-shape` named, what it holds. */
export type ViewField = { name: string; schema: unknown; shape: FieldShape | null; value: unknown };

/**
 * The key of the node that draws a field.
 * @param name The field's name.
 */
export const fieldKey = (name: string) => `field:${name}`;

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

/** The node of the part `type` with `props`, or null where there are none. */
const node = <K extends ViewPart>(type: K, props: ViewPartProps[K] | null) =>
  props === null ? null : ({ type, props, children: [] } as ViewElement);

/** Each widget's part with its props, or null where what the field holds is not what that part takes. */
const PICKS: Record<FieldWidget, (field: ViewField, asked: readonly string[]) => ViewElement | null> = {
  prose: ({ value }) => node('Prose', typeof value === 'string' ? { text: value } : null),
  words: ({ value }) => node('Tag', { word: textOf(value) }),
  number: ({ value }) => node('Figure', { value: textOf(value) }),
  yesNo: ({ value, schema }) => node('YesNo', { value: Boolean(value), note: noteOf(schema) }),
  list: ({ value }) => node('List', Array.isArray(value) ? { items: value } : null),
  table: ({ value }) => node('Table', Array.isArray(value) ? { rows: value } : null),
  record: ({ value }) => node('Rows', isObject(value) ? { value: { ...value } } : null),
  link: ({ value }) => node('Link', typeof value === 'string' ? { href: value } : null),
  commit: ({ value }) => node('CopyId', typeof value === 'string' ? { id: value } : null),
  parts: ({ value }) => {
    const parts = each(value, cutOf);
    return node('Parts', parts && { parts });
  },
  questions: ({ name }, asked) => node('Questions', asked.includes(name) ? { field: name } : null),
  changes: ({ value }) => node('Changes', { items: each(value, listedOf) }),
  budgets: () => node('Budgets', {}),
  json: () => null,
};

/**
 * The node that draws `field` by `widget`: the widget's part with its props, or the JSON part where the field holds what that part
 * does not take.
 * @param widget The widget the field's schema picked (`widgetOf`).
 * @param field The field: its name, its schema, what it holds.
 * @param asked The fields the closeout's questions were read from.
 */
export const fieldPartOf = (widget: FieldWidget, field: ViewField, asked: readonly string[]) =>
  PICKS[widget](field, asked) ?? ({ type: 'Json', props: { value: field.value }, children: [] } satisfies ViewElement);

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
