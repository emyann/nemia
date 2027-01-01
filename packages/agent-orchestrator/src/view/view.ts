/**
 * A closeout's view as it is served (`viewServed`): a view, a json-render spec built of the catalog's parts (objects' `VIEW_PARTS`),
 * checked against the catalog and resolved by json-render into the flat map of nodes a surface draws (objects' `CloseoutView`). A prop
 * bound to the output is resolved to be checked and served as its binding, so a view repeats no value of the output. The catalog says, in
 * zod, the props each part takes, held to the props objects declares for it (`ViewPartProps`), so a view is refused here, behind the api,
 * and no surface checks one. A view is read-only: a node that acts, one of a part the catalog does not name and one handed props its part
 * does not take are each left out, a field's node drawn as the field's JSON in its place. What stands in for a node of a part the catalog
 * does not name, in a view frozen by another version, is decided before a view is served (objects' `knownViewOf`); an author who writes one
 * is refused here (`viewChecked`). Pure.
 */
import { defineCatalog, defineSchema, evaluateStaticSpec, type ResolvedNode, type Spec } from '@json-render/core';
import type { FieldShape, ViewElement, ViewPart, ViewPartProps } from 'objects';
import { z } from 'zod';
import { WorkflowError, type FileCause, type OutputOwner, type StepOutput, type StepView } from '../step/step.ts';
import type { ViewUse } from '../../contracts/view-refusals.contract.ts';
import { circling } from './circling.ts';
import { namesSaid, quoted } from './few.ts';
import { SHAPED, viewRefusals } from './refusals.ts';
import { nestsPast } from './size.ts';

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
  Group: z.object({ title: z.string() }),
  Prose: z.object({ text: z.string() }),
  Tag: z.object({ word: z.string() }),
  Figure: z.object({ value: z.string() }),
  YesNo: z.object({ value: z.boolean(), note: z.string().nullable() }),
  List: z.object({ items: z.array(z.unknown()) }),
  Count: z.object({ items: z.array(z.unknown()), one: z.string(), many: z.string() }),
  First: z.object({ title: z.string(), items: z.array(z.unknown()), most: z.number().int().min(1) }),
  Items: z.object({ items: z.array(z.record(z.string(), z.unknown())), name: z.array(z.string()), tag: z.string().nullable() }),
  Table: z.object({ rows: z.array(z.unknown()) }),
  Rows: z.object({ value: z.record(z.string(), z.unknown()) }),
  Link: z.object({ href: z.string() }),
  CopyId: z.object({ id: z.string() }),
  Parts: z.object({ parts: z.array(CUT) }),
  Changes: z.object({ items: z.array(LISTED).nullable() }),
  Questions: z.object({ field: z.string() }),
  Budgets: NONE,
  Asks: z.object({ field: z.string() }),
  Files: z.object({ title: z.string() }),
  ChangedFiles: NONE,
  Json: z.object({ value: z.unknown() }),
} satisfies { [K in ViewPart]: z.ZodType<ViewPartProps[K]> };

/** What each part is for, in a line a view's author reads. */
const SAID: Record<ViewPart, string> = {
  Stack: 'Its children in a column.',
  Group: 'Its children in a column, under a title.',
  Prose: 'A text, read as markdown.',
  Tag: 'A word as a tag.',
  Figure: 'A number, alone.',
  YesNo: 'A yes or a no, and what it means.',
  List: 'A list, a line each.',
  Count: 'How many items a list holds, with the word for one and for more.',
  First: 'The first few items of a list, under a title, with how many there are in all.',
  Items:
    'A list of objects beside the one picked, read whole: `name` lists the keys that name an item, and `tag` is the key of its tag, or null.',
  Table: 'A table of objects, a column for each key.',
  Rows: 'Each key of an object and its value.',
  Link: 'A link out.',
  CopyId: 'An id a person copies.',
  Parts: 'The parts a step cut its work into, in order.',
  Changes: 'The changes a step lists, as its gate judged them.',
  Questions: 'The questions a step asks, each with its options.',
  Budgets: 'The budgets a step proposes for the steps after it.',
  Asks: 'What a step asks a person for around its gate.',
  Files: 'The files the step handed on, under a title, one at a time in a frame.',
  ChangedFiles: "The changed files a gate asks a yes for. In a gate's view alone.",
  Json: 'A value as the JSON it came as.',
};

