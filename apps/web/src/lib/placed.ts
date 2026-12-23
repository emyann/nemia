/**
 * The lists of workflows as the pages keep them, by place: what a page that lists workflows in the address's place loads before it draws
 * (`listPlace`) — with no factory, the list read with none; in a named factory, the factories, which say where it reads, then the api's
 * list in it; a factory that reads nowhere loads no list — and what a write of a folder of yours reads again.
 */
import type { QueryClient } from '@tanstack/react-query';
import { factoriesQuery } from './api/factories.ts';
import { ensured } from './ensured.ts';
import { workflowsInQuery, workflowsQuery, type PagePlace } from './api/workflows.ts';
import { listPlace } from './factories.ts';

/**
 * Loads into `queryClient` what the page at `address` lists its workflows from. Rejects where a read it draws from fails — the factories'
 * for a named factory, the list's in its place — and never for the factories' with no factory, which only tag that list.
 * @param queryClient The board's query client, loaded.
 * @param address The place the page's address names: a factory, or none.
 */
export async function loadWorkflowsIn(queryClient: QueryClient, address: PagePlace) {
  if (listPlace(address, []).kind === 'every') {
    await Promise.all([queryClient.ensureQueryData(workflowsQuery), queryClient.prefetchQuery(factoriesQuery)]);
    return;
  }
  const where = listPlace(address, await ensured(() => queryClient.ensureQueryData(factoriesQuery)));
  if (where.kind === 'in') await queryClient.ensureQueryData(workflowsInQuery(where.place));
}

/**
 * Reads again every list of workflows `queryClient` keeps, after a write of a folder of yours: the list read with no factory, alone under
 * its key, and each factory's, which lists the folder where it attaches it; and each workflow read whole. Resolves once they are marked.
 * @param queryClient The board's query client, whose lists are marked to read again.
 */
export const rereadWorkflows = (queryClient: QueryClient) =>
  Promise.all([
    queryClient.invalidateQueries({ queryKey: workflowsQuery.queryKey, exact: true }),
    queryClient.invalidateQueries({ queryKey: ['factory-workflows'] }),
    queryClient.invalidateQueries({ queryKey: ['workflow'] }),
  ]);
