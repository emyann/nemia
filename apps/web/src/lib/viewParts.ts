/**
 * The parts a field of a step's output is drawn by, as data: the catalog (`ViewParts`: each part's name and the props it takes) and
 * the part a field's widget picks with its props filled (`fieldNodeOf`). A surface draws a node with its own component for the part's
 * name, the board by its registry (`components/closeout/ViewNode`), so the catalog is the contract and no surface reads a field's
 * value to decide how it looks. A shaped field's part is handed what the machinery made of the field: the questions it read, the
 * gate's budgets, the gate's changes with each definition's diff. Pure.
 */
import { isObject } from 'effect/Predicate';
import type { Question } from './api/tries';
import type { FieldWidget } from './fieldWidget';
import type { Frozen } from './frozen';
import type { StepView } from './runView';

/** A step's gate as the api serves it. */
type Gate = NonNullable<StepView['gate']>;

/** The changes a gate lists as it judged them, each definition with its diff. */
export type ViewChanges = Frozen<NonNullable<Gate['changes']>>;

/** The budgets a gate holds. */
export type ViewBudgets = Frozen<NonNullable<Gate['budgets']>>;

/** One part a step cut its work into: its name, its title, and the parts it waits on. */
type CutPart = { name: string; title: string; after: readonly string[] };

/** One change a step lists, as it wrote it: its action, its name, a line saying it, and its label edits. */
type ListedChange = { name: string; action: string; title: string; labels: readonly string[] };

/** The catalog: each part a field may be drawn by, and the props it takes. */
export type ViewParts = {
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
  ChangeList: { items: readonly ListedChange[] };
  Changes: { step: string; awaiting: boolean; changes: ViewChanges };
  Questions: { field: string; headed: boolean; questions: readonly Frozen<Question>[] };
  Budgets: { step: string; budgets: ViewBudgets };
  Json: { value: unknown };
};

/** The name of a part. */
export type ViewPart = keyof ViewParts;

/** A part with its props filled: what a surface draws. */
export type ViewNode = { [K in ViewPart]: { type: K; props: ViewParts[K] } }[ViewPart];

/** A field as its part is picked from: its name, its widget, what it holds, what its schema says of it, and whether it is headed. */
type ViewField = { name: string; widget: FieldWidget; value: unknown; note: string | null; named: boolean };

/** What the machinery made of a step's shaped fields: the questions read of this field, and its gate's budgets and changes. */
type ViewStep = {
  name: string;
  awaiting: boolean;
  questions: readonly Frozen<Question>[] | null;
  budgets: ViewBudgets | null;
  changes: ViewChanges | null;
};

/** A value as one line of text: a string as it is, anything else as its JSON. */
const textOf = (value: unknown) => (typeof value === 'string' ? value : JSON.stringify(value));

/** The strings of a list, none where it is no list. */
const strings = (value: unknown) => (Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : []);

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
const node = <K extends ViewPart>(type: K, props: ViewParts[K] | null) => (props === null ? null : ({ type, props } as ViewNode));

/** The changes a step lists, as it wrote them. */
const listed = (value: unknown) => {
  const items = each(value, listedOf);
  return node('ChangeList', items && { items });
};

/** Each widget's part with its props, or null where what the field holds is not what that part takes. */
const PICKS: Record<FieldWidget, (field: ViewField, step: ViewStep) => ViewNode | null> = {
  prose: ({ value }) => node('Prose', typeof value === 'string' ? { text: value } : null),
  words: ({ value }) => node('Tag', { word: textOf(value) }),
  number: ({ value }) => node('Figure', { value: textOf(value) }),
  yesNo: ({ value, note }) => node('YesNo', { value: Boolean(value), note }),
  list: ({ value }) => node('List', Array.isArray(value) ? { items: value } : null),
  table: ({ value }) => node('Table', Array.isArray(value) ? { rows: value } : null),
  record: ({ value }) => node('Rows', isObject(value) ? { value } : null),
  link: ({ value }) => node('Link', typeof value === 'string' ? { href: value } : null),
  commit: ({ value }) => node('CopyId', typeof value === 'string' ? { id: value } : null),
  parts: ({ value }) => {
    const parts = each(value, cutOf);
    return node('Parts', parts && { parts });
  },
  questions: ({ name, named }, { questions }) =>
    node('Questions', questions && questions.length > 0 ? { field: name, headed: named, questions } : null),
  changes: ({ value }, { name, awaiting, changes }) =>
    changes && changes.length > 0 ? node('Changes', { step: name, awaiting, changes }) : listed(value),
  budgets: (_field, { name, budgets }) => node('Budgets', budgets && { step: name, budgets }),
  json: () => null,
};

/**
 * The part that draws `field`, with its props: the one its widget names (`widgetOf`), or the JSON part where the field holds what
 * that part does not take.
 * @param field The field: its name, its widget, what it holds, what its schema says of it.
 * @param step What the machinery made of the step's shaped fields.
 */
export const fieldNodeOf = (field: ViewField, step: ViewStep) => PICKS[field.widget](field, step) ?? node('Json', { value: field.value })!;