/**
 * The catalog's parts, the keys of `PROPS`: `satisfies` above holds them to `ViewPart`, both ways. Not read from `objects`, whose door
 * loads the effect barrel into the pure entries this file is reached from (`test/refusal.test.ts`).
 */
const VIEW_PARTS = Object.keys(PROPS) as ViewPart[];

/**
 * The key of the node that draws a field, `fieldKey` of `objects`, which this file cannot load.
 * @param name The field's name.
 */
const fieldKey = (name: string) => 'field:' + name;

/** The catalog: every part a view may name, display only, with no action. */
const CATALOG = defineCatalog(VIEW_SCHEMA, {
  components: Object.fromEntries(
    VIEW_PARTS.map((part) => [
      part,
      { props: PROPS[part], slots: part === 'Stack' || part === 'Group' ? ['default'] : [], description: SAID[part] },
    ]),
  ),
  actions: {},
});

/** The path `value` binds a prop to, where it is `{ "$state": "<path>" }` and nothing more; undefined for any other value. */
const pathOf = (value: unknown) =>
  isRecord(value) && Object.keys(value).length === 1 && typeof value.$state === 'string' ? value.$state : undefined;

/**
 * The most levels of lists and objects a prop may nest, so that a deeper one is refused in words, never by the end of the stack. It is
 * asked of a view read from disk too, so it is no less than any view was ever read with: walking one by `JSON.stringify` ended the stack
 * past 2,708. It is no more than that needs, since the reader of a run's frozen steps ends the stack past about 2,710 (`steps.store.ts`).
 */
const PROP_LEVELS = 2750;

/** Whether `value` holds a key json-render reads as an expression (`$state`, `$cond`, `$template`, …), at any depth. */
const expressed = (value: unknown) => {
  const left = [value];
  while (left.length > 0) {
    const one = left.pop();
    if (typeof one !== 'object' || one === null) continue;
    if (isRecord(one) && Object.keys(one).some((key) => key.startsWith('$'))) return true;
    for (const inner of Object.values(one)) left.push(inner);
  }
  return false;
};

/** Whether `value` is an object with keys: not null, not a list. */
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** The keys a node of a view may have; `on` and `watch` have a refusal of their own (`Acts`). */
const NODE_KEYS: readonly string[] = ['type', 'props', 'children', 'on', 'watch'];

/** What is wrong with an element's own shape and the fix, each said after the node's name; none for a node as json-render has it. */
const shapeFaults = (element: unknown) => {
  if (!isRecord(element)) return ['is no object: write its `type`, its `props` and its `children`, or delete it.'];
  const { type, props, children } = element;
  const unknown = Object.keys(element).filter((key) => !NODE_KEYS.includes(key));
  return [
    ...(typeof type === 'string' ? [] : ['has no `type`: name a part of the catalog.']),
    ...(isRecord(props) ? [] : ['has no `props` object: write the props its part takes, `{}` for none.']),
    ...(Array.isArray(children) && children.every((child) => typeof child === 'string')
      ? []
      : ['has no `children` list of keys: write the keys of the nodes it holds, `[]` for none.']),
    ...(unknown.length === 0
      ? []
      : [
          `is given ${namesSaid(unknown)}, and a node has \`type\`, \`props\` and \`children\` alone, so that none is hidden: delete what is not one of them.`,
        ]),
  ];
};

/** The parts that count a list or cut it, which bind it to `items`. */
const COUNTING = ['Count', 'First'];

/**
 * What a `$state` path binds: the field of the output it reads, its name unescaped as a JSON Pointer's, null for a path not under
 * `/output/`; and whether it reads the field whole, not a value under it.
 */
const boundOf = (path: string) => {
  const [before, output, token, ...under] = path.split('/');
  const field = before === '' && output === 'output' && token !== undefined ? token.replaceAll('~1', '/').replaceAll('~0', '~') : null;
  return { path, field, whole: under.length === 0 };
};

