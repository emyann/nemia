/**
 * What becomes of each part of the store (`storageFate`, proved by `contracts/storage-fate.contract.ts`), and which of the daemon's sweeps
 * is asked of each kind (`removerOf`). Pure: what each sweep answers is read by `storage.verb.ts`.
 */
import type { DiskKind } from 'objects';
import type { StorageFacts, StorageFateOf } from '../../contracts/storage-fate.contract.ts';
import type { StrayKind } from '../../contracts/stray.contract.ts';
import type { DiskEntry } from './disk.ts';

/** The sweep that removes a part, as its facts name it (`StorageFacts`). */
type Remover = StorageFacts['clock'];

/**
 * Which sweep removes each kind that has a run's factory, or none: `None` where nothing removes what Nemia still uses, though what
 * nothing needs any more is cleared from it: an upload no card or proposal names (`uploads.pruned`), a package no server names
 * (`packagesKept`), the content no run names (`frozen.store.ts`), the series' days past theirs (`keepSeries`) and Nemia's own ended tasks
 * (`ownTasksSweep`). `work` follows the days, but the cache of a run on a repository goes before, with its dependencies
 * (`clearIdleDeps`). A kind with no line does not compile.
 */
const REMOVERS: Readonly<Record<DiskKind, Remover>> = {
  checkout: 'Days',
  dependencies: 'Idle',
  pictures: 'None',
  handed: 'None',
  inputs: 'None',
  records: 'None',
  marks: 'None',
  work: 'Days',
  'runs-other': 'None',
  frozen: 'None',
  'session-output': 'None',
  'check-output': 'None',
  'session-files': 'None',
  journals: 'None',
  bodies: 'None',
  'engine-other': 'None',
  'harness-records': 'Days',
  harness: 'None',
  'home-records': 'None',
  checks: 'None',
  series: 'None',
  clones: 'None',
  tools: 'None',
  release: 'Release',
  'old-release': 'Release',
  imported: 'Imported',
  uploads: 'None',
  caches: 'None',
  database: 'None',
  factories: 'None',
  unknown: 'Unknown',
  other: 'None',
};

/**
 * What an entry of no factory may be a stray of (`strays`): a folder of a run no row names, or its worktrees; undefined for any other
 * entry. A record or a mark beside a run's folder is never judged a stray.
 */
export const strayOf = ({ part, kind, factory }: Pick<DiskEntry, 'part' | 'kind' | 'factory'>) => {
  if (factory !== undefined || kind === 'records' || kind === 'marks') return undefined;
  const of: Partial<Record<DiskEntry['part'], StrayKind>> = { worktrees: 'run-worktrees', runs: 'run-folder' };
  return of[part];
};

/**
 * The sweep that removes what an entry of a reading holds. The transcripts of no known factory have no days.
 * @param entry The entry, its kind said.
 */
export const removerOf = (entry: Pick<DiskEntry, 'part' | 'factory'> & { readonly kind: DiskKind }) => {
  if (strayOf(entry) !== undefined) return 'Stray' satisfies Remover;
  const remover = REMOVERS[entry.kind];
  return remover === 'Days' && entry.factory === undefined ? 'None' : remover;
};

/**
 * Whether an entry goes only with the run it belongs to, which a person deletes: what the runs of a factory keep and no sweep removes.
 * @param entry The entry, its kind said.
 */
export const goesWithRun = (entry: Pick<DiskEntry, 'part' | 'factory'> & { readonly kind: DiskKind }) =>
  entry.part === 'runs' && entry.factory !== undefined && removerOf(entry) === 'None';

/** What a notice said at `saidMs` comes to: it leaves `noticeMs` after, or on no date yet. */
const noticed = (saidMs: number | null, noticeMs: number) =>
  ({ fate: 'Leaves', until: 'Notice', atMs: saidMs === null ? null : saidMs + noticeMs }) as const;

/** What becomes of a release, by where it stands. */
const OF_RELEASE = {
  Current: { fate: 'Kept' },
  Newest: { fate: 'Leaves', until: 'Newer' },
  Older: { fate: 'Leaves', until: 'Unused' },
  Unpointed: { fate: 'Yours' },
} as const;

/**
 * What becomes of a part of the store (contracts/storage-fate.contract.ts).
 * @param facts What the code that removes the part answers of it.
 * @param noticeMs How long what the feed says it removes stays after, in milliseconds.
 */
export const storageFate: StorageFateOf = (facts, noticeMs) => {
  if (facts.clock === 'None') return { fate: 'Kept' };
  if (facts.clock === 'Unknown') return { fate: 'Yours' };
  if (facts.clock === 'Days')
    return facts.off || facts.days.every((days) => days === null) ? { fate: 'Kept' } : { fate: 'Leaves', until: 'Days' };
  if (facts.clock === 'Idle') return facts.off ? { fate: 'Kept' } : { fate: 'Leaves', until: 'Idle' };
  if (facts.clock === 'Release') return OF_RELEASE[facts.stands];
  if (facts.clock === 'Imported')
    return facts.next === 'none' || facts.next === 'forget' ? { fate: 'Yours' } : noticed(facts.saidMs, noticeMs);
  if (facts.found === null) return { fate: 'Kept' };
  return facts.found.waits ? { fate: 'Yours' } : noticed(facts.found.atMs, noticeMs);
};
