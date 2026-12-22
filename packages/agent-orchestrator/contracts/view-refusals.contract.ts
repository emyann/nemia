/**
 * Why a view an author wrote is no view (`viewRefusals`, src/view/refusals.ts), known from the view and the step's declared fields
 * alone, before any closeout: the loader refuses the step on any of them, where the workflow is checked (a start's dry run, an apply,
 * a proposal, a factory's or a template's render), never at read time alone. Each refusal names the node it is about (null for the
 * view as a whole) and a closed reason; what a part's props take is the catalog's, checked beside these by json-render, and what only a
 * value shows still falls back to the field's JSON at read. A view is read-only, and Nemia fills a shaped field's node itself, so an
 * author places such a field by name and never writes its node out. Pure.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** A node of a view as an author writes it: a part's name, its props as written, its children, and the keys json-render reads besides. */
export type WrittenElement = {
  readonly type: string;
  readonly props: Readonly<Record<string, unknown>>;
  readonly children: readonly string[];
  readonly on?: unknown;
  readonly watch?: unknown;
};

/** A view as an author writes it, read from its file: its nodes by key, under a root. */
export type WrittenView = { readonly root: string; readonly elements: Readonly<Record<string, WrittenElement>> };

/** A declared field of the step's joined output: its name, and whether its `x-shape` marks it (Nemia makes its node). */
export type DeclaredField = { readonly name: string; readonly shaped: boolean };

/**
 * Why a view is refused: its root names no node; its root is no stack or group, or draws a field; a child names neither a node nor a declared field; a node names a part the catalog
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
  'Json',
];

/** The parts whose node Nemia makes from what the machinery read of a shaped field. */
const SHAPED = ['Parts', 'Changes', 'Questions', 'Budgets'];

/** The parts that hold other nodes. */
const HOLDERS = ['Stack', 'Group'];

/** The key of the node that draws a field, as objects' `fieldKey` writes it. */
const keyOf = (name: string) => `field:${name}`;

/** Whether `key` draws a field (`field:<name>`). */
const drawsField = (key: string) => key.startsWith('field:');

/** Whether `key` draws a declared field. */
const declaredKey = (fields: readonly DeclaredField[], key: string) => fields.some((field) => keyOf(field.name) === key);

/** Whether a `$state` path reads a declared field, or a value under one: `/output/<name>` or `/output/<name>/…`. */
const declaredPath = (fields: readonly DeclaredField[], path: string) =>
  fields.some((field) => path === `/output/${field.name}` || path.startsWith(`/output/${field.name}/`));

/** The paths a node's props bind by `$state`, at their top level. */
const bound = (element: WrittenElement) =>
  Object.values(element.props).flatMap((value) =>
    typeof value === 'object' && value !== null && '$state' in value && typeof value.$state === 'string' ? [value.$state] : [],
  );

/** Whether the refusals hold one of `reason` about the node `key`. */
const has = (refusals: readonly ViewRefusal[], key: string | null, reason: ViewRefusalReason) =>
  refusals.some((refusal) => refusal.key === key && refusal.reason === reason);

/** Each node of the view with its key. */
const nodes = (view: WrittenView) => Object.entries(view.elements);

/** Whether a node, by its key, is one no rule refuses. */
const sound = (view: WrittenView, fields: readonly DeclaredField[], key: string, element: WrittenElement) =>
  element.children.every((child) => view.elements[child] !== undefined || declaredKey(fields, child)) &&
  PARTS.includes(element.type) &&
  !SHAPED.includes(element.type) &&
  (element.children.length === 0 || HOLDERS.includes(element.type)) &&
  element.on === undefined &&
  element.watch === undefined &&
  (!drawsField(key) || declaredKey(fields, key)) &&
  bound(element).every((path) => declaredPath(fields, path));

const viewRefusalsSpec = spec<(view: WrittenView, fields: readonly DeclaredField[]) => ViewRefusal[]>({
  ensures: {
    rootMissing: {
      description: 'A view whose root names no node of it is refused as a whole',
      condition: ({ input: [view], output }) => view.elements[view.root] !== undefined || has(output, null, 'RootMissing'),
    },
    rootNotHolder: {
      description: 'A view whose root is not a stack or a group, or is the node of a field, is refused as a whole: the fields Nemia adds go under it',
      condition: ({ input: [view], output }) => {
        const root = view.elements[view.root];
        return root === undefined || (HOLDERS.includes(root.type) && !drawsField(view.root)) || has(output, null, 'RootNotHolder');
      },
    },
    childUnknown: {
      description: 'A node with a child that names neither a node of the view nor a declared field is refused',
      condition: ({ input: [view, fields], output }) =>
        nodes(view).every(
          ([key, element]) =>
            element.children.every((child) => view.elements[child] !== undefined || declaredKey(fields, child)) ||
            has(output, key, 'ChildUnknown'),
        ),
    },
    partUnknown: {
      description: 'A node of a part the catalog does not name is refused',
      condition: ({ input: [view], output }) =>
        nodes(view).every(([key, element]) => PARTS.includes(element.type) || has(output, key, 'PartUnknown')),
    },
    partShaped: {
      description: "A node of a shaped field's part written out is refused: the author places that field by name, and Nemia makes its node",
      condition: ({ input: [view], output }) =>
        nodes(view).every(([key, element]) => !SHAPED.includes(element.type) || has(output, key, 'PartShaped')),
    },
    childless: {
      description: 'A node with children whose part holds none is refused',
      condition: ({ input: [view], output }) =>
        nodes(view).every(
          ([key, element]) => element.children.length === 0 || HOLDERS.includes(element.type) || has(output, key, 'Childless'),
        ),
    },
    acts: {
      description: 'A node that acts or watches is refused: a view is read-only',
      condition: ({ input: [view], output }) =>
        nodes(view).every(([key, element]) => (element.on === undefined && element.watch === undefined) || has(output, key, 'Acts')),
    },
    fieldUnknown: {
      description: 'A node keyed to draw a field the step does not declare is refused',
      condition: ({ input: [view, fields], output }) =>
        nodes(view).every(([key]) => !drawsField(key) || declaredKey(fields, key) || has(output, key, 'FieldUnknown')),
    },
    stateUnknown: {
      description: 'A node whose props bind a path under no declared field is refused',
      condition: ({ input: [view, fields], output }) =>
        nodes(view).every(
          ([key, element]) => bound(element).every((path) => declaredPath(fields, path)) || has(output, key, 'StateUnknown'),
        ),
    },
    soundAccepted: {
      description: 'A view whose root is a stack or a group, drawing no field, and whose every node is sound is refused for nothing',
      condition: ({ input: [view, fields], output }) =>
        !(
          view.elements[view.root] !== undefined &&
          HOLDERS.includes(view.elements[view.root]?.type ?? '') &&
          !drawsField(view.root) &&
          nodes(view).every(([key, element]) => sound(view, fields, key, element))
        ) ||
        output.length === 0,
    },
    refusedOnlyForCause: {
      description: 'A refusal about a node names a node of the view',
      condition: ({ input: [view], output }) => output.every((refusal) => refusal.key === null || view.elements[refusal.key] !== undefined),
    },
  },
});

export type ViewRefusals = Implementation<typeof viewRefusalsSpec>;
