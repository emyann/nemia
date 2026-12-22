/**
 * A closeout's view as its step's author wrote it, filled for one closeout (`authoredViewOf`): the author's nodes kept, the nodes of the
 * fields placed by name drawn by Nemia's picks, the fields that hold something and are not placed added at the end of the root. The
 * filling is `authoredNodesOf`, over lists, proved by `contracts/authored-view.contract.ts`; `authoredViewOf` reads the view's record as
 * that list and writes it back.
 */
import type { AuthoredNodesOf, FieldNode, KeyedElement } from '../contracts/authored-view.contract.ts';

/**
 * The filling of a view's nodes, as a list.
 * @param view The author's nodes, each with its key, under a root.
 * @param fields The step's declared fields in the schema's order, each with the node Nemia draws it by, or null where it holds nothing.
 */
export const authoredNodesOf: AuthoredNodesOf = (view, fields) => {
  const empty = fields.filter((field) => field.node === null).map((field) => `field:${field.name}`);
  const held = fields.filter((field) => field.node !== null);
  const added = held
    .filter((field) => !view.nodes.some((node) => node.element.children.includes(`field:${field.name}`)))
    .map((field) => `field:${field.name}`);
  const kept = view.nodes
    .filter((node) => !empty.includes(node.key))
    .map((node) => ({
      key: node.key,
      element: {
        ...node.element,
        children: [...node.element.children.filter((child) => !empty.includes(child)), ...(node.key === view.root ? added : [])],
      },
    }));
  const drawn = held
    .filter((field) => !kept.some((node) => node.key === `field:${field.name}`))
    .flatMap((field) => (field.node === null ? [] : [{ key: `field:${field.name}`, element: field.node }]));
  return { root: view.root, nodes: [...drawn, ...kept] };
};

/**
 * The view an author wrote, filled for one closeout: a json-render spec for `viewServed`.
 * @param view The author's view: its nodes by key, under a root.
 * @param fields The step's declared fields in the schema's order, each with the node Nemia draws it by, or null where it holds nothing.
 */
export function authoredViewOf(view: { root: string; elements: Readonly<Record<string, unknown>> }, fields: readonly FieldNode[]) {
  const filled = authoredNodesOf(
    {
      root: view.root,
      nodes: Object.entries(view.elements).map(([key, element]) => ({ key, element: element as KeyedElement['element'] })),
    },
    fields,
  );
  return { root: filled.root, elements: Object.fromEntries(filled.nodes.map((node) => [node.key, node.element])) };
}
