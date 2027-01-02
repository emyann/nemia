/**
 * What the store takes on the disk, as the daemon last measured it (`GET /api/server?include=storage`), read through the objects' client as
 * `objects` says it (`StoreStorage`).
 */
import { queryOptions } from '@tanstack/react-query';
import { ServerRead } from 'objects';
import { askOnMount } from './mounted.ts';
import { call, partOf, read } from './objects.ts';

/** What the store takes, read on each visit and every minute, and every 10 s while nothing was measured yet. */
export const storageQuery = queryOptions({
  queryKey: ['storage'],
  queryFn: () =>
    call((c) => c.server.server({ query: { include: 'storage' } }), read(ServerRead)).then((r) => partOf(r.storage, 'storage')),
  refetchInterval: (query) => (query.state.data?.at === null ? 10_000 : 60_000),
  refetchOnMount: askOnMount,
});
