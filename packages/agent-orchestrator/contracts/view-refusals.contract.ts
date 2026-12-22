/**
 * Why a view an author wrote is no view (`viewRefusals`, src/view/refusals.ts), known from the view and the step's declared fields
 * alone, before any closeout: the loader refuses the step on any of them, where the workflow is checked (a start's dry run, an apply,
 * a proposal, a factory's or a template's render), never at read time alone. Each refusal names the node it is about (null for the
 * view as a whole) and a closed reason; what a part's props take is the catalog's, checked beside these by json-render, and what only a
 * value shows still falls back to the field's JSON at read. A view is read-only, and Nemia fills a shaped field's node itself, so an
 * author places such a field by name and never writes its node out. Pure.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/**
 * A node of a view as an author wrote it, read from its file: its key, a part's name, its children, whether it acts or watches (an `on`
 * or a `watch`), and the `$state` paths its props bind at their top level. The loader reads the file's record and props into this, since
 * the verifier reads lists and no record it iterates.
 */
export type WrittenNode = {
  readonly key: string;
  readonly type: string;
  readonly children: readonly string[];
  readonly acts: boolean;
  readonly bound: readonly string[];
};

/** A view as an author wrote it, read from its file: its nodes, each with its key, under a root. */
export type WrittenView = { readonly root: string; readonly nodes: readonly WrittenNode[] };

/** A declared field of the step's joined output: its name, and whether its `x-shape` marks it (Nemia makes its node). */
export type DeclaredField = { readonly name: string; readonly shaped: boolean };

/**
 * Why a view is refused: its root names no node; its root is no stack or group, or draws a field; a child names neither a node nor a
 * declared field; a node names a part the catalog
 * does not; a node of a shaped part is written out; a node of a part that holds none has children; a node acts; a node's key draws a
 * field that is not declared; a prop binds a path under no declared field.
 */
export type ViewRefusalReason =
  | 'RootMissing'
  | 'RootNotHolder'
  | 'ChildUnknown'
  | 'PartUnknown'
  | 'PartShaped'
  | 'Childless'
  | 'Acts'
  | 'FieldUnknown'
  | 'StateUnknown';

/** One refusal: the key of the node it is about (null for the view as a whole), its reason, and a message that names the fix. */
export type ViewRefusal = { readonly key: string | null; readonly reason: ViewRefusalReason; readonly message: string };

/** Every part the catalog names (objects' `VIEW_PARTS`, with the titled group this change adds), kept equal to it by implement. */
const PARTS = [
  'Stack',
  'Group',
  'Prose',
  'Tag',
  'Figure',
  'YesNo',
  'List',
  'Table',
  'Rows',
  'Link',
  'CopyId',
  'Parts',
  'Changes',
  'Questions',
  'Budgets',
  'Asks',
  'Json',
];

/** The parts whose node Nemia makes from what the machinery read of a shaped field. */
const SHAPED = ['Parts', 'Changes', 'Questions', 'Budgets', 'Asks'];

/** The parts that hold other nodes. */
const HOLDERS = ['Stack', 'Group'];

/** The key of the node that draws a field, as objects' `fieldKey` writes it. */
const keyOf = (name: string) => 'field:' + name;

/** Whether `key` draws a field (`field:<name>`). */
const drawsField = (key: string) => key.startsWith('field:');

/** Whether `key` draws a declared field. */
const declaredKey = (fields: readonly DeclaredField[], key: string) => fields.some((field) => keyOf(field.name) === key);

/** Whether a `$state` path reads a declared field, or a value under one: `/output/<name>` or `/output/<name>/…`. */
const declaredPath = (fields: readonly DeclaredField[], path: string) =>
  fields.some((field) => path === '/output/' + field.name || path.startsWith('/output/' + field.name + '/'));

/** Whether the view has a node keyed `key`. */
const hasNode = (view: WrittenView, key: string) => view.nodes.some((node) => node.key === key);

/** The node keyed `key`, if any, as a list of at most one. */
const nodesAt = (view: WrittenView, key: string) => view.nodes.filter((node) => node.key === key);

