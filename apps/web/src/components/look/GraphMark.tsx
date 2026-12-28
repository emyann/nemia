import type { RunView } from '@/lib/api/judged';
import type { RunGraph } from '@/lib/api/graph';
import type { NodeKind, ObjectGraph, WaitOn } from 'objects';
import { Fragment, useRef, type CSSProperties, type ReactNode } from 'react';
import { Button as AriaButton } from 'react-aria-components';
import { edgesOf } from '@/lib/canvas';
import {
  drawnEdges,
  flowSteps,
  GEOMETRY,
  markLayout,
  markLine,
  markNodesOf,
  markWidthOf as runWidthOf,
  UNGRAPHED,
  type GraphGate,
} from '@/lib/graphMark';
import { handoffsOf, lanesOf } from '@/lib/handoffs';
import { graphLanes, laneLabel, lanesSaid, nodeFigure } from '@/lib/laneSays';
import { sentCount, sentMade, sentNothing } from '@/lib/sentWords';
import { runHandoffsOf } from '@/lib/runHandoffs';
import { useFrameSize } from '@/lib/useFrameSize';
import type { HandoffLine } from '../../../contracts/hand-offs.contract';
import type { MarkSize } from '../../../contracts/graph-mark.contract';
import type { Frozen } from '@/lib/frozen';
import { paint } from '@/lib/meaning';
import { joinFigure, partsNeeding, type JoinRead } from '@/lib/joinSays';
import { railSaid, railStates, railWord, stepSaid } from '@/lib/runWords';
import type { StepState } from '@/lib/status';
import { markInHand, stepMark, waitsNow, type StepMark } from '@/lib/stepMark';
import { EACH_WORD, NODE_WORDS } from '@/lib/words';
import { Body, Label } from 'ui/ds';
import { CutTag } from './CutTag';
import { Glyph } from './Glyph';
import { Told } from './HeldTooltip';
import { JoinBars, JoinLines } from './JoinMark';
import { fadeOf, useScrolls, type Beyond, type Stretch } from './markScroll';
import { cn, focusRing } from 'ui/ds/utils';

/** What a run's graph says under a step's node at M: its agent, and a line of its own, its time and cost. */
type StepNamed = { agent: string | null; said: string };

/** The ink of a step's name under its node: the step's own hue where it is at work, waits on you or failed, else quiet. */
const NAME_INK: Partial<Record<StepMark, string>> = {
  alive: 'text-alive',
  yours: 'text-yours',
  failure: 'text-failure',
  off: 'text-on-surface-variant',
  rest: 'text-on-surface-variant',
};

/** A step of the run as the graph reads it: its name, its codes, its note, whether its next round is due, what it sent, and its join. */
type GraphStep = Pick<RunView['steps'][number], 'name' | 'phase' | 'reason' | 'on' | 'via' | 'note' | 'roundDue' | 'sent' | 'join'> &
  Partial<Frozen<Pick<RunView['steps'][number], 'queuedFor' | 'checking' | 'check' | 'checks'>>>;

/** The run the graph draws: its steps, its graph, its gates, when it was called off, its hold and who has it in hand. */
export type GraphRun = {
  steps: readonly GraphStep[];
  graph: Frozen<RunGraph>;
  gates: readonly GraphGate[];
  cancelledAt: string | null;
} & {
  holding?: RunView['holding'];
  assignee?: RunView['assignee'];
  /** The route each condition took, by its name (`takenRoutes`), where the run's steps are read whole; a route not taken is drawn faint. */
  taken?: ReadonlyMap<string, string>;
};

/** A workflow drawn alone: its graph, every node with its kind, and its gates. */
type GraphWorkflow = { graph: Frozen<ObjectGraph>; gates: readonly GraphGate[] };

/** A step as a wrap is handed it: its name, its state, what it waits on, and the condition its check waits on. */
type WrappedStep = { name: string; state: StepState; on: WaitOn | null; awaits: string | null };

/** What wraps a run's node. */
export type GraphWrap = (node: ReactNode, step: WrappedStep) => ReactNode;

/** What wraps a workflow's node: given the node and the step's name, as a press that opens the step. */
type WorkflowWrap = (node: ReactNode, step: { name: string }) => ReactNode;

/**
 * What wraps each node of a workflow's mark where a press opens its step: a button, `data-tile` its step, pressed while it is the step
 * `selected`, that hands its step to `onStep`.
 * @param onStep What a press does with the step's name.
 * @param selected The step the side sheet shows, or none.
 */
export const pressStep =
  (onStep: (step: string) => void, selected: string | null = null) =>
  (node: ReactNode, step: { name: string }) => (
    <AriaButton
      data-tile={step.name}
      aria-label={`Inspect step ${step.name}`}
      aria-pressed={selected === step.name}
      onPress={() => onStep(step.name)}
      className={cn('grid size-full cursor-pointer place-items-center aria-pressed:bg-surface-container-highest', focusRing())}
    >
      {node}
    </AriaButton>
  );

/** What starts a workflow by itself, drawn at the mark's left: a bolt for cards a trigger selects, a clock for a schedule. */
type MarkStart = 'cards' | 'time';

/** The line that has been walked: solid. */
const GONE = 'var(--md-sys-color-outline)';
/** The line still ahead, a loop not gone round, a route not taken: dashed, quieter. */
const AHEAD = 'var(--md-sys-color-outline-variant)';
/** A line the run has gone round: the hue of work, a little quieter. */
const ROUND = `color-mix(in srgb, ${paint.alive} 70%, transparent)`;
/** The ink of a graph with no run: the page's own. */
const INK = 'var(--md-sys-color-on-surface-variant)';

/** A diamond of half-width `s` about the origin, its path starting at its top corner. */
const diamond = (s: number) => `M0,${-s} L${s},0 L0,${s} L${-s},0 Z`;

/**
 * How a node's mark is painted: done filled sage, alive and yours filled in their hue with a still glow, failure filled red; a
 * step whose check waits on a condition outlined in sage, its left half filled apart (`LEFT_HALF`); a step
 * not started hollow, by its corners alone where it waits on something now; a route passed by dotted and small; the rest a quiet fill.
 * A filled mark is edged in its own hue.
 * @param mark The node's mark.
 */