/** The field the list a node reads is bound to whole, by its `items`; null where it is bound to none. */
const listOf = (props: Record<string, unknown>) => {
  const { field, whole } = boundOf(pathOf(props.items) ?? '');
  return whole ? field : null;
};

/** One node of a view's file as the refusals' contract reads it, of an element whose shape is a node's (`shapeFaults`). */
const writtenNodeOf = (key: string, element: unknown) => {
  const node = element as { type: string; props: Record<string, unknown>; children: string[]; on?: unknown; watch?: unknown };
  return {
    key,
    type: node.type,
    children: node.children,
    acts: node.on !== undefined || node.watch !== undefined,
    bound: Object.values(node.props).flatMap((value) => {
      const path = pathOf(value);
      return path === undefined ? [] : [boundOf(path)];
    }),
    listed: COUNTING.includes(node.type) ? [listOf(node.props) ?? []].flat() : [],
    props: node.props,
  };
};

/** The props the part `type` takes, each with the zod it is held to, or undefined for a part the catalog does not name. */
const taking = (type: string) =>
  Object.hasOwn(PROPS, type) ? (PROPS as Record<string, z.ZodObject<z.ZodRawShape>>)[type]?.shape : undefined;

/** What is wrong with the value `value` of a prop `node` takes and the fix, said after the node's name; undefined for one it takes. */
const valueFault = (node: ReturnType<typeof writtenNodeOf>, prop: string, value: unknown, taken: z.ZodType) => {
  if (pathOf(value) !== undefined) return undefined;
  if (nestsPast(value, PROP_LEVELS))
    return `gives \`${prop}\` a value that nests more than ${PROP_LEVELS} levels of lists and objects: nest it less.`;
  if (expressed(value))
    return `computes \`${prop}\` by an expression: bind it with \`{ "$state": "/output/<field>" }\` alone, or write its value.`;
  return taken.safeParse(value).success
    ? undefined
    : `gives \`${prop}\` a value a \`${node.type}\` does not take: write one the catalog says, or bind it with \`{ "$state": "/output/<field>" }\`.`;
};

/** What is wrong with a node's props and the fix, each said after the node's name: one missing, unknown, computed or of the wrong type. */
const propFaults = (node: ReturnType<typeof writtenNodeOf>) => {
  const shape = taking(node.type);
  if (shape === undefined) return [];
  const unknown = Object.keys(node.props).filter((prop) => !Object.hasOwn(shape, prop));
  const taken = Object.entries(shape) as [string, z.ZodType][];
  const takes = taken.map(([prop]) => `\`${prop}\``).join(', ');
  return [
    ...taken.flatMap(([prop, zod]) => {
      if (Object.hasOwn(node.props, prop)) return valueFault(node, prop, node.props[prop], zod) ?? [];
      return zod.safeParse(undefined).success ? [] : [`is a \`${node.type}\` with no \`${prop}\`, which the part needs: write it.`];
    }),
    ...(unknown.length === 0
      ? []
      : [
          `gives ${namesSaid(unknown)}, which a \`${node.type}\` does not take (it takes ${takes || 'none'}): delete what it does not take.`,
        ]),
  ];
};

/** The key that names the view of each use. */
const VIEW_KEY = { closeout: 'view', gate: 'gateView' } as const satisfies Record<ViewUse, string>;

/** The shapes of a field a person answers at a gate, which a view places by name alone. */
const ANSWERED: readonly FieldShape[] = ['questions', 'budgets', 'changes', 'asks'];

/** The branches a schema's `anyOf` and `oneOf` hold. */
const branchesIn = (schema: Record<string, unknown>) =>
  [schema.anyOf, schema.oneOf].flatMap((held) => (Array.isArray(held) ? (held as unknown[]) : []));

/** Whether a field's schema may hold a list: it says `array`, itself or in a branch, or says no type at all. */
// oxlint-disable-next-line landmines-types/no-explicit-return-types -- a recursive function's type cannot be inferred
const mayList = (schema: unknown): boolean => {
  if (!isRecord(schema)) return true;
  const branches = branchesIn(schema);
  if (branches.length > 0) return branches.some(mayList);
  return schema.type === undefined || [schema.type].flat().includes('array');
};

