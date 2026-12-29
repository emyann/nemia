/**
 * What a route loads before its page draws, and the search a route validates: kept apart from the pages' own files, since a route's loader
 * and `validateSearch` are in the board's first load, and a page's file is not. They import no component.
 */
import type { QueryClient } from '@tanstack/react-query';
import { redirect } from '@tanstack/react-router';
import { agentQuery, agentsQuery, customInstructionsQuery, factoryAgentsQuery } from '@/lib/api/agents';
import { keyFormQuery } from '@/lib/api/builder';
import { ensured } from '@/lib/ensured';
import { modelsQuery } from '@/lib/api/models';
import { ReadRefusal } from '@/lib/api/read';
import { finishedRunsQuery, openRunsQuery } from '@/lib/api/runs';
import { skillsQuery } from '@/lib/api/skills';
import { storeQuery } from '@/lib/api/store';
import { workflowsQuery, type PagePlace } from '@/lib/api/workflows';
import { definitionSearch, objectHome } from '@/lib/factoryAddress';
import { pagePlaceOf } from '@/lib/factories';
import { labelSearch } from '@/lib/api/labels';
import { finishedSearch, trailOf } from '@/lib/finished';
import { loadWorkflowsIn } from '@/lib/placed';
import { runsTab, runsTabPressed } from '@/lib/runsTab';
import { loadRun } from '@/lib/runView';
import { STATS_TABS, type StatsTab } from '@/lib/stats';
import type { RunsPlace } from '../../contracts/runs-tab.contract.ts';

/** What the runs page reads of its address: the factory its path names, none for every factory's, its tab, trail and label selector. */
export type RunsAt = RunsPlace & { factory?: string | undefined };

/**
 * The runs page's search: its trail, its label selector, and its tab where it is Finished, which a trail alone, as a link written before
 * the tabs has it, gains.
 * @param search The page's search, as the router parsed it.
 */
export const runsSearch = (search: Record<string, unknown>) => {
  const at: RunsPlace = {
    ...finishedSearch(search),
    ...labelSearch(search),
    ...(search.tab === 'finished' ? { tab: 'finished' as const } : {}),
  };
  return runsTabPressed(at, runsTab(at));
};

/**
 * What the runs page loads before it draws, at `at`: the open runs and the finished runs' page its trail leads to. Where a trail is
 * refused as stale (422), `firstPage` is called, which throws the route's redirect to the first page.
 * @param client The board's query client.
 * @param at What the page reads of its address.
 * @param firstPage Throws the redirect to the first page of the finished runs.
 */
export const loadRuns = (client: QueryClient, at: RunsAt, firstPage: () => never) =>
  Promise.all([
    ensured(() => client.ensureQueryData(openRunsQuery(at.factory, at.l))),
    ensured(() => client.ensureQueryData(finishedRunsQuery(at.factory, trailOf(at), at.l))).catch((error: unknown) => {
      if (trailOf(at).length > 0 && error instanceof ReadRefusal && error.status === 422) firstPage();
      throw error;
    }),
  ]);

/**
 * What the page of a run's step, or of that step's session, loads before it draws: its run (`loadRun`). A run of another factory than the
 * address names is loaded again at the address it belongs at (`objectHome`), the search kept, so `?try=` survives it.
 * @param client The board's query client.
 * @param at The run, the step and the factory the address names, none at the store's level.
 * @param search The address's search, as it is written there.
 * @param page Which of the step's pages the address is.
 */
export const loadStepPage = async (
  client: QueryClient,
  at: { runId: string; step: string; factory?: string },
  search: string,
  page: 'step' | 'session',
) => {
  const loaded = await loadRun(client, at.runId);
  const step = `/runs/${encodeURIComponent(at.runId)}/steps/${encodeURIComponent(at.step)}`;
  const home = loaded.gone ? undefined : objectHome(page === 'session' ? `${step}/session` : step, loaded.namespace, at.factory);
  if (home) throw redirect({ href: `${home}${search}`, replace: true });
  return loaded;
};

/**
 * What the Agents page loads before it draws: your agents and your folders, and the skills, which it draws once they come.
 * @param client The board's query client.
 */
export const loadAgents = (client: QueryClient) =>
  Promise.all([client.ensureQueryData(agentsQuery), client.ensureQueryData(storeQuery), client.prefetchQuery(skillsQuery)]);

/**
 * What a factory's Agents page loads before it draws: the factory's own agents, then all the Agents page loads.
 * @param client The board's query client.
 * @param factory The factory's name.
 */
export const loadFactoryAgents = (client: QueryClient, factory: string) =>
  Promise.all([client.ensureQueryData(factoryAgentsQuery(factory)), loadAgents(client)]);

/**
 * What an agent's page loads before it draws: the agent read in `place`, the form's keys, and for one of yours its custom instructions.
 * @param client The board's query client.
 * @param from Where the agent is read from.
 * @param name The agent's name.
 * @param place The factory and the repository it is read in.
 */