function markPaint(mark: StepMark) {
  if (mark === 'done') return { fill: paint.sage, stroke: paint.sage };
  if (mark === 'half') return { fill: 'none', stroke: paint.sage, strokeWidth: 1.6 };
  if (mark === 'alive') return { fill: paint.alive, stroke: paint.alive, filter: `drop-shadow(0 0 4px ${paint.alive})` };
  if (mark === 'yours') return { fill: paint.yours, stroke: paint.yours, filter: `drop-shadow(0 0 3px ${paint.yours})` };
  if (mark === 'failure') return { fill: paint.failure, stroke: paint.failure };
  if (mark === 'waits') return { fill: 'none', stroke: GONE, strokeDasharray: '3.2 3.871', strokeDashoffset: 1.6 };
  if (mark === 'todo') return { fill: 'none', stroke: GONE };
  if (mark === 'off') return { fill: 'none', stroke: AHEAD, strokeDasharray: '1.6 1.6' };
  const grey = `color-mix(in srgb, ${paint.grey} 45%, transparent)`;
  return { fill: grey, stroke: grey };
}

/**
 * An outline with no inside (two chevrons) takes its mark's hue as a stroke of two pixels, and a hollow mark's line as it is.
 * A join that waits is drawn whole, in the page's ink: by its corners alone two small chevrons are no shape at all.
 */
const openPaint = (mark: StepMark, kind: NodeKind) => {
  if (kind === 'join' && mark === 'waits') return { fill: 'none', stroke: INK, strokeWidth: 1.6 };
  const filled: CSSProperties = markPaint(mark);
  return { ...filled, fill: 'none', strokeWidth: filled.fill === 'none' ? 1.6 : 2 };
};

/** A mark that is filled: its tray's inner line is drawn dark on it. */
const isFilled = (mark: StepMark) => markPaint(mark).fill !== 'none';

/** How far each kind's outline reaches left of its centre at scale 1 (`Outline`): where a line that leads to it meets it. */
const HALF_WIDTH: Record<NodeKind, number> = { step: 8, condition: 6.6, workflow: 7, card: 7, command: 6.2, wait: 6.8, join: 6 };

/** The kinds drawn by two chevrons, with no inside: a workflow's point on to the run it starts, a join's back to the runs it waits for. */
const CHEVRONS: Partial<Record<NodeKind, { left: string; right: string }>> = {
  workflow: { left: 'M-7,-6 L-1,0 L-7,6', right: 'M0,-6 L6,0 L0,6' },
  join: { left: 'M0,-6 L-6,0 L0,6', right: 'M7,-6 L1,0 L7,6' },
};

/** The left half of the inside of each kind that has one, within its outline (`Outline`): what `half` fills. */
const LEFT_HALF: Partial<Record<NodeKind, string>> = {
  step: 'M0,-8 L-8,0 L0,8 Z',
  condition: 'M0,-6.6 A6.6,6.6 0 0,0 0,6.6 Z',
  card: 'M0,-5.5 H-4.6 L-7,0.5 V5.5 H0 Z',
  command: 'M0,-6.2 H-6.2 V6.2 H0 Z',
  wait: 'M0,-7.2 H-6.8 L0,0 L-6.8,7.2 H0 Z',
};

/** The two chevrons of a node whose check waits on a condition: the left one sage at the full stroke, the right one a quiet hairline. */
function HalfChevrons({ kind, left, right }: { kind: NodeKind; left: string; right: string }) {
  const line = { fill: 'none', vectorEffect: 'non-scaling-stroke', strokeLinejoin: 'miter' } as const;
  return (
    <g data-node="" data-kind={kind}>
      <path d={right} {...line} style={{ stroke: AHEAD, strokeWidth: 1.6 }} />
      <path data-half d={left} {...line} style={{ stroke: paint.sage, strokeWidth: 2 }} />
    </g>
  );
}

/** The shape of each kind of node about the origin, 16 wide at scale 1: a step a diamond, a condition a circle, and so on. */
function Outline({ kind, mark }: { kind: NodeKind; mark: StepMark | null }) {
  const fill = mark === null ? { fill: 'var(--md-sys-color-surface-container)', stroke: 'currentColor' } : markPaint(mark);
  const base = { 'data-node': '', 'data-kind': kind, strokeWidth: 1.4, vectorEffect: 'non-scaling-stroke', style: fill } as const;
  if (kind === 'condition') return <circle r={6.6} {...base} />;
  const chevrons = CHEVRONS[kind];
  if (chevrons && mark === 'half') return <HalfChevrons kind={kind} {...chevrons} />;
  if (chevrons)
    return (
      <path
        d={`${chevrons.left} ${chevrons.right}`}
        {...base}
        strokeLinejoin="miter"
        strokeWidth={1.6}
        style={mark === null ? { fill: 'none', stroke: 'currentColor' } : openPaint(mark, kind)}
      />
    );
  if (kind === 'card')
    return (
      <>
        <path d="M-7,0.5 L-4.6,-5.5 H4.6 L7,0.5 V5.5 H-7 Z" {...base} strokeLinejoin="miter" />
        <path
          d="M-7,0.5 H-2.6 L-1.6,2.6 H1.6 L2.6,0.5 H7"
          fill="none"
          strokeWidth={1.4}
          vectorEffect="non-scaling-stroke"
          strokeLinejoin="miter"
          style={{ stroke: mark !== null && isFilled(mark) ? 'var(--md-sys-color-surface-container)' : (fill.stroke ?? 'currentColor') }}
        />
      </>
    );
  if (kind === 'command') return <path d="M-6.2,-6.2 L3.2,-6.2 L6.2,-3.2 L6.2,6.2 L-6.2,6.2 Z" {...base} strokeLinejoin="miter" />;
  if (kind === 'wait') return <path d="M-6.8,-7.2 L6.8,-7.2 L0,0 L6.8,7.2 L-6.8,7.2 L0,0 Z" {...base} strokeLinejoin="miter" />;
  return <path d={diamond(8)} {...base} strokeLinejoin="miter" />;
}

