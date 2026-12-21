/**
 * A closeout's view: what a step's author wants a person to read of its closeout, as data. A view is a json-render spec over the
 * closeout (`viewStateOf`), built only of the parts the catalog names (`VIEW_CATALOG`), and read-only: one that acts is refused. It is
 * resolved here into a tree of parts with their props (`resolvedViewOf`), which each surface draws with its own components, so the
 * catalog is the contract and no surface reads a spec itself. A prototype: the catalog and its check belong behind the api once a
 * template carries a view.
 */
import { defineCatalog, evaluateStaticSpec, type ResolvedNode, type Spec } from '@json-render/core';
import { schema } from '@json-render/react/schema';
import { ACCESS_CHANGES, CHANGE_VERBS, PROPOSABLE_KINDS, PROPOSAL_PHASES } from 'objects';
import { z } from 'zod';
import type { Question } from './api/tries';
import type { FieldWidget } from './fieldWidget';
import type { Frozen } from './frozen';
import type { StepView } from './runView';

/** A step's gate as the api serves it. */
type Gate = NonNullable<StepView['gate']>;

/** What a gate made of a step's shaped fields: its changes judged, each definition with its diff, and its budgets; null where none. */
export type ViewGate = {
  changes: Frozen<NonNullable<Gate['changes']>> | null;
  budgets: Frozen<NonNullable<Gate['budgets']>> | null;
};

/** A view, as its author writes it: json-render's flat map of elements under a root. */
export type CloseoutViewSpec = Spec;

/** A part of a view once resolved: the part's name, its props with every path read, and its children; or why it does not draw. */
export type ViewNode = ResolvedNode;

/** The space between a stack's children. */
const GAPS = ['small', 'medium', 'large'] as const;

/** A stat's ground: plain ink, or a meaning's hue. */
const STAT_HUES = ['ink', 'yours', 'alive', 'failure', 'grey', 'sage'] as const;

/** A frame's edge: none, or a meaning's hue. */
const FRAME_HUES = ['none', 'yours', 'alive', 'failure'] as const;

/** What a copied id is of, which says how it is cut. */
const ID_KINDS = ['run', 'card', 'file', 'token', 'command', 'commit'] as const;

/** What a notice says: a note at rest, or a thing that went wrong. */
const TONES = ['note', 'failure'] as const;

/** One line of a stat's breakdown: what it counts, how much, how it is said, and whether it says there is none. */
const BREAKDOWN_ROW = z.object({ what: z.string(), amount: z.number(), said: z.string(), none: z.boolean() });

/**
 * The parts a view may name, each with the props it takes and a line saying what it is for. Display only: no part takes an event.
 * The board's component for each is in its registry (`components/closeout/CloseoutView`), typed by these names, so a part added here
 * with no component there does not compile.
 */
