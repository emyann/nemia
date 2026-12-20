import type { Meta, StoryObj } from '@storybook/react-vite';
import type { ReactNode } from 'react';
import { expect, waitFor } from 'storybook/test';
import { Body } from '@/components/ui/ds';
import { CompareBars, RangeBar, RuleBar, Sparkline, SplitBar, type CompareRow, type SplitPart } from './Chart';

/**
 * The look's charts, in two inks and no hue: a sparkline, one bar split by its parts, bars against the window before, a rule on its
 * axis and a range bar. Each has its stories at a narrow column (360 px) and a wide one. Nothing in them moves.
 */
const meta: Meta = { title: 'Look/Chart' };
export default meta;

/** A column the width the story asks for, on the card's ground, as a page's card holds a chart. */
const Column = ({ width, children }: { width: number; children: ReactNode }) => (
  <div data-column style={{ width, padding: 16, boxSizing: 'border-box', background: 'var(--md-sys-color-surface-container-low)' }}>
    {children}
  </div>
);

/** Whether the column the story drew scrolls sideways, which it never does. */
const columnScrolls = (canvas: HTMLElement) => {
  const column = canvas.querySelector<HTMLElement>('[data-column]')!;
  return column.scrollWidth > column.clientWidth;
};

/** A story's args: the width of its column. */
type Sized = { width: number };

/** The two weeks of a number card: the window before, then the window now, a day not counted left out. */
const BEFORE = [4, 6, 5, 7, 6, 9, 8, 7, 9, 10, 8, 11, 10, 12];
const NOW = [11, 13, 12, 15, 14, null, 16, 18, 17, 19, 21, 20, 23, 22];

/** What a spend splits into by step, the first the one that is most of it. */
const SPEND: SplitPart[] = [
  { name: 'implement', value: 62, figure: '$31.20', note: 'implement, 62%' },
  { name: 'review', value: 21, figure: '$10.60', note: 'review, 21%' },
  { name: 'design', value: 12, figure: '$6.05', note: 'design, 12%' },
  { name: 'land', value: 5, figure: '$2.40', note: 'land, 5%' },
  { name: 'none', value: 0, figure: '$0.00', note: 'intake, none' },
];

/** The steps compared with the window before, one without a window before. */
const STEPS: CompareRow[] = [
  { name: 'intake', now: 42, before: 36, figure: '42' },
  { name: 'design', now: 118, before: 140, figure: '118' },
  { name: 'implement', now: 310, before: 280, figure: '310' },
  { name: 'review', now: 96, before: 90, figure: '96' },
  { name: 'land', now: 28, before: 31, figure: '28' },
  { name: 'router', now: 12, before: null, figure: '12' },
];

/** Twelve rows, more than a narrow column has room for. */
const MANY: CompareRow[] = Array.from({ length: 12 }, (_, at) => ({
  name: `step ${at + 1}`,
  now: 20 + ((at * 37) % 90),
  before: at % 4 === 3 ? null : 25 + ((at * 53) % 80),
  figure: String(20 + ((at * 37) % 90)),
}));

/** A sparkline draws two lines, the grey one of the window before first and the ink one of the window now after it. */
const lines = (canvas: HTMLElement) => canvas.querySelectorAll('[data-sparkline] path.recharts-line-curve');

/** A sparkline in a wide column: the window before in grey, the window now in ink. */
export const SparklineWide: StoryObj<Sized> = {
  args: { width: 640 },
  render: ({ width }) => (
    <Column width={width}>
      <Sparkline before={BEFORE} now={NOW} />
    </Column>
  ),
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(lines(canvasElement).length).toBe(2));
    const [grey, ink] = [...lines(canvasElement)];
    await expect(grey?.getAttribute('stroke-opacity')).toBe('0.45');
    await expect(ink?.getAttribute('stroke-opacity')).toBeNull();
    const chart = canvasElement.querySelector<HTMLElement>('[data-sparkline]')!;
    await expect([chart.clientWidth, chart.clientHeight]).toEqual([96, 34]);
  },
};

/** The same sparkline in a narrow column, at the same size. */
export const SparklineNarrow: StoryObj<Sized> = {
  args: { width: 360 },
  render: SparklineWide.render,
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(lines(canvasElement).length).toBe(2));
    await expect(columnScrolls(canvasElement)).toBe(false);
  },
};

/** No day counted: the sparkline draws no line and throws nothing. */
export const SparklineEmpty: StoryObj<Sized> = {
  args: { width: 360 },
  render: ({ width }) => (
    <Column width={width}>
      <Sparkline before={[null, null]} now={[null, null]} />
    </Column>
  ),
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(canvasElement.querySelector('[data-sparkline] .recharts-surface')).not.toBeNull());
    await expect(lines(canvasElement).length).toBe(0);
  },
};

