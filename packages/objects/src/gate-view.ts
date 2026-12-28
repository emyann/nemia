/**
 * What a gate shows of one closeout, as one view: the one its step's author wrote (`gateViewOf`), or else the one Nemia makes
 * (`defaultGateViewOf`), and after either whatever approving acts on that it does not show (`gateWithAsked`): each question, file asked
 * about, budget, change and thing to do. An author chooses what is said and in which order, and a field they leave out is not added, but
 * nothing a person approves can be hidden. What is added is added over the view as it is served, last, since serving may drop a node with
 * all it held. Which nodes are drawn is `gateDrawnOf` and what is added `gateAddedOf`, both by `contracts/gate-view.contract.ts`.
 * Everything here takes plain data, never a run, so a view can be filled for a closeout no run holds. Pure.
 */
import type { FieldNode } from '../contracts/authored-view.contract.ts';
import type { GateAddedOf, GateAsked, GateDrawnOf, GateNode, GateReads } from '../contracts/gate-view.contract.ts';
import { digestFieldOf, digestOf } from './closeout-digest.ts';
import { fieldReadOf, widgetOf } from './field-widget.ts';
import { boundValuesOf, fieldKey, fieldWords, holdsNothing, type ViewElement, type ViewField } from './view.ts';
import type { ArtifactKind } from './words.ts';
import { escapeToken } from 'effect/JsonPointer';

/** The nodes of `nodes` that can be drawn: none reads only what holds nothing, and each that holds others holds one that can be. */
const drawable = (nodes: readonly GateNode[]) => {
  let left = nodes.filter((node) => node.reads !== 'empty');
  for (;;) {
    const keys = new Set(left.map((node) => node.key));
    const next = left.filter((node) => node.children.length === 0 || node.children.some((child) => keys.has(child)));
    if (next.length === left.length) return left;
    left = next;
  }
};

/** The nodes of `nodes` reached from `root` through their children, itself first where it is one, in the order a reader meets them. */
const reached = (root: string, nodes: readonly GateNode[]) => {
  const at = new Map(nodes.map((node) => [node.key, node]));
  const found = new Map<string, GateNode>();
  const left = [root];
  for (let key = left.pop(); key !== undefined; key = left.pop()) {
    const node = at.get(key);
    if (node === undefined || found.has(key)) continue;
    found.set(key, node);
    left.push(...[...node.children].reverse());
  }
  return [...found.values()];
};

/**
 * The keys of the nodes of a gate's view that are drawn for one closeout, in the view's order; none where the gate shows Nemia's view.
 * Where two nodes show the same thing approving acts on, the first a reader meets is drawn.
 * @param root The key of the view's root.
 * @param nodes The view's nodes, each with what it reads of the closeout and what it shows of what approving acts on.
 */
export const gateDrawnOf: GateDrawnOf = (root, nodes) => {
  const met = reached(root, drawable(nodes));
  const again = new Set(met.filter((node, i) => node.shows !== null && met.findIndex((one) => one.shows === node.shows) < i));
  const under = new Set(
    reached(root, drawable(nodes.filter((node) => !met.some((one) => one.key === node.key && again.has(one))))).map((node) => node.key),
  );
  const drawn = nodes.filter((node) => under.has(node.key));
  return drawn.some((node) => node.reads === 'held') ? drawn.map((node) => node.key) : [];
};

/**
 * The keys of what is added after a gate's view: a node for each thing approving acts on that nothing served shows, in the order handed.
 * @param shown What the view as it is served shows of what approving acts on.
 * @param asked Each thing approving acts on, with the key of the node Nemia adds for it.
 * @public tsverify proves it by its name.
 */
export const gateAddedOf: GateAddedOf = (shown, asked) => asked.filter((one) => !shown.includes(one.shows)).map((one) => one.key);

/**
 * What approving a gate acts on, as facts: the fields that ask a question, the fields that hold a thing to do, and whether the gate asks a
 * yes for files, lists changes and proposes budgets. The changes may be another step's list, and the files are in no closeout, so a
 * closeout alone does not say it.
 */
export type GateAsks = {
  readonly questions: readonly string[];
  readonly asks: readonly string[];
  readonly files: boolean;
  readonly changes: boolean;
  readonly budgets: boolean;
};

/**
 * What a gate's view is filled from: the step's declared fields, each with the node Nemia draws it by where it is placed by name (null
 * where it holds nothing), the closeout's output, the files the step handed on (`filesHandedOf`), and what approving acts on.
 */
export type GateFill = {
  readonly fields: readonly FieldNode[];
  readonly output: Readonly<Record<string, unknown>>;
  readonly handed: FilesHanded;
  readonly asks: GateAsks;
};

/** Whether a step handed on a file, and whether one of them is looked at in a frame: a picture, or a text but JSON. */
export type FilesHanded = { readonly any: boolean; readonly framed: boolean };

