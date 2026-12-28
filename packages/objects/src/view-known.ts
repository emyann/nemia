/**
 * A written view with what this Nemia's catalog can draw alone (`knownViewOf`): each node of a part the catalog lacks, as a view frozen by
 * another version may hold, gives its place to what stands in for it (`standInOf`, proved by `contracts/view-stand-in.contract.ts`). It
 * is read before the view is filled (`authoredViewOf`, `gateViewOf`), which draw a field placed by name as the default view does; an
 * author who writes such a part is refused where the view is written (`viewChecked`, the orchestrator's). Pure.
 */
import { unescapeToken } from 'effect/JsonPointer';
import type { AuthoredElement } from '../contracts/authored-view.contract.ts';
import type { StandInOf } from '../contracts/view-stand-in.contract.ts';
import { fieldKey, pathOf } from './view.ts';
import { VIEW_PARTS } from './words-view.ts';

/**
 * What is drawn in a node's place.
 * @param node What the node is: whether its part is known, and what it draws, holds and reads.
 * @public tsverify proves it by its name.
 */
export const standInOf: StandInOf = (node) => {
  if (node.known) return 'itself';
  if (node.drawsField) return 'field';
  if (node.holds) return 'column';
  return node.bindsUndrawn ? 'bound' : 'nothing';
};

/** A view as its step froze it: its nodes by key, under a root. */
type Written = { root: string; elements: Record<string, unknown> };

/** The fields the props of a node are bound to, each once. */
const fieldsBound = (props: AuthoredElement['props']) => [
  ...new Set(
    Object.values(props).flatMap((prop) => {
      const token = pathOf(prop)?.split('/')[2];
      return token === undefined ? [] : [unescapeToken(token)];
    }),
  ),
];

/** The key of the root that takes the place of one the catalog cannot draw. */
const ROOT_KEY = 'known-root';

/**
 * What the node at `key` gives its place to: itself as it is drawn (`kept`), or the keys listed where it was (`instead`), with the
 * fields it now places (`reads`), given the keys the view places (`placed`).
 */
const placeOf = (key: string, element: AuthoredElement, placed: ReadonlySet<string>) => {
  const undrawn = fieldsBound(element.props)
    .map(fieldKey)
    .filter((field) => !placed.has(field));
  const standIn = standInOf({
    known: VIEW_PARTS.some((part) => part === element.type),
    drawsField: key.startsWith(fieldKey('')),
    holds: element.children.length > 0,
    bindsUndrawn: undrawn.length > 0,
  });
  if (standIn === 'itself') return { kept: element, instead: null, reads: [] };
  if (standIn === 'column')
    return { kept: { type: 'Stack', props: {}, children: [...undrawn, ...element.children] }, instead: null, reads: undrawn };
  const instead = standIn === 'field' ? [key] : standIn === 'bound' ? undrawn : [];
  return { kept: null, instead, reads: instead };
};

/**
 * `view` with each node of an unknown part replaced: a field's own node, by the field placed by name; one that holds others, by a column
 * of the fields it binds that the view places nowhere, then of them; one bound to a field the view places nowhere, by that field in the
 * same spot; and any other by nothing. A view whose parts are all known is answered as it is.
 * @param view The view, as its step froze it.
 */
export function knownViewOf(view: Written) {
  const elements = Object.entries(view.elements) as [string, AuthoredElement][];
  const placed = new Set([...elements.map(([key]) => key), ...elements.flatMap(([, element]) => element.children)]);
  const instead = new Map<string, readonly string[]>();
  const kept: [string, AuthoredElement][] = [];
  for (const [key, element] of elements) {
    const place = placeOf(key, element, placed);
    if (place.kept !== null) kept.push([key, place.kept]);
    else instead.set(key, place.instead);
    for (const field of place.reads) placed.add(field);
  }
  if (instead.size === 0 && kept.every(([key, element]) => view.elements[key] === element)) return view;
  const known = Object.fromEntries(
    kept.map(([key, element]) => [key, { ...element, children: element.children.flatMap((child) => instead.get(child) ?? [child]) }]),
  );
  const root = instead.get(view.root);
  if (root === undefined) return { root: view.root, elements: known };
  return { root: ROOT_KEY, elements: { ...known, [ROOT_KEY]: { type: 'Stack', props: {}, children: [...root] } } };
}
