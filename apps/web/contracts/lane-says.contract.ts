/**
 * What a small graph (`GraphMark`, apps/web) says of what goes along it (src/lib/laneSays.ts): the word and the count on a lane at the
 * largest size (`laneSays`), and the figure beside a node at the two smaller ones, where a lane has no words (`nodeFigure`). Between them
 * a count shows once at every size. A list of none is quiet: no count is drawn for it.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { MarkSize } from './graph-mark.contract.ts';

/**
 * A lane as its words read it: its route's word (null for a lane no route names), the field it hands on (null for none), how many items
 * that field's list holds (null where it is no list, is not signed off yet, or there is no run), and whether its condition turned it
 * down.
 */
export type LaneFacts = { route: string | null; field: string | null; count: number | null; untaken: boolean };

/** What is written on a lane: a word, a count beside it, each null where there is none. */
export type LaneSaid = { word: string | null; count: number | null };

const counted = (n: number | null) => n === null || (Number.isInteger(n) && n >= 0);

const laneSaysSpec = spec<(lane: LaneFacts, size: MarkSize) => LaneSaid>({
  requires: ({ input: [lane] }) => counted(lane.count) && (lane.count === null || lane.field !== null),
  ensures: {
    onlyAtTheLargest: {
      description: 'Below the largest size a lane has no word and no count: its count is beside the node it leads to',
      condition: ({ input: [, size], output }) => size === 'm' || (output.word === null && output.count === null),
    },
    aRouteKeepsItsWord: {
      description: "A lane a route names says the route's word, whatever it hands on",
      condition: ({ input: [lane, size], output }) => size !== 'm' || lane.route === null || output.word === lane.route,
    },
    elseTheField: {
      description: 'A lane no route names says the field it hands on, and nothing where it hands none on',
      condition: ({ input: [lane, size], output }) => size !== 'm' || lane.route !== null || output.word === lane.field,
    },
    theListsCount: {
      description: 'A lane that hands on a list of one or more says how many, unless its condition turned it down',
      condition: ({ input: [lane, size], output }) =>
        size !== 'm' || lane.untaken || lane.count === null || lane.count === 0 || output.count === lane.count,
    },
    quietOtherwise: {
      description: 'A lane turned down, one that hands on no list, and one whose list is empty say no count',
      condition: ({ input: [lane], output }) => !(lane.untaken || lane.count === null || lane.count === 0) || output.count === null,
    },
  },
});

/** `laneSays`'s type, which src/lib/laneSays.ts takes. */
export type LaneSays = Implementation<typeof laneSaysSpec>;

/**
 * A node as its figure reads it: how many runs it started or cards it filed (null while it has not acted), how many items the list it is
 * handed holds (null where none is known), and whether its route passed it by.
 */
export type NodeCounts = { made: number | null; handed: number | null; passedBy: boolean };

const nodeFigureSpec = spec<(node: NodeCounts, size: MarkSize) => number | null>({
  requires: ({ input: [node] }) => counted(node.made) && counted(node.handed) && (!node.passedBy || node.made === null),
  ensures: {
    noneAtTheLargest: {
      description: 'At the largest size a node has no figure: its lane and the words under it say the count',
      condition: ({ input: [, size], output }) => size !== 'm' || output === null,
    },
    whatItMade: {
      description: 'Once it has acted, a node says how many it made, whatever the list it was handed held',
      condition: ({ input: [node, size], output }) => size === 'm' || node.made === null || node.made === 0 || output === node.made,
    },
    whatItIsHandedBefore: {
      description: 'Before it has acted, a node says how many it is handed, unless its route passed it by',
      condition: ({ input: [node, size], output }) =>
        size === 'm' || node.made !== null || node.passedBy || node.handed === null || node.handed === 0 || output === node.handed,
    },
    noneIsQuiet: {
      description: 'A node that made none, is handed none, or was passed by has no figure',
      condition: ({ input: [node], output }) =>
        !(node.made === 0 || (node.made === null && (node.passedBy || node.handed === null || node.handed === 0))) || output === null,
    },
  },
});

/** `nodeFigure`'s type, which src/lib/laneSays.ts takes. */
export type NodeFigure = Implementation<typeof nodeFigureSpec>;