/** A schema and every branch in it, however deep: each says something of what it takes. */
// oxlint-disable-next-line landmines-types/no-explicit-return-types -- a recursive function's type cannot be inferred
const saidIn = (schema: unknown): Record<string, unknown>[] => (isRecord(schema) ? [schema, ...branchesIn(schema).flatMap(saidIn)] : []);

/**
 * The keys a list's schema declares for an item, those of any one of the objects an item may be; none where it declares none. The names
 * alone, read here since this file takes no value of `objects`, whose default view names items by some of them.
 */
const itemKeysIn = (schema: unknown) => [
  ...new Set(
    saidIn(schema)
      .flatMap((list) => saidIn(list.items))
      .flatMap((one) => (isRecord(one.properties) ? Object.keys(one.properties) : [])),
  ),
];

/** The keys the list of each field declares for its items (`itemKeysIn`), read from the schema once a field, when a node first asks. */
const itemKeysOf = (properties: StepOutput['schema']['properties']) => {
  const read = new Map<string, { keys: ReadonlySet<string>; said: string }>();
  return (field: string) => {
    const before = read.get(field);
    if (before !== undefined) return before;
    const keys = itemKeysIn(Object.hasOwn(properties, field) ? properties[field] : undefined);
    const now = { keys: new Set(keys), said: namesSaid(keys) };
    read.set(field, now);
    return now;
  };
};

/**
 * What is wrong with the keys a node of `Items` names and tags its items by, and the fix, said after the node's name: those the items'
 * schema does not declare. None where the node is of another part, or the list it is bound to declares no keys.
 */
const keyFaults = (node: ReturnType<typeof writtenNodeOf>, declaredOf: ReturnType<typeof itemKeysOf>) => {
  const field = node.type === 'Items' ? listOf(node.props) : null;
  if (field === null) return [];
  const { keys, said } = declaredOf(field);
  const { name, tag } = node.props;
  const unknown = [...new Set([...(Array.isArray(name) ? (name as unknown[]) : []), tag])]
    .filter((key) => typeof key === 'string')
    .filter((key) => !keys.has(key));
  return keys.size === 0 || unknown.length === 0
    ? []
    : [`names or tags its items by ${namesSaid(unknown)}, which the items of ${quoted(field)} do not declare: write one of ${said}.`];
};

/**
 * The most faults of one view that are said, the rest counted: each is at most 1,200 characters, since it says few names and the start of
 * each (few.ts), so what is refused of a view is under 30,000 in all, however large the view, and whether it was sent or read from disk.
 */
export const FAULTS_MOST = 20;

/** The first `FAULTS_MOST` of `faults`, and a last that says how many more there are. */
const faultsSaid = (faults: { node: string | null; message: string }[]) =>
  faults.length <= FAULTS_MOST
    ? faults
    : [
        ...faults.slice(0, FAULTS_MOST),
        { node: null, message: `and ${faults.length - FAULTS_MOST} more faults: mend those said, and check the view again.` },
      ];

/**
 * What is wrong with `spec` as a view of a step's output, each with the key of its node, null for the view as a whole, and the fix: first
 * each element that has not a node's shape, then Nemia's own rules (`viewRefusals`), a node that holds itself, and what the catalog says of
 * each prop (json-render's side, held in zod): a prop is a literal or one `$state` path, so every field a view reads is known here, and
 * each key a node of `Items` names is one its list declares. At most `FAULTS_MOST`, then how many more.
 * None for a view of the output. A bound prop's value is read at serving.
 * @param spec The view, an object with a root and its elements.
 * @param output The step's joined output: the schema of each field the view places, and its shapes.
 * @param use What the view is drawn for: the closeout read whole, or its gate, which decides two of the rules.
 * @param owner Whose output it is, which decides the fix of a name it does not declare: a step's, or an agent's alone.
 */
