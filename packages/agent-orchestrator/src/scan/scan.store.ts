/**
 * The scan of what Nemia fills outside the store, on disk: `$WF_ROOT/storage-scan.json`, the last scan (who runs it, when it last spoke,
 * how far it is, and how it ended once it has) and beside it what the last whole one found. The file is the scan's whole state: every
 * read answers from it and the process table, so a second process that serves the store and a daemon started again say the same.
 *
 * This file alone writes it, and each move asks the machine first (`scanMove`, scan-machine.ts) on the phase the file stands in now, the
 * read, the question and the write in one synchronous stretch. What the scan says of itself is written only while the file still names
 * that scan and no end of it, so of two processes that started one in the same instant, one goes on and the other writes nothing.
 * No lock is held between processes. A stop another process writes between the read and the write of the one that runs the scan, a moment
 * once a second, is written over: the scan goes on, reads as running, and a second stop ends it.
 * A file that does not read is no scan, and the next start writes over it.
 */
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { Option, Schema } from 'effect';
import { ScanResult, type StorageScan } from 'objects';
import type { Identity } from '../daemon/index.ts';
import { noScanFixes } from '../fixes/index.ts';
import { NotFound } from '../refusal/refusal.ts';
import { writeWhole } from '../whole-file/whole-file.store.ts';
import type { ScanCounts } from './scan-folder.ts';
import { scanMove, scanPhase, type ScanEvent } from './scan-machine.ts';

/** The name of the scan's file in the store. */
const SCAN_FILE = 'storage-scan.json';

/** How long a scan may say nothing and still be at work, in milliseconds: it speaks once a second. */
const MOST_SILENT_MS = 60_000;

/** What is said of a scan that has no end, and whose process is gone or silent. */
const LOST = 'The scan ended with the process that ran it. Start it again.';

/** The last scan as its file holds it. */
const ScanWritten = Schema.Struct({
  id: Schema.String,
  startedAt: Schema.String,
  process: Schema.Struct({ pid: Schema.Int.check(Schema.isGreaterThan(0)), procStart: Schema.optionalKey(Schema.Int) }),
  spokeAt: Schema.String,
  names: Schema.Finite,
  folders: Schema.Struct({ read: Schema.Finite, total: Schema.Finite }),
  end: Schema.NullOr(Schema.Literals(['Succeeded', 'Stopped', 'Failed'])),
  message: Schema.optionalKey(Schema.String),
});

/** The process that runs a scan, as its file names it. */
type ScanHolder = (typeof ScanWritten.Type)['process'];

/** What the process table says now of the process a scan's file names. */
type Identify = (holder: ScanHolder) => Identity;

const ScanFile = Schema.Struct({ scan: ScanWritten, last: Schema.NullOr(ScanResult) });
type ScanFile = typeof ScanFile.Type;

const fileRead = Schema.decodeUnknownOption(Schema.fromJsonString(ScanFile));

/** The scan's file: one for the whole store. */
const scanFile = (home: string) => path.join(home, SCAN_FILE);

/** The file as it reads now, null where it is not there or does not read. */
const readScan = (home: string) => {
  try {
    return Option.getOrNull(fileRead(fs.readFileSync(scanFile(home), 'utf8')));
  } catch {
    return null;
  }
};

const written = (home: string, file: ScanFile) => writeWhole(scanFile(home), `${JSON.stringify(file)}\n`);

/** Where the scan of `file` stands at `now`. */
const phaseAt = (file: ScanFile | null, now: Date, identify: Identify) => {
  if (file === null) return scanPhase(null, MOST_SILENT_MS);
  const { end, process, spokeAt } = file.scan;
  const holder = end === null ? identify(process) : 'gone';
  return scanPhase({ end, isGone: holder === 'gone' || holder === 'other', silentMs: now.getTime() - Date.parse(spokeAt) }, MOST_SILENT_MS);
};

/** What an event does to the scan of `file` at `now`. */
const moveAt = (file: ScanFile | null, event: ScanEvent, now: Date, identify: Identify) => scanMove(phaseAt(file, now, identify), event);

/**
 * Whether the scan's file is there and does not read, so what it held is lost at the next start.
 * @param home The store's root.
 */
export const scanUnread = (home: string) => fs.existsSync(scanFile(home)) && readScan(home) === null;

/**
 * Where the last scan stands, and what the last whole one found, as they are served.
 * @param home The store's root.
 * @param now The moment it is asked, which says how long a scan that runs has run.
 * @param identify What the process table says now of the process that runs it.
 */