/**
 * One node's outline in a box 28 wide and `tall` high about its centre, grown by its scale `k` (a node at work or waiting on you
 * ×1.15, by a transform and never by the layout): stacked where it starts one run for each item, ringed where it is at work (`pulse.css`).
 */
function NodeShape({
  kind,
  mark,
  k,
  each,
  tall,
  side = 28,
}: {
  kind: NodeKind;
  mark: StepMark | null;
  k: number;
  each: boolean;
  tall: number;
  side?: number;
}) {
  const grown = mark === 'alive' || mark === 'yours' ? 1.15 : 1;
  const ring = kind === 'step' ? diamond(7.4) : 'M-7.4,0 a7.4,7.4 0 1,0 14.8,0 a7.4,7.4 0 1,0 -14.8,0';
  return (
    <svg
      width={side}
      height={(tall * side) / 28}
      viewBox={`-14 ${-tall / 2} 28 ${tall}`}
      aria-hidden="true"
      className="pointer-events-none overflow-visible"
    >
      <g data-grow style={{ transform: `scale(${k * grown})` }}>
        {mark === 'alive' && (
          <path data-step-pulse d={ring} fill="none" stroke={paint.alive} strokeWidth={1} vectorEffect="non-scaling-stroke" />
        )}
        {each && (
          <g data-each transform="translate(3.2 -3.2)" opacity={0.55}>
            {mark === 'half' && LEFT_HALF[kind] && <path data-half d={LEFT_HALF[kind]} style={{ fill: paint.sage }} />}
            <Outline kind={kind} mark={mark} />
          </g>
        )}
        {mark === 'half' && LEFT_HALF[kind] && <path data-half d={LEFT_HALF[kind]} style={{ fill: paint.sage }} />}
        <Outline kind={kind} mark={mark} />
      </g>
    </svg>
  );
}

/**
 * A step's mark alone, 12 pixels square: the diamond its node is drawn by (`markPaint`), for a run named by the step it is on.
 */
export function MarkDiamond({ mark }: { mark: StepMark }) {
  return (
    <svg data-mark={mark} width="12" height="12" viewBox="-6 -6 12 12" aria-hidden="true" className="shrink-0 overflow-visible">
      {mark === 'half' && <path data-half d="M0,-4.2 L-4.2,0 L0,4.2 Z" style={{ fill: paint.sage }} />}
      <path d={diamond(4.2)} strokeWidth={1.3} strokeLinejoin="miter" style={{ ...markPaint(mark), strokeWidth: undefined }} />
    </svg>
  );
}

/** The round a loop's label says a run is on, 1 before it has gone round. */
const roundOf = (label: string | null) => Number(/^round (\d+)/.exec(label ?? '')?.[1] ?? 1);

/** A step's rail word, as the rail says it. */
const wordOf = (step: WrappedStep | undefined, held: boolean) => (step ? railWord(step, held) : '');

/** What a workflow node says under its name at M: its agent is not served, so its kind's word. */
const kindWord = (node: { kind: NodeKind; forEach?: string }) => (node.forEach !== undefined ? EACH_WORD : NODE_WORDS[node.kind]);

/** How far right of a node's centre its figure starts, clear of its outline, and of the one stacked behind it. */
const countLeft = (each: boolean, size: MarkSize) => (each ? 10.2 : 7) * GEOMETRY[size].k + 3;

/** How wide a digit of a count stands, in pixels: the mono face at the small body role. */
const DIGIT = 7.2;

/**
 * A node's figure at S and XS (`nodeFigure`): how many runs it started or cards it filed, or how many items it is about to be handed; a
 * join's, how many of its parts are done (`joinFigure`). Null for none, for a node that acts on no list, at M, where the lane into it and
 * the words under it say it, and for a workflow alone.
 */
const figureOf = (facts: Facts, name: string, size: MarkSize) => {
  const own = facts.at.get(name);
  if (!own) return null;
  if (own.join) return size === 'm' ? null : joinFigure(own.join);
  const handed = facts.lanes.find((lane) => lane.to === name && lane.count !== null)?.count ?? null;
  const passedBy = own.step.state === 'skipped';
  return nodeFigure({ made: passedBy ? null : own.made, handed, passedBy }, size);
};

/**
 * A node's figure (`figureOf`), small and mono at its glyph's upper right, over the line that leaves it. The graph's sentence and the
 * node's tooltip say it in words, so a reader is not read the bare figure.
 */
function Figure({ facts, name, size }: { facts: Facts; name: string; size: MarkSize }) {
  const point = facts.layout.points.find((one) => one.name === name);
  const figure = figureOf(facts, name, size);
  if (!point || figure === null) return null;
  const each = facts.nodes.find((node) => node.name === name)?.forEach !== undefined;
  return (
    <Body
      size="small"
      component="span"
      colorRole="on-surface-variant"
      aria-hidden="true"
      data-figure={name}
      className="pointer-events-none absolute font-mono leading-none whitespace-nowrap"
      style={{ left: point.x + countLeft(each, size), top: point.y - 12 - 2 * GEOMETRY[size].k }}
    >
      {figure}
    </Body>
  );
}

/** How far right of a node's centre its gate's tick stands, at scale 1. */
const TICK = 11.5;

/** Where a name at its node's side starts, right of the node's centre: past the glyph, its gate's tick and its figure where it has them. */
const sideLeft = (h: number, size: MarkSize, figure: string | number | null, each: boolean, gated: boolean) =>
  Math.max(h + 6, gated ? TICK * GEOMETRY[size].k + 7 : 0, figure === null ? 0 : countLeft(each, size) + String(figure).length * DIGIT + 4);