/** A file a closeout names, by what says how it is shown. */
type HandedFile = { readonly kind: ArtifactKind; readonly name: string } | { readonly path: string };

/**
 * What a gate's view reads of the files a step handed on.
 * @param files The files its closeout names, each as the api serves it: one with no `kind` is not served.
 */
export const filesHandedOf = (files: readonly HandedFile[]) =>
  ({
    any: files.length > 0,
    framed: files.some((file) => 'kind' in file && (file.kind === 'image' || (file.kind === 'text' && !/[^/]\.json$/i.test(file.name)))),
  }) satisfies FilesHanded;

/** A node of a gate's view, as its author wrote it or as Nemia picks it. */
type GateElement = { type: string; props: Record<string, unknown>; children: string[] };

/** The parts a person answers at a gate, whose node is always Nemia's. */
const ANSWERED: readonly string[] = ['Questions', 'Asks', 'Changes', 'Budgets'];

/** The thing approving acts on that a node shows, in a word of its own, null for none. */
const showsOf = ({ type, props }: Pick<GateElement, 'type' | 'props'>, asks: GateAsks) => {
  const field = typeof props.field === 'string' ? props.field : '';
  if (type === 'Questions') return asks.questions.includes(field) ? `questions:${field}` : null;
  if (type === 'Asks') return asks.asks.includes(field) ? `asks:${field}` : null;
  if (type === 'ChangedFiles') return asks.files ? 'files' : null;
  if (type === 'Changes') return asks.changes ? 'changes' : null;
  return type === 'Budgets' && asks.budgets ? 'budgets' : null;
};

/**
 * What a node reads of a closeout. One that shows what approving acts on is held; the step's files are where it handed one on; the budgets
 * of a gate that proposes none are their field's; any other node by what its props are bound to. A field of asks that only waits reads as
 * empty: what a run waits on is said beside the view, never in it.
 */
const readsOf = (key: string, element: GateElement, { output, handed, asks }: GateFill) => {
  const { type, props } = element;
  if (showsOf(element, asks) !== null) return 'held';
  if (type === 'Files') return handed.any ? 'held' : 'empty';
  if (type === 'Questions' || type === 'Asks' || type === 'ChangedFiles') return 'empty';
  const found = type === 'Budgets' ? [output[key.slice(fieldKey('').length)]] : boundValuesOf(props, output);
  const reads: GateReads = found.length === 0 ? 'none' : found.every(holdsNothing) ? 'empty' : 'held';
  return reads;
};

/**
 * The node Nemia adds for each thing approving acts on, in the order a gate asks them: files, things to do, changes, questions, budgets.
 */
const askedOf = ({ fields, asks }: Pick<GateFill, 'fields' | 'asks'>) => {
  const own = (type: 'Changes' | 'Budgets') => fields.find(({ node }) => node?.type === type);
  const [changes, budgets] = [own('Changes'), own('Budgets')];
  const asked: (GateAsked & { node: ViewElement })[] = [
    ...(asks.files ? [{ key: 'changed-files', shows: 'files', node: { type: 'ChangedFiles' as const, props: {}, children: [] } }] : []),
    ...asks.asks.map((field) => ({
      key: fieldKey(field),
      shows: `asks:${field}`,
      node: { type: 'Asks' as const, props: { field }, children: [] },
    })),
    ...(asks.changes
      ? [
          {
            key: changes ? fieldKey(changes.name) : 'changes',
            shows: 'changes',
            node: changes?.node ?? { type: 'Changes' as const, props: { items: null }, children: [] },
          },
        ]
      : []),
    ...asks.questions.map((field) => ({
      key: fieldKey(field),
      shows: `questions:${field}`,
      node: { type: 'Questions' as const, props: { field }, children: [] },
    })),
    ...(asks.budgets
      ? [
          {
            key: budgets ? fieldKey(budgets.name) : 'budgets',
            shows: 'budgets',
            node: { type: 'Budgets' as const, props: {}, children: [] },
          },
        ]
      : []),
  ];
  return asked;
};

/**
 * An author's view of a gate without the nodes it writes out for a field a person answers, which a view frozen before that was refused may
 * hold: Nemia's own is drawn where the field is placed.
 * @param view The author's view.
 * @param fields The step's declared fields, each with the node Nemia draws it by.
 */
export function gateWrittenOf<V extends { root: string; elements: Readonly<Record<string, unknown>> }>(
  view: V,
  fields: readonly FieldNode[],
) {
  const nemias = fields.flatMap(({ name, node }) => (node !== null && ANSWERED.includes(node.type) ? [fieldKey(name)] : []));
  return { root: view.root, elements: Object.fromEntries(Object.entries(view.elements).filter(([key]) => !nemias.includes(key))) };
}

/**
 * The view an author wrote for a gate, filled for one closeout: a json-render spec for `viewServed`; null where it finds nothing held, and
 * the gate shows the view Nemia makes (`defaultGateViewOf`).
 * @param view The author's view: its nodes by key, under a root.
 * @param fill What it is filled from.
 */