const VIEW_PARTS = {
  Stack: { props: z.object({ gap: z.enum(GAPS).nullable() }), slots: ['default'], description: 'Its children in a column.' },
  Row: { props: z.object({}), slots: ['default'], description: 'Its children side by side, wrapping.' },
  Section: { props: z.object({ title: z.string() }), slots: ['default'], description: 'Its children under a title.' },
  Disclosure: {
    props: z.object({ title: z.string(), count: z.number().nullable() }),
    slots: ['default'],
    description: 'Its children closed behind a title and a count.',
  },
  Frame: { props: z.object({ hue: z.enum(FRAME_HUES).nullable() }), slots: ['default'], description: 'Its children in a cut frame.' },
  Prose: { props: z.object({ text: z.string() }), description: 'A text, read as markdown.' },
  Stat: {
    props: z.object({
      label: z.string(),
      value: z.union([z.string(), z.number()]),
      hue: z.enum(STAT_HUES).nullable(),
      breakdown: z.object({ head: z.string(), rows: z.array(BREAKDOWN_ROW), foot: z.string() }).nullable(),
    }),
    description: 'A figure under its label.',
  },
  Table: { props: z.object({ rows: z.array(z.record(z.string(), z.unknown())) }), description: 'A table of objects.' },
  List: { props: z.object({ items: z.array(z.unknown()) }), description: 'A list, a line each.' },
  Rows: { props: z.object({ value: z.record(z.string(), z.unknown()) }), description: 'Each key of an object and its value.' },
  DiffCount: { props: z.object({ added: z.number(), removed: z.number() }), description: 'Lines added and removed.' },
  SplitBar: {
    props: z.object({
      label: z.string(),
      parts: z.array(z.object({ name: z.string(), value: z.number(), figure: z.string(), note: z.string() })),
    }),
    description: 'One bar split by its parts.',
  },
  CompareBars: {
    props: z.object({
      label: z.string(),
      rows: z.array(z.object({ name: z.string(), now: z.number(), before: z.number().nullable(), figure: z.string() })),
    }),
    description: 'A bar for each thing compared.',
  },
  ObjectChip: {
    props: z.object({
      kind: z.enum(PROPOSABLE_KINDS),
      name: z.string(),
      phase: z.enum(PROPOSAL_PHASES).nullable(),
      verb: z.enum(CHANGE_VERBS).nullable(),
      access: z.enum(ACCESS_CHANGES).nullable(),
      added: z.number().nullable(),
      removed: z.number().nullable(),
    }),
    description: 'One object a change touches.',
  },
  Tag: { props: z.object({ word: z.string() }), description: 'A word as a tag.' },
  CopyId: { props: z.object({ id: z.string(), of: z.enum(ID_KINDS).nullable() }), description: 'An id a person copies.' },
  Notice: {
    props: z.object({ title: z.string(), text: z.string(), tone: z.enum(TONES).nullable() }),
    description: 'A note, or a thing that went wrong.',
  },
  Link: { props: z.object({ label: z.string().nullable(), href: z.string() }), description: 'A link out.' },
  YesNo: { props: z.object({ value: z.boolean(), note: z.string().nullable() }), description: 'A yes or a no, and what it means.' },
  Figure: { props: z.object({ value: z.number() }), description: 'A number, alone.' },
  Json: { props: z.object({ value: z.unknown() }), description: 'A value as the JSON it came as.' },
  Parts: {
    props: z.object({ parts: z.array(z.object({ name: z.string(), title: z.string(), after: z.array(z.string()).optional() })) }),
    description: 'The parts a step cut its work into, in order.',
  },
  ChangeList: {
    props: z.object({ items: z.array(z.object({ name: z.string() }).loose()) }),
    description: 'The changes a step lists, as it wrote them.',
  },
  Changes: {
    props: z.object({
      step: z.string(),
      awaiting: z.boolean(),
      changes: z.custom<NonNullable<ViewGate['changes']>>(Array.isArray),
    }),
    description: 'The changes judged, with diffs.',
  },
  Questions: {
    props: z.object({ field: z.string(), questions: z.custom<readonly Frozen<Question>[]>(Array.isArray) }),
    description: 'The questions a step asks, each with its options.',
  },
  Budgets: {
    props: z.object({
      step: z.string(),
      budgets: z.custom<NonNullable<ViewGate['budgets']>>((value) => typeof value === 'object' && value !== null),
    }),
    description: 'The budgets a step proposes for the steps after it.',
  },
  Field: { props: z.object({ name: z.string() }), description: 'A field, by its own part.' },
};

/** The name of a part a view may name. */
export type ViewPart = keyof typeof VIEW_PARTS;

/** The props the part `K` takes, once the view's paths are read. */
export type ViewPartProps<K extends ViewPart> = z.infer<(typeof VIEW_PARTS)[K]['props']>;

/** The parts a view may name, as json-render's catalog: what a view is checked against. */
const VIEW_CATALOG = defineCatalog(schema, { components: VIEW_PARTS, actions: {} });

