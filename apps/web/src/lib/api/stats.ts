/**
 * What the first card's cost line, an agent page's history, the Stats page across factories and a factory's Stats page read of
 * `GET /api/stats`: its light `headline` view, its `factories` view, one view for each tab, and the idle time.
 */
import { queryOptions } from '@tanstack/react-query';
import type { Schema } from 'effect';
import { StatsAgents, StatsChecks, StatsFactories, StatsHeadlineView, StatsIdle, StatsOverview, StatsSkills, StatsSteps } from 'objects';
import { pace } from '@/lib/feed';
import { dayString, utcDayOf, type StatsTab } from '@/lib/stats';
import { decoded } from './read.ts';
import { call, read } from './objects.ts';

/**
 * What this store measured of the merged runs of `workflow`, every factory's, by the label every run carries (`workflow=<name>`).
 * @param workflow The workflow's name.
 */
export const workflowStatsQuery = (workflow: string) =>
  queryOptions({
    queryKey: ['stats', 'workflow', workflow],
    queryFn: () =>
      call((c) => c.server.stats({ query: { view: 'headline' } }), read(StatsHeadlineView, { selector: `workflow=${workflow}` })).then(
        (stats) => decoded('GET /api/stats', StatsHeadlineView, stats).total,
      ),
  });

/**
 * The changes the stats marked for one agent of one factory: the days its file, its steps or its skills changed on.
 * @param agent The agent's name.
 * @param factory The factory the stats are kept to.
 */
export const agentMarksQuery = (agent: string, factory: string) =>
  queryOptions({
    queryKey: ['stats', 'agent', factory, agent],
    queryFn: () =>
      call((c) => c.server.stats({ query: { view: 'headline', agent, ofFactory: factory } }), read(StatsHeadlineView)).then(
        (stats) => decoded('GET /api/stats', StatsHeadlineView, stats).marks,
      ),
  });

/** The Schema of each tab's view. */
const VIEWS = { overview: StatsOverview, steps: StatsSteps, agents: StatsAgents, skills: StatsSkills, checks: StatsChecks } as const;

/**
 * What one tab of a factory's Stats page reads: its own view over the range, one query for each view and range.
 * @param view The tab, which is the view asked.
 * @param factory The factory the stats are kept to.
 * @param span The first and last UTC day of the range, as YYYY-MM-DD.
 * @param span.from The first day.
 * @param span.to The last day.
 * @param filter What the read is kept to, where it is.
 * @param filter.agent Only this agent's row.
 */
export const statsViewQuery = <V extends StatsTab>(
  view: V,
  factory: string,
  span: { from: string; to: string },
  filter: { agent?: string } = {},
) => {
  const schema = VIEWS[view] as unknown as Schema.Decoder<(typeof VIEWS)[V]['Type']>;
  return queryOptions({
    queryKey: ['stats', 'view', factory, view, span.from, span.to, ...(filter.agent === undefined ? [] : [filter.agent])],
    queryFn: () =>
      call((c) => c.server.stats({ query: { view, ofFactory: factory, from: span.from, to: span.to, ...filter } }), read(schema)).then(
        (stats) => decoded('GET /api/stats', schema, stats),
      ),
  });
};

/**
 * What the Stats page across factories reads: the `factories` view over the range, every factory's figures beside the machine's.
 * @param span The first and last UTC day of the range, as YYYY-MM-DD.
 * @param span.from The first day.
 * @param span.to The last day.
 */
export const statsFactoriesQuery = (span: { from: string; to: string }) =>
  queryOptions({
    queryKey: ['stats', 'factories', span.from, span.to],
    queryFn: () =>
      call((c) => c.server.stats({ query: { view: 'factories', from: span.from, to: span.to } }), read(StatsFactories)).then((stats) =>
        decoded('GET /api/stats', StatsFactories, stats),
      ),
  });

/** The idle time of one factory, or of every one, over days. */
const idleOf = (factory: string | undefined, span: { from: string; to: string }) =>
  call(
    (c) =>
      c.server.stats({ query: { view: 'idle', from: span.from, to: span.to, ...(factory === undefined ? {} : { ofFactory: factory }) } }),
    read(StatsIdle),
  ).then((stats) => decoded('GET /api/stats', StatsIdle, stats));

/**
 * How long a factory, or all of them, sat idle over the range, and why: the `idle` view.
 * @param factory The one factory read, or undefined for every one.
 * @param span The first and last UTC day of the range, as YYYY-MM-DD.
 * @param span.from The first day.
 * @param span.to The last day.
 */
export const idleQuery = (factory: string | undefined, span: { from: string; to: string }) =>
  queryOptions({
    queryKey: ['stats', 'idle', factory ?? null, span.from, span.to],
    queryFn: () => idleOf(factory, span),
  });

/**
 * What a factory is doing now, off the `idle` view of today: at work or idle, since when and why; null where nobody looked lately. Read
 * again as the page is open.
 * @param factory The factory.
 */
export const factoryActivityQuery = (factory: string) =>
  queryOptions({
    queryKey: ['stats', 'activity', factory],
    queryFn: () => {
      const today = dayString(utcDayOf(Date.now()));
      return idleOf(factory, { from: today, to: today }).then((stats) => stats.factories[0]?.now ?? null);
    },
    refetchInterval: () => pace(30_000),
  });