/** A split bar and its labels, in a wide column. */
export const SplitBarWide: StoryObj<Sized> = {
  args: { width: 640 },
  render: ({ width }) => (
    <Column width={width}>
      <SplitBar parts={SPEND} label="Spend by step: implement 62%, review 21%, design 12%, land 5%" />
    </Column>
  ),
  play: async ({ canvasElement }) => {
    const parts = [...canvasElement.querySelectorAll('[data-part]')].map((one) => one.getAttribute('data-part'));
    await expect(parts).toEqual(['implement', 'review', 'design', 'land']);
    const labels = [...canvasElement.querySelectorAll('[data-label]')].map((one) => one.getAttribute('data-label'));
    await expect(labels).toEqual(['implement', 'review', 'design', 'land', 'none']);
    await expect(canvasElement.querySelector('[role="img"]')?.getAttribute('aria-label')).toContain('implement 62%');
  },
};

/** The same at 360 px: the labels wrap into rows and nothing scrolls sideways. */
export const SplitBarNarrow: StoryObj<Sized> = {
  args: { width: 360 },
  render: SplitBarWide.render,
  play: async ({ canvasElement }) => {
    const rows = new Set([...canvasElement.querySelectorAll('[data-label]')].map((one) => Math.round(one.getBoundingClientRect().top)));
    await expect(rows.size, 'the labels wrap onto more than one row').toBeGreaterThan(1);
    await expect(columnScrolls(canvasElement)).toBe(false);
  },
};

/** The bars the compared chart drew, once its box has been measured. */
const barsOf = (canvas: HTMLElement) => canvas.querySelectorAll('[data-bar]');

/** The compared bars in a wide column: an ink bar over its hatched slot, a dashed tick for each row that has a window before. */
export const CompareBarsWide: StoryObj<Sized> = {
  args: { width: 720 },
  render: ({ width }) => (
    <Column width={width}>
      <CompareBars rows={STEPS} label="Runs by step, now against the window before" />
    </Column>
  ),
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(barsOf(canvasElement).length).toBe(STEPS.length));
    await expect(canvasElement.querySelectorAll('[data-before-tick]').length).toBe(STEPS.length - 1);
    await expect(canvasElement.querySelector('[data-bar="router"] [data-before-tick]')).toBeNull();
    await expect(canvasElement.querySelector('[role="group"]')?.getAttribute('aria-label')).toContain('Runs by step');
  },
};

/** The same at 360 px: six bars still fit, each with its name. */
export const CompareBarsNarrow: StoryObj<Sized> = {
  args: { width: 360 },
  render: CompareBarsWide.render,
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(barsOf(canvasElement).length).toBe(STEPS.length));
    await expect(columnScrolls(canvasElement)).toBe(false);
  },
};

/**
 * Names longer than their slots, as an agent's full name is: each is cut to its slot, the whole name kept in its title, and none
 * overlaps.
 */
export const CompareBarsLongNames: StoryObj<Sized> = {
  args: { width: 360 },
  render: ({ width }) => (
    <Column width={width}>
      <CompareBars
        rows={[
          { name: 'approve-candidates', now: 40, before: 35, figure: '40' },
          { name: 'implementation', now: 90, before: null, figure: '90' },
          { name: 'review-a-change', now: 60, before: 70, figure: '60' },
          { name: 'land', now: 20, before: 25, figure: '20' },
        ]}
        label="Runs by step, long names"
      />
    </Column>
  ),
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(barsOf(canvasElement).length).toBe(4));
    const names = [...canvasElement.querySelectorAll<SVGTextElement>('text:has(> title)')].map((one) => one.getBoundingClientRect());
    await expect(names.length).toBe(4);
    for (const [at, box] of names.entries()) {
      const next = names[at + 1];
      if (next) await expect(box.right, 'a name stops before the next begins').toBeLessThanOrEqual(next.left);
    }
    await expect(canvasElement.querySelector('text > title')?.textContent).toBe('approve-candidates');
  },
};

/** Twelve rows at 360 px: the chart's own box scrolls sideways and the column does not. */
export const CompareBarsMany: StoryObj<Sized> = {
  args: { width: 360 },
  render: ({ width }) => (
    <Column width={width}>
      <CompareBars rows={MANY} label="Runs by step, twelve steps" />
    </Column>
  ),
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(barsOf(canvasElement).length).toBe(MANY.length));
    const box = canvasElement.querySelector<HTMLElement>('[data-compare-bars]')!;
    await expect(box.scrollWidth).toBeGreaterThan(box.clientWidth);
    await expect(columnScrolls(canvasElement)).toBe(false);
  },
};