export const loadAgent = (client: QueryClient, from: string, name: string, place: PagePlace) =>
  Promise.all([
    client.ensureQueryData(agentQuery(from, name, place)),
    client.prefetchQuery(keyFormQuery),
    from === 'user' ? client.prefetchQuery(customInstructionsQuery(name)) : null,
  ]);

/**
 * What a factory agent's page loads before it draws: the agent read in its factory, the form's keys, the models and the factory's runs
 * not finished, which say what it is working on.
 * @param client The board's query client.
 * @param name The agent's name.
 * @param factory The factory the agent is read in.
 */
export const loadFactoryAgent = (client: QueryClient, name: string, factory: string) =>
  Promise.all([
    client.ensureQueryData(agentQuery('factory', name, { factory })),
    client.prefetchQuery(keyFormQuery),
    client.prefetchQuery(modelsQuery),
    client.prefetchQuery(openRunsQuery(factory)),
  ]);

/**
 * The page's search: `build`, while the builder of one of yours is open; `tab`, `file`, `agent` and `under`, while its Files tab
 * shows a file; and the repository the page and its steps' pages are read on,
 * `repo`, as the Workflows list or a run reached it, the factory being its path's.
 * @param search The page's search, as the router parsed it.
 */
export const workflowSearch = (search: Record<string, unknown>) =>
  ({
    ...(search.build === true || search.build === 'true' ? { build: true as const } : {}),
    ...(search.tab === 'files' ? { tab: 'files' as const } : {}),
    ...(typeof search.file === 'string' && search.file !== '' ? { file: search.file } : {}),
    ...(typeof search.agent === 'string' && search.agent !== '' ? { agent: search.agent } : {}),
    ...(typeof search.under === 'string' && search.under !== '' ? { under: search.under } : {}),
    ...pagePlaceOf(search),
  }) satisfies { build?: true; tab?: 'files'; file?: string; agent?: string; under?: string; repo?: string };

/**
 * The search of a factory's agent or skill page: where it is read from (`definitionSearch`) and the stats' range.
 * @param search The page's search, as the router parsed it.
 */
export const definitionStatsSearch = (search: Record<string, unknown>) => ({
  ...definitionSearch(search),
  ...statsRangeSearch(search),
});

/**
 * A factory's Stats page's search: the tab, the range in days and the selected row's key, each left out where it is the default (the
 * overview, a week) or not valid.
 * @param search The page's search, as the router parsed it.
 */
export const statsSearch = (search: Record<string, unknown>) =>
  ({
    ...(STATS_TABS.some((tab) => tab !== 'overview' && tab === search.tab) ? { tab: search.tab as Exclude<StatsTab, 'overview'> } : {}),
    ...statsRangeSearch(search),
    ...(typeof search.row === 'string' && search.row !== '' ? { row: search.row } : {}),
  }) satisfies { tab?: Exclude<StatsTab, 'overview'>; range?: 14 | 30; row?: string };

/**
 * The range a page keeps in its address (the Stats page across factories', and an agent's or a skill's page's stats): 14 or
 * 30 days, left out for a week or a value that is not one.
 * @param search The page's search, as the router parsed it.
 */
export const statsRangeSearch = (search: Record<string, unknown>) =>
  (String(search.range) === '14' || String(search.range) === '30' ? { range: Number(search.range) as 14 | 30 } : {}) satisfies {
    range?: 14 | 30;
  };

/**
 * A factory's Stats page's search after a press on `tab`: the range kept, the tab set (left out for the overview), the row dropped, so
 * each tab opens on its own first row.
 * @param search The page's search now.
 * @param tab The tab pressed.
 */
export const statsTabSearch = (search: Record<string, unknown>, tab: StatsTab) =>
  statsSearch({ range: search.range, ...(tab === 'overview' ? {} : { tab }) });

/**
 * A card's page's search: `tab` and `file`, while its Files tab shows a file.
 * @param search The page's search, as the router parsed it.
 */
export const cardSearch = (search: Record<string, unknown>) =>
  ({
    ...(search.tab === 'files' ? { tab: 'files' as const } : {}),
    ...(typeof search.file === 'string' && search.file !== '' ? { file: search.file } : {}),
  }) satisfies { tab?: 'files'; file?: string };

/**
 * What a workflow's page loads before it draws, in `place`: the list it is read from (`loadWorkflowsIn`), the store, and for one of yours
 * the list read with no factory too. The workflow read whole waits on the list, which says whether it is there to read, and as what.
 * @param client The board's query client.
 * @param place The factory and the repository the page is read in.
 * @param from Where the workflow is read from.
 */
export const loadWorkflow = (client: QueryClient, place: PagePlace, from: string) =>
  Promise.all([
    loadWorkflowsIn(client, place),
    client.ensureQueryData(storeQuery),
    from === 'user' ? client.prefetchQuery(workflowsQuery) : null,
  ]);
