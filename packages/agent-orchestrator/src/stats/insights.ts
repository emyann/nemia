/**
 * The Insights of the Stats overview: what four fixed rules find over a range and the same number of days just before it. `insightOf` is
 * the pure decision, one signal at a time, proved by `contracts/stats-insight.contract.ts`; `insightsOf` builds the signals from the
 * figures the overview already answers, keeps the strongest few of each rule and says each in words. No rule names a workflow, step, agent
 * or check.
 */
import type { StatsInsight } from 'objects';
import type { InsightBars, InsightOf, InsightSignal } from '../../contracts/stats-insight.contract.ts';
import { denialRowsOf } from './discipline.ts';
import { checkRowsOf, daysBetween, type Kept, type TryFact } from './stats.ts';

/** The bars each rule is judged by. */
export const INSIGHT_BARS: InsightBars = {
  minTries: 5,
  blockedPercent: 200,
  blockedRise: 50,
  minRuns: 3,
  slowerPercent: 150,
  minVerdicts: 5,
  failingPercent: 50,
  callsADay: 3,
  minCallRuns: 3,
};

/** How many Insights each rule keeps. */
const PER_RULE = 3;

/** An agent refused far more calls a try than before. */
const agentBlocked = (s: Extract<InsightSignal, { rule: 'agent-blocked-more' }>, bars: InsightBars) =>
  s.tries >= bars.minTries &&
  s.beforeTries > 0 &&
  100 * s.denied * s.beforeTries >= bars.blockedPercent * s.beforeDenied * s.tries &&
  100 * (s.denied * s.beforeTries - s.beforeDenied * s.tries) >= bars.blockedRise * s.tries * s.beforeTries;

/** Runs taking much longer than before. */
const runsSlower = (s: Extract<InsightSignal, { rule: 'runs-slower' }>, bars: InsightBars) =>
  s.runs >= bars.minRuns &&
  s.beforeRuns >= bars.minRuns &&
  s.timePerRun !== null &&
  s.beforeTimePerRun !== null &&
  s.beforeTimePerRun > 0 &&
  100 * s.timePerRun >= bars.slowerPercent * s.beforeTimePerRun;

/**
 * Whether one signal is an Insight, and its kind and action.
 * @param signal The figures of one agent, of the runs, of one step's checks or of one call.
 * @param bars The bars each rule is judged by.
 */
export const insightOf: InsightOf = (signal, bars) => {
  switch (signal.rule) {
    case 'agent-blocked-more':
      return agentBlocked(signal, bars) ? { kind: 'access', action: 'review-access' } : null;
    case 'runs-slower':
      return runsSlower(signal, bars) ? { kind: 'speed', action: 'see-runs' } : null;
    case 'checks-fail':
      return signal.verdicts >= bars.minVerdicts && 100 * signal.refused > bars.failingPercent * signal.verdicts
        ? { kind: 'quality', action: 'see-checks' }
        : null;
    default:
      return signal.count >= bars.callsADay * signal.days && signal.runs >= bars.minCallRuns
        ? { kind: 'access', action: signal.narrow ? 'allow' : 'review-access' }
        : null;
  }
};

/** A figure as the decision takes it: a whole number, at most 4,000,000,000 (`contracts/stats-insight.contract.ts`). */
const whole = (n: number) => Math.min(Math.round(n), 4_000_000_000);

/** A number with at most two decimals. */
const num = (n: number) => String(Number(n.toFixed(2)));

/** A UTC day as `Dec 6`. */
const dayWord = (day: string) =>
  `${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][Number(day.slice(5, 7)) - 1] ?? day.slice(5, 7)} ${Number(day.slice(8, 10))}`;

/** A duration in ms as `5h 06m`, `12m` or `45s`. */
function timeWord(ms: number) {
  const minutes = Math.round(ms / 60_000);
  if (minutes < 1) return `${Math.round(ms / 1000)}s`;
  if (minutes < 60) return `${minutes}m`;
  return `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, '0')}m`;
}

/** A share from 0 to 1 as `69%`. */
const shareWord = (share: number) => `${Math.round(share * 100)}%`;

/** A call that names what it ran, `Tool(what)`, as the runtime spells a refused call. */
const narrowCall = (call: string) => /\(.+\)$/.test(call);

/** What the overview hands the Insights: the kept facts of the range, and the figures it already answers. */
export type InsightsFrom = {
  range: Kept;
  from: string | null;
  to: string;
  prior: Kept | null;
  runs: { runs: number; timePerRun: number | null };
  previous: { runs: number; timePerRun: number | null } | null;
};

/** The tries whose refused calls were measured, and the calls they were refused. */
const deniedOf = (tries: readonly TryFact[]) => {
  const measured = tries.filter((t) => t.denied !== null);
  return { tries: measured.length, calls: measured.reduce((n, t) => n + (t.denied?.length ?? 0), 0) };
};

/** A try count or call count as the decision takes it: whole, and at most 1,000,000 (`contracts/stats-insight.contract.ts`). */
const tally = (n: number) => Math.min(n, 1_000_000);

/** An Insight and how strong it is, to keep the strongest. */
type Ranked = { strength: number; insight: StatsInsight };

/** Keeps the strongest few of one rule, strongest first, then by name. */
const strongest = (found: Ranked[]) =>
  found
    .sort((a, b) => b.strength - a.strength || (a.insight.finding < b.insight.finding ? -1 : 1))
    .slice(0, PER_RULE)
    .map((r) => r.insight);

