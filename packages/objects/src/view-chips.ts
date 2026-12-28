/**
 * How a served view reads as chips (`viewChipsOf`), for the surfaces that show one part of a closeout at a time: which chip each node
 * directly under the root is on (`chipPlaceOf`, proved by `contracts/view-chips.contract.ts`), and the chips laid out, each named and
 * counted. Judged by the part a node is served as, never by its field's schema, so a field that fell back to its JSON is read as that.
 * Pure.
 */
import type { ChipPlaceOf } from '../contracts/view-chips.contract.ts';
import { boundValuesOf, fieldKey, holdsNothing, partPropsOf } from './view.ts';
import type { ViewPart, ViewSource } from './words-view.ts';

/** Whether a part draws a list of objects, or a field the machinery reads by its shape as a list. */
const listsObjects = (part: ViewPart) =>
  part === 'Items' || part === 'Questions' || part === 'Budgets' || part === 'Changes' || part === 'Asks' || part === 'Parts';

/**
 * Where a node directly under a view's root is read: on a chip of its own, on the first with the others, or on none.
 * @param source Who wrote the view.
 * @param node The node: its part, whether it has a title, and whether all it draws holds nothing.
 * @public tsverify proves it by its name.
 */
export const chipPlaceOf: ChipPlaceOf = (source, node) => {
  if (node.empty) return 'none';
  if (source === 'default') return listsObjects(node.part) ? 'own' : 'first';
  return node.part === 'Group' && node.titled ? 'own' : 'first';
};

/** A node of a served view. */
type Node = { readonly type: ViewPart; readonly props: Readonly<Record<string, unknown>>; readonly children: readonly string[] };

/** A closeout's view as it is served: who wrote it, and its nodes by key under a root. */
type ServedView = { readonly source: ViewSource; readonly root: string; readonly elements: Readonly<Record<string, Node>> };

/** A closeout's output, by field. */
type Output = Readonly<Record<string, unknown>>;

/**
 * One chip of a view: its key, its name, how many items it counts (null for none), and the keys of the nodes directly under the root that
 * it shows, in the view's order.
 */
export type ViewChip = { key: string; name: string; count: number | null; nodes: string[] };

/** The field a node draws by its key; null where it draws none. */
const fieldOf = (key: string) => (key.startsWith(fieldKey('')) ? key.slice(fieldKey('').length) : null);

/** The values a node reads of the output: its key's field, the field its props name, and each prop bound. */
const valuesOf = (key: string, node: Node, output: Output) => {
  const named = [fieldOf(key), node.props.field].filter((field) => typeof field === 'string');
  return [...named.map((field) => output[field]), ...boundValuesOf(node.props, output)];
};

/** Whether all the node at `key` draws holds nothing: of a node that holds others, all they draw; of one that reads no field, no. */
// oxlint-disable-next-line landmines-types/no-explicit-return-types -- a recursive function's type cannot be inferred
const emptyAt = (view: ServedView, output: Output, key: string): boolean => {
  const node = view.elements[key];
  if (node === undefined) return true;
  if (node.type === 'Stack' || node.type === 'Group') return node.children.every((child) => emptyAt(view, output, child));
  const read = valuesOf(key, node, output);
  return read.length > 0 && read.every(holdsNothing);
};

/** The title of a group once its props are read; null for any other node, and for a title that says nothing. */
const titleOf = (node: Node, output: Output) => {
  const props = node.type === 'Group' ? partPropsOf(node, output) : null;
  return props !== null && 'title' in props && props.title.trim() !== '' ? props.title : null;
};

/**
 * A served view read as chips: the first one, where a node is on it, then each node with a chip of its own, in the view's order. Nothing
 * that holds something is without a chip, and what holds nothing has none.
 * @param view The view, as the closeout serves it.
 * @param output The closeout's output, by field.
 * @param thing What the step produces, which names the first chip; null where it declares nothing. The first chip is `report` then, and
 *   where another chip has the thing's name already; `report 2`, or the next free number, where another is called `report` too.
 */
export function viewChipsOf(view: ServedView, output: Output, thing: string | null) {
  const held = view.elements[view.root]?.children ?? [];
  const tops = (held.length > 0 ? held : [view.root]).flatMap((key) => {
    const node = view.elements[key];
    if (node === undefined) return [];
    const title = titleOf(node, output);
    const place = chipPlaceOf(view.source, { part: node.type, titled: title !== null, empty: emptyAt(view, output, key) });
    return [{ key, title, place }];
  });
  const first = tops.filter((top) => top.place === 'first').map((top) => top.key);
  const own = tops
    .filter((top) => top.place === 'own')
    .map(({ key, title }) => {
      const field = fieldOf(key);
      const value = field === null ? undefined : output[field];
      return {
        key,
        name: title ?? field ?? key,
        count: title === null && Array.isArray(value) ? value.length : null,
        nodes: [key],
      } satisfies ViewChip;
    });
  const names = new Set(own.map((chip) => chip.name));
  let named = thing === null || names.has(thing) ? 'report' : thing;
  for (let next = 2; names.has(named); next += 1) named = `report ${next}`;
  const chips: ViewChip[] = [...(first.length === 0 ? [] : [{ key: view.root, name: named, count: null, nodes: first }]), ...own];
  return chips;
}
