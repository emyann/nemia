/**
 * The scan's file against its machine (scan-machine.ts): each event brought to a store in each phase leaves the file in the phase
 * `scanMove` answers, the last whole result replaced or kept as it says, or is refused as it refuses; and no file of `src` but the store's
 * own names the scan's file.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { identify, thisProcess } from '../daemon/daemon.store.ts';
import { PHASES, SCAN_EVENTS, scanMove, type ScanEvent, type ScanPhase } from './scan-machine.ts';
import { scanEnded, scanSpoke, scanStanding, scanUnread, startScan, stopScan } from './scan.store.ts';

const T0 = new Date('2027-01-02T10:00:00.000Z');
const at = (s: number) => new Date(T0.getTime() + s * 1000);
const COUNTS = { names: 3, folders: { read: 1, total: 1 } };
const FOUND = { folders: [], factoriesUnread: [] };

/** A store with one whole scan, then one brought to `phase`, and that one's id. */
const arranged = (phase: ScanPhase) => {
  const home = scratch('wf-scan-store-');
  if (phase === 'None') return { home, id: 'none' };
  const first = startScan(home, T0, thisProcess(), identify) ?? '';
  scanEnded(home, first, COUNTS, FOUND, at(1));
  const id = startScan(home, at(2), thisProcess(), identify) ?? '';
  if (phase === 'Stopped') stopScan(home, at(3), identify);
  if (phase === 'Failed') scanEnded(home, id, COUNTS, { message: 'why' }, at(3));
  if (phase === 'Succeeded') scanEnded(home, id, COUNTS, FOUND, at(3));
  return { home, id };
};

const BROUGHT: Readonly<Record<ScanEvent, (home: string, id: string) => unknown>> = {
  start: (home) => startScan(home, at(5), thisProcess(), identify),
  stop: (home) => stopScan(home, at(5), identify),
  succeed: (home, id) => scanEnded(home, id, COUNTS, FOUND, at(5)),
  fail: (home, id) => scanEnded(home, id, COUNTS, { message: 'why' }, at(5)),
};

describe('the store writes the moves its machine makes and no other', () => {
  for (const from of PHASES)
    for (const event of Object.keys(SCAN_EVENTS) as ScanEvent[])
      test(`${event} on a scan that is ${from}`, () => {
        const { home, id } = arranged(from);
        const before = scanStanding(home, at(4), identify);
        assert.equal(before.phase, from);
        const move = scanMove(from, event);
        if (move.kind === 'refused')
          assert.throws(
            () => BROUGHT[event](home, id),
            (err: Error & { _tag?: string }) => err._tag === move.as,
          );
        else BROUGHT[event](home, id);
        const after = scanStanding(home, at(5), identify);
        assert.equal(after.phase, move.kind === 'moves' ? move.to : from);
        const isNew = move.kind === 'moves' && move.result === 'New';
        assert.equal(after.last?.startedAt, isNew ? before.startedAt : before.last?.startedAt);
      });
});

test('a scan silent past its time has failed, and one that speaks again, as after a laptop slept, goes on to its end', () => {
  const { home, id } = arranged('Running');
  assert.equal(scanStanding(home, at(62), identify).phase, 'Running');
  assert.equal(scanStanding(home, at(63), identify).phase, 'Failed');
  scanEnded(home, id, COUNTS, FOUND, at(3600));
  assert.equal(scanStanding(home, at(3601), identify).phase, 'Succeeded');
});

test('a scan another took the place of says nothing any more', () => {
  const { home, id } = arranged('Running');
  const next = startScan(home, at(100), thisProcess(), identify) ?? '';
  assert.deepEqual([scanSpoke(home, id, COUNTS, at(101)), scanStanding(home, at(101), identify).names], [false, 0]);
  assert.deepEqual([scanSpoke(home, next, COUNTS, at(101)), scanStanding(home, at(101), identify).names], [true, 3]);
});

test('a file that does not read is no scan, and the next start writes over it', () => {
  const { home } = arranged('Succeeded');
  fs.writeFileSync(path.join(home, 'storage-scan.json'), '{"scan": 3}');
  assert.deepEqual([scanStanding(home, at(5), identify).phase, scanUnread(home)], ['None', true]);
  assert.ok(startScan(home, at(5), thisProcess(), identify));
  assert.deepEqual([scanStanding(home, at(6), identify).phase, scanUnread(home)], ['Running', false]);
});

/** The files among `sources`, each a path and its text, that name the scan's file and are neither the store's own nor the list of names. */
const namesTheFile = (sources: ReadonlyMap<string, string>) =>
  [...sources]
    .filter(([file, text]) => !['scan/scan.store.ts', 'store-files/store-files.ts'].includes(file) && text.includes('storage-scan.json'))
    .map(([file]) => file);

test("no file of src but the store's own names the scan's file; REFUSED: a verb planted that does", () => {
  const src = path.join(import.meta.dirname, '..');
  const sources = new Map(
    fs
      .readdirSync(src, { recursive: true, encoding: 'utf8' })
      .filter((file) => file.endsWith('.ts') && !file.endsWith('.test.ts'))
      .map((file) => [file.split(path.sep).join('/'), fs.readFileSync(path.join(src, file), 'utf8')] as const),
  );
  assert.ok(sources.has('scan/scan.store.ts'), 'the store is among the files read');
  assert.deepEqual(namesTheFile(sources), []);
  const planted = new Map([...sources, ['scan/eager.verb.ts', "fs.rmSync(path.join(home, 'storage-scan.json'));"] as const]);
  assert.deepEqual(namesTheFile(planted), ['scan/eager.verb.ts']);
});
