/**
 * A closeout's view as its step's author wrote it, filled for one closeout (`authoredViewOf`, src/authored-view.ts): the author's nodes kept as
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

/** A view as an author writes it: its nodes by key, under a root. */
export type AuthoredView = { readonly root: string; readonly elements: Readonly<Record<string, AuthoredElement>> };

/**
 * One declared field of the step's output, in the schema's order: its name, and the node Nemia draws it by for this closeout
 * (`fieldPartOf`), or null where the field holds nothing.
 */
export type FieldNode = { readonly name: string; readonly node: ViewElement | null };

/** A node of the filled view: the author's, or one Nemia picked for a field. */
export type FilledElement = AuthoredElement | ViewElement;

/** The filled view, a json-render spec. */
export type FilledView = { root: string; elements: Record<string, FilledElement> };

/** The key of the node that draws a field, as objects' `fieldKey` writes it. */
const keyOf = (name: string) => `field:${name}`;

/** The children every node the author wrote lists. */
const placed = (view: AuthoredView) => Object.values(view.elements).flatMap((element) => element.children);

/** Whether the view places the field: some node it wrote lists the field's key among its children. */
const isPlaced = (view: AuthoredView, name: string) => placed(view).includes(keyOf(name));

/** The children of a node of the filled view, none where it has no such node. */
const childrenAt = (out: FilledView, key: string) => out.elements[key]?.children ?? [];

/** Whether any node of the filled view lists `key` among its children. */
const listed = (out: FilledView, key: string) => Object.values(out.elements).some((element) => element.children.includes(key));

/** The keys of the fields that hold something and that the view does not place, in the schema's order. */
const unplaced = (view: AuthoredView, fields: readonly FieldNode[]) =>
  fields.filter((field) => field.node !== null && !isPlaced(view, field.name)).map((field) => keyOf(field.name));

const authoredViewSpec = spec<(view: AuthoredView, fields: readonly FieldNode[]) => FilledView>({
  requires: ({ input: [view, fields] }) =>
    view.elements[view.root] !== undefined &&
    !view.root.startsWith('field:') &&
    new Set(fields.map((field) => field.name)).size === fields.length &&
    placed(view).every((child) => view.elements[child] !== undefined || fields.some((field) => keyOf(field.name) === child)),
  ensures: {
    rootKept: {
      description: 'The filled view starts from the root the author wrote',
      condition: ({ input: [view], output }) => output.root === view.root,
    },
    heldDrawn: {
      description: 'Every field that holds something has a node in the filled view',
      condition: ({ input: [, fields], output }) =>
        fields.every((field) => field.node === null || output.elements[keyOf(field.name)] !== undefined),
    },
    heldReached: {
      description: 'Every field that holds something is listed by some node of the filled view, so no author can hide it',
      condition: ({ input: [, fields], output }) =>
        fields.every((field) => field.node === null || listed(output, keyOf(field.name))),
    },
    emptyNowhere: {
      description: 'A field that holds nothing is listed by no node of the filled view, even where the author placed it',
      condition: ({ input: [, fields], output }) =>
        fields.every((field) => field.node !== null || !listed(output, keyOf(field.name))),
    },
    placedByName: {
      description: 'A field the author placed by name alone is drawn by the node Nemia picks for it',
      condition: ({ input: [view, fields], output }) =>
        fields.every(
          (field) => field.node === null || view.elements[keyOf(field.name)] !== undefined || output.elements[keyOf(field.name)] === field.node,
        ),
    },
    writtenOutWins: {
      description: "A field's node the author wrote out is kept as written, not replaced by Nemia's",
      condition: ({ input: [view, fields], output }) =>
        fields.every((field) => {
          const written = view.elements[keyOf(field.name)];
          const drawn = output.elements[keyOf(field.name)];
          return field.node === null || written === undefined || (drawn !== undefined && drawn.type === written.type && drawn.props === written.props);
        }),
    },
    unplacedLast: {
      description: "The fields that hold something and are not placed close the root's children, in the schema's order",
      condition: ({ input: [view, fields], output }) => {
        const added = unplaced(view, fields);
        const children = childrenAt(output, output.root);
        const tail = children.slice(children.length - added.length);
        return children.length >= added.length && tail.every((key, i) => key === added[i]);
      },
    },
    authorsOrderKept: {
      description: "The root's children open with those the author wrote, in the author's order, less the fields that hold nothing",
      condition: ({ input: [view, fields], output }) => {
        const kept = (view.elements[view.root]?.children ?? []).filter(
          (child) => !fields.some((field) => field.node === null && keyOf(field.name) === child),
        );
        return kept.every((key, i) => childrenAt(output, output.root)[i] === key);
      },
    },
  },
});

export type AuthoredViewOf = Implementation<typeof authoredViewSpec>;
