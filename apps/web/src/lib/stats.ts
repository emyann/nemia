/**
 * The words and the pure deciders of a factory's Stats page: the UTC day an instant falls on, the days a range holds, how a number card
 * says its change, and the tabs and ranges the address keeps. `utcDayOf`, `statsRangeOf`, `rangeOfDays` and `changeOf` are proved
 * by `contracts/stats-range.contract.ts`.
 */
import type { StatsActivity, StatsView } from 'objects';
import type { Change, ChangeOf, RangeOfDays, StatsRange, StatsRangeOf, UtcDayOf } from '../../contracts/stats-range.contract.ts';

export type { StatsRange };

/** The milliseconds of one UTC day. */
const DAY_MS = 86_400_000;

/** What each tab of the page is handed: the factory, the range and its days, and the key of the row the address selects. */
export type StatsTabProps = { factory: string; range: StatsRange; span: { from: string; to: string }; row: string | undefined };

/** The tabs of the page, in their order; the first is the default and is left out of the address. */
export const STATS_TABS = ['overview', 'steps', 'agents', 'skills', 'checks'] as const satisfies readonly StatsView[];

/** A tab of the page. */
export type StatsTab = (typeof STATS_TABS)[number];

/** The ranges of the page, in days; the first is the default and is left out of the address. */
export const STATS_RANGES = [7, 14, 30] as const satisfies readonly StatsRange[];

/** What a blocked action is, on the hover of its label. */
export const BLOCKED_MEANS = 'Tool calls its permissions refused.';

/** What each range is called on its button, and how a line says the window now and the window before it. */
export const RANGE_WORDS = {
  7: { label: 'Week', noun: 'week', now: 'this week', before: 'last week' },
  14: { label: '2 weeks', noun: '2 weeks', now: 'the last 2 weeks', before: 'the 2 weeks before' },
  30: { label: 'Month', noun: 'month', now: 'the last 30 days', before: 'the 30 days before' },
} as const satisfies Record<StatsRange, { label: string; noun: string; now: string; before: string }>;

/**
 * The UTC day an instant falls on, as whole days since the Unix epoch.
 * @public tsverify proves it through this export.
 * @param ms The instant, in ms since the epoch.
 */
export const utcDayOf: UtcDayOf = (ms) => Math.floor(ms / DAY_MS);

/**
 * The days a range holds, today included.
 * @public tsverify proves it through this export.
 * @param today The UTC day it is.
 * @param range How many days the range holds.
 */
export const statsRangeOf: StatsRangeOf = (today, range) => ({ from: today - range + 1, to: today });

/**
 * The range of the page an answer's days are, or null where they are of none.
 * @param days The first and last day the answer holds, both included, in whole UTC days since the epoch.
 */
export const rangeOfDays: RangeOfDays = (days) => {
  const long = days.to - days.from + 1;
  return long === 7 || long === 14 || long === 30 ? long : null;
};

/**
 * How a number card says its change against the figure before.
 * @param now The figure now, or null for none.
 * @param before The figure before, or null for none.
 */
export const changeOf: ChangeOf = (now, before) => {
  if (now === null || before === null || before <= 0) return { kind: 'none' };
  if (now >= 2 * before) return { kind: 'times', tenths: Math.floor((20 * now + before) / (2 * before)) };
  return { kind: 'percent', percent: Math.floor((200 * (now - before) + before) / (2 * before)) };
};

/**
 * A UTC day as the api writes one, YYYY-MM-DD.
 * @param day The UTC day, in whole days since the epoch.
 */
export const dayString = (day: number) => new Date(day * DAY_MS).toISOString().slice(0, 10);

/**
 * The days a range reads, as the api's `from` and `to`, worked out from the clock.
 * @param nowMs The instant it is, in ms since the epoch.
 * @param range How many days the range holds.
 */
export function statsSpanOf(nowMs: number, range: StatsRange) {
  const { from, to } = statsRangeOf(utcDayOf(nowMs), range);
  return { from: dayString(from), to: dayString(to) };
}

/**
 * The question Review access asks about an agent: which of its blocked actions to allow, the narrowest permission for each.
 * @param agent The agent whose blocked actions are asked about.
 */
export function reviewAccessQuestion(agent: string) {
  return `Propose the narrowest permissions for ${agent}'s blocked actions.`;
}

/**
 * The question an insight's Allow or Review access asks: Allow asks about its narrow call, Review access about a bare call where
 * it names one, else about its agent's or its step's blocked actions.
 * @param insight The insight the button sits on.
 */
export function accessQuestionOf(insight: { action: string; agent: string | null; step: string | null; call: string | null }) {
  const who = insight.agent ?? (insight.step === null ? 'the agent' : `the ${insight.step} step`);
  if (insight.call === null) return reviewAccessQuestion(who);
  const where = insight.step === null ? '' : ` in ${insight.step}`;
  if (insight.action !== 'allow') {
    return `${who} is often blocked from ${insight.call}${where}. Narrowest permission?`;
  }
  return `Should ${who} be allowed ${insight.call}${where}? Propose the narrowest permission.`;
}

/** What each reason a factory sits idle for is called, and what one that is not obvious means, on its hover. */
export const IDLE_WORDS = {
  empty: { word: 'Nothing queued', means: undefined },
  person: { word: 'Waiting on you', means: undefined },
  outside: { word: 'Waiting outside', means: 'Waiting on CI, a program or another run.' },
  held: { word: 'Held', means: 'Nemia is paused, or short of memory.' },
} as const satisfies Record<Exclude<StatsActivity, 'busy'>, { word: string; means: string | undefined }>;

/**
 * A share as a figure says it, in whole percents: `15%`, `under 1%` for one that would read as none, `—` where nothing was measured.
 * @param share The share, from 0 to 1, or null for none.
 */
export function shareWords(share: number | null) {
  if (share === null) return '—';
  return share > 0 && share < 0.01 ? 'under 1%' : `${Math.round(share * 100)}%`;
}

/**
 * A share in tenths of a percent, for its change: null staying null.
 * @param share The share, from 0 to 1, or null for none.
 */
export const permille = (share: number | null | undefined) => (share == null ? null : Math.round(share * 1000));

/**
 * A change in the words a card says: `+22%`, `-48%`, `×2.2`, and null where there is none to say.
 * @param change The change `changeOf` worked out.
 */
export function changeWords(change: Change) {
  if (change.kind === 'none') return null;
  if (change.kind === 'times') return `×${(change.tenths / 10).toFixed(1)}`;
  return `${change.percent > 0 ? '+' : ''}${change.percent}%`;
}
