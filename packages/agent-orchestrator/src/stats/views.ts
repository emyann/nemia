/**
 * The views of the stats, one for each tab of a factory's Stats page and a light headline (`statsViewOf`): each reads the same kept facts
 * as the whole read (`statsOf`) and computes only what it answers, over the range and over the same number of days just before it
 * (`window.ts`), with no tallies. A figure of the window before is null where that window counted nothing, so it shows no change. Every row
 * is keyed by the names the facts carry. Pure.
 */
import { medianOf, p90Of } from '../costs/index.ts';
import { healthOf, type Health } from '../series/series.ts';
import { denialRowsOf, inLoadOrder, ruleRowsOf, skillRowsOf } from './discipline.ts';
import {
  checkRowsOf,
  daysBetween,
  headlineOf,
  keptOf,
  knownSum,
  mean,
  statsOf,
  sessionsKept,
  stepRowsOf,
  within,
  type Facts,
  type Kept,
  type StatsQuery,
  type TryFact,
} from './stats.ts';
import type { IdleView } from './idle.ts';
import { insightsOf } from './insights.ts';
import { memoryOf } from './memory.ts';
import { beforeOf, daysBefore } from './window.ts';

/** A query of the runs' facts: every view but the idle time, which is read off rows of its own (`idle.verb.ts`). */
type RunsQuery = Omit<StatsQuery, 'view'> & { readonly view?: Exclude<StatsQuery['view'], 'idle'> };

/** How many calls a row of a view keeps. */
const CALLS_KEPT = 5;

/** The tries of `tries` in groups, by the key each has, in the order met. */
function grouped(tries: readonly TryFact[], keyOf: (t: TryFact) => unknown) {
  const groups = new Map<string, [TryFact, ...TryFact[]]>();
  for (const t of tries) {
    const key = JSON.stringify(keyOf(t));
    const was = groups.get(key);
    if (was) was.push(t);
    else groups.set(key, [t]);
  }
  return groups;
}

/** The distinct values, sorted. */
const distinct = (names: readonly string[]) => [...new Set(names)].sort();

/** What a try's skills were, as the skill rows read them. */
const skillTryOf = (t: TryFact) => ({ offered: t.offered?.map((o) => o.skill) ?? null, skills: t.skills, due: t.due });

/** The share of a check's verdicts that refused, from 0 to 1. */
const shareRefused = (tries: readonly TryFact[]) => tries.filter((t) => t.check === 'refused').length / tries.length;

/** What the range and the window before hold: the kept facts of each, the days, and the window's days where the range has a first day. */
type Frame = { kept: Kept; range: Kept; prior: Kept | null; window: { from: string; to: string } | null; from: string | null; to: string };

/**
 * The figures of a row of the window before, null as a whole where the row itself had no try there (`beforeOf`): a row new to the
 * range shows no change, though other rows counted in that window.
 * @param tries How many tries the row had in the window before.
 * @param figures The row's figures of that window.
 */
const beforeRow = <R extends Record<string, number | null>>(tries: number, figures: R) =>
  beforeOf({ runs: 0, tries }, 0) === null ? null : figures;

/** The tries of the window before that have `key` by `keyOf`: none where there is no window. */
const priorOf = (frame: Frame, keyOf: (t: TryFact) => unknown, key: string) =>
  (frame.prior?.tries ?? []).filter((t) => JSON.stringify(keyOf(t)) === key);

/** A step's and agent's key. */
const stepKey = (t: TryFact) => [t.step, t.agent];
/** An agent's key. */
const agentKey = (t: TryFact) => t.agent;

/** The marks of the range, as a view says them. */
const marksOf = (frame: Frame) => frame.range.marks.map(({ day, kind, name, run, since }) => ({ day, kind, name, run, since }));

/** A headline for each day from the window before through the range, none where the range has no first day. */
function daysOf(frame: Frame) {
  const first = frame.window?.from ?? frame.from;
  if (first === null) return [];
  const span = within(frame.kept, first, frame.to);
  return daysBetween(first, frame.to).map((day) => ({ day, ...headlineOf(within(span, day, day)) }));
}

