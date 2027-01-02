/**
 * What the store takes, as `GET /api/server?include=storage` answers it, and the scan of what is beside it, as `?include=scan` does, for
 * the Storage page's stories.
 */
import type { ScanResult, StorageRow, StorageScan, StoreStorage } from 'objects';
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
const factoryRows = (factory: string, share = 1, { succeeded, failed, transcripts }: Days = DAYS) => {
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
const reading = (parts: readonly StorageRow[]) => ({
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

/** A folder of a scan, whole. */
type Folder = ScanResult['folders'][number];

/** A folder a scan was asked. */
const folder = (of: Pick<Folder, 'kind' | 'path'> & Partial<Folder>) =>
  ({ mounts: [], bytes: 0, names: 1_200, unread: 0, elsewhere: 0, fate: 'Kept', ...of }) satisfies Folder as Folder;

/** A volume `name` at `path`, which each of `factories` mounts. */
const volume = (name: string, path: string, factories: readonly string[], readOnly: boolean, of: Partial<Folder> = {}) =>
  folder({ kind: 'Volume', path, mounts: factories.map((factory) => ({ factory, volume: name, readOnly })), ...of });

/** A whole result of `folders`, its sums theirs. */
const found = (folders: readonly Folder[], of: Partial<ScanResult> = {}) => ({
  startedAt: '2027-01-01T21:12:00.000Z',
  elapsedMs: 134_000,
  names: 412_300,
  bytes: folders.reduce((sum, one) => sum + (one.bytes ?? 0), 0),
  unread: folders.reduce((sum, one) => sum + one.unread, 0),
  factoriesUnread: [],
  folders,
  ...of,
}) satisfies ScanResult;

/** What a scan found, near the figures of the picture: one thing for the person, and a folder with no size. */
const FOUND = found([
  volume('Store copy', '/srv/store-copy', ['mill', 'harbour'], true, { bytes: gb(12), fate: 'Yours', judgedAt: 'Root' }),
  volume('packages', '/srv/cache/packages', ['mill'], false, { bytes: gb(6.4), elsewhere: 2, unread: 3 }),
  folder({ kind: 'Runtime', path: '/var/lib/engine', bytes: gb(4.3) }),
  folder({ kind: 'Client', path: '/home/mira/.cache/nemia', bytes: gb(2.7) }),
  volume('notes', '/home/mira', ['harbour'], true, { bytes: null, unsized: 'Home', names: 0 }),
]);

/** No scan was ever started. */
export const NEVER_SCANNED: StorageScan = { phase: 'None', startedAt: null, elapsedMs: null, names: null, folders: null, last: null };

/** The first scan at work. */
export const SCANNING: StorageScan = {
  phase: 'Running',
  startedAt: '2027-01-01T21:12:00.000Z',
  elapsedMs: 62_000,
  names: 184_000,
  folders: { read: 2, total: 5 },
  last: null,
};

/** A scan that read all it was asked. */
export const SCANNED: StorageScan = {
  ...SCANNING,
  phase: 'Succeeded',
  elapsedMs: FOUND.elapsedMs,
  names: FOUND.names,
  folders: { read: 5, total: 5 },
  last: FOUND,
};

/** The first scan, stopped. */
export const STOPPED: StorageScan = { ...SCANNING, phase: 'Stopped' };

/** The first scan, which could not go on. */
export const FIRST_FAILED: StorageScan = { ...SCANNING, phase: 'Failed', message: 'The daemon ended while it ran.' };

/** Another scan at work, over what the last whole one found. */
export const RESCANNING: StorageScan = { ...SCANNING, startedAt: '2027-01-02T08:30:00.000Z', last: FOUND };

/** Another scan, which could not go on. */
export const SCAN_FAILED: StorageScan = { ...RESCANNING, phase: 'Failed', message: 'The daemon ended while it ran.' };

/** A scan of a server with nothing of Nemia's outside its store. */
export const NOTHING_BESIDE: StorageScan = { ...SCANNED, last: found([], { elapsedMs: 300, names: 0 }) };

/** The api's refusal of a stop where no scan runs. */
const NONE_RUNS = { kind: 'Status', apiVersion: 'nemia/v1', status: 'Failure', reason: 'NotFound', message: 'No scan runs.', code: 404 };

/**
 * Answers the page's two reads, the store's and the scan's, and the scan's start and stop, and refuses any other part of the server.
 * @param storage What the store takes.
 * @param scan Where the scan stands as the story opens; none was ever started where it is left out.
 * @param over What the scan had come to by itself when a stop is asked, which the api then refuses; left out, the stop stops it.
 */
export const storageAnswered = (storage: StoreStorage, scan: StorageScan = NEVER_SCANNED, over?: StorageScan) => {
  let now = scan;
  return [
    http.get('/api/server', ({ request }) => {
      const include = new URL(request.url).searchParams.get('include');
      if (include === 'storage') return HttpResponse.json({ storage });
      return include === 'scan' ? HttpResponse.json({ scan: now }) : HttpResponse.json({ asked: include }, { status: 500 });
    }),
    http.post('/api/server/scan', () => {
      now = { ...SCANNING, startedAt: '2027-01-02T08:30:00.000Z', elapsedMs: 0, names: 0, folders: { read: 0, total: 0 }, last: now.last };
      return HttpResponse.json(now);
    }),
    http.delete('/api/server/scan', () => {
      now = over ?? { ...now, phase: 'Stopped' };
      return over === undefined ? HttpResponse.json(now) : HttpResponse.json(NONE_RUNS, { status: 404 });
    }),
  ];
};