/** Whether the refusals hold one of `reason` about the node `key`. */
const has = (refusals: readonly ViewRefusal[], key: string | null, reason: ViewRefusalReason) =>
  refusals.some((refusal) => refusal.key === key && refusal.reason === reason);

/** Whether a node is one no rule refuses. */
const sound = (view: WrittenView, fields: readonly DeclaredField[], node: WrittenNode) =>
  node.children.every((child) => hasNode(view, child) || declaredKey(fields, child)) &&
  PARTS.includes(node.type) &&
  !SHAPED.includes(node.type) &&
  (node.children.length === 0 || HOLDERS.includes(node.type)) &&
  !node.acts &&
  (!drawsField(node.key) || declaredKey(fields, node.key)) &&
  node.bound.every((path) => declaredPath(fields, path));

/** The refusals one node earns, whatever the rest of the view holds. */
const nodeRefusalsSpec = spec<(view: WrittenView, fields: readonly DeclaredField[], node: WrittenNode) => ViewRefusal[]>({
  ensures: {
    childUnknown: {
      description: 'A node with a child that names neither a node of the view nor a declared field is refused',
      condition: ({ input: [view, fields, node], output }) =>
        node.children.every((child) => hasNode(view, child) || declaredKey(fields, child)) || has(output, node.key, 'ChildUnknown'),
    },
    partUnknown: {
      description: 'A node of a part the catalog does not name is refused',
      condition: ({ input: [, , node], output }) => PARTS.includes(node.type) || has(output, node.key, 'PartUnknown'),
    },
    partShaped: {
      description: "A node of a shaped field's part written out is refused: the author places that field by name, and Nemia makes its node",
      condition: ({ input: [, , node], output }) => !SHAPED.includes(node.type) || has(output, node.key, 'PartShaped'),
    },
    childless: {
      description: 'A node with children whose part holds none is refused',
      condition: ({ input: [, , node], output }) =>
        node.children.length === 0 || HOLDERS.includes(node.type) || has(output, node.key, 'Childless'),
    },
    acts: {
      description: 'A node that acts or watches is refused: a view is read-only',
      condition: ({ input: [, , node], output }) => !node.acts || has(output, node.key, 'Acts'),
    },
    fieldUnknown: {
      description: 'A node keyed to draw a field the step does not declare is refused',
      condition: ({ input: [, fields, node], output }) =>
        !drawsField(node.key) || declaredKey(fields, node.key) || has(output, node.key, 'FieldUnknown'),
    },
    stateUnknown: {
      description: 'A node whose props bind a path under no declared field is refused',
      condition: ({ input: [, fields, node], output }) =>
        node.bound.every((path) => declaredPath(fields, path)) || has(output, node.key, 'StateUnknown'),
    },
    soundAccepted: {
      description: 'A node no rule refuses is refused for nothing',
      condition: ({ input: [view, fields, node], output }) => !sound(view, fields, node) || output.length === 0,
    },
    namesItsNode: {
      description: 'A refusal about a node names that node',
      condition: ({ input: [, , node], output }) => output.every((refusal) => refusal.key === node.key),
    },
  },
});

export type NodeRefusals = Implementation<typeof nodeRefusalsSpec>;

/**
 * What the verifier proves of the view as a whole (`rootRefusals`): its root. What the nodes together give, `viewRefusals`, it leaves
 * `unsupported` or `unknown` over the `flatMap` of each node's refusals, so `viewRefusalsTestedSpec` states it and
 * `test/view-refusals.test.ts` holds it on every small view; each node's refusals are `nodeRefusals`'s, proved above. The node's own
 * refusals are left out of this one on purpose (`open`).
 */
