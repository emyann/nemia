/**
 * What a small graph (`GraphMark`) says of what goes along it: the word and the count on a lane at the largest size (`laneSays`), the
 * figure beside a node at the smaller ones (`nodeFigure`), both proved by `contracts/lane-says.contract.ts`, and the same in words, on a
 * lane's title (`laneTitle`) and in the sentence a graph is read by (`lanesSaid`). Pure.
 */
import type { LaneFacts, LaneSays, NodeFigure } from '../../contracts/lane-says.contract.ts';
import type { GraphEdge } from './api/graph.ts';
import type { Frozen } from 'ui/facts/frozen';

/** A lane between two nodes of a graph: its ends and what it is read by (`LaneFacts`). */
type Lane = { from: string; to: string } & LaneFacts;

/**
 * The lanes of a graph, one for each two nodes an `after` or a `route` edge joins, two routes between the same two joined in one word.
 * @param edges The graph's edges, or null for a graph listed without them.
 * @param untaken Whether the condition a lane leaves turned it down, by the lane's ends.
 */
export const graphLanes = (edges: readonly Frozen<GraphEdge>[] | null, untaken: (from: string, to: string) => boolean) => {
  const lanes: Lane[] = [];
  for (const edge of edges ?? []) {
    if (edge.kind === 'loop') continue;
    const { from, to, field = null, count = null } = edge;
    const route = edge.kind === 'route' ? edge.route : null;
    const drawn = lanes.find((lane) => lane.from === from && lane.to === to);
    if (!drawn) lanes.push({ from, to, route, field, count, untaken: untaken(from, to) });
    else if (route !== null) drawn.route = drawn.route === null ? route : `${drawn.route} · ${route}`;
  }
  return lanes;
};

/**
 * What is written on a lane: at the largest size its route's word, else the field it hands on, and the count of a list of one or more,
 * unless its condition turned the lane down; below it nothing.
 * @public tsverify proves an exported function alone.
 * @param lane The lane: its route's word, the field it hands on, how many items that holds, and whether its condition turned it down.
 * @param size How large the graph is drawn.
 */
export const laneSays: LaneSays = (lane, size) => {
  if (size !== 'm') return { word: null, count: null };
  return { word: lane.route ?? lane.field, count: lane.untaken || lane.count === 0 ? null : lane.count };
};

/**
 * The figure beside a node below the largest size: how many it made once it has acted, how many it is handed before, and none for 0 or
 * for a node its route passed by.
 * @param node What the node made, what it is handed, and whether its route passed it by.
 * @param size How large the graph is drawn.
 */
export const nodeFigure: NodeFigure = (node, size) => {
  if (size === 'm' || node.passedBy) return null;
  const count = node.made ?? node.handed;
  return count === 0 ? null : count;
};

/** What a count adds to a sentence: ", 5", ", none" for an empty list, and nothing where none is known or the lane was turned down. */
const counted = ({ count, untaken }: LaneFacts) => (count === null || untaken ? '' : `, ${count === 0 ? 'none' : count}`);

/**
 * A lane in words, for its title: "cut: hands on parts, 5", "hands on cards, none", its route's word alone where it hands no field on,
 * and nothing where it has neither.
 * @param lane The lane: its route's word, the field it hands on, how many items that holds, and whether its condition turned it down.
 */
const laneTitle = (lane: LaneFacts) => {
  if (lane.field === null) return lane.route ?? '';
  return `${lane.route === null ? '' : `${lane.route}: `}hands on ${lane.field}${counted(lane)}`;
};

/**
 * Each lane that hands a field on and was not turned down, as a graph is read aloud: "outline hands cards on to shelve, 5".
 * @param lanes The graph's lanes (`graphLanes`).
 */
export const lanesSaid = (lanes: readonly Lane[]) =>
  lanes.flatMap((lane) =>
    lane.field === null || lane.untaken ? [] : [`${lane.from} hands ${lane.field} on to ${lane.to}${counted(lane)}`],
  );

/**
 * What is written at the foot of the lanes into the node `to`: their words, the count of the list handed on, their titles, and whether
 * every lane that says a word was turned down; null where none says one.
 * @param lanes The graph's lanes (`graphLanes`).
 * @param to The node the lanes enter.
 * @param size How large the graph is drawn.
 */
export const laneLabel = (lanes: readonly Lane[], to: string, size: Parameters<LaneSays>[1]) => {
  const saying = lanes.flatMap((lane) => {
    const { word, count } = laneSays(lane, size);
    return lane.to !== to || word === null ? [] : [{ word, count, lane }];
  });
  if (saying.length === 0) return null;
  const joined = (words: readonly string[]) => [...new Set(words)].join(' · ');
  return {
    word: joined(saying.map((one) => one.word)),
    count: saying.find((one) => one.count !== null)?.count ?? null,
    title: joined(saying.map((one) => laneTitle(one.lane))),
    untaken: saying.every((one) => one.lane.untaken),
  };
};
