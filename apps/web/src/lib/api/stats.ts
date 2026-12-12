/** What the first card's cost line and an agent page's history read of `GET /api/stats`: its light `headline` view. */
import { queryOptions } from '@tanstack/react-query';
import { StatsHeadlineView } from 'objects';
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