/** What a view may compute of the closeout: `count`, how many items a list holds. */
const VIEW_FUNCTIONS = {
  count: (args: Record<string, unknown>) => (Array.isArray(args.of) ? args.of.length : 0),
};

/**
 * What a view reads, by JSON Pointer: the step's output under `/output/<field>`, the values it handed on under `/values/<name>`, and
 * what the machinery made of its shaped fields: the questions it read of a questions field under `/questions/<field>`, and the gate's
 * changes and budgets under `/gate/changes` and `/gate/budgets`.
 * @param output The closeout's output, by field.
 * @param values The values the step handed on, each a name and its value.
 * @param made The questions the closeout parsed, by field, and what the step's gate made; none where the step has none.
 */
export const viewStateOf = (
  output: Readonly<Record<string, unknown>>,
  values: ReadonlyArray<{ name: string; value: unknown }>,
  made: { questions?: ReadonlyArray<{ field: string; questions: unknown }>; gate?: Partial<ViewGate> | null } = {},
) => ({
  output: { ...output },
  values: Object.fromEntries(values.map((v) => [v.name, v.value])),
  questions: Object.fromEntries((made.questions ?? []).map((q) => [q.field, q.questions])),
  gate: { changes: made.gate?.changes ?? null, budgets: made.gate?.budgets ?? null },
});

/** The most parts a resolved view may hold: a view that repeats over a long list is cut there. */
const MAX_NODES = 500;

/**
 * A view resolved against a closeout: its tree of parts (`root`), each prop's path read, a part the catalog does not name or one that
 * acts left as an error node in its place; or no tree and `refused`, why, where the spec is no view at all (no root, a cycle, too many
 * parts).
 * @param spec The view, as its author wrote it.
 * @param state What it reads (`viewStateOf`).
 */
export function resolvedViewOf(spec: CloseoutViewSpec, state: ReturnType<typeof viewStateOf>) {
  const result = evaluateStaticSpec(spec, {
    state,
    catalog: VIEW_CATALOG,
    functions: VIEW_FUNCTIONS,
    clientFeatures: 'error',
    maxNodes: MAX_NODES,
  });
  if (result.status === 'fatal') return { root: null, refused: result.issue.message };
  if (result.root === null) return { root: null, refused: 'The view draws nothing.' };
  return { root: result.root, refused: null };
}

/** Why a part of a view does not draw, in a sentence a person reads. */
const REASONS: Record<string, string> = {
  unknown_component: 'names a part the board does not have',
  client_feature: 'acts, and a view only shows',
  invalid_props: 'gives its part props the part does not take',
};

/**
 * Each part of a resolved view that does not draw, as a sentence: which element, and why.
 * @param node The resolved view's root.
 */
// oxlint-disable-next-line landmines-types/no-explicit-return-types -- a recursive function's type cannot be inferred
export function viewIssuesOf(node: ViewNode): string[] {
  if (node.status === 'error') {
    const { elementKey, elementType, code, message } = node.issue;
    const named = elementType === undefined ? `\`${elementKey ?? node.key}\`` : `\`${elementKey ?? node.key}\` (${elementType})`;
    return [`${named} ${REASONS[code] ?? message}.`];
  }
  return [...(node.children ?? []), ...Object.values(node.slots ?? {}).flat()].flatMap(viewIssuesOf);
}

/** A field of a step's output as the default view reads it: its name, its widget, what it holds, and what its schema says of it. */
export type ViewField = { name: string; widget: FieldWidget; value: unknown; note: string | null };

/** What the default view knows of the step besides its fields: its name, and what its gate and its closeout made of its shaped fields. */
export type ViewStep = { name: string; awaiting: boolean; changes: boolean; budgets: boolean; questions: readonly string[] };

/** A field's name as a JSON Pointer's token. */
const token = (name: string) => name.replaceAll('~', '~0').replaceAll('/', '~1');

/** Whether a value is an object that is no list. */
const record = (value: unknown) => typeof value === 'object' && value !== null && !Array.isArray(value);

