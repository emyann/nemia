/**
 * The window a stats view compares its range with (agent-orchestrator, src/stats/window.ts, `windowBeforeOf` and `beforeOf`): the same
 * number of UTC days just before the range, both ends included, and a figure of that window kept only where the window counted
 * something, so a figure with nothing counted before it shows no change rather than a change from zero.
 *
 * Days are whole UTC day numbers (days since the Unix epoch, `Date.parse(day) / 86_400_000`): the code turns `YYYY-MM-DD` into one and
 * back, so the laws hold of the arithmetic and not of a calendar.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** A range of UTC day numbers, both ends included. */
export type DayWindow = { readonly from: number; readonly to: number };

/** Whether a number is a whole day. */
const whole = (n: number) => Number.isInteger(n);

/** Whether a number is a whole day within 250,000 days of the epoch (far past any date a store holds), so the arithmetic is exact. */
const near = (n: number) => whole(n) && Math.abs(n) <= 250_000;

const windowBeforeSpec = spec<(from: number, to: number) => DayWindow>({
  requires: ({ input: [from, to] }) => near(from) && near(to) && from <= to,
  ensures: {
    endsTheDayBefore: {
      description: 'The window before ends on the day just before the range begins',
      condition: ({ input: [from], output }) => output.to === from - 1,
    },
    asLongAsTheRange: {
      description: 'The window before spans as many days as the range, both ends included',
      condition: ({ input: [from, to], output }) => output.to - output.from === to - from,
    },
    wholeDays: {
      description: 'The window before begins and ends on whole days',
      condition: ({ output }) => whole(output.from) && whole(output.to),
    },
  },
});

/** The window a range of UTC days is compared with: the same number of days just before it. */
export type WindowBeforeOf = Implementation<typeof windowBeforeSpec>;

/** What a window counted: its runs finished and its tries ended. */
export type Counted = { readonly runs: number; readonly tries: number };

const beforeSpec = spec<(counted: Counted, figure: number | null) => number | null>({
  requires: ({ input: [counted, figure] }) =>
    near(counted.runs) && near(counted.tries) && counted.runs >= 0 && counted.tries >= 0 && (figure === null || !Number.isNaN(figure)),
  ensures: {
    nothingCountedIsNoFigure: {
      description: 'A window before that counted no run and no try has no figure to compare with: null, never 0',
      condition: ({ input: [counted], output }) => counted.runs > 0 || counted.tries > 0 || output === null,
    },
    somethingCountedKeepsTheFigure: {
      description: 'A window before that counted a run or a try keeps its figure as measured, null where nothing measured it',
      condition: ({ input: [counted, figure], output }) => (counted.runs === 0 && counted.tries === 0) || output === figure,
    },
  },
});

/** A figure of the window before, as a view answers it: the figure where the window counted something, else null. */
export type BeforeOf = Implementation<typeof beforeSpec>;
