/**
 * What a waiting run's three tiles break down, each from the light answer's own numbers: where its wall time went, what each step cost,
 * and its tokens by kind. A breakdown adds up to its tile: its parts, then a last line for what no part covers, absent when that is
 * nothing. Pure.
 */
import type { RunTokens, Spent } from './api/judged.ts';
import type { RunClock, StepCost } from './api/runs.ts';
import { durationWords } from './duration.ts';
import { dollars } from 'ui/facts/money';

/** One line of a breakdown: what it counts, how much in the tile's own unit, how the page says it, and whether it says there is none. */
type BreakdownRow = { what: string; amount: number; said: string; none: boolean };

/** A tile's breakdown: its headline, its rows, which add up to what the foot says, and a closing note, empty for none. */
export type Breakdown = { head: string; rows: BreakdownRow[]; foot: string };

/**
 * `parts` in whole `unit`s that add up to `total` units: each part floored, then the units still owed handed one each to the parts
 * that lost the most by it, the earliest first among equals, to a millionth of a unit.
 * @param parts The amounts to share out, each in the caller's own unit (ms, dollars).
 * @param unit How much of that unit one whole unit is: 60000 for a minute of ms, 0.01 for a cent.
 * @param total How many whole units the shares add up to.
 */
export function shared(parts: readonly number[], unit: number, total: number) {
  const floors = parts.map((part) => Math.floor(part / unit));
  const owed = total - floors.reduce((sum, n) => sum + n, 0);
  const lost = (part: number, i: number) => Math.round((part / unit - floors[i]) * 1e6);
  const byLoss = parts.map((part, i) => ({ i, lost: lost(part, i) })).sort((a, b) => b.lost - a.lost || a.i - b.i);
  for (const { i } of byLoss.slice(0, Math.max(0, owed))) floors[i] += 1;
  return floors;
}

/** What a part of the clock says for `minutes` whole minutes of `ms`: `none`, or its minutes as the tile says them (`1h 05m`). */
const minutesSaid = (ms: number, minutes: number) => (ms <= 0 ? 'none' : durationWords(minutes * 60_000, 'minute'));

/** The whole minutes of `ms`, as a duration says them. */
const minutesOf = (ms: number) => Math.floor(Math.max(0, ms) / 60_000);

/** The rows of `parts`, each named with its ms, their minutes shared out to add up to `total`. */
const minuteRows = (parts: ReadonlyArray<[string, number]>, total: number) => {
  const minutes = shared(
    parts.map(([, ms]) => ms),
    60_000,
    total,
  );
  return parts.map(([what, ms], i) => ({ what, amount: ms, said: minutesSaid(ms, minutes[i]), none: ms <= 0 }));
};

/** The clock's last line: the time none of its other parts covers. */
export const CLOCK_REST = 'Everything else';

/**
 * Where a run's wall time went, or the mean run's: sessions, checks, the wait on a person, the wait for a slot, the wait on other
 * runs, the wait on a card, and a last line for the rest, these two absent when they are nothing. The rows' numbers add up to
 * `clock.wallMs`, which the foot says, and their minutes to its. The first two rows are the time at work: their minutes add up to its
 * whole minutes, and the waits share what is left of the wall's.
 *
 * `head` is verbatim what the tile or the cell this hangs under shows — the time at work — so the two can never disagree by a rounded
 * minute. The wall time is the foot and not the head: the rows are the wall's parts, and the figure above them is a part of it.
 * @param clock The run's clock: its wall time and each part of it, in ms.
 * @param head What the tile or the cell this hangs under shows, verbatim.
 * @param end How the foot ends after the wall time: since when it counts (`from Tue 13:32`), or that it is a mean (`on average`).
 */
export function clockBreakdown(clock: RunClock, head: string, end: string) {
  const worked = minutesOf(clock.sessionsMs + clock.checksMs);
  return {
    head,
    rows: [
      ...minuteRows(
        [
          ['Sessions at work', clock.sessionsMs],
          ['Checks running', clock.checksMs],
        ],
        worked,
      ),
      ...minuteRows(
        [
          ['Waiting on you', clock.personMs],
          ['Queued for a slot', clock.slotMs],
          ['Waiting on other runs', clock.runsMs],
          ...(clock.cardsMs === 0 ? [] : [['Waiting on a card', clock.cardsMs] as [string, number]]),
          ...(clock.restMs === 0 ? [] : [[CLOCK_REST, clock.restMs] as [string, number]]),
        ],
        minutesOf(clock.wallMs) - worked,
      ),
    ],
    foot: `Wall time ${durationWords(clock.wallMs, 'minute')}, ${end}.`,
  } satisfies Breakdown;
}

