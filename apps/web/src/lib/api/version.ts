/**
 * The version of what serves the board (`GET /api/server?include=version`), read through the objects' client as `objects` says it
 * (`VersionAnswer`).
 */
import { queryOptions } from '@tanstack/react-query';
import { ServerRead, type VersionAnswer } from 'objects';
import { call, partOf, read } from './objects.ts';

/** The version the api serves, and the code it runs, as its lease records it, where it answers one. */
export type Version = VersionAnswer;

/** The api's version: read once, since it changes only when the api restarts. */
export const versionQuery = queryOptions({
  queryKey: ['version'],
  queryFn: () =>
    call((c) => c.server.server({ query: { include: 'version' } }), read(ServerRead)).then((r) => partOf(r.version, 'version')),
  staleTime: Number.POSITIVE_INFINITY,
});
