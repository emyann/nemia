/**
 * A closeout's view as it is served (`viewServed`): a view, a json-render spec built of the catalog's parts (objects' `VIEW_PARTS`),
 * checked against the catalog and resolved by json-render into the flat map of nodes a surface draws (objects' `CloseoutView`). The
 * catalog says, in zod, the props each part takes, held to the props objects declares for it (`ViewPartProps`), so a view is refused
 * here, behind the api, and no surface checks one. A view is read-only: a node that acts, one of a part the catalog does not name
 * and one handed props its part does not take are each left out, a field's node drawn as the field's JSON in its place. Pure.
 */
import { defineCatalog, defineSchema, evaluateStaticSpec, type ResolvedNode, type Spec } from '@json-render/core';
import { fieldKey, VIEW_PARTS, type ViewPart, type ViewPartProps } from 'objects';
import { z } from 'zod';

/** What a view is, to json-render: a flat map of elements under a root, each a part of the catalog with its props and children. */
const VIEW_SCHEMA = defineSchema((s) => ({
  spec: s.object({
    root: s.string(),
    elements: s.record(
      s.object({
        type: s.ref('catalog.components'),
        props: s.propsOf('catalog.components'),
        children: s.array(s.string()),
        repeat: { ...s.any(), ...s.optional() },
      }),
    ),
  }),
  catalog: s.object({
    components: s.map({ props: s.zod(), slots: s.array(s.string()), description: s.string() }),
    actions: s.map({ params: s.zod(), description: s.string() }),
  }),
}));

/** One part a step cut its work into. */
const CUT = z.object({ name: z.string(), title: z.string(), after: z.array(z.string()) });

/** One change a step lists, as it wrote it. */
const LISTED = z.object({ name: z.string(), action: z.string(), title: z.string(), labels: z.array(z.string()) });

/** No props. */
const NONE = z.object({});

/** The props each part takes, in zod, each held to the props objects declares for the part. */
const PROPS = {
  Stack: NONE,
  Prose: z.object({ text: z.string() }),
  Tag: z.object({ word: z.string() }),
  Figure: z.object({ value: z.string() }),
  YesNo: z.object({ value: z.boolean(), note: z.string().nullable() }),
  List: z.object({ items: z.array(z.unknown()) }),
  Table: z.object({ rows: z.array(z.unknown()) }),
  Rows: z.object({ value: z.record(z.string(), z.unknown()) }),
  Link: z.object({ href: z.string() }),
  CopyId: z.object({ id: z.string() }),
  Parts: z.object({ parts: z.array(CUT) }),
  Changes: z.object({ items: z.array(LISTED).nullable() }),
  Questions: z.object({ field: z.string() }),
  Budgets: NONE,
  Json: z.object({ value: z.unknown() }),
} satisfies { [K in ViewPart]: z.ZodType<ViewPartProps[K]> };

/** What each part is for, in a line a view's author reads. */
const SAID: Record<ViewPart, string> = {
  Stack: 'Its children in a column.',
  Prose: 'A text, read as markdown.',
  Tag: 'A word as a tag.',
  Figure: 'A number, alone.',
  YesNo: 'A yes or a no, and what it means.',
  List: 'A list, a line each.',
  Table: 'A table of objects.',
  Rows: 'Each key of an object and its value.',
  Link: 'A link out.',
  CopyId: 'An id a person copies.',
  Parts: 'The parts a step cut its work into, in order.',
  Changes: 'The changes a step lists, as its gate judged them.',
  Questions: 'The questions a step asks, each with its options.',
  Budgets: 'The budgets a step proposes for the steps after it.',
  Json: 'A value as the JSON it came as.',
};

/** The catalog: every part a view may name, display only, with no action. */
const CATALOG = defineCatalog(VIEW_SCHEMA, {
  components: Object.fromEntries(
    VIEW_PARTS.map((part) => [part, { props: PROPS[part], slots: part === 'Stack' ? ['default'] : [], description: SAID[part] }]),
  ),
  actions: {},
});

/** The most nodes a served view may hold: a view that repeats over a long list is cut there. */
const MAX_NODES = 500;

/** A node of a served view: its part, its props, and the keys of the nodes it holds. */
type Served = { type: ViewPart; props: Record<string, unknown>; children: string[] };

/** Whether `type` is a part the catalog names. */
const named = (type: string): type is ViewPart => VIEW_PARTS.some((part) => part === type);

/** The field a node's key draws (`fieldKey`), or null where it draws none. */
const fieldOf = (key: string) => (key.startsWith(fieldKey('')) ? key.slice(fieldKey('').length) : null);

/** A key no node of `elements` holds yet: `key` itself, or `key` numbered where a node repeated over a list took it. */
const free = (key: string, elements: Readonly<Record<string, Served>>) => {
  const taken = Object.keys(elements).filter((held) => held === key || held.startsWith(`${key}/`)).length;
  return taken === 0 ? key : `${key}/${taken}`;
};

/**
 * `node` and the nodes under it, written flat into `elements`, each under the key its element has in the view; the key it was
 * written under, or null where it is left out: a node json-render refused, drawn as its field's JSON where it is a field's.
 */
// oxlint-disable-next-line landmines-types/no-explicit-return-types -- a recursive function's type cannot be inferred
function flat(node: ResolvedNode, output: Readonly<Record<string, unknown>>, elements: Record<string, Served>): string | null {
  if (node.status === 'error' || !named(node.type)) {
    const field = fieldOf(node.status === 'error' ? (node.issue.elementKey ?? '') : node.elementKey);
    if (field === null || output[field] === undefined) return null;
    elements[fieldKey(field)] = { type: 'Json', props: { value: output[field] }, children: [] };
    return fieldKey(field);
  }
  const key = free(node.elementKey, elements);
  elements[key] = { type: node.type, props: node.props, children: [] };
  elements[key].children = (node.children ?? []).flatMap((child) => flat(child, output, elements) ?? []);
  return key;
}

/**
 * `view` as a closeout serves it: checked against the catalog and resolved over the closeout's `output`, which its nodes read by
 * JSON Pointer under `/output`; null where it is no view at all (no root, a cycle, too many nodes), or draws nothing.
 * @param view The view, a json-render spec: the default one (objects' `defaultViewOf`), or one a step's author wrote.
 * @param output The closeout's output, by field.
 */
export function viewServed(view: { root: string; elements: Record<string, unknown> }, output: Readonly<Record<string, unknown>>) {
  const result = evaluateStaticSpec(view as Spec, {
    state: { output: { ...output } },
    catalog: CATALOG,
    clientFeatures: 'error',
    maxNodes: MAX_NODES,
  });
  if (result.status === 'fatal' || result.root === null) return null;
  const elements: Record<string, Served> = {};
  const root = flat(result.root, output, elements);
  return root === null ? null : { root, elements };
}
