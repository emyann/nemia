/**
 * Your store, as the api reads it (`GET /api/server?include=store`), read through the objects' client as `objects` says it (`YourStore`).
 */
import { queryOptions } from '@tanstack/react-query';
import { ServerRead } from 'objects';
import { call, partOf, read } from './objects.ts';

/** Your store's folders and lines: read once, since they change only when the api restarts. */
export const storeQuery = queryOptions({
  queryKey: ['store'],
  queryFn: () => call((c) => c.server.server({ query: { include: 'store' } }), read(ServerRead)).then((r) => partOf(r.store, 'store')),
  staleTime: Number.POSITIVE_INFINITY,
});