/** What a widget's part is picked from: the field's value, its path in the view's state, the field and the step. */
type Picked = { value: unknown; at: { $state: string }; field: ViewField; step: ViewStep };

/** A part and its props where `fits`, else null. */
const when = (fits: boolean, type: ViewPart, props: Record<string, unknown>) => (fits ? { type, props } : null);

/**
 * Each widget's part and its props (`widgetOf` names the widget): the field handed by its path, or the machinery's own reading of it
 * where the field is of a shape it expands (questions, changes, budgets); null where what the field holds is not what the part takes.
 */
const PICKS: Record<FieldWidget, (picked: Picked) => { type: ViewPart; props: Record<string, unknown> } | null> = {
  prose: ({ value, at }) => when(typeof value === 'string', 'Prose', { text: at }),
  words: ({ value, at }) => when(typeof value === 'string', 'Tag', { word: at }),
  number: ({ value, at }) => when(typeof value === 'number', 'Figure', { value: at }),
  yesNo: ({ value, at, field }) => when(typeof value === 'boolean', 'YesNo', { value: at, note: field.note }),
  list: ({ value, at }) => when(Array.isArray(value), 'List', { items: at }),
  table: ({ value, at }) => when(Array.isArray(value) && value.every(record), 'Table', { rows: at }),
  record: ({ value, at }) => when(record(value), 'Rows', { value: at }),
  link: ({ value, at }) => when(typeof value === 'string', 'Link', { label: null, href: at }),
  commit: ({ value, at }) => when(typeof value === 'string', 'CopyId', { id: at, of: null }),
  parts: ({ value, at }) => when(Array.isArray(value), 'Parts', { parts: at }),
  questions: ({ field, step }) =>
    when(step.questions.includes(field.name), 'Questions', {
      field: field.name,
      questions: { $state: `/questions/${token(field.name)}` },
    }),
  changes: ({ value, at, step }) =>
    step.changes
      ? { type: 'Changes', props: { step: step.name, awaiting: step.awaiting, changes: { $state: '/gate/changes' } } }
      : when(Array.isArray(value), 'ChangeList', { items: at }),
  budgets: ({ step }) => when(step.budgets, 'Budgets', { step: step.name, budgets: { $state: '/gate/budgets' } }),
  json: () => null,
};

/** The part that draws `field`, and its props: its widget's, or the JSON part where the field holds what that part does not take. */
function partOf(field: ViewField, step: ViewStep) {
  const at = { $state: `/output/${token(field.name)}` };
  return PICKS[field.widget]({ value: field.value, at, field, step }) ?? { type: 'Json', props: { value: at } };
}

/**
 * The view of one field alone: the part its schema picks, over what the field holds.
 * @param field The field, as the default view reads it.
 * @param step What the default view knows of the step.
 */
export const fieldViewOf = (field: ViewField, step: ViewStep) =>
  ({ root: 'field', elements: { field: { ...partOf(field, step), children: [] } } }) satisfies CloseoutViewSpec;

/**
 * The view of a closeout whose step has none: each field that holds something under its title, drawn by the part its schema picks
 * (`partOf`), in the order the step declares them. It is a view like an author's, built of the catalog's parts alone.
 * @param fields The fields that hold something, each with the title to say it by.
 * @param step What the default view knows of the step.
 */
export function defaultViewOf(fields: ReadonlyArray<ViewField & { title: string }>, step: ViewStep) {
  const elements: CloseoutViewSpec['elements'] = {
    root: { type: 'Stack', props: { gap: 'large' }, children: fields.map((f) => `section:${f.name}`) },
  };
  for (const field of fields) {
    elements[`section:${field.name}`] = { type: 'Section', props: { title: field.title }, children: [`field:${field.name}`] };
    elements[`field:${field.name}`] = { ...partOf(field, step), children: [] };
  }
  return { root: 'root', elements } satisfies CloseoutViewSpec;
}