/** One labelled rule: its words, then the rule under them. */
const Rule = ({ words, children }: { words: string; children: ReactNode }) => (
  <div style={{ display: 'grid', gap: 6, marginBottom: 16 }}>
    <Body size="small" component="span" className="text-on-surface-variant">
      {words}
    </Body>
    {children}
  </div>
);

/** What a rule's fill and tick stand at, as the percentage they were written in. */
const standsAt = (canvas: HTMLElement, selector: string, edge: 'width' | 'left') =>
  [...canvas.querySelectorAll<HTMLElement>(selector)].map((one) => one.style[edge]);

/**
 * The rules a table row draws: a spend per try with no tick, memory from its reach to its peak with a tick at what it asks, and a
 * load rate against last week.
 */
const rules = ({ width }: Sized) => (
  <Column width={width}>
    <Rule words="Spend per try, $0.62 of $2">
      <RuleBar value={62} axis={200} />
    </Rule>
    <Rule words="Memory, peak 1.4 GB of 2 GB, asks 1 GB">
      <RuleBar value={900} reach={1400} tick={1000} axis={2000} />
    </Rule>
    <Rule words="Load rate, 70% against 50% last week">
      <RuleBar value={70} tick={50} axis={100} />
    </Rule>
  </Column>
);

/** The rules in a wide column. */
export const RuleBarsWide: StoryObj<Sized> = {
  args: { width: 640 },
  render: rules,
  play: async ({ canvasElement }) => {
    await expect(standsAt(canvasElement, '[data-fill]', 'width')).toEqual(['31%', '45%', '70%']);
    await expect(standsAt(canvasElement, '[data-tick]', 'left')).toEqual(['50%', '50%']);
    await expect(standsAt(canvasElement, '[data-reach]', 'width')).toEqual(['70%']);
  },
};

/** The rules at 360 px, as wide as their column. */
export const RuleBarsNarrow: StoryObj<Sized> = {
  args: { width: 360 },
  render: rules,
  play: async ({ canvasElement }) => {
    await expect(columnScrolls(canvasElement)).toBe(false);
    const track = canvasElement.querySelector<HTMLElement>('[data-rule-bar]')!;
    await expect(track.getBoundingClientRect().width).toBe(328);
  },
};

/** The checks' rows on a 0 to 30 minute axis, each in whole minutes: the median, then the slowest tenth. */
const RANGES: [string, number, number][] = [
  ['typecheck', 3, 6],
  ['lint', 2, 4],
  ['touched tests', 8, 18],
  ['whole suite', 14, 27],
];

/** The range bars as a table draws them, a name and its bar on each row. */
const ranges = ({ width }: Sized) => (
  <Column width={width}>
    {RANGES.map(([name, median, slowest]) => (
      <Rule key={name} words={`${name}, median ${median} min, slowest 10% ${slowest} min`}>
        <RangeBar median={median} slowest={slowest} axis={30} />
      </Rule>
    ))}
  </Column>
);

/** The range bars in a wide column, each ending in its cap. */
export const RangeBarsWide: StoryObj<Sized> = {
  args: { width: 640 },
  render: ranges,
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelectorAll('[data-cap]').length).toBe(RANGES.length);
    await expect(canvasElement.querySelectorAll('[data-past]').length).toBe(0);
    const first = canvasElement.querySelector<HTMLElement>('[data-range-bar] [data-bar]')!;
    await expect(first.style.width).toBe('10%');
  },
};

/** The range bars at 360 px. */
export const RangeBarsNarrow: StoryObj<Sized> = {
  args: { width: 360 },
  render: ranges,
  play: async ({ canvasElement }) => {
    await expect(columnScrolls(canvasElement)).toBe(false);
    await expect(canvasElement.querySelectorAll('[data-cap]').length).toBe(RANGES.length);
  },
};

/** A slowest tenth of 41 minutes on the 30-minute axis: the bar reaches the end of the axis, open, with no cap. */
export const RangeBarPast: StoryObj<Sized> = {
  args: { width: 360 },
  render: ({ width }) => (
    <Column width={width}>
      <Rule words="whole suite, median 22 min, slowest 10% 41 min">
        <RangeBar median={22} slowest={41} axis={30} />
      </Rule>
    </Column>
  ),
  play: async ({ canvasElement }) => {
    const bar = canvasElement.querySelector<HTMLElement>('[data-range-bar]')!;
    await expect(bar.hasAttribute('data-past')).toBe(true);
    await expect(canvasElement.querySelector('[data-cap]')).toBeNull();
    await expect(canvasElement.querySelector<HTMLElement>('[data-whisker]')?.style.width).toBe('26.7%');
  },
};
