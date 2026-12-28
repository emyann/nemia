/**
 * The shape of one node of a graph and how its mark paints it: a run's or a workflow's node (`NodeShape`), a step's mark alone
 * (`MarkDiamond`) and a node's outline alone (`MarkOutline`). The graph around it, its lines and its names, is `GraphMark`'s.
 */
import type { CSSProperties } from 'react';
import type { NodeKind } from 'objects';
import { paint } from 'ui/facts/meaning';
import type { StepMark } from '@/lib/stepMark';

/** The line that has been walked: solid. */
export const GONE = 'var(--md-sys-color-outline)';
/** The line still ahead, a loop not gone round, a route not taken: dashed, quieter. */
export const AHEAD = 'var(--md-sys-color-outline-variant)';
/** The ink of a graph with no run: the page's own. */
export const INK = 'var(--md-sys-color-on-surface-variant)';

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
export const HALF_WIDTH: Record<NodeKind, number> = { step: 8, condition: 6.6, workflow: 7, card: 7, command: 6.2, wait: 6.8, join: 6 };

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
export function NodeShape({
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

/** How far right of a node's centre its gate's tick stands, at scale 1. */
export const TICK = 11.5;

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