/** The agents refused far more calls a try than before, judged on the tries whose refused calls were measured. */
function agentInsights(from: InsightsFrom, bars: InsightBars) {
  const found: Ranked[] = [];
  for (const agent of new Set(from.range.tries.flatMap((t) => (t.agent === null ? [] : [t.agent])))) {
    const now = deniedOf(from.range.tries.filter((t) => t.agent === agent));
    const was = deniedOf((from.prior?.tries ?? []).filter((t) => t.agent === agent));
    const verdict = insightOf(
      {
        rule: 'agent-blocked-more',
        tries: tally(now.tries),
        denied: tally(now.calls),
        beforeTries: tally(was.tries),
        beforeDenied: tally(was.calls),
      },
      bars,
    );
    if (verdict === null) continue;
    const rate = now.calls / now.tries;
    const before = was.calls / was.tries;
    const top = denialRowsOf(from.range.tries.filter((t) => t.agent === agent))[0];
    const mark = from.range.marks
      .filter((m) => m.kind === 'agent' && m.name === agent)
      .map((m) => m.day)
      .sort()
      .at(-1);
    const parts = [top ? `Most refused: ${top.call}, ${top.count} times.` : null, mark ? `Its agent changed on ${dayWord(mark)}.` : null];
    found.push({
      strength: rate - before,
      insight: {
        rule: 'agent-blocked-more',
        ...verdict,
        finding: `${agent} was refused ${num(rate)} calls a try, against ${num(before)} before.`,
        detail: [`Over ${now.tries} tries.`, ...parts.filter((x) => x !== null)].join(' '),
        agent,
        step: null,
        call: null,
      },
    });
  }
  return found;
}

/** The runs, where they took much longer than in the window before. */
function runsInsights(from: InsightsFrom, bars: InsightBars) {
  const now = from.runs.timePerRun;
  const was = from.previous?.timePerRun ?? null;
  const verdict = insightOf(
    {
      rule: 'runs-slower',
      runs: whole(from.runs.runs),
      timePerRun: now === null ? null : whole(now),
      beforeRuns: whole(from.previous?.runs ?? 0),
      beforeTimePerRun: was === null ? null : whole(was),
    },
    bars,
  );
  if (verdict === null || now === null || was === null) return [];
  return [
    {
      strength: now / was,
      insight: {
        rule: 'runs-slower' as const,
        ...verdict,
        finding: `Runs worked ${timeWord(now)} each, against ${timeWord(was)} before.`,
        detail: `${from.runs.runs} runs finished in the range, ${from.previous?.runs ?? 0} in the window before.`,
        agent: null,
        step: null,
        call: null,
      },
    },
  ];
}

/** The step whose checks refused most of its tries. */
function checksInsight(step: string, agent: string | null, own: readonly TryFact[], bars: InsightBars) {
  const refused = own.filter((t) => t.check === 'refused').length;
  const verdicts = refused + own.filter((t) => t.check === 'passed').length;
  const verdict = insightOf({ rule: 'checks-fail', verdicts: whole(verdicts), refused: whole(refused) }, bars);
  if (verdict === null) return null;
  const names = [
    ...new Set(
      checkRowsOf(own)
        .filter((c) => c.refused > 0)
        .map((c) => c.check),
    ),
  ];
  return {
    strength: refused / verdicts,
    insight: {
      rule: 'checks-fail',
      ...verdict,
      finding: `${step} had its checks refuse ${refused} of ${verdicts} tries (${shareWord(refused / verdicts)}).`,
      detail: names.length ? `Refusing: ${names.join(', ')}.` : 'No check is named in its record.',
      agent,
      step,
      call: null,
    },
  } satisfies Ranked;
}

/** The calls one step was refused many times. */
function callInsights(step: string, agent: string | null, own: readonly TryFact[], days: number, bars: InsightBars) {
  const found: Ranked[] = [];
  for (const row of denialRowsOf(own)) {
    const narrow = narrowCall(row.call);
    const verdict = insightOf(
      { rule: 'call-blocked-often', count: whole(row.count), runs: whole(row.runs), days: whole(days), narrow },
      bars,
    );
    if (verdict === null) continue;
    found.push({
      strength: row.count,
      insight: {
        rule: 'call-blocked-often',
        ...verdict,
        finding: `${row.call} was refused ${row.count} times in ${step}.`,
        detail: `In ${row.runs} runs over ${days} ${days === 1 ? 'day' : 'days'}, ${num(row.count / days)} a day.${narrow ? '' : ' It names nothing it ran, so review the access.'}`,
        agent,
        step,
        call: row.call,
      },
    });
  }
  return found;
}

/**
 * The Insights of the overview: at most three of each rule, in the order of the rules, strongest first.
 * @param from The kept facts and the figures the overview answers.
 * @param bars The bars each rule is judged by; `INSIGHT_BARS` where not given.
 */
export function insightsOf(from: InsightsFrom, bars: InsightBars = INSIGHT_BARS) {
  const days = from.from === null ? 1 : daysBetween(from.from, from.to).length;
  const byStep = new Map<string, TryFact[]>();
  for (const t of from.range.tries) {
    const key = JSON.stringify([t.step, t.agent]);
    byStep.set(key, [...(byStep.get(key) ?? []), t]);
  }
  const rows = [...byStep.values()].flatMap((own) => (own[0] ? [{ step: own[0].step, agent: own[0].agent, own }] : []));
  const checks = rows.flatMap((r) => checksInsight(r.step, r.agent, r.own, bars) ?? []);
  const calls = rows.flatMap((r) => callInsights(r.step, r.agent, r.own, days, bars));
  return [
    ...strongest(agentInsights(from, bars)),
    ...strongest(runsInsights(from, bars)),
    ...strongest(checks),
    ...strongest(calls),
  ] satisfies StatsInsight[];
}
