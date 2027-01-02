/**
 * What the store takes on the disk, as the daemon last measured it (`GET /api/server?include=storage`), and the scan of what Nemia's work
 * fills outside it (`?include=scan`), started and stopped by `POST` and `DELETE /api/server/scan`, read through the objects' client as
 * `objects` says them (`StoreStorage`, `StorageScan`).
 */
import { queryOptions } from '@tanstack/react-query';
import { ServerRead, StorageScan } from 'objects';
import { isScanning } from '../storageScan.ts';
import { askOnMount } from './mounted.ts';
import { call, partOf, read, write } from './objects.ts';

/** What the store takes, read on each visit and every minute, and every 10 s while nothing was measured yet. */
export const storageQuery = queryOptions({
  queryKey: ['storage'],
  queryFn: () =>
    call((c) => c.server.server({ query: { include: 'storage' } }), read(ServerRead)).then((r) => partOf(r.storage, 'storage')),
  refetchInterval: (query) => (query.state.data?.at === null ? 10_000 : 60_000),
  refetchOnMount: askOnMount,
});

/**
 * Where the scan of what is beside the store stands, and what the last whole one found: read on each visit, every second while one runs,
 * and every minute besides, since no event says that one was started elsewhere.
 */
export const scanQuery = queryOptions({
  queryKey: ['storage', 'scan'],
  queryFn: () => call((c) => c.server.server({ query: { include: 'scan' } }), read(ServerRead)).then((r) => partOf(r.scan, 'scan')),
  refetchInterval: (query) => (isScanning(query.state.data?.phase) ? 1_000 : 60_000),
  refetchOnMount: askOnMount,
});

/** Starts a scan, which runs on without the page. Answers the scan as it then stands, the one that runs where one does already. */
export const startScan = () => call((c) => c.server.startScan(), write(StorageScan, 'May have started already. Read the board first.'));

/** Stops the scan that runs, and leaves what the last whole one found. Rejects with the api's `NotFound` where none runs any more. */
export const stopScan = () => call((c) => c.server.stopScan(), write(StorageScan, 'May have stopped already. Read the board first.'));
