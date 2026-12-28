/**
 * Which handoffs a run's graph draws for the node a person picked (`handoffsOf`, apps/web, src/lib/handoffs.ts), and how each is
 * drawn: solid where a thing the workflow declares (`consumes`) was handed on, dashed where the loop handed it, dotted where it is
 * not handed on yet. A handoff into or out of a node the run skipped is not drawn: nothing passed along it, and nothing will.
 *
 * It reads the graph's edges and each node's mark alone, never a workflow's or a step's name: the picked node is the one the person
 * pressed, and every other name is only matched against the edges.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import type { StepMark } from './step-mark.contract.ts';

/**
 * An edge that carries a thing, as the run's graph serves it: a `consumes` edge (`to` is handed `thing`, which `from` produces), or a
 * `loop` edge with its `thing` (a round hands `to` what the looping node `from` made), and whether the loop has gone round.
 */
export type HandoffEdge = { from: string; to: string; thing: string; kind: 'consumes' | 'loop'; goneRound: boolean };

/** A node of the run by its name, and its mark (`stepMark`). */
export type NodeMark = { name: string; mark: StepMark };

/** How a handoff is drawn: solid for a declared one handed on, dashed for one the loop handed, dotted for one not handed on yet. */
export type HandoffLine = 'declared' | 'loop' | 'ahead';

/** A handoff the graph draws: the node that made the thing, the node handed it, the thing's name, and its line. */
export type HandoffArc = { from: string; to: string; thing: string; line: HandoffLine };

/** A node's mark, hollow and not started for a node the run lists no mark of, as the graph paints it. */
const markOf = (marks: readonly NodeMark[], name: string) => {
  const mark: StepMark = marks.find((one) => one.name === name)?.mark ?? 'todo';
  return mark;
};

/** The run has reached the node: it is done, at work, its check waiting on a condition, waiting on a person, failed or stopped. */
const started = (mark: StepMark) =>
  mark === 'done' || mark === 'alive' || mark === 'half' || mark === 'yours' || mark === 'failure' || mark === 'rest';

/** A node the run skipped: nothing passes into or out of it. */
const skipped = (marks: readonly NodeMark[], name: string) => markOf(marks, name) === 'off';

/** The edge touches the picked node and neither of its ends was skipped: the graph draws it. */
const drawn = (picked: string, marks: readonly NodeMark[], edge: HandoffEdge) =>
  (edge.from === picked || edge.to === picked) && !skipped(marks, edge.from) && !skipped(marks, edge.to);

/** The thing was handed on along the edge: declared, its maker done and its taker reached; by the loop, the loop gone round. */
const handed = (marks: readonly NodeMark[], edge: HandoffEdge) =>
  edge.kind === 'loop' ? edge.goneRound : markOf(marks, edge.from) === 'done' && started(markOf(marks, edge.to));

/** Two handoffs of one thing from one node to the same other. */
const same = (arc: { from: string; to: string; thing: string }, edge: { from: string; to: string; thing: string }) =>
  arc.from === edge.from && arc.to === edge.to && arc.thing === edge.thing;

/** Of the edges between one maker and one taker for one thing, the one an arc is drawn by: the declared one where there is one. */
const governs = (edges: readonly HandoffEdge[], arc: HandoffArc, edge: HandoffEdge) =>
  same(arc, edge) && (edge.kind === 'consumes' || !edges.some((other) => same(arc, other) && other.kind === 'consumes'));

const handoffsRequires = ({ input: [, edges] }: { input: [string, readonly HandoffEdge[], readonly NodeMark[]] }) =>
  edges.every(
    (edge) =>
      edge.from !== edge.to &&
      (edge.kind === 'loop' || !edge.goneRound) &&
      edges.every((other) => !(same(other, edge) && other.kind === edge.kind) || other.goneRound === edge.goneRound),
  );

const handoffsSpec = spec<(picked: string, edges: readonly HandoffEdge[], marks: readonly NodeMark[]) => HandoffArc[]>({
  requires: handoffsRequires,
  ensures: {
    onlyThePickedNode: {
      description: 'Every handoff drawn goes into or out of the picked node',
      condition: ({ input: [picked], output }) => output.every((arc) => arc.from === picked || arc.to === picked),
    },
    onlyWhatTheGraphCarries: {
      description: 'Every handoff drawn is an edge of the graph that carries its thing, between the same two nodes',
      condition: ({ input: [, edges], output }) => output.every((arc) => edges.some((edge) => same(arc, edge))),
    },
    nothingThroughASkippedNode: {
      description: 'Nothing is drawn into or out of a node the run skipped',
      condition: ({ input: [, , marks], output }) => output.every((arc) => !skipped(marks, arc.from) && !skipped(marks, arc.to)),
    },
  },
});

/**
 * The laws of `handoffsOf` that the verifier leaves bounded (it runs out of work past arrays of four edges): no counterexample was found,
 * and no function takes an `Implementation` of them. `test/handoffs.test.ts` runs each on the real function over the graphs the board
 * draws and sees each refuse the break it names.
 */
export const handoffsTestedSpec = spec<(picked: string, edges: readonly HandoffEdge[], marks: readonly NodeMark[]) => HandoffArc[]>({
  requires: handoffsRequires,
  ensures: {
    everyHandoffOfThePicked: {
      description: 'Every edge that carries a thing into or out of the picked node is drawn, where neither end was skipped',
      condition: ({ input: [picked, edges, marks], output }) =>
        edges.every((edge) => !drawn(picked, marks, edge) || output.some((arc) => same(arc, edge))),
    },
    eachOnce: {
      description: 'A thing handed from one node to another is drawn once, however many edges carry it',
      condition: ({ output }) => output.every((arc, i) => output.every((other, j) => i === j || !same(other, arc))),
    },
    solidWhereDeclaredAndHanded: {
      description: 'A thing the workflow declares is drawn solid once its maker is done and its taker reached, and dotted until then',
      condition: ({ input: [, edges, marks], output }) =>
        output.every((arc) =>
          edges.every(
            (edge) => !governs(edges, arc, edge) || edge.kind !== 'consumes' || arc.line === (handed(marks, edge) ? 'declared' : 'ahead'),
          ),
        ),
    },
    dashedWhereTheLoopHanded: {
      description: 'A thing only the loop hands is drawn dashed once the loop has gone round, and dotted until then',
      condition: ({ input: [, edges, marks], output }) =>
        output.every((arc) =>
          edges.every(
            (edge) => !governs(edges, arc, edge) || edge.kind !== 'loop' || arc.line === (handed(marks, edge) ? 'loop' : 'ahead'),
          ),
        ),
    },
  },
});

/** `handoffsOf`'s type, which src/lib/handoffs.ts takes: its proved laws are `handoffsSpec`'s, the rest `handoffsTestedSpec`'s. */
export type HandoffsOf = Implementation<typeof handoffsSpec>;
