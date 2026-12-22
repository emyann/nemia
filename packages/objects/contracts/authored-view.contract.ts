/**
 * A closeout's view as its step's author wrote it, filled for one closeout (`authoredViewOf`, src/authored-view.ts): the author's nodes
 * kept as
 * written, each field the view places by name alone (a child `field:<name>` with no node of its own) drawn by the node Nemia picks for
 * it (`fieldPartOf`), each field that holds something and that the view does not place added at the end of the view's root in the
 * schema's order, and a field that holds nothing drawn nowhere. So an author arranges a closeout and can hide no field of it. Pure; the
 * result is a json-render spec that the orchestrator's `viewServed` checks and resolves as it does the default view.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { ViewElement } from '../src/view.ts';

/** A node of a view as an author writes it: a part's name, its props as written (a value or a `$state` binding), and its children. */
export type AuthoredElement = {
  readonly type: string;
  readonly props: Readonly<Record<string, unknown>>;
  readonly children: readonly string[];
};

/** A node with its key, the view's record read as a list: the verifier reads lists, and reads no record it iterates. */
export type KeyedElement = { readonly key: string; readonly element: AuthoredElement | ViewElement };

/** A view as an author writes it: its nodes, each with its key, under a root. */
export type AuthoredNodes = { readonly root: string; readonly nodes: readonly KeyedElement[] };

/**
 * One declared field of the step's output, in the schema's order: its name, and the node Nemia draws it by for this closeout
 * (`fieldPartOf`), or null where the field holds nothing.
 */
export type FieldNode = { readonly name: string; readonly node: ViewElement | null };

/** The key of the node that draws a field, as objects' `fieldKey` writes it. */
const keyOf = (name: string) => `field:${name}`;

/** The children of every node of `nodes` keyed `key`. */
const childrenAt = (nodes: readonly KeyedElement[], key: string) =>
  nodes.filter((node) => node.key === key).flatMap((node) => node.element.children);

/** Whether some node of `nodes` has `key`. */
const hasNode = (nodes: readonly KeyedElement[], key: string) => nodes.some((node) => node.key === key);

/** Whether any node of `nodes` lists `key` among its children. */
const listed = (nodes: readonly KeyedElement[], key: string) => nodes.some((node) => node.element.children.includes(key));

/** The keys a view draws: those of `starts` and of every node reached from them through children, over at most `nodes.length` steps. */
const reachedFrom = (nodes: readonly KeyedElement[], starts: readonly string[]) =>
  nodes.reduce<readonly string[]>((keys) => [...new Set([...keys, ...keys.flatMap((key) => childrenAt(nodes, key))])], starts);

/** The view's nodes less the fields that hold nothing: their own nodes, and their keys among the children. */
const lessEmpty = (view: AuthoredNodes, fields: readonly FieldNode[]) => {
  const empty = (key: string) => fields.some((field) => field.node === null && keyOf(field.name) === key);
  return view.nodes
    .filter((node) => !empty(node.key))
    .map((node) => ({ key: node.key, element: { ...node.element, children: node.element.children.filter((child) => !empty(child)) } }));
};

/**
 * Whether the view places the field: a node that is drawn lists its key, one reached from the root or from a field that holds something,
 * once the fields that hold nothing are gone. A node nothing reaches places no field.
 */
const isPlaced = (view: AuthoredNodes, fields: readonly FieldNode[], name: string) => {
  const nodes = lessEmpty(view, fields);
  const starts = [view.root, ...fields.filter((field) => field.node !== null).map((field) => keyOf(field.name))];
  return reachedFrom(nodes, starts).some((key) => childrenAt(nodes, key).includes(keyOf(name)));
};

/** The keys of the fields that hold something and that the view does not place, in the schema's order. */
const unplaced = (view: AuthoredNodes, fields: readonly FieldNode[]) =>
  fields.filter((field) => field.node !== null && !isPlaced(view, fields, field.name)).map((field) => keyOf(field.name));

/**
 * What the verifier proves of `authoredNodesOf`: the root. The other laws, below, it leaves `unknown` (out of work, 4 M to 15 M, 5 to 40 s
 * each,
 * alone or together) over the lists the code builds with `filter`, `map` and `flatMap`, so `authoredNodesTestedSpec` states them and
 * `test/authored-view.test.ts` holds them on every small view and field list. The result's nodes are the tested spec's, so `open` says the
 * proved one leaves them out on purpose.
 */
