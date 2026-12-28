/**
 * What a gate shows of one closeout, by the keys of its nodes (src/gate-view.ts): which nodes of a gate's view are drawn (`gateDrawnOf`),
 * and what is added after them (`gateAddedOf`). An author chooses what is said and in which order, and a field they leave out is not
 * added, unlike in a closeout's view (`authoredViewOf`); but nothing that approving acts on can be hidden: each question, file asked
 * about, budget, change and thing to do that the view does not show is added at its end. A node that reads only what holds nothing is
 * left out, and so is a node that holds others once none of them is left, so a heading never stands over nothing. Where nothing drawn
 * finds anything, nothing of the view is drawn, and the gate shows the view Nemia makes. Pure.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/**
 * What a node reads of the closeout: `none`, a node whose props are all written out; `empty`, one whose every bound prop finds
 * nothing (null, a blank text, an empty list or object); `held`, one that finds something. The parts of files read none of the output:
 * those the step handed on (`Files`) are `held` where it handed one on, and those the gate asks a yes for (`ChangedFiles`) where it asks
 * about one, `empty` else, whatever the title.
 */
export type GateReads = 'none' | 'empty' | 'held';

/**
 * A node of a gate's view as its drawing is decided: its key, the keys of the nodes it holds, what it reads, and the thing approving acts
 * on that it shows, null for none. Two nodes that show the same thing, as two fields of changes do where the gate lists its changes
 * once, have the same word there.
 */
export type GateNode = {
  readonly key: string;
  readonly children: readonly string[];
  readonly reads: GateReads;
  readonly shows: string | null;
};

/** One thing approving acts on, with the key of the node Nemia adds for it where the view does not show it. */
export type GateAsked = { readonly key: string; readonly shows: string };

/** The nodes keyed `key`: at most one, since a view's keys are its record's. */
const at = (nodes: readonly GateNode[], key: string) => nodes.filter((node) => node.key === key);

/** Whether a node could be drawn by what it reads alone. */
const readable = (node: GateNode) => node.reads !== 'empty';

/** Whether `key` is a node that holds no other and could be drawn. */
const leaf = (nodes: readonly GateNode[], key: string) => at(nodes, key).some((node) => readable(node) && node.children.length === 0);

/** Every node has a key of its own, as a record's have; that no node holds itself is refused before (`viewChecked`). */
const keyed = (nodes: readonly GateNode[]) => new Set(nodes.map((node) => node.key)).size === nodes.length;

/** Whether what a node shows is on it alone: it holds no other node, and finds something. */
const showsAlone = (nodes: readonly GateNode[]) =>
  nodes.every((node) => node.shows === null || (node.children.length === 0 && node.reads === 'held'));

/** Whether another node drawn shows what the nodes keyed `key` show. */
const shownElsewhere = (nodes: readonly GateNode[], drawn: readonly string[], key: string) =>
  at(nodes, key).some(
    (node) => node.shows !== null && nodes.some((other) => other.key !== key && other.shows === node.shows && drawn.includes(other.key)),
  );

/**
 * The keys of the nodes of a gate's view that are drawn for one closeout, in the view's order; none where the gate shows Nemia's view.
 * `root` is the view's root, `nodes` its nodes: those its author wrote and, for each field placed by name alone, the one Nemia picks.
 */
export type GateDrawnOf = (root: string, nodes: readonly GateNode[]) => readonly string[];

/**
 * The laws of `gateDrawnOf`, held by `test/gate-view.test.ts` on every small view. The verifier reads no `reduce` and no loop over the
 * list it reads, and what is drawn is found in rounds, a node at a time up from the leaves, so no function takes an `Implementation` of
 * it, as with `authoredNodesTestedSpec`.
 */
export const gateDrawnTestedSpec = spec<GateDrawnOf>({
  requires: ({ input: [, nodes] }) => keyed(nodes) && showsAlone(nodes),
  ensures: {
    nothingAdded: {
      description: "Only the view's own nodes are drawn: a field its author left out, and approving does not act on, is not added",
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
      description:
        'What a drawn node holds and that could be drawn is drawn, and so is a node over it, unless a node drawn shows the same thing',
      condition: ({ input: [, nodes], output }) =>
        output.every((key) =>
          at(nodes, key).every((node) =>
            node.children.every(
              (child) =>
                output.includes(child) ||
                shownElsewhere(nodes, output, child) ||
                !(
                  leaf(nodes, child) ||
                  at(nodes, child).some(
                    (held) => readable(held) && held.children.some((c) => leaf(nodes, c) && !shownElsewhere(nodes, output, c)),
                  )
                ),
            ),
          ),
        ),
    },
    drawnOnce: {
      description: 'No two nodes drawn show the same thing approving acts on, so a person answers it in one place',
      condition: ({ input: [, nodes], output }) => output.every((key) => !shownElsewhere(nodes, output, key)),
    },
    nemiasInstead: {
      description: "Where anything is drawn, something the closeout holds is: else nothing is drawn, and the gate shows Nemia's view",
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

/**
 * The keys of what is added after a gate's view, over what is served of it: a node for each thing approving acts on that no node served
 * shows. That they stand in the order they are handed in is held by `test/gate-view.test.ts`: the verifier leaves it `bounded`.
 */
const gateAddedSpec = spec<(shown: readonly string[], asked: readonly GateAsked[]) => readonly string[]>({
  requires: ({ input: [, asked] }) =>
    asked.every((one, i) => asked.every((other, j) => i === j || (one.key !== other.key && one.shows !== other.shows))),
  ensures: {
    askedNeverHidden: {
      description: 'Each thing approving acts on is shown by the view or added after it: no author can hide one',
      condition: ({ input: [shown, asked], output }) => asked.every((one) => shown.includes(one.shows) || output.includes(one.key)),
    },
    shownNotAgain: {
      description: 'A thing the view shows is not added, so its author chooses where it stands',
      condition: ({ input: [shown, asked], output }) => asked.every((one) => !shown.includes(one.shows) || !output.includes(one.key)),
    },
    nothingElse: {
      description: 'Nothing is added that approving does not act on',
      condition: ({ input: [, asked], output }) => output.every((key) => asked.some((one) => one.key === key)),
    },
    onceAtMost: {
      description: 'No more is added than approving acts on',
      condition: ({ input: [, asked], output }) => output.length <= asked.length,
    },
  },
});

/** `gateAddedOf`'s type, which src/gate-view.ts takes. */
export type GateAddedOf = Implementation<typeof gateAddedSpec>;
