/** What the store takes, as `GET /api/server?include=storage` answers it, for the Storage page's stories and its tests. */
import type { StorageRow, StoreStorage } from 'objects';
import { http, HttpResponse } from 'msw';

/** Gigabytes as bytes. */
const gb = (size: number) => Math.round(size * 1024 ** 3);

/** Days both ends of a run keep, and its transcripts. */
type Days = { readonly succeeded: number | null; readonly failed: number | null; readonly transcripts: number | null };

/** The days most of the fixtures keep. */
const DAYS: Days = { succeeded: 3, failed: 7, transcripts: 30 };

/** A row of the read, whole. */
const row = (of: Pick<StorageRow, 'part' | 'kind' | 'fate'> & Partial<StorageRow>) => ({ bytes: 0, unread: 0, ...of }) satisfies StorageRow;

/** What a factory's runs hold, `share` of the picture's figures, kept its days. */
export const factoryRows = (factory: string, share = 1, { succeeded, failed, transcripts }: Days = DAYS) => {
  const folders = { succeeded, failed };
  const leaves = { fate: 'Leaves', until: 'Days' } as const;
  return [
    row({ part: 'worktrees', kind: 'checkout', factory, bytes: gb(19 * share), days: folders, ...leaves }),
    row({ part: 'worktrees', kind: 'dependencies', factory, bytes: gb(8 * share), fate: 'Leaves', until: 'Idle' }),
    row({ part: 'sessions', kind: 'harness-records', factory, bytes: gb(18 * share), days: { transcripts }, ...leaves }),
    row({ part: 'runs', kind: 'handed', factory, bytes: gb(4 * share), fate: 'Kept', deletedWith: 'Run' }),
    row({ part: 'runs', kind: 'pictures', factory, bytes: gb(2.4 * share), fate: 'Kept', deletedWith: 'Run' }),
  ] satisfies StorageRow[];
};

/** What belongs to no factory. */
const SHARED: readonly StorageRow[] = [
  row({ part: 'engine', kind: 'journals', bytes: gb(1.1), fate: 'Kept' }),
  row({ part: 'engine', kind: 'session-output', bytes: gb(0.7), fate: 'Kept' }),
  row({ part: 'other', kind: 'clones', bytes: gb(8.7), fate: 'Kept' }),
  row({ part: 'other', kind: 'tools', bytes: gb(3.8), fate: 'Kept' }),
  row({ part: 'other', kind: 'release', name: 'v1.126.0', bytes: gb(1.7), fate: 'Kept' }),
  row({ part: 'other', kind: 'old-release', name: 'v1.125.1', bytes: gb(1.7), fate: 'Leaves', until: 'Unused' }),
  row({ part: 'other', kind: 'imported', bytes: gb(4.8), fate: 'Leaves', until: 'Notice', at: '2027-01-08T09:00:00.000Z' }),
  row({ part: 'other', kind: 'unknown', name: 'backups', bytes: gb(1.5), fate: 'Yours' }),
  row({ part: 'runs', kind: 'work', bytes: gb(0.6), fate: 'Yours' }),
  row({ part: 'other', kind: 'other', bytes: gb(1.5), fate: 'Kept' }),
  row({ part: 'other', kind: 'database', bytes: gb(0.14), fate: 'Kept' }),
  row({ part: 'other', kind: 'caches', bytes: gb(0.03), fate: 'Kept' }),
  row({ part: 'other', kind: 'uploads', bytes: gb(0.01), fate: 'Kept' }),
];

/** A reading of `parts`, its sums theirs. */
export const reading = (parts: readonly StorageRow[]) => ({
  at: '2027-01-01T21:12:00.000Z',
  free: gb(84),
  size: gb(301),
  bytes: parts.reduce((sum, one) => sum + (one.bytes ?? 0), 0),
  unread: parts.reduce((sum, one) => sum + one.unread, 0),
  parts,
  strays: null,
}) satisfies StoreStorage;

/** One factory, near the figures of the picture. */
export const ONE_FACTORY = reading([...factoryRows('mill'), ...SHARED]);

/** Three factories that keep different days, one of them deleted, and more unknown names than the list shows at once. */
export const MANY_FACTORIES = reading([
  ...factoryRows('mill', 0.5),
  ...factoryRows('harbour', 0.3, { succeeded: 1, failed: null, transcripts: 30 }),
  ...factoryRows('old-quay', 0.2),
  ...SHARED,
  ...Array.from({ length: 9 }, (_, at) =>
    row({ part: 'other', kind: 'unknown', name: `scratch/a-folder-with-a-name-too-long-for-any-row-of-the-list-${at + 1}`, bytes: gb(0.05), fate: 'Yours' }),
  ),
]);

/** A server that removes nothing by age. */
export const NO_DAYS = reading([
  ...factoryRows('mill').map(({ days: _, until: __, ...one }) => ({ ...one, fate: 'Kept' as const })),
  ...SHARED,
]);

/** Nothing measured yet. */
export const NOT_MEASURED: StoreStorage = { at: null, free: null, size: null, bytes: null, unread: null, parts: [], strays: null };

/**
 * Answers the page's one read, and refuses any other part of the server.
 * @param storage What the store takes.
 */
export const storageAnswered = (storage: StoreStorage) =>
  http.get('/api/server', ({ request }) => {
    const include = new URL(request.url).searchParams.get('include');
    return include === 'storage' ? HttpResponse.json({ storage }) : HttpResponse.json({ asked: include }, { status: 500 });
  });
