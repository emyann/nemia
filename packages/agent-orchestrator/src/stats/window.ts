/**
 * The window a stats view compares its range with: the same number of UTC days just before the range, both ends included, and a figure of
 * that window kept only where it counted something, so a figure with nothing counted before it shows no change rather than a change from
 * zero. Each decision is typed by its contract (`contracts/stats-window.contract.ts`). Pure.
 */
import type { BeforeOf, WindowBeforeOf } from '../../contracts/stats-window.contract.ts';

const DAY_MS = 86_400_000;

/**
 * The whole UTC day number of a day, its days since the Unix epoch.
 * @param day A day, `YYYY-MM-DD`.
 */
export const dayNumberOf = (day: string) => Date.parse(`${day}T00:00:00Z`) / DAY_MS;

/**
 * The day, `YYYY-MM-DD`, of a UTC day number.
 * @param n A whole day number (`dayNumberOf`).
 */
export const dayNamed = (n: number) => new Date(n * DAY_MS).toISOString().slice(0, 10);

/**
 * The window a range of UTC day numbers is compared with: the same number of days just before it. Typed by its contract.
 * @param from The first day number of the range.
 * @param to The last day number of the range.
 * @public Read by tsverify, which proves its contract.
 */
export const windowBeforeOf: WindowBeforeOf = (from, to) => ({ from: from - (to - from + 1), to: from - 1 });

/**
 * A figure of the window before: the figure where the window counted a run or a try, else null. Typed by its contract.
 * @param counted What the window before counted: its runs finished and its tries ended.
 * @param figure The figure the window measured, null where nothing measured it.
 * @public Read by tsverify, which proves its contract.
 */
export const beforeOf: BeforeOf = (counted, figure) => (counted.runs === 0 && counted.tries === 0 ? null : figure);

/**
 * The days of the window before a range of days, both ends included.
 * @param from The first day of the range, `YYYY-MM-DD`.
 * @param to The last day of the range, `YYYY-MM-DD`.
 */
export function daysBefore(from: string, to: string) {
  const window = windowBeforeOf(dayNumberOf(from), dayNumberOf(to));
  return { from: dayNamed(window.from), to: dayNamed(window.to) };
}