export const scanStanding = (home: string, now: Date, identify: Identify) => {
  const file = readScan(home);
  const phase = phaseAt(file, now, identify);
  if (file === null)
    return { phase, startedAt: null, elapsedMs: null, names: null, folders: null, last: null } satisfies StorageScan as StorageScan;
  const { startedAt, spokeAt, names, folders, message } = file.scan;
  const until = phase === 'Running' ? now.getTime() : Date.parse(spokeAt);
  return {
    phase,
    startedAt,
    elapsedMs: Math.max(0, until - Date.parse(startedAt)),
    names,
    folders,
    ...(phase === 'Failed' ? { message: message ?? LOST } : {}),
    last: file.last,
  } satisfies StorageScan as StorageScan;
};

/**
 * Writes that a scan started, and answers its id; undefined where one runs, which is left as it is.
 * @param home The store's root.
 * @param now When it starts.
 * @param holder The process that runs it.
 * @param identify What the process table says now of the process that ran the last one.
 */
export const startScan = (home: string, now: Date, holder: ScanHolder, identify: Identify) => {
  const file = readScan(home);
  if (moveAt(file, 'start', now, identify).kind !== 'moves') return undefined;
  const id = randomUUID();
  const at = now.toISOString();
  written(home, {
    scan: { id, startedAt: at, process: holder, spokeAt: at, names: 0, folders: { read: 0, total: 0 }, end: null },
    last: file?.last ?? null,
  });
  return id;
};

/**
 * Writes that the scan that runs was stopped, whichever process runs it. Refuses (`NotFound`) where none does.
 * @param home The store's root.
 * @param now When it is stopped.
 * @param identify What the process table says now of the process that runs it.
 */
export const stopScan = (home: string, now: Date, identify: Identify) => {
  const file = readScan(home);
  if (file === null || moveAt(file, 'stop', now, identify).kind !== 'moves')
    throw new NotFound({
      message: 'no scan runs, so there is none to stop.',
      details: { causes: [{ reason: 'NotScanning' }], remedies: noScanFixes() },
    });
  written(home, { ...file, scan: { ...file.scan, spokeAt: now.toISOString(), end: 'Stopped' } });
};

/** The file where it still names the scan `id`, with no end of it, that scan having just spoken; undefined where it does not. */
const ownScan = (home: string, id: string, counts: ScanCounts, now: Date) => {
  const file = readScan(home);
  if (file === null || file.scan.id !== id || file.scan.end !== null) return undefined;
  return { ...file, scan: { ...file.scan, ...counts, spokeAt: now.toISOString() } } satisfies ScanFile;
};

/**
 * Writes how far the scan `id` is, and answers whether it is still the store's: a stopped one, or one another took the place of, is not,
 * and writes nothing.
 * @param home The store's root.
 * @param id The scan that speaks.
 * @param counts How far it is.
 * @param now When it speaks.
 */
export const scanSpoke = (home: string, id: string, counts: ScanCounts, now: Date) => {
  const file = ownScan(home, id, counts, now);
  if (file === undefined) return false;
  written(home, file);
  return true;
};

/** How a scan says it ended: with what it found and the factories that did not read, or why it could not go on. */
export type ScanEnding = Pick<ScanResult, 'folders' | 'factoriesUnread'> | { readonly message: string };

/**
 * Writes how the scan `id` ended: what it found as the last whole result, or why it failed, that result kept. One that is no longer the
 * store's writes nothing.
 * @param home The store's root.
 * @param id The scan that ended.
 * @param counts How far it came.
 * @param ending What it found, or why it failed.
 * @param now When it ended.
 */
export const scanEnded = (home: string, id: string, counts: ScanCounts, ending: ScanEnding, now: Date) => {
  const file = ownScan(home, id, counts, now);
  if (file === undefined) return;
  const move = scanMove('Running', 'message' in ending ? 'fail' : 'succeed');
  if (move.kind !== 'moves' || move.to === 'Running') return;
  const { startedAt, names } = file.scan;
  const sum = (key: 'bytes' | 'unread', folders: ScanResult['folders']) => folders.reduce((n, folder) => n + (folder[key] ?? 0), 0);
  written(home, {
    scan: { ...file.scan, end: move.to, ...('message' in ending ? { message: ending.message } : {}) },
    last:
      'message' in ending || move.result === 'Kept'
        ? file.last
        : {
            startedAt,
            elapsedMs: Math.max(0, now.getTime() - Date.parse(startedAt)),
            names,
            bytes: sum('bytes', ending.folders),
            unread: sum('unread', ending.folders),
            factoriesUnread: ending.factoriesUnread,
            folders: ending.folders,
          },
  });
};