/** A name written under its node, centred on `x`, or at its side; a workflow's word is mono and underlined, as a link is. */
function Written({
  node,
  x,
  y,
  h,
  size,
  side,
  pitch,
  figure,
  gated,
  ink,
  under,
  join,
}: {
  node: { name: string; word: string; kind: NodeKind; forEach?: string };
  x: number;
  y: number;
  h: number;
  size: MarkSize;
  side: boolean;
  pitch: number;
  figure: string | number | null;
  gated: boolean;
  ink?: string;
  under: ReadonlyArray<{ text: string; quiet?: boolean }>;
  join?: JoinRead;
}) {
  const link = node.kind === 'workflow';
  const style: CSSProperties = side
    ? { left: x + sideLeft(h, size, figure, node.forEach !== undefined, gated), top: y - (link ? 7 : 6) }
    : { left: x - pitch / 2, top: y + h + 4, width: pitch, textAlign: 'center' };
  return (
    <span
      data-named={node.name}
      data-label={side ? 'side' : 'below'}
      className={cn('absolute flex flex-col leading-tight', side ? 'whitespace-nowrap' : 'items-center')}
      style={style}
    >
      {link ? (
        <Body
          size={size === 'm' ? 'medium' : 'small'}
          component="span"
          title={node.word}
          className={cn('truncate font-mono underline underline-offset-2', ink ?? 'text-on-surface')}
        >
          {node.word}
        </Body>
      ) : (
        <Label size="small" component="span" title={node.word} className={cn('max-w-full truncate uppercase', ink ?? 'text-on-surface')}>
          {node.word}
        </Label>
      )}
      {join && <JoinLines join={join} />}
      {under.map((line) => (
        <Body
          key={line.text}
          size="small"
          component="span"
          colorRole="on-surface-variant"
          title={line.text}
          className={cn('max-w-full truncate', line.quiet && 'font-mono')}
        >
          {line.text}
        </Body>
      ))}
    </span>
  );
}

type GraphMarkProps = { size: MarkSize; className?: string } & (
  | {
      run: GraphRun;
      wrap?: GraphWrap;
      named?: ReadonlyMap<string, StepNamed>;
      picked?: string | null;
      fit?: boolean;
      workflow?: undefined;
      starts?: undefined;
      rowAt?: undefined;
    }
  | {
      workflow: GraphWorkflow;
      run?: undefined;
      picked?: undefined;
      fit?: undefined;
      wrap?: WorkflowWrap;
      named?: ReadonlyMap<string, StepNamed>;
      starts?: readonly MarkStart[];
      rowAt?: number;
    }
);

/** What a graph is drawn from: its layout, each run step's mark, and what its lines and labels read. */
function factsOf({ size, run, workflow, picked }: GraphMarkProps) {
  const held = run?.holding != null;
  const cancelled = run ? run.cancelledAt !== null : false;
  const graph = run ? run.graph : workflow.graph;
  const edges = drawnEdges(graph);
  const nodes = markNodesOf(graph, run?.steps ?? []);
  const drawn = run ? railStates(run.steps, cancelled, held) : [];
  const at = new Map(
    drawn.map((step, i) => {
      const sent = run?.steps[i]?.sent;
      const join = run?.steps[i]?.join;
      const asks = partsNeeding(join).length > 0;
      const markAs = (nothing: boolean) => markInHand(stepMark(step.state, waitsNow(drawn, i, held), nothing, asks), run?.assignee != null);
      const said = stepSaid({ sent, join }, wordOf(step, held));
      return [
        step.name,
        { step, mark: markAs(sentNothing(sent)), ran: markAs(false), made: sentCount(sent), under: sentMade(sent), said, join },
      ];
    }),
  );
  const canvas = new Map(run && edges ? edgesOf({ ...run.graph, edges }, flowSteps(run), run.taken).map((edge) => [edge.id, edge]) : []);
  const { carried, marks } =
    run && picked !== undefined ? runHandoffsOf(run) : { carried: [], marks: [...at].map(([name, one]) => ({ name, mark: one.ran })) };
  const rows = carried.length === 0 ? 0 : Math.max(...nodes.map((node) => lanesOf(handoffsOf(node.name, carried, marks), node.name)));
  const layout = markLayout(nodes, edges, size, rows * GEOMETRY[size].lane);
  const lanes = graphLanes(edges, (from, to) => canvas.get(`${from}->${to}`)?.untaken === true);
  const steps = run
    ? railSaid(run.steps, cancelled, held)
    : `workflow: ${nodes.map((one) => `${one.name} (${one.kind === 'workflow' ? `hands off to ${one.word}` : one.kind})`).join(', ')}`;
  const sentence = [steps, ...lanesSaid(lanes)].join('; ');
  const ys = [...new Set(layout.points.map((point) => point.y))];
  const closest = Math.min(28, ...ys.flatMap((y) => ys.filter((other) => other > y).map((other) => other - y - 1)));
  return {
    held,
    edges,
    nodes,
    lanes,
    layout,
    at,
    canvas,
    marks,
    carried,
    sentence,
    closest,
    error: edges === null ? UNGRAPHED : layout.cycle,
  };
}

type Facts = ReturnType<typeof factsOf>;

/** A node's mark: a run step's, hollow for a node the run lists no step of, and none for a workflow alone. */
const markOf = (facts: Facts, run: boolean, name: string) => facts.at.get(name)?.mark ?? (run ? ('todo' as const) : null);

/** A node's mark as its lines read it: a node whose list was empty still ran, so the run walked to it and on. */
const ranOf = (facts: Facts, run: boolean, name: string) => facts.at.get(name)?.ran ?? markOf(facts, run, name);