/** The headline of the range and of the window before it, null where that counted nothing, and a headline each day. */
function overviewHeadlinesOf(frame: Frame) {
  return {
    range: headlineOf(frame.range),
    previous:
      frame.prior === null || beforeOf({ runs: frame.prior.runs.length, tries: frame.prior.tries.length }, 0) === null
        ? null
        : headlineOf(frame.prior),
    days: daysOf(frame),
  };
}

/**
 * The overview: the range and the window before as headlines, a headline a day, a row per step and per agent, the marks, the Insights
 * (`insights.ts`) and the quota.
 */
function overviewOf(frame: Frame, health: Health) {
  const { range, previous, days } = overviewHeadlinesOf(frame);
  const agents = [...grouped(frame.range.tries, agentKey)].map(([key, of]) => ({
    agent: of[0].agent,
    tries: of.length,
    deniedPerTry: mean(of.map((t) => t.denied?.length ?? null)),
    before:
      beforeRow(priorOf(frame, agentKey, key).length, {
        deniedPerTry: mean(priorOf(frame, agentKey, key).map((t) => t.denied?.length ?? null)),
      })?.deniedPerTry ?? null,
  }));
  return {
    range,
    previous,
    days,
    steps: stepRowsOf(frame.range.tries).map(({ step, agent, tries, costUsd, checks }) => ({ step, agent, tries, costUsd, checks })),
    agents,
    marks: marksOf(frame),
    insights: insightsOf({ range: frame.range, prior: frame.prior, from: frame.from, to: frame.to, runs: range, previous }),
    quota: health.quota,
    factory: null,
  };
}

/** The facts of `kept` that are of `factory`. */
const ofFactory = (kept: Kept, factory: string) =>
  ({
    runs: kept.runs.filter((r) => r.factory === factory),
    tries: kept.tries.filter((t) => t.factory === factory),
    marks: [],
  }) satisfies Kept;

/**
 * The factories view: the headline over every fact kept, and a row per factory found in the range or the window before it, most spent
 * first (a factory whose spend was not measured last, then by name), with the machine's health.
 */
function factoriesOf(frame: Frame, health: Health) {
  const { range, previous, days } = overviewHeadlinesOf(frame);
  const names = distinct(
    [frame.range, frame.prior ?? { runs: [], tries: [] }].flatMap((k) => [...k.runs, ...k.tries].map((f) => f.factory)),
  );
  const factories = names
    .map((factory) => {
      const mine = ofFactory(frame.range, factory);
      const was = frame.prior === null ? null : ofFactory(frame.prior, factory);
      return {
        factory,
        range: headlineOf(mine),
        before: was === null || beforeOf({ runs: was.runs.length, tries: was.tries.length }, 0) === null ? null : headlineOf(was),
      };
    })
    .filter((row) => row.range.runs > 0 || row.range.tries > 0 || row.before !== null)
    .sort((a, b) => (b.range.spentUsd ?? -1) - (a.range.spentUsd ?? -1) || (a.factory < b.factory ? -1 : a.factory > b.factory ? 1 : 0));
  return {
    range,
    previous,
    days,
    factories,
    machine: health,
  };
}

