/**
 * A gate's view as its step's author wrote it, filled for one closeout (`gateViewOf`): the author's nodes that read something the closeout
 * holds, the step's files among it, and Nemia's node for each field placed by name alone. Nothing is added to it, unlike a closeout's
 * view (`authoredViewOf`): it is short on purpose. Which nodes are drawn is `gateDrawnOf`, by `contracts/gate-view.contract.ts`.
 */
import type { FieldNode } from '../contracts/authored-view.contract.ts';
import type { GateDrawnOf, GateNode, GateReads } from '../contracts/gate-view.contract.ts';
import { boundValuesOf, holdsNothing } from './view.ts';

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

/** The keys of `nodes` reached from `root` through their children, `root` among them where it is one. */
const reached = (root: string, nodes: readonly GateNode[]) => {
  const children = new Map(nodes.map((node) => [node.key, node.children]));
  const found = new Set<string>();
  const left = [root];
  for (let key = left.pop(); key !== undefined; key = left.pop()) {
    const held = children.get(key);
    if (held === undefined || found.has(key)) continue;
    found.add(key);
    left.push(...held);
  }
  return found;
};

/**
 * The keys of the nodes of a gate's view that are drawn for one closeout, in the view's order; none where the gate keeps its plain form.
 * @param root The key of the view's root.
 * @param nodes The view's nodes, each with what it reads of the closeout's output.
 */
export const gateDrawnOf: GateDrawnOf = (root, nodes) => {
  const can = drawable(nodes);
  const under = reached(root, can);
  const drawn = can.filter((node) => under.has(node.key));
  return drawn.some((node) => node.reads === 'held') ? drawn.map((node) => node.key) : [];
};

/** A node of a gate's view, as its author wrote it or as Nemia picks it. */
type GateElement = { type: string; props: Record<string, unknown>; children: string[] };

/**
 * What a node of the part `type` whose props are `props` reads of a closeout: of its `output`, or, for the part of the step's files, whether
 * the step handed one on (`handed`), whatever its title.
 */
const readsOf = ({ type, props }: Pick<GateElement, 'type' | 'props'>, output: Readonly<Record<string, unknown>>, handed: boolean) => {
  if (type === 'Files') return handed ? 'held' : 'empty';
  const found = boundValuesOf(props, output);
  const reads: GateReads = found.length === 0 ? 'none' : found.every(holdsNothing) ? 'empty' : 'held';
  return reads;
};

/**
 * The view an author wrote for a gate, filled for one closeout: a json-render spec for `viewServed`; null where it finds nothing held, and
 * the gate keeps its plain form.
 * @param view The author's view: its nodes by key, under a root.
 * @param fields The step's declared fields, each with the node Nemia draws it by where it is placed by name, null where it holds nothing.
 * @param output The closeout's output, by field, which the nodes' bound props read.
 * @param handed Whether the step handed on a file, which a node of the part `Files` shows.
 */
export function gateViewOf(
  view: { root: string; elements: Readonly<Record<string, unknown>> },
  fields: readonly FieldNode[],
  output: Readonly<Record<string, unknown>>,
  handed: boolean,
) {
  const picked = fields.flatMap(({ name, node }) => (node === null ? [] : [[`field:${name}`, node] as const]));
  const elements = { ...Object.fromEntries(picked), ...view.elements } as Record<string, GateElement>;
  const nodes = Object.entries(elements).map(([key, element]) => ({
    key,
    children: element.children,
    reads: readsOf(element, output, handed),
  }));
  const drawn = gateDrawnOf(view.root, nodes);
  if (drawn.length === 0) return null;
  const kept = Object.entries(elements).flatMap(([key, element]) =>
    drawn.includes(key) ? [[key, { ...element, children: element.children.filter((child) => drawn.includes(child)) }] as const] : [],
  );
  return { root: view.root, elements: Object.fromEntries(kept) };
}