/** One line of the graph, by what rule C says of it (`markLine`). */
function Line({ facts, run, line }: { facts: Facts; run: boolean; line: Facts['layout']['lines'][number] }) {
  const key = `${line.kind === 'loop' ? 'loop:' : ''}${line.from}->${line.to}`;
  const edge = facts.canvas.get(key);
  const how = markLine({
    kind: line.kind,
    from: run ? ranOf(facts, run, line.from) : null,
    to: run ? ranOf(facts, run, line.to) : null,
    untaken: line.kind === 'route' && edge?.untaken === true,
    goneRound: line.kind === 'loop' && edge?.label != null,
  });
  const stroke = how.ink === 'alive' ? ROUND : how.ink === 'ahead' ? AHEAD : run ? GONE : INK;
  return (
    <g
      data-arrow={key}
      data-state={how.ink}
      data-dashed={String(how.dashed)}
      data-faded={how.faded ? '' : undefined}
      data-loop-taken={line.kind === 'loop' ? String(edge?.label != null) : undefined}
    >
      <path
        d={line.path}
        fill="none"
        stroke={stroke}
        strokeWidth={1.2}
        strokeDasharray={how.dashed ? '4 3' : undefined}
        opacity={how.faded ? 0.35 : 1}
      />
    </g>
  );
}

/** How each handoff's line is drawn: solid and dashed in the walked ink, dotted in the quiet one. */
const HANDOFF_PAINT: Record<HandoffLine, { stroke: string; strokeDasharray?: string; strokeLinecap?: 'round' }> = {
  declared: { stroke: GONE },
  loop: { stroke: GONE, strokeDasharray: '4 3' },
  ahead: { stroke: AHEAD, strokeDasharray: '1 3', strokeLinecap: 'round' },
};

/**
 * The handoffs of the picked node (`handoffsOf`): each an arc that leaves its maker under the names, runs along a lane in the room the
 * layout kept under the row, and meets its taker, with one chip at the lane's left for each thing carried: a page and the thing's name,
 * the page alone at xs, named for a reader. A pick moves no node: the room is kept whatever is picked.
 */
function Handoffs({ facts, picked, size }: { facts: Facts; picked: string; size: MarkSize }) {
  const g = GEOMETRY[size];
  const arcs = handoffsOf(picked, facts.carried, facts.marks);
  const at = (name: string) => facts.layout.points.find((point) => point.name === name);
  const bottom = (point: NonNullable<ReturnType<typeof at>>) => point.y + g.h + (point.label === 'below' ? g.label : 0);
  const keyOf = (arc: (typeof arcs)[number]) => (arc.from === picked ? `make:${arc.thing}` : `take:${arc.from}:${arc.thing}`);
  const keys = [...new Set(arcs.map(keyOf))];
  const laneOf = (key: string) => {
    const arc = arcs.find((one) => keyOf(one) === key)!;
    const maker = at(arc.from);
    if (!maker) return null;
    const before = keys.slice(0, keys.indexOf(key)).filter((other) => {
      const first = arcs.find((one) => keyOf(one) === other);
      return first !== undefined && at(first.from)?.row === maker.row;
    }).length;
    return { arc, maker, y: bottom(maker) + (before + 0.5) * g.lane };
  };
  const glyphOnly = size === 'xs';
  return (
    <>
      <svg
        width={facts.layout.width}
        height={facts.layout.height}
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-0 overflow-visible"
      >
        {arcs.map((arc) => {
          const lane = laneOf(keyOf(arc));
          const taker = at(arc.to);
          if (!lane || !taker) return null;
          const end = taker.y > lane.y ? taker.y - g.h : bottom(taker);
          return (
            <g key={`${arc.from}->${arc.to}:${arc.thing}`} data-handoff={`${arc.from}->${arc.to}:${arc.thing}`} data-line={arc.line}>
              <path
                d={`M${lane.maker.x},${bottom(lane.maker)} V${lane.y} H${taker.x} V${end}`}
                fill="none"
                strokeWidth={1.2}
                {...HANDOFF_PAINT[arc.line]}
              />
            </g>
          );
        })}
      </svg>
      {keys.map((key) => {
        const lane = laneOf(key);
        if (!lane) return null;
        const xs = arcs.filter((arc) => keyOf(arc) === key).flatMap((arc) => [lane.maker.x, at(arc.to)?.x ?? lane.maker.x]);
        const high = g.lane - 2;
        return (
          <span
            key={key}
            data-packet={lane.arc.thing}
            role={glyphOnly ? 'img' : undefined}
            aria-label={glyphOnly ? lane.arc.thing : undefined}
            className="pointer-events-none absolute -translate-y-1/2"
            style={{ left: Math.min(...xs) + 6, top: lane.y }}
          >
            <CutTag edge>
              <span className="inline-flex items-center gap-1 bg-background px-1 text-on-surface-variant" style={{ height: high }}>
                <Glyph name="packet" size={glyphOnly ? 8 : 12} />
                {!glyphOnly && (
                  <Body size="small" component="span" colorRole="on-surface-variant" className="font-mono leading-none whitespace-nowrap">
                    {lane.arc.thing}
                  </Body>
                )}
              </span>
            </CutTag>
          </span>
        );
      })}
    </>
  );
}

/** A gate's tick after its step, yellow where that step waits on you. */
function Gate({ facts, run, step, k }: { facts: Facts; run: boolean; step: string; k: number }) {
  const one = facts.layout.points.find((point) => point.name === step);
  if (!one) return null;
  const ink = markOf(facts, run, step) === 'yours' ? paint.yours : run ? GONE : INK;
  return (
    <line data-gate={step} x1={one.x + TICK * k} x2={one.x + TICK * k} y1={one.y - 6 * k} y2={one.y + 6 * k} strokeWidth={2} stroke={ink} />
  );
}

/** The graph's lines, each once, and each gate's tick after its step. */
function Lines({ facts, run, gates, k }: { facts: Facts; run: boolean; gates: readonly GraphGate[]; k: number }) {
  const { layout } = facts;
  const once = layout.lines.filter(
    (line, i) => layout.lines.findIndex((other) => other.kind === line.kind && other.from === line.from && other.to === line.to) === i,
  );
  return (
    <svg
      width={layout.width}
      height={layout.height}
      aria-hidden="true"
      className="pointer-events-none absolute top-0 left-0 overflow-visible"
    >
      {once.map((line) => (
        <Line key={`${line.kind}:${line.from}->${line.to}`} facts={facts} run={run} line={line} />
      ))}
      {gates.map((gate) => (
        <Gate key={gate.step} facts={facts} run={run} step={gate.step} k={k} />
      ))}
    </svg>
  );
}