export function viewFaults(spec: StepView['spec'], output: Pick<StepOutput, 'schema' | 'shapes'>, use: ViewUse, owner: OutputOwner['by']) {
  const elements = Object.entries(spec.elements);
  const shapeless = elements.flatMap(([node, element]) =>
    shapeFaults(element).map((fault) => ({ node, message: `node ${quoted(node)} ${fault}` })),
  );
  if (shapeless.length > 0) return faultsSaid(shapeless);
  const nodes = elements.map(([node, element]) => writtenNodeOf(node, element));
  const fields = Object.entries(output.schema.properties).map(([name, schema]) => {
    const shape = output.shapes?.[name];
    return { name, list: mayList(schema), answered: shape !== undefined && ANSWERED.includes(shape) };
  });
  const circle = circling(nodes);
  const [first] = circle;
  const declaredOf = itemKeysOf(output.schema.properties);
  return faultsSaid([
    ...viewRefusals({ use, root: spec.root, nodes }, fields, owner).map(({ key, message }) => ({ node: key, message })),
    ...(first === undefined
      ? []
      : [
          {
            node: first,
            message: `nodes ${namesSaid(circle)} hold one another in a circle: take one out of the other's \`children\`.`,
          },
        ]),
    ...nodes.flatMap((node) =>
      [...propFaults(node), ...keyFaults(node, declaredOf)].map((fault) => ({
        node: node.key,
        message: `node ${quoted(node.key)} ${fault}`,
      })),
    ),
  ]);
}

/**
 * Refuses `view`, a step's view, unless it is a view of the step's output (`viewFaults`). Throws a `WorkflowError` with a cause per
 * refusal, each naming the step, the view's file, the node and the fix.
 * @param step The step's name, which a refusal starts with.
 * @param view The view and its file.
 * @param output The step's joined output: the fields the view places.
 * @param use What the view is drawn for: the closeout read whole (`view:`), or its gate (`gateView:`), which decides two of the rules.
 * @param owner Whose output it is, which decides the fix of a name it does not declare: a step's, or an agent's alone.
 */
export function viewChecked(step: string, view: StepView, output: StepOutput, use: ViewUse, owner: OutputOwner['by']) {
  const field = VIEW_KEY[use];
  const where = `${step}: \`${field}: ${view.file}\``;
  const [first, ...rest] = viewFaults(view.spec, output, use, owner).map(
    ({ message }) => ({ reason: 'FieldValueInvalid', field, message: `${where}: ${message}` }) satisfies FileCause,
  );
  if (first !== undefined) throw new WorkflowError([first, ...rest]);
}

/**
 * The catalog as a person reads it: each part with what it is for, whether a view may write a node of it (`written`, false for
 * the parts `viewChecked` refuses written out), whether it holds other nodes, and the props it takes, as JSON Schema.
 * The api serves it with the shapes beside it (`viewCatalog`), and the docs' catalog page is written from it (`test/view-catalog.ts`).
 */
export const catalogRead = () =>
  VIEW_PARTS.map((part) => ({
    part,
    said: SAID[part],
    written: !SHAPED.includes(part),
    holds: part === 'Stack' || part === 'Group',
    props: z.toJSONSchema(PROPS[part]) as { properties?: Record<string, unknown>; required?: string[] },
  }));

/** The most nodes a served view may hold: a view that repeats over a long list is cut there. */
const MAX_NODES = 500;

/** A node of a served view: its part, its props, each written out or a `$state` binding, and the keys of the nodes it holds. */
type Served = { type: ViewPart; props: Record<string, unknown>; children: string[] };

/** Whether `type` is a part the catalog names. */
const named = (type: string): type is ViewPart => VIEW_PARTS.some((part) => part === type);

/** The field a node's key draws (`fieldKey`), or null where it draws none. */
const fieldOf = (key: string) => (key.startsWith(fieldKey('')) ? key.slice(fieldKey('').length) : null);

/** The node that draws `field` as its JSON, bound to it: its path is a JSON Pointer, which escapes `~` and `/` in a name. */
const jsonOf = (field: string) =>
  ({
    type: 'Json',
    props: { value: { $state: `/output/${field.replaceAll('~', '~0').replaceAll('/', '~1')}` } },
    children: [],
  }) satisfies Served;

/** What a node Nemia picked is resolved as: its part was chosen by the value it reads, so json-render has only its place to resolve. */
const PLACE = { type: 'Stack', props: {}, children: [] };

/** A key no node of `elements` holds yet: `key` itself, or `key` numbered where a node repeated over a list took it. */
const free = (key: string, elements: Readonly<Record<string, Served>>) => {
  const taken = Object.keys(elements).filter((held) => held === key || held.startsWith(`${key}/`)).length;
  return taken === 0 ? key : `${key}/${taken}`;
};

