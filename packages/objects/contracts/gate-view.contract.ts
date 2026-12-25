/**
 * Which nodes of a gate's view are drawn for one closeout (`gateDrawnOf`, src/gate-view.ts), by their keys. A gate's view is short on
 * purpose: no field is added to it, as `authoredViewOf` adds one to a closeout's view. A node that reads only fields which hold nothing
 * is left out, and so is a node that holds others once none of them is left, so a heading never stands over nothing. A view that then
 * shows nothing of the closeout draws nothing at all, and the gate keeps its plain form: a step that hands on one of two things, each in
 * fields of its own, has one view for both, and no gate is blank. Pure.
 */
import { spec } from '@emyann/tsverify';

/**
 * What a node reads of the closeout: `none`, a node whose props are all written out; `empty`, one whose every bound prop finds
 * nothing (null, a blank text, an empty list or object); `held`, one that finds something. The part of the step's files (`Files`) reads
 * them from the closeout beside its output: `held` where the step handed on a file, `empty` where it handed on none, whatever its title.
 */
export type GateReads = 'none' | 'empty' | 'held';

/** A node of a gate's view as its drawing is decided: its key, the keys of the nodes it holds, and what it reads. */
export type GateNode = { readonly key: string; readonly children: readonly string[]; readonly reads: GateReads };

/** The nodes keyed `key`: at most one, since a view's keys are its record's. */
const at = (nodes: readonly GateNode[], key: string) => nodes.filter((node) => node.key === key);

/** Whether a node could be drawn by what it reads alone. */
const readable = (node: GateNode) => node.reads !== 'empty';

/** Whether `key` is a node that holds no other and could be drawn. */
const leaf = (nodes: readonly GateNode[], key: string) => at(nodes, key).some((node) => readable(node) && node.children.length === 0);

/** Every node has a key of its own, as a record's have; that no node holds itself is refused before (`viewChecked`). */
const keyed = (nodes: readonly GateNode[]) => new Set(nodes.map((node) => node.key)).size === nodes.length;

/**
 * The keys of the nodes of a gate's view that are drawn for one closeout, in the view's order; none where the gate keeps its plain form.
 * `root` is the view's root, `nodes` its nodes: those its author wrote and, for each field placed by name alone, the one Nemia picks.
 */
export type GateDrawnOf = (root: string, nodes: readonly GateNode[]) => readonly string[];

/**
 * The laws of `gateDrawnOf`, held by `test/gate-view.test.ts` on every small view. The verifier reads no `reduce` and no loop over the
 * list it reads, and what is drawn is found in rounds, a node at a time up from the leaves, so no function takes an `Implementation` of
 * it, as with `authoredNodesTestedSpec`.
 */
export const gateDrawnTestedSpec = spec<GateDrawnOf>({
  requires: ({ input: [, nodes] }) => keyed(nodes),
  ensures: {
    nothingAdded: {
      description: "Only the view's own nodes are drawn: a field its author left out is not added",
      condition: ({ input: [, nodes], output }) => output.every((key) => at(nodes, key).length > 0),
    },
    emptyLeftOut: {
      description: 'A node that reads only fields which hold nothing is not drawn',
      condition: ({ input: [, nodes], output }) => output.every((key) => at(nodes, key).every(readable)),
    },
    holderLeftOut: {
      description: 'A node that holds others is not drawn once none of them is',
      condition: ({ input: [, nodes], output }) =>
        output.every((key) => at(nodes, key).every((node) => node.children.length === 0 || node.children.some((c) => output.includes(c)))),
    },
    underRoot: {
      description: 'Each node drawn is the root or is held by a node drawn, so where anything is drawn the root is',
      condition: ({ input: [root, nodes], output }) =>
        output.every((key) => key === root || nodes.some((node) => output.includes(node.key) && node.children.includes(key))),
    },
    leafDrawn: {
      description: 'What a drawn node holds and that could be drawn is drawn, and so is a node over it',
      condition: ({ input: [, nodes], output }) =>
        output.every((key) =>
          at(nodes, key).every((node) =>
            node.children.every(
              (child) =>
                output.includes(child) ||
                !(leaf(nodes, child) || at(nodes, child).some((held) => readable(held) && held.children.some((c) => leaf(nodes, c)))),
            ),
          ),
        ),
    },
    plainFormKept: {
      description: 'Where anything is drawn, something the closeout holds is: else nothing is drawn, and the gate keeps its plain form',
      condition: ({ input: [, nodes], output }) =>
        output.length === 0 || nodes.some((node) => node.reads === 'held' && output.includes(node.key)),
    },
    heldDrawn: {
      description: 'A root that holds a node which finds something is drawn, unless the root itself reads only what holds nothing',
      condition: ({ input: [root, nodes], output }) =>
        !at(nodes, root).some(
          (node) =>
            readable(node) && node.children.some((child) => leaf(nodes, child) && at(nodes, child).some((held) => held.reads === 'held')),
        ) || output.includes(root),
    },
  },
});