/**
 * A node's holder, 28 wide and as high as its lane (28 at most) about its centre: its outline, inside `wrap` or the kit's tooltip
 * where it is a step of a run.
 */
function Node({ facts, name, props }: { facts: Facts; name: string; props: GraphMarkProps }) {
  const one = facts.layout.points.find((point) => point.name === name)!;
  const info = facts.nodes.find((node) => node.name === name);
  const own = facts.at.get(name);
  const shape = (
    <NodeShape
      kind={one.kind}
      mark={markOf(facts, props.run !== undefined, name)}
      k={GEOMETRY[props.size].k}
      each={info?.forEach !== undefined}
      tall={facts.closest}
    />
  );
  const inside =
    props.run && own ? (
      props.wrap ? (
        <Fragment>{props.wrap(shape, own.step)}</Fragment>
      ) : (
        <Told said={`${own.step.name} · ${own.said}`}>{shape}</Told>
      )
    ) : props.workflow && props.wrap ? (
      <Fragment>{props.wrap(shape, { name })}</Fragment>
    ) : (
      shape
    );
  return (
    <div
      data-step={props.run ? name : undefined}
      data-state={own?.step.state}
      data-mark={own?.mark}
      data-kind={one.kind}
      className="absolute grid place-items-center"
      style={{ left: one.x - 14, top: one.y - facts.closest / 2, width: 28, height: facts.closest }}
    >
      {inside}
    </div>
  );
}

/**
 * What is under a node's name at M: a run's agent and what the node made of its list or its state word, a workflow's kind word, and the
 * line of its own.
 */
function underOf(facts: Facts, run: boolean, name: string, named: StepNamed | undefined) {
  const info = facts.nodes.find((node) => node.name === name)!;
  const own = facts.at.get(name);
  if (own?.join) return [];
  const sub = run
    ? [named?.agent, own?.under ?? wordOf(own?.step, facts.held)].filter(Boolean).join(' · ')
    : (named?.agent ?? kindWord(info));
  const lines: Array<{ text: string; quiet?: boolean }> = [];
  if (sub) lines.push({ text: sub });
  if (named?.said) lines.push({ text: named.said, quiet: true });
  return lines;
}

/** Where a loop's count stands: above the left end of the height its path runs at, `top` the height itself. */
const loopLabelAt = (path: string) => {
  const found = /^M(-?[\d.]+) -?[\d.]+ (?:H(-?[\d.]+) )?V(-?[\d.]+) H(-?[\d.]+)/.exec(path);
  const [first, second, top, across] = [Number(found?.[1]), Number(found?.[2] ?? found?.[1]), Number(found?.[3]), Number(found?.[4])];
  return { left: Math.min(second, across, first) + 6, top };
};

/**
 * How wide a lane's label may be at M, left of the node `to`: up to the middle of the gutter, or clear of the upright of a loop that
 * stands there.
 */
const laneRoom = (layout: Facts['layout'], to: { x: number }) => {
  const upright = ` H${to.x - GEOMETRY.m.px / 2 + 6} V`;
  return layout.lines.some((line) => line.kind === 'loop' && line.path.includes(upright)) ? 58 : 72;
};

/**
 * What the lanes into a node say, once, at the foot of their line at M (`laneLabel`): the route's word or the field handed on, cut where
 * it is long, and the list's count after it, always whole; in the ink of a node passed by where the condition turned the lane down. Its
 * title says the route, the field and the count, and the graph's sentence says them aloud. It never moves.
 */
function LaneLabel({ facts, point, size }: { facts: Facts; point: Facts['layout']['points'][number]; size: MarkSize }) {
  const label = laneLabel(facts.lanes, point.name, size);
  if (!label) return null;
  return (
    <span
      data-lane-label={point.name}
      data-untaken={label.untaken ? '' : undefined}
      title={label.title}
      aria-hidden="true"
      className={cn('absolute flex -translate-x-full items-center gap-1', label.untaken ? 'text-outline' : 'text-on-surface-variant')}
      style={{ left: point.x - GEOMETRY[size].h - 6, top: point.y - 15, maxWidth: laneRoom(facts.layout, point) }}
    >
      <Body size="small" component="span" data-lane-word className="min-w-0 truncate font-mono leading-none">
        {label.word}
      </Body>
      {label.count !== null && (
        <Body size="small" component="span" data-lane-count className="shrink-0 bg-on-surface px-1 font-mono leading-none text-background">
          {label.count}
        </Body>
      )}
    </span>
  );
}

/** The loops' counts above the row, and at M what each lane says at the foot of its line. */
function Words({ facts, props }: { facts: Facts; props: GraphMarkProps }) {
  const { layout } = facts;
  const loops = layout.lines.filter((line) => line.kind === 'loop');
  const rounds = new Map<string, number>(
    (facts.edges ?? []).flatMap((edge) =>
      edge.kind === 'loop' ? [[`loop:${edge.from}->${edge.to}`, edge.rounds] as [string, number]] : [],
    ),
  );
  const m = props.size === 'm';
  return (
    <>
      {loops.map((line) => {
        const key = `loop:${line.from}->${line.to}`;
        const count = rounds.get(key) ?? 0;
        return (
          <Body
            key={key}
            size="small"
            component="span"
            colorRole="on-surface-variant"
            data-loop-label={key}
            className="absolute font-mono whitespace-nowrap leading-none"
            style={{ left: loopLabelAt(line.path).left, top: loopLabelAt(line.path).top - (m ? 12 : 11) }}
          >
            {props.run ? `${roundOf(facts.canvas.get(key)?.label ?? null)}/${count}` : `×${count}`}
          </Body>
        );
      })}
      {layout.points.map((point) => (
        <LaneLabel key={point.name} facts={facts} point={point} size={props.size} />
      ))}
    </>
  );
}

/**
 * A node's outline alone, 28 pixels square, as the graph draws it in ink: the legend's rows and the steps table's lines use it, so
 * they cannot drift from the mark. A `gate` adds the tick after it; `each` stacks it, as a node that runs once for each item.
 * @param props `kind` the node's kind, `gate` whether its step waits for approval, `each` whether it runs once for each item, `size`
 * its side in pixels (28, as the graph draws it).
 */