/** The steps view: a row per step and agent, with its workflows, its calls refused, its checks, its memory and the window before. */
function stepsOf(frame: Frame) {
  return [...grouped(frame.range.tries, stepKey)].map(([key, of]) => {
    const memory = of.flatMap((t) => (t.memory === undefined ? [] : [t.memory]));
    const was = priorOf(frame, stepKey, key);
    return {
      step: of[0].step,
      agent: of[0].agent,
      workflows: distinct(of.map((t) => t.workflow)),
      tries: of.length,
      costUsd: knownSum(of.map((t) => t.costUsd)),
      costTries: of.filter((t) => t.costUsd !== null).length,
      ranMs: knownSum(of.map((t) => t.ranMs)),
      gateWaitMs: mean(of.map((t) => t.gateWaitMs)),
      checks: {
        passed: of.filter((t) => t.check === 'passed').length,
        refused: of.filter((t) => t.check === 'refused').length,
        unfinished: of.filter((t) => t.check === 'unfinished').length,
      },
      deniedPerTry: mean(of.map((t) => t.denied?.length ?? null)),
      denials: denialRowsOf(of)
        .slice(0, CALLS_KEPT)
        .map(({ call, count, runs }) => ({ call, count, runs })),
      checkRows: checkRowsOf(of).map(({ workflow, check, count, medianMs, p90Ms, refused }) => ({
        workflow,
        check,
        count,
        medianMs,
        p90Ms,
        refused,
      })),
      memory: memory.length ? memoryOf(memory) : null,
      before: beforeRow(was.length, {
        tries: was.length,
        costUsd: knownSum(was.map((t) => t.costUsd)),
        ranMs: knownSum(was.map((t) => t.ranMs)),
        gateWaitMs: mean(was.map((t) => t.gateWaitMs)),
        deniedPerTry: mean(was.map((t) => t.denied?.length ?? null)),
      }),
    };
  });
}

/** The agents view: a row per agent, with the steps it fills, its calls refused and their commands, its skills and the window before. */
function agentsOf(frame: Frame) {
  return [...grouped(frame.range.tries, agentKey)].map(([key, of]) => {
    const was = priorOf(frame, agentKey, key);
    return {
      agent: of[0].agent,
      steps: distinct(of.map((t) => t.step)),
      tries: of.length,
      costUsd: knownSum(of.map((t) => t.costUsd)),
      deniedPerTry: mean(of.map((t) => t.denied?.length ?? null)),
      skillsPerTry: mean(of.map((t) => t.skills?.length ?? null)),
      denials: denialRowsOf(of).slice(0, CALLS_KEPT),
      skills: inLoadOrder(skillRowsOf(of.map(skillTryOf))).map(({ skill, tries, offered }) => ({ skill, tries, offered })),
      before: beforeRow(was.length, {
        tries: was.length,
        costUsd: knownSum(was.map((t) => t.costUsd)),
        deniedPerTry: mean(was.map((t) => t.denied?.length ?? null)),
        skillsPerTry: mean(was.map((t) => t.skills?.length ?? null)),
      }),
    };
  });
}

/** The skills view: a row per skill over every step, with its rules and the window before. */
function skillsOf(frame: Frame) {
  const tries = frame.range.tries;
  const rules = ruleRowsOf(tries);
  const was = skillRowsOf((frame.prior?.tries ?? []).map(skillTryOf));
  return inLoadOrder(skillRowsOf(tries.map(skillTryOf))).map((row) => {
    const named = tries.filter((t) => t.offered?.some((o) => o.skill === row.skill) || t.skills?.includes(row.skill));
    const cost = named
      .filter((t) => t.offered?.some((o) => o.skill === row.skill))
      .at(-1)
      ?.offered?.find((o) => o.skill === row.skill);
    const prior = was.find((p) => p.skill === row.skill);
    return {
      skill: row.skill,
      steps: distinct(named.map((t) => t.step)),
      offered: row.offered,
      loaded: row.tries,
      loads: row.count,
      loadRate: row.offered === null || row.offered === 0 ? null : row.tries / row.offered,
      listed: cost?.listed ?? null,
      perTurn: cost?.perTurn ?? null,
      rules: rules.filter((r) => r.skill === row.skill).map(({ rule, says, kept, broken }) => ({ rule, says, kept, broken })),
      before: beforeRow(
        (frame.prior?.tries ?? []).filter((x) => x.offered?.some((o) => o.skill === row.skill) || x.skills?.includes(row.skill)).length,
        { offered: prior?.offered ?? null, loaded: prior?.tries ?? 0 },
      ),
    };
  });
}