/** What a view is served from: its elements as written, the nodes Nemia picked by their keys, and the closeout's output. */
type From = {
  written: Readonly<Record<string, unknown>>;
  picked: ReadonlyMap<string, ViewElement>;
  output: Readonly<Record<string, unknown>>;
};

/**
 * `node` and the nodes under it, written flat into `elements`, each under the key its element has in the view, its props as they were
 * written; the key it was written under, or null where it is left out: a node json-render refused, drawn as its field's JSON where it is
 * a field's.
 */
// oxlint-disable-next-line landmines-types/no-explicit-return-types -- a recursive function's type cannot be inferred
function flat(node: ResolvedNode, from: From, elements: Record<string, Served>): string | null {
  if (node.status === 'error' || !named(node.type)) {
    const field = fieldOf(node.status === 'error' ? (node.issue.elementKey ?? '') : node.elementKey);
    if (field === null || from.output[field] === undefined) return null;
    elements[fieldKey(field)] = jsonOf(field);
    return fieldKey(field);
  }
  const key = free(node.elementKey, elements);
  const own = from.picked.get(node.elementKey);
  if (own !== undefined) {
    elements[key] = { type: own.type, props: own.props, children: [] };
    return key;
  }
  const { props } = from.written[node.elementKey] as { props: Record<string, unknown> };
  elements[key] = { type: node.type, props, children: [] };
  elements[key].children = (node.children ?? []).flatMap((child) => flat(child, from, elements) ?? []);
  return key;
}

/**
 * `view` as a closeout serves it: checked against the catalog and resolved over the closeout's `output`, which its nodes read by
 * JSON Pointer under `/output`, and served with those bindings, never the values they read; null where it is no view at all (no root, a
 * cycle, too many nodes), or draws nothing.
 * @param view The view, a json-render spec: the default one (objects' `defaultViewOf`), or one a step's author wrote.
 * @param output The closeout's output, by field.
 * @param fields The fields whose nodes Nemia picked, each with its node, or null where it holds nothing: they are served as picked.
 */
export function viewServed(
  view: { root: string; elements: Record<string, unknown> },
  output: Readonly<Record<string, unknown>>,
  fields: readonly { name: string; node: ViewElement | null }[] = [],
) {
  const picked = new Map(fields.flatMap(({ name, node }) => (node === null ? [] : [[fieldKey(name), node] as const])));
  const elements = Object.fromEntries(Object.entries(view.elements).map(([key, element]) => [key, picked.has(key) ? PLACE : element]));
  const result = evaluateStaticSpec({ root: view.root, elements } as Spec, {
    state: { output: { ...output } },
    catalog: CATALOG,
    clientFeatures: 'error',
    maxNodes: MAX_NODES,
  });
  if (result.status === 'fatal' || result.root === null) return null;
  const served: Record<string, Served> = {};
  const root = flat(result.root, { written: view.elements, picked, output }, served);
  return root === null ? null : { root, elements: served };
}

/**
 * `view`, as `viewServed` answered it, with each field that holds something and that it does not draw added at the end of its root, drawn
 * by Nemia's own node: a holder whose bound title turned out empty is left out at serving with all it held, and no field goes with it.
 * @param view The view served.
 * @param fields The step's fields in the schema's order, each with the node Nemia draws it by, or null where it holds nothing.
 */
export function withHeld(
  view: { root: string; elements: Readonly<Record<string, Served>> },
  fields: readonly { name: string; node: ViewElement | null }[],
) {
  const lost = fields.flatMap(({ name, node }) =>
    node === null || Object.hasOwn(view.elements, fieldKey(name))
      ? []
      : [[fieldKey(name), { type: node.type, props: node.props, children: [...node.children] } satisfies Served] as const],
  );
  const root = view.elements[view.root];
  if (root === undefined || lost.length === 0) return view;
  const elements: Record<string, Served> = {
    ...view.elements,
    ...Object.fromEntries(lost),
    [view.root]: { ...root, children: [...root.children, ...lost.map(([key]) => key)] },
  };
  return { root: view.root, elements };
}