export function MarkOutline(props: { kind: NodeKind; gate?: boolean; each?: boolean; size?: number }) {
  const { kind, gate = false, each = false, size = 28 } = props;
  return (
    <span
      data-mark-outline={kind}
      style={size === 28 ? undefined : { width: size, height: size }}
      className="relative inline-grid size-7 shrink-0 place-items-center text-on-surface-variant"
    >
      <NodeShape kind={kind} mark={null} k={1} each={each} tall={28} side={size} />
      {gate && (
        <svg
          width={size}
          height={size}
          viewBox="-14 -14 28 28"
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-visible"
        >
          <line x1={TICK} x2={TICK} y1={-6} y2={6} strokeWidth={2} stroke="currentColor" />
        </svg>
      )}
    </span>
  );
}

/** Room at the mark's left for what starts a workflow, in pixels: a glyph, its word at M, and where the line to the first node begins. */
const START_ROOM = { s: 44, m: 80 } as const;

/**
 * What starts a workflow by itself, at the left of its mark: a glyph for each of `starts` (a bolt, a clock) stacked about the height of
 * its first node, and a dotted line leading to it, which runs on into the graph's room until it meets the node's outline, `reach`
 * pixels in; at M each is named under it, TRIGGER or SCHEDULE.
 */
function Starts({ starts, y, reach, size }: { starts: readonly MarkStart[]; y: number; reach: number; size: MarkSize }) {
  const each = size === 'm' ? 36 : 22;
  const room = START_ROOM[size === 'm' ? 'm' : 's'];
  const top = y - ((starts.length - 1) * each) / 2;
  return (
    <div data-starts={starts.join(' ')} className="relative shrink-0" style={{ width: room }}>
      <span
        data-start-lead
        className="absolute border-t border-dotted border-outline"
        style={{ top: y, left: room - 12, width: 12 + Math.max(0, reach) }}
      />
      {starts.map((start, i) => (
        <span
          key={start}
          data-start={start}
          role="img"
          aria-label={start === 'cards' ? 'Started by a trigger' : 'Started on a schedule'}
          className="absolute left-0 flex flex-col items-center text-on-surface-variant"
          style={{ top: top + i * each - 9, width: room - 12 }}
        >
          <Glyph name={start === 'cards' ? 'trigger' : 'schedule'} size={18} />
          {size === 'm' && (
            <Label size="small" component="span" className="mt-0.5 uppercase">
              {start === 'cards' ? 'Trigger' : 'Schedule'}
            </Label>
          )}
        </span>
      ))}
    </div>
  );
}

/** What a node's outline takes beyond its half width, in pixels. */
const OUTLINE = 2;

/**
 * Where the first step of a run's mark that waits on the person stands, its name with it: from half a column before it to half a column
 * after, or to the mark's end where its name stands at its side. None where no step waits on them.
 */
const yoursAt = (facts: Facts, size: MarkSize) => {
  const one = facts.layout.points.find((point) => facts.at.get(point.name)?.mark === 'yours');
  if (!one) return null;
  const { px, k } = GEOMETRY[size];
  const side = { from: Math.floor(one.x - HALF_WIDTH[one.kind] * k) - OUTLINE, to: Infinity };
  return (one.label === 'side' ? side : { from: one.x - px / 2, to: one.x + px / 2 }) satisfies Stretch;
};

/**
 * The style of the box a mark scrolls in: its top room grown so the first row stands `rowAt` pixels from the top where that is given, and
 * its edges fading where more lies beyond them.
 */
const boxStyle = (more: Beyond, rowAt: number | undefined, rootY: number) =>
  ({
    ...(rowAt === undefined ? {} : { paddingTop: 12 + Math.max(0, rowAt - rootY) }),
    ...fadeOf(more),
  }) satisfies CSSProperties;

/** Where the first node of a workflow's mark stands, or the middle of its left edge where it is none. */
const rootOf = (workflow: GraphWorkflow | undefined, layout: Facts['layout']) => {
  const root = layout.points.find((point) => point.name === workflow?.graph.roots[0]);
  return { x: root?.x ?? 0, y: root?.y ?? layout.height / 2, half: root ? HALF_WIDTH[root.kind] : 0 };
};

/**
 * How wide a workflow's mark is at `size` in pixels, with the room at its left for what starts it where `starts` names one: the room a
 * card needs to hold it whole.
 * @param workflow The workflow's graph and gates.
 * @param size How large it is drawn.
 * @param starts What starts it, drawn at its left.
 */
export const markWidthOf = (workflow: GraphWorkflow, size: MarkSize, starts: readonly MarkStart[]) =>
  factsOf({ size, workflow }).layout.width + (starts.length > 0 && size !== 'xs' ? START_ROOM[size] : 0);

/** The size a graph is drawn at: its own, or with `fit` the largest its box of `width` pixels holds (its own until measured). */
const sizeFor = (props: GraphMarkProps, width: number) =>
  props.fit && props.run && width > 0 ? fitted(props.run, props.size, width) : props.size;

/** The picked node's handoffs, where a run has one picked. */
function PickedHandoffs({ facts, props }: { facts: Facts; props: GraphMarkProps }) {
  return props.run && typeof props.picked === 'string' ? <Handoffs facts={facts} picked={props.picked} size={props.size} /> : null;
}

/** The largest size of those from `size` down that the run's graph is whole in, in a box `width` pixels wide; xs where none is. */
const fitted = (run: GraphRun, size: MarkSize, width: number) => {
  const sizes: readonly MarkSize[] = ['m', 's', 'xs'];
  return sizes.slice(sizes.indexOf(size)).find((one) => runWidthOf(run, one) <= width) ?? 'xs';
};

