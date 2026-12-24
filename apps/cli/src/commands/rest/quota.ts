/**
 * The subscription's quota as the api reads it (`nemia daemon --include quota`, `server.daemon`): a line a window with its used share and
 * when it resets, or the api's own sentence why there is none, followed by the last reading that had windows where the api keeps one.
 */
import type { Quota, QuotaWindow } from 'objects';

/**
 * A window as a line says it: its label, its used share whole, when it resets, and the mark where it is past the board's; a window
 * that reset since the reading (`reset`), as the board says it, not read since, its share the window before's, and never marked.
 * @param w The window, as the api answers it.
 * @param markAt The percent of a window at which the board marks it.
 */
const windowLine = (w: QuotaWindow, markAt: number) => {
  const used = `${Math.round(w.usedPercentage)}%`;
  if (w.reset) return `  ${w.label}: reset ${w.resetsAt ?? 'since the reading'}, not read since (${used} used of the window before)`;
  return (
    `  ${w.label}: ${used} used, ` +
    (w.resetsAt === null ? 'no reset given' : `resets ${w.resetsAt}`) +
    (w.marked ? `, past ${markAt}%` : '')
  );
};

/**
 * The quota's lines: fresh, when it was read, or heard by a session, and a line a window; else the api's sentence, then the last
 * reading's windows under the time it was asked, where the api keeps one. A reading the api says is old (`stale`) is said so by its time.
 * @param read The quota the api answers.
 */
export const quotaLines = (read: Quota) => {
  const old = read.stale ? ', old: sessions ran since' : '';
  if (read.state === 'fresh')
    return [
      `the quota${read.subscription === null ? '' : ` of ${read.subscription}`}, ${read.heard ? `heard from a session at ${read.heard.at}` : `read at ${read.askedAt ?? 'an unknown time'}`}${old}:`,
      ...read.windows.map((w) => windowLine(w, read.markAt)),
    ];
  return [
    read.said ?? read.state,
    ...(read.last === null
      ? []
      : [`the last reading, at ${read.last.askedAt}${old}:`, ...read.last.windows.map((w) => windowLine(w, read.markAt))]),
  ];
};