/** The cost's last line: what the run cost beyond its steps' own costs. */
export const COST_REST = 'Outside its steps';

/**
 * What each step cost, in the answer's order, `none measured` for a step no cost was measured of, and a last line for what the run cost
 * beyond its steps, absent under half a cent. The rows' dollars add up to the run's, and their cents to the tile's.
 * @param cost What the run cost, in the api's words and dollars.
 * @param steps What each step cost, in the answer's order, a step with no cost measured carrying null.
 */
export function costBreakdown(cost: Spent, steps: readonly StepCost[]) {
  const rest = cost.usd - steps.reduce((sum, step) => sum + (step.cost?.usd ?? 0), 0);
  const parts = [...steps.map((step) => ({ what: step.step, usd: step.cost?.usd ?? 0, run: step.cost !== null })), ...restOf(rest)];
  const cents = shared(
    parts.map((part) => part.usd),
    0.01,
    Math.round(cost.usd * 100),
  );
  return {
    head: `${cost.said} so far, by step`,
    rows: parts.map((part, i) => ({
      what: part.what,
      amount: part.usd,
      said: part.run ? dollars(cents[i] / 100) : 'none measured',
      none: !part.run,
    })),
    foot: cost.unmeasured > 0 ? 'A session that ended with no cost on it is counted in none of these.' : '',
  } satisfies Breakdown;
}

/** The cost's rest as a part, none under half a cent either way. */
const restOf = (usd: number) => (Math.abs(usd) < 0.005 ? [] : [{ what: COST_REST, usd, run: true }]);

/**
 * A count of tokens in three figures: `86`, `73.9k`, `4.10M`.
 * @param count The number of tokens.
 */
export function tokensSaid(count: number) {
  if (count < 1_000) return String(count);
  if (count < 999_500) return `${(count / 1_000).toPrecision(3)}k`;
  return `${(count / 1_000_000).toPrecision(3)}M`;
}

/** The tokens' last line: what the total counts beyond its kinds. */
export const TOKENS_REST = 'Counted in no kind';

/**
 * The counts a token breakdown reads: a run's own (`RunTokens`), or a sum of runs', with how many sessions
 * measured none, whose tokens are in no count.
 */
type TokenCounts = Pick<RunTokens, 'total' | 'input' | 'output' | 'cacheRead' | 'cacheWrite' | 'uncached' | 'unmeasured'>;

/** The kinds tokens are counted in: the four the harness bills apart, or in and out where a session gave no parts. */
function kindsOf(tokens: TokenCounts) {
  const { cacheWrite, uncached, cacheRead } = tokens;
  if (cacheWrite === null || uncached === null || cacheRead === null) {
    return [
      ['In', tokens.input],
      ['Out', tokens.output],
    ] satisfies Array<[string, number]>;
  }
  return [
    ['Written to the cache', cacheWrite],
    ['Uncached, in', uncached],
    ['Out', tokens.output],
    ['Read back from the cache', cacheRead],
  ] satisfies Array<[string, number]>;
}

/**
 * Tokens by kind, and a last line for what the total counts beyond them, absent when that is nothing. The rows' counts add up to
 * `tokens.total`, which the head says: after `cost`, the words of the dollars they are (`$5.63 for 4.10M tokens, …`), where the
 * breakdown hangs under a cost; else as counted (`4.10M counted, …`). Where a session measured none, the head's counts are the least
 * they were, said with `≥` as a cost is, and the foot says why. No dollars per kind: the harness prices a session whole.
 * @param tokens The counts to break down.
 * @param cost The words of the dollars the tokens are, or undefined where the breakdown hangs under no cost.
 */
export function tokensBreakdown(tokens: TokenCounts, cost?: string) {
  const kinds = kindsOf(tokens);
  const rest = tokens.total - kinds.reduce((sum, [, count]) => sum + count, 0);
  const parts = rest === 0 ? kinds : [...kinds, [TOKENS_REST, rest] as [string, number]];
  const fresh = tokens.cacheRead === null ? null : tokens.total - tokens.cacheRead;
  const least = tokens.unmeasured > 0 ? '≥' : '';
  const total =
    cost === undefined ? `${least}${tokensSaid(tokens.total)} counted` : `${cost} for ${least}${tokensSaid(tokens.total)} tokens`;
  return {
    head: `${total}${fresh === null ? '' : `, ${least}${tokensSaid(fresh)} of them new`}`,
    rows: parts.map(([what, count]) => ({ what, amount: count, said: tokensSaid(count), none: count === 0 })),
    foot: [
      'Each kind is billed at its own rate, reads from the cache at the lowest.',
      ...(least ? ['A session measured no tokens: these are the least they were.'] : []),
    ].join(' '),
  } satisfies Breakdown;
}