/**
 * A small graph drawn one way everywhere, at `size` `xs` (no names), `s` (names in small caps, an end of the graph named at its side)
 * or `m` (names, what is under each, what each lane hands on, rounds). Given a `workflow` alone it draws the shape in ink; given a `run`
 * it paints each node by its mark (`stepMark`, `markPaint`) on the same layout (`markLayout`, `lib/graphMark.ts`), whole and at its
 * natural width: nothing is folded, and a graph wider than its room scrolls inside its box, whose edges fade where more lies beyond them,
 * a name or a figure an edge would cut left out whole until it is scrolled to, and which starts at the step that waits on the person.
 * Each kind has its outline (a step a diamond, a condition a circle, a workflow two chevrons named by the workflow it starts, a card a
 * tray, a command a cut square, a wait an hourglass), a gate a tick, a node that runs once for each item stacked, a loop above the row
 * with its count. At `m` a lane says its route's word or the field it hands on, with the count of a list, and a node that acts on a list
 * says under its name what it made; at `s` and `xs` the count is a figure at the node's upper right. A node whose list was empty is
 * drawn off, its lines still walked. A line is solid where walked, dashed for a choice not made, dashed and faded for a lane not taken,
 * solid violet for a loop gone round (`markLine`). A run's graph is read aloud as one group (`railSaid`). With `wrap`, each run node is
 * put inside what it gives (a button that opens the step); without, each says its name and word in the kit's tooltip. A run listed
 * without its graph says what to do (`UNGRAPHED`).
 * @param props `size` how large it is drawn and `className` the box's class (`nodrag` on a canvas); then either `run` (a run to paint, with
 * `wrap` for what wraps its nodes, at M `named` for each step's agent and the line of its own, `picked` for the step whose handoffs are
 * drawn as arcs with a chip of the thing's name each, solid where declared and handed, dashed where the loop handed, dotted where not
 * handed on yet (null keeps their room with none drawn; the room is kept whatever is picked, so a pick moves no node), and `fit` to
 * draw it at the largest of `size`, s and xs that its box holds, the thing's name read from the glyph alone at xs) or `workflow` (a
 * workflow alone,
 * which may take `starts`, a glyph at its left for a trigger or a schedule that starts it; `named`, each step's agent under its name at
 * M; and `wrap`, what a node is put inside, a press that opens the step).
 */
export function GraphMark(props: GraphMarkProps) {
  return props.fit ? <Fitted props={props} /> : <GraphMarkAt props={props} />;
}

/** A graph drawn at the largest size its box holds: the box is watched only here, where `fit` asks for it. */
function Fitted({ props }: { props: GraphMarkProps }) {
  const outer = useRef<HTMLDivElement>(null);
  const room = useFrameSize(outer, true);
  return (
    <div ref={outer} className="w-full min-w-0">
      <GraphMarkAt props={{ ...props, size: sizeFor(props, room.width) }} />
    </div>
  );
}

/** A graph drawn at `props.size`. */
function GraphMarkAt({ props }: { props: GraphMarkProps }) {
  const { size, className, run } = props;
  const facts = factsOf(props);
  const { layout } = facts;
  const g = GEOMETRY[size];
  const startsDrawn = (props.starts?.length ?? 0) > 0 && size !== 'xs';
  const { box, scrolls, more } = useScrolls(layout.width + (startsDrawn ? START_ROOM[size] : 0), yoursAt(facts, size));
  const root = rootOf(props.workflow, layout);
  const gates = run ? run.gates : props.workflow.gates;
  return (
    <div className={cn('flex min-w-0 max-w-full flex-col gap-1', className)}>
      <div
        ref={box}
        // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- a box that scrolls sideways is reached by the keyboard
        tabIndex={scrolls ? 0 : undefined}
        data-scrolls={scrolls ? '' : undefined}
        className={cn('-my-3 max-w-full overflow-x-auto py-3 [&_[data-cut]]:opacity-0', startsDrawn && 'flex', scrolls && focusRing())}
        style={boxStyle(more, props.rowAt, root.y)}
      >
        {props.starts && props.starts.length > 0 && size !== 'xs' && (
          <Starts starts={props.starts} y={root.y} reach={root.x - root.half * g.k} size={size} />
        )}
        <div
          role="group"
          aria-label={facts.sentence}
          data-run-steps={run ? '' : undefined}
          data-workflow-steps={run ? undefined : ''}
          data-graph-mark={run ? 'run' : 'workflow'}
          data-size={size}
          className="relative shrink-0 text-on-surface"
          style={{ width: layout.width, height: layout.height }}
        >
          <Lines facts={facts} run={run !== undefined} gates={gates} k={g.k} />
          {layout.points.map((one) => (
            <Node key={one.name} facts={facts} name={one.name} props={props} />
          ))}
          {size !== 'xs' &&
            layout.points.map((one) => {
              const info = facts.nodes.find((node) => node.name === one.name);
              if (!info) return null;
              const own = facts.at.get(one.name);
              return (
                <Written
                  key={one.name}
                  node={info}
                  x={one.x}
                  y={one.y}
                  h={g.h}
                  size={size}
                  side={one.label === 'side'}
                  pitch={g.px - 8}
                  figure={figureOf(facts, one.name, size)}
                  gated={gates.some((gate) => gate.step === one.name)}
                  ink={own ? NAME_INK[own.mark] : undefined}
                  join={size === 'm' ? own?.join : undefined}
                  under={size === 'm' ? underOf(facts, run !== undefined, one.name, props.named?.get(one.name)) : []}
                />
              );
            })}
          {size === 'm' &&
            layout.points.map((one) => {
              const join = facts.at.get(one.name)?.join;
              return join && <JoinBars key={one.name} join={join} x={one.x - g.px / 2} y={one.y} />;
            })}
          {layout.points.map((one) => (
            <Figure key={one.name} facts={facts} name={one.name} size={size} />
          ))}
          {size !== 'xs' && <Words facts={facts} props={props} />}
          <PickedHandoffs facts={facts} props={props} />
        </div>
      </div>
      {facts.error && (
        <Body size="small" data-graph-error title={facts.error} className="m-0 line-clamp-2 text-failure">
          {facts.error}
        </Body>
      )}
    </div>
  );
}