const authoredNodesSpec = spec<(view: AuthoredNodes, fields: readonly FieldNode[]) => AuthoredNodes>({
  requires: ({ input: [view, fields] }) =>
    hasNode(view.nodes, view.root) &&
    !view.root.startsWith('field:') &&
    new Set(fields.map((field) => field.name)).size === fields.length &&
    view.nodes.every((node) =>
      node.element.children.every((child) => hasNode(view.nodes, child) || fields.some((field) => keyOf(field.name) === child)),
    ),
  open: ['output.nodes'],
  ensures: {
    rootKept: {
      description: 'The filled view starts from the root the author wrote',
      condition: ({ input: [view], output }) => output.root === view.root,
    },
  },
});

export type AuthoredNodesOf = Implementation<typeof authoredNodesSpec>;

/**
 * The laws of `authoredNodesOf` the verifier leaves `unknown`, held by `test/authored-view.test.ts`; no function takes an
 * `Implementation` of it.
 */
export const authoredNodesTestedSpec = spec<(view: AuthoredNodes, fields: readonly FieldNode[]) => AuthoredNodes>({
  requires: ({ input: [view, fields] }) =>
    hasNode(view.nodes, view.root) &&
    !view.root.startsWith('field:') &&
    new Set(fields.map((field) => field.name)).size === fields.length &&
    view.nodes.every((node) =>
      node.element.children.every((child) => hasNode(view.nodes, child) || fields.some((field) => keyOf(field.name) === child)),
    ),
  ensures: {
    heldDrawn: {
      description: 'Every field that holds something has a node in the filled view',
      condition: ({ input: [, fields], output }) =>
        fields.every((field) => field.node === null || hasNode(output.nodes, keyOf(field.name))),
    },
    heldReached: {
      description: 'Every field that holds something is reached from the root of the filled view, so no author can hide it',
      condition: ({ input: [, fields], output }) => {
        const reached = reachedFrom(output.nodes, [output.root]);
        return fields.every((field) => field.node === null || reached.includes(keyOf(field.name)));
      },
    },
    emptyNowhere: {
      description: 'A field that holds nothing is listed by no node of the filled view, even where the author placed it',
      condition: ({ input: [, fields], output }) =>
        fields.every((field) => field.node !== null || !listed(output.nodes, keyOf(field.name))),
    },
    placedByName: {
      description: 'A field the author placed by name alone is drawn by the node Nemia picks for it',
      condition: ({ input: [view, fields], output }) =>
        fields.every(
          (field) =>
            field.node === null ||
            hasNode(view.nodes, keyOf(field.name)) ||
            output.nodes.some((node) => node.key === keyOf(field.name) && node.element === field.node),
        ),
    },
    writtenOutWins: {
      description: "A field's node the author wrote out is kept as written, not replaced by Nemia's",
      condition: ({ input: [view, fields], output }) =>
        fields.every(
          (field) =>
            field.node === null ||
            view.nodes.every(
              (written) =>
                written.key !== keyOf(field.name) ||
                output.nodes.some(
                  (node) =>
                    node.key === written.key && node.element.type === written.element.type && node.element.props === written.element.props,
                ),
            ),
        ),
    },
    unplacedLast: {
      description: "The fields that hold something and are not placed close the root's children, in the schema's order",
      condition: ({ input: [view, fields], output }) => {
        const added = unplaced(view, fields);
        const children = childrenAt(output.nodes, output.root);
        const tail = children.slice(children.length - added.length);
        return children.length >= added.length && tail.every((key, i) => key === added[i]);
      },
    },
    authorsOrderKept: {
      description: "The root's children open with those the author wrote, in the author's order, less the fields that hold nothing",
      condition: ({ input: [view, fields], output }) => {
        const kept = childrenAt(view.nodes, view.root).filter(
          (child) => !fields.some((field) => field.node === null && keyOf(field.name) === child),
        );
        const children = childrenAt(output.nodes, output.root);
        return kept.every((key, i) => children[i] === key);
      },
    },
  },
});
