/**
 * What the first card's cost line, an agent page's history, the Stats page across factories and a factory's Stats page read of
 * `GET /api/stats`: its light `headline` view, its `factories` view, and one view for each tab.
 */
import { queryOptions } from '@tanstack/react-query';
import type { Schema } from 'effect';
import { StatsAgents, StatsChecks, StatsFactories, StatsHeadlineView, StatsOverview, StatsSkills, StatsSteps } from 'objects';
import type { StatsTab } from '@/lib/stats';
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