const rootRefusalsSpec = spec<(view: WrittenView) => ViewRefusal[]>({
  open: ['output'],
  ensures: {
    rootMissing: {
      description: 'A view whose root names no node of it is refused as a whole',
      condition: ({ input: [view], output }) => hasNode(view, view.root) || has(output, null, 'RootMissing'),
    },
    rootNotHolder: {
      description:
        'A view whose root is not a stack or a group, or is the node of a field, is refused as a whole: the fields Nemia adds go under it',
      condition: ({ input: [view], output }) =>
        nodesAt(view, view.root).every(
          (root) => (HOLDERS.includes(root.type) && !drawsField(view.root)) || has(output, null, 'RootNotHolder'),
        ),
    },
  },
});

export type RootRefusals = Implementation<typeof rootRefusalsSpec>;

/**
 * The laws of `viewRefusals` over every node of a view, held by `test/view-refusals.test.ts`; no function takes an `Implementation` of
 * it.
 */
export const viewRefusalsTestedSpec = spec<(view: WrittenView, fields: readonly DeclaredField[]) => ViewRefusal[]>({
  ensures: {
    rootMissing: {
      description: 'A view whose root names no node of it is refused as a whole',
      condition: ({ input: [view], output }) => hasNode(view, view.root) || has(output, null, 'RootMissing'),
    },
    rootNotHolder: {
      description:
        'A view whose root is not a stack or a group, or is the node of a field, is refused as a whole: the fields Nemia adds go under it',
      condition: ({ input: [view], output }) =>
        nodesAt(view, view.root).every(
          (root) => (HOLDERS.includes(root.type) && !drawsField(view.root)) || has(output, null, 'RootNotHolder'),
        ),
    },
    childUnknown: {
      description: 'A node with a child that names neither a node of the view nor a declared field is refused',
      condition: ({ input: [view, fields], output }) =>
        view.nodes.every(
          (node) =>
            node.children.every((child) => hasNode(view, child) || declaredKey(fields, child)) || has(output, node.key, 'ChildUnknown'),
        ),
    },
    partUnknown: {
      description: 'A node of a part the catalog does not name is refused',
      condition: ({ input: [view], output }) =>
        view.nodes.every((node) => PARTS.includes(node.type) || has(output, node.key, 'PartUnknown')),
    },
    partShaped: {
      description: "A node of a shaped field's part written out is refused: the author places that field by name, and Nemia makes its node",
      condition: ({ input: [view], output }) =>
        view.nodes.every((node) => !SHAPED.includes(node.type) || has(output, node.key, 'PartShaped')),
    },
    childless: {
      description: 'A node with children whose part holds none is refused',
      condition: ({ input: [view], output }) =>
        view.nodes.every((node) => node.children.length === 0 || HOLDERS.includes(node.type) || has(output, node.key, 'Childless')),
    },
    acts: {
      description: 'A node that acts or watches is refused: a view is read-only',
      condition: ({ input: [view], output }) => view.nodes.every((node) => !node.acts || has(output, node.key, 'Acts')),
    },
    fieldUnknown: {
      description: 'A node keyed to draw a field the step does not declare is refused',
      condition: ({ input: [view, fields], output }) =>
        view.nodes.every((node) => !drawsField(node.key) || declaredKey(fields, node.key) || has(output, node.key, 'FieldUnknown')),
    },
    stateUnknown: {
      description: 'A node whose props bind a path under no declared field is refused',
      condition: ({ input: [view, fields], output }) =>
        view.nodes.every((node) => node.bound.every((path) => declaredPath(fields, path)) || has(output, node.key, 'StateUnknown')),
    },
    soundAccepted: {
      description: 'A view whose root is a stack or a group, drawing no field, and whose every node is sound is refused for nothing',
      condition: ({ input: [view, fields], output }) =>
        !(
          nodesAt(view, view.root).some((root) => HOLDERS.includes(root.type)) &&
          !drawsField(view.root) &&
          view.nodes.every((node) => sound(view, fields, node))
        ) || output.length === 0,
    },
    refusedOnlyForCause: {
      description: 'A refusal about a node names a node of the view',
      condition: ({ input: [view], output }) => output.every((refusal) => refusal.key === null || hasNode(view, refusal.key)),
    },
  },
});