export function gateViewOf(view: { root: string; elements: Readonly<Record<string, unknown>> }, fill: GateFill) {
  const picked = fill.fields.flatMap(({ name, node }) => (node === null ? [] : [[fieldKey(name), node] as const]));
  const elements = {
    ...Object.fromEntries(picked),
    ...gateWrittenOf(view, fill.fields).elements,
  } as Record<string, GateElement>;
  const nodes = Object.entries(elements).map(([key, element]) => ({
    key,
    children: element.children,
    reads: readsOf(key, element, fill),
    shows: showsOf(element, fill.asks),
  }));
  const drawn = gateDrawnOf(view.root, nodes);
  if (drawn.length === 0) return null;
  const kept = Object.entries(elements).flatMap(([key, element]) =>
    drawn.includes(key) ? [[key, { ...element, children: element.children.filter((child) => drawn.includes(child)) }] as const] : [],
  );
  return { root: view.root, elements: Object.fromEntries(kept) };
}

/** What a step hands on, in short: its first text, and how many each of its lists holds, under one title; nothing where it has neither. */
const handsOnOf = (fields: readonly ViewField[]) => {
  const { lead, counts } = digestOf(
    fields.map(({ name, schema, shape, value }) =>
      digestFieldOf({ name, widget: widgetOf(fieldReadOf(schema, shape)), given: value !== undefined, value }),
    ),
    [],
  );
  const bound = (field: string) => ({ $state: `/output/${escapeToken(field)}` });
  const text = lead && ({ type: 'Prose', props: { text: bound(lead.field) }, children: [] } satisfies ViewElement);
  const counted = counts.map(({ field }) => {
    const word = fieldWords(field);
    const count: ViewElement = { type: 'Count', props: { items: bound(field), one: word, many: word }, children: [] };
    return [`count:${field}`, count] as const;
  });
  const held = [...(text === null ? [] : [['lead', text] as const]), ...counted];
  const group: ViewElement = { type: 'Group', props: { title: 'It hands on' }, children: held.map(([key]) => key) };
  return held.length === 0 ? [] : [['hands-on', group] as const, ...held];
};

/**
 * The view of a gate whose step's author wrote none, or whose view finds nothing: what approving acts on and what the step hands on, each
 * left out where there is none, in one order: the changed files, the files handed on where a frame shows one, the things to do, the
 * changes, the questions, the first text with a count for each list, the budgets.
 * @param declared The step's declared fields in the schema's order, each with its schema and what it holds.
 * @param fill What it is filled from.
 */
export function defaultGateViewOf(declared: readonly ViewField[], fill: GateFill) {
  const asked = askedOf(fill).map(({ key, shows, node }) => ({ shows, entry: [key, node] as const }));
  const files: ViewElement = { type: 'Files', props: { title: 'Files' }, children: [] };
  const handsOn = handsOnOf(declared);
  const entriesOf = (which: (shows: string) => boolean) => asked.filter(({ shows }) => which(shows)).map(({ entry }) => entry);
  const top = [
    ...entriesOf((shows) => shows === 'files'),
    ...(fill.handed.framed ? [['files', files] as const] : []),
    ...entriesOf((shows) => shows !== 'files' && shows !== 'budgets'),
    ...handsOn.slice(0, 1),
    ...entriesOf((shows) => shows === 'budgets'),
  ];
  const root: ViewElement = { type: 'Stack', props: {}, children: top.map(([key]) => key) };
  const elements: Record<string, ViewElement> = { root, ...Object.fromEntries([...top, ...handsOn.slice(1)]) };
  return { root: 'root', elements };
}

/**
 * A gate's view as it is served, with a node added at its root's end for each thing approving acts on that it does not show, so no view
 * hides one. It is read over what was served and not what was written, since a node left out at serving takes with it all it held.
 * @param view The view, as `viewServed` answered it.
 * @param fill What it was filled from.
 */
export function gateWithAsked<E extends { type: string; props: Record<string, unknown>; children: string[] }>(
  view: { root: string; elements: Readonly<Record<string, E>> },
  fill: Pick<GateFill, 'fields' | 'asks'>,
) {
  const root = view.elements[view.root];
  const keyed = askedOf(fill).map((one) => (Object.hasOwn(view.elements, one.key) ? { ...one, key: `asked:${one.key}` } : one));
  const shown = Object.values(view.elements).flatMap((element) => showsOf(element, fill.asks) ?? []);
  const added = gateAddedOf(shown, keyed);
  if (root === undefined || added.length === 0) return view;
  const nodes = keyed.flatMap(({ key, node }) => (added.includes(key) ? [[key, node as unknown as E] as const] : []));
  const elements: Record<string, E> = {
    ...view.elements,
    ...Object.fromEntries(nodes),
    [view.root]: { ...root, children: [...root.children, ...added] },
  };
  return { root: view.root, elements };
}
