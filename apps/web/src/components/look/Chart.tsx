import { useId, type CSSProperties } from 'react';
import { Bar, BarChart, Line, LineChart, XAxis, YAxis, type BarShapeProps } from 'recharts';
import { Body } from '@/components/ui/ds';
import { shareOf, spanOf, sparkPoint } from '@/lib/chart';
import { cn } from '@/lib/utils';

/** The chart's first ink: a mark of the window now. */
const INK = 'var(--md-sys-color-on-surface)';

/** The chart's second ink: a tick, a whisker, a label, and at 45% what the window before draws as a series. */
const QUIET = 'var(--md-sys-color-on-surface-variant)';

/** The type of text inside a chart's SVG, where the kit's primitive cannot stand: the body role's size, from its token. */
const SVG_TEXT = { fontSize: 'var(--md-sys-typescale-body-small-size)' } satisfies CSSProperties;

/** How much of the quiet ink a series of the window before keeps. */
const BEFORE_OPACITY = 0.45;

/** A share in thousandths, as the percentage a width or an offset is written in. */
const percent = (thousandths: number) => `${thousandths / 10}%`;

/** A day counted, or `null` for one that was not. */
type Day = number | null;

/** The top of a y scale: the largest figure drawn, and 1 where none is, so an empty chart still has a scale. */
const topOf = (figures: readonly Day[]) => Math.max(1, ...figures.map((one) => one ?? 0));

/**
 * A number card's two weeks as a line: the window before in the quiet ink at 45%, the window now in ink, both on one scale from zero.
 * It reads no api and says nothing to a screen reader: the card says its figures in text. A day not counted leaves a gap.
 */
export function Sparkline({
  before,
  now,
  width = 96,
  height = 34,
}: {
  before: readonly Day[];
  now: readonly Day[];
  width?: number;
  height?: number;
}) {
  const rows = [...before, ...now].map((value, day) => sparkPoint(value, day, before.length));
  return (
    <span aria-hidden data-sparkline className="inline-block shrink-0 leading-none" style={{ width, height }}>
      <LineChart width={width} height={height} data={rows} margin={{ top: 2, right: 2, bottom: 2, left: 2 }} accessibilityLayer={false}>
        <XAxis hide />
        <YAxis hide domain={[0, topOf([...before, ...now])]} />
        <Line
          dataKey="before"
          dot={false}
          activeDot={false}
          connectNulls={false}
          isAnimationActive={false}
          stroke={QUIET}
          strokeOpacity={BEFORE_OPACITY}
          strokeWidth={1.5}
        />
        <Line dataKey="now" dot={false} activeDot={false} connectNulls={false} isAnimationActive={false} stroke={INK} strokeWidth={1.5} />
      </LineChart>
    </span>
  );
}

/** One part of a split bar: its size, and the figure and words said under it. */
export type SplitPart = { name: string; value: number; figure: string; note: string };

/**
 * One bar split by its parts, for spend: the first part in ink and the rest in the quiet ink at 45%, 2 px apart, each as wide as its
 * value; under it each part's figure and note in the same order, which wrap into rows when the room is narrow.
 */