/** The checks view: a row per check of each step, and one per step for all of its checks together, each against the window before. */
function checksOf(frame: Frame) {
  const named = (tries: readonly TryFact[]) => checkRowsOf(tries).map((r) => ({ ...r, check: r.check as string | null }));
  const together = (tries: readonly TryFact[]) =>
    [
      ...grouped(
        tries.filter((t) => t.check === 'passed' || t.check === 'refused'),
        (t) => [t.workflow, t.step],
      ),
    ].map(([, of]) => {
      const ms = of.flatMap((t) => (t.checkMs === null ? [] : [t.checkMs]));
      return {
        workflow: of[0].workflow,
        step: of[0].step,
        check: null as string | null,
        count: of.length,
        medianMs: medianOf(ms),
        p90Ms: p90Of(ms),
        refused: shareRefused(of),
      };
    });
  const prior = [...named(frame.prior?.tries ?? []), ...together(frame.prior?.tries ?? [])];
  return [...named(frame.range.tries), ...together(frame.range.tries)].map((row) => {
    const was = prior.find((p) => p.workflow === row.workflow && p.step === row.step && p.check === row.check);
    return { ...row, before: beforeRow(was?.count ?? 0, { count: was?.count ?? 0, refused: was?.refused ?? null }) };
  });
}

/**
 * The stats of a store's facts for a query, as one view (`query.view`; the whole read, `statsOf`, where it names none): the headline, or a
 * tab of the Stats page, over the range (`from` to `to`, as `statsOf` keeps them) and the same number of days just before it, each row's
 * figure of that window null where it counted nothing, and no tallies. `healthOver` is read only by the overview, for its quota
 * windows, and by the factories view, for the machine.
 * @param facts The store's facts and marks.
 * @param query The view, the keys filtered on and the days kept.
 * @param now The time the stats are as of.
 * @param unreadable The runs left out because a journal of them does not read; none where not given.
 * @param healthOver The system's health over the days answered; none kept where not given.
 * @param taken Whether the run of that id is kept, of the query's selectors; every run where not given.
 */
export function statsViewOf(
  facts: Facts,
  query: RunsQuery,
  now: Date,
  unreadable: readonly string[] = [],
  healthOver: (from: string | null, to: string) => Health = () => healthOf([]),
  taken: (run: string) => boolean = () => true,
) {
  if ((query.view ?? 'all') === 'all') return statsOf(facts, query, now, unreadable, healthOver, taken);
  const { kept, filters, from, to } = keptOf(facts, query, now, taken);
  const window = from === null ? null : daysBefore(from, to);
  const frame: Frame = {
    kept,
    range: within(kept, from ?? '0000-00-00', to),
    prior: window === null ? null : within(kept, window.from, window.to),
    window,
    from,
    to,
  };
  const head = { from, to, filters, unreadable: [...unreadable] };
  const compared = { ...head, before: window };
  switch (query.view ?? 'all') {
    case 'headline':
      return { view: 'headline' as const, ...head, total: headlineOf(frame.range), marks: marksOf(frame) };
    case 'overview':
      return { view: 'overview' as const, ...compared, ...overviewOf(frame, healthOver(from, to)) };
    case 'factories':
      return { view: 'factories' as const, ...compared, ...factoriesOf(frame, healthOver(from, to)) };
    case 'steps':
      return { view: 'steps' as const, ...compared, steps: stepsOf(frame), sessions: sessionsKept(facts, query, from, to) };
    case 'agents':
      return { view: 'agents' as const, ...compared, agents: agentsOf(frame), marks: marksOf(frame) };
    case 'skills':
      return { view: 'skills' as const, ...compared, skills: skillsOf(frame), marks: marksOf(frame) };
    default:
      return { view: 'checks' as const, ...compared, checks: checksOf(frame) };
  }
}

/** What a read of the stats answers: the whole read, the one view asked, or the idle time. */
export type StatsAnswer = NonNullable<ReturnType<typeof statsViewOf>> | IdleView;