export function SplitBar({ parts, label }: { parts: readonly SplitPart[]; label: string }) {
  return (
    <div data-split-bar className="flex min-w-0 flex-col gap-2">
      <div role="img" aria-label={label} className="flex h-3 gap-0.5">
        {parts.map((part, at) =>
          part.value > 0 ? (
            <span
              key={part.name}
              data-part={part.name}
              className={cn('h-full min-w-px', at === 0 ? 'bg-on-surface' : 'bg-on-surface-variant/45')}
              style={{ flex: `${part.value} 1 0` }}
            />
          ) : null,
        )}
      </div>
      <ul className="grid list-none gap-x-3 gap-y-2 p-0" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(6rem, 1fr))' }}>
        {parts.map((part) => (
          <li key={part.name} data-label={part.name} className="flex min-w-0 flex-col">
            <Body size="small" component="span" className="font-mono text-on-surface">
              {part.figure}
            </Body>
            <Body size="small" component="span" className="text-on-surface-variant">
              {part.note}
            </Body>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * One bar of the compared bars: its name, its figure now, the same for the window before (`null` where it has none), and the figure
 * said above it.
 */
export type CompareRow = { name: string; now: number; before: number | null; figure: string };

/** The room a row of the compared bars asks for before its box scrolls, in pixels. */
const ROW_ROOM = 48;

/** The room above the tallest bar for the figure said over it, in pixels. */
const FIGURE_ROOM = 18;

/** What a character of a name under a bar asks for, in pixels, which says how many of them fit the bar's slot. */
const GLYPH_ROOM = 7;

/** The name under a bar of the compared bars, in the quiet ink. */
const NameTick = ({
  x,
  y,
  width,
  visibleTicksCount,
  payload,
}: {
  x?: number | string;
  y?: number | string;
  width?: number | string;
  visibleTicksCount?: number;
  payload?: { value?: string };
}) => {
  const name = String(payload?.value ?? '');
  const fits = Math.max(3, Math.floor(Number(width ?? 0) / Math.max(1, visibleTicksCount ?? 1) / GLYPH_ROOM));
  return (
    <text x={x} y={Number(y) + 12} textAnchor="middle" fill={QUIET} style={SVG_TEXT}>
      <title>{name}</title>
      {name.length > fits ? `${name.slice(0, fits - 1)}…` : name}
    </text>
  );
};

/**
 * Bars for each of a set, now against the window before: a bar in ink over a hatched slot, its figure above it and a dashed tick across
 * its slot at where the window before stood. The chart takes its width from its box; where the rows ask for more room than it has, the
 * box scrolls sideways inside itself and the page never does.
 */
export function CompareBars({ rows, label, height = 176 }: { rows: readonly CompareRow[]; label: string; height?: number }) {
  const hatch = useId();
  const top = topOf(rows.flatMap((row) => [row.now, row.before]));
  return (
    // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- a box that scrolls takes the keyboard
    <div role="group" aria-label={label} tabIndex={0} data-compare-bars className="min-w-0 overflow-x-auto">
      <div style={{ minWidth: rows.length * ROW_ROOM, height }}>
        <BarChart
          responsive
          width="100%"
          height="100%"
          data={rows}
          margin={{ top: FIGURE_ROOM, right: 0, bottom: 0, left: 0 }}
          barCategoryGap={8}
          accessibilityLayer={false}
          role="img"
          aria-label={label}
        >
          <defs>
            <pattern id={hatch} patternUnits="userSpaceOnUse" width={6} height={6} patternTransform="rotate(45)">
              <line x1={0} y1={0} x2={0} y2={6} stroke="var(--md-sys-color-outline-variant)" strokeWidth={1} />
            </pattern>
          </defs>
          <XAxis dataKey="name" interval={0} axisLine={false} tickLine={false} tick={NameTick} />
          <YAxis hide domain={[0, top]} />
          <Bar
            dataKey="now"
            isAnimationActive={false}
            maxBarSize={56}
            background={{ fill: `url(#${hatch})` }}
            shape={(props: BarShapeProps) => {
              const { x, y, width, height: tall, index, background } = props;
              const before = rows[index]?.before ?? null;
              const plotTop = background?.y ?? 0;
              const plotHeight = background?.height ?? 0;
              const tickAt = before === null ? null : plotTop + plotHeight * (1 - before / top);
              return (
                <g data-bar={rows[index]?.name}>
                  <rect x={x} y={y} width={width} height={tall} fill={INK} />
                  <text
                    x={x + width / 2}
                    y={Math.min(y, tickAt ?? y) - 4}
                    textAnchor="middle"
                    fill={INK}
                    className="font-mono"
                    style={SVG_TEXT}
                  >
                    {rows[index]?.figure}
                  </text>
                  {tickAt !== null && (
                    <line
                      data-before-tick
                      x1={x - 4}
                      x2={x + width + 4}
                      y1={tickAt}
                      y2={tickAt}
                      stroke={QUIET}
                      strokeWidth={2}
                      strokeDasharray="4 2"
                    />
                  )}
                </g>
              );
            }}
          />
        </BarChart>
      </div>
    </div>
  );
}

/** A rule's track: 6 px on the container-high surface, whose parts stand at percentages of it. */
const TRACK = 'relative h-1.5 w-full min-w-0 bg-surface-container-high';

/**
 * A figure against its axis on a 6 px track: its fill in ink to `value`, a reach in the quiet ink at 45% on to `reach` (a peak, say),
 * and a tick across the track at `tick` (the window before, say). Every part stands at a share of the track. For the Stats pages'
 * figures on an axis: an amount against its limit is `LimitBar`'s, whose track goes on past the limit.
 */
export function RuleBar({ value, axis, tick, reach }: { value: number; axis: number; tick?: number; reach?: number }) {
  return (
    <span aria-hidden data-rule-bar className={TRACK}>
      {reach !== undefined && (
        <span data-reach className="absolute inset-y-0 left-0 bg-on-surface-variant/45" style={{ width: percent(shareOf(reach, axis)) }} />
      )}
      <span data-fill className="absolute inset-y-0 left-0 bg-on-surface" style={{ width: percent(shareOf(value, axis)) }} />
      {tick !== undefined && (
        <span
          data-tick
          className="absolute top-1/2 h-3.5 w-0.5 -translate-x-1/2 -translate-y-1/2 bg-on-surface-variant"
          style={{ left: percent(shareOf(tick, axis)) }}
        />
      )}
    </span>
  );
}

/**
 * The median to the slowest tenth on a fixed axis: an 8 px bar in ink up to the median, a 2 px whisker on to the slowest tenth, a cap on
 * the whisker's end. A time past the axis draws the bar open at the axis's end, `data-past`, with no cap. The row says the figures in text.
 */
export function RangeBar({ median, slowest, axis }: { median: number; slowest: number; axis: number }) {
  const { from, to, past } = spanOf(median, slowest, axis);
  const at = (left: number) => ({ left: percent(left) }) satisfies CSSProperties;
  return (
    <span aria-hidden data-range-bar data-past={past ? '' : undefined} className="relative block h-3.5 w-full min-w-0">
      <span data-bar className="absolute left-0 top-1/2 h-2 -translate-y-1/2 bg-on-surface" style={{ width: percent(from) }} />
      {to > from && (
        <span
          data-whisker
          className="absolute top-1/2 h-0.5 -translate-y-1/2 bg-on-surface-variant"
          style={{ ...at(from), width: percent(to - from) }}
        />
      )}
      {!past && to > from && (
        <span data-cap className="absolute top-1/2 h-2.5 w-0.5 -translate-x-full -translate-y-1/2 bg-on-surface-variant" style={at(to)} />
      )}
    </span>
  );
}
