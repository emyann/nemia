/**
 * What the Storage page says of a scan's result (src/lib/storageScan.ts): each folder with a size as one block that names every factory
 * that mounts it, its fate the read's, and what has no size in Not counted, in no sum.
 */
import assert from 'node:assert/strict';
import { SCAN_UNSIZED, type ScanResult, STORAGE_FATES, type StorageRow } from 'objects';
import { describe, test } from 'vitest';
import { bytesIn, mapBlocks } from '../src/lib/storage.ts';
import { notCounted, readWords, scanBlocks } from '../src/lib/storageScan.ts';

type Folder = ScanResult['folders'][number];

/** A volume two factories mount, the first as `readOnly` says, the second read-only. */
const shared = (readOnly: boolean, of: Partial<Folder> = {}) =>
  ({
    kind: 'Volume',
    path: '/srv/attic',
    mounts: [
      { factory: 'mill', volume: 'Attic', readOnly },
      { factory: 'harbour', volume: 'old', readOnly: true },
    ],
    bytes: 4096,
    names: 2,
    unread: 0,
    elsewhere: 0,
    fate: 'Kept',
    ...of,
  }) satisfies Folder as Folder;

/** A result of `folders`. */
const result = (folders: readonly Folder[], factoriesUnread: readonly string[] = []) =>
  ({
    startedAt: '2027-01-01T21:12:00.000Z',
    elapsedMs: 1,
    names: 1,
    bytes: 0,
    unread: 0,
    factoriesUnread,
    folders,
  }) satisfies ScanResult as ScanResult;

describe('scanBlocks', () => {
  test('a folder two factories mount is one block that names both, read-only only where each of them only reads it', () => {
    const said = (readOnly: boolean) => scanBlocks([shared(readOnly)]).map(({ name, given, holds }) => [name, given, holds]);
    assert.deepEqual(said(true), [['Attic', true, 'Read-only volume of mill, harbour']]);
    assert.deepEqual(said(false), [['Attic', true, 'Volume of mill, harbour']]);
  });

  test('a fate is the one the read gives', () => {
    for (const fate of STORAGE_FATES)
      assert.deepEqual(
        scanBlocks([shared(true, { fate })]).map((block) => block.fate),
        [fate],
      );
  });

  test('what of a folder is in no byte is said beside where it is', () => {
    const [block] = scanBlocks([shared(true, { judgedAt: 'Root', elsewhere: 1, unread: 2 })]);
    assert.deepEqual(block?.notes, ['/srv/attic', 'A repository is further down', '1 folder inside not counted', '2 names not read']);
  });
});

test('two kept volumes of one name too small for the map are each said with their factories, their place and their size', () => {
  const small = (factory: string, unread: number) =>
    shared(false, { path: `/srv/${factory}`, mounts: [{ factory, volume: 'notes', readOnly: false }], unread });
  const [, summed] = mapBlocks(scanBlocks([shared(false, { bytes: 4096 * 1000 }), small('mill', 0), small('harbour', 1)]));
  assert.deepEqual(
    [summed?.line, summed?.more],
    ['2 parts', 'notes 4 KB, Volume of mill, /srv/mill · notes 4 KB, Volume of harbour, /srv/harbour, 1 name not read'],
  );
});

describe('notCounted', () => {
  test('a kept folder that takes no space is there, since no map or list holds it; one for the person is in its list', () => {
    const items = notCounted([], result([shared(false, { bytes: 0 }), shared(true, { bytes: 0, fate: 'Yours' }), shared(false)]));
    assert.deepEqual(
      items.map(({ name, why }) => [name, why]),
      [['Attic', 'Takes no space · Volume of mill, harbour · /srv/attic']],
    );
  });

  test('each folder with no size is there with its own why, and in no sum', () => {
    const folders = SCAN_UNSIZED.map((unsized) => shared(true, { path: `/srv/${unsized}`, bytes: null, unsized }));
    assert.equal(bytesIn(scanBlocks(folders)), 0);
    assert.deepEqual(scanBlocks(folders), []);
    const items = notCounted([], result(folders));
    assert.equal(items.length, SCAN_UNSIZED.length);
    assert.equal(new Set(items.map((item) => item.why.split(' · ')[0])).size, SCAN_UNSIZED.length);
  });

  test('a factory whose record did not read, and a kept part of the store that did not', () => {
    const row = (of: Partial<StorageRow>) =>
      ({ part: 'other', kind: 'clones', bytes: null, unread: 1, fate: 'Kept', ...of }) satisfies StorageRow as StorageRow;
    const items = notCounted(
      [row({}), row({ kind: 'tools', bytes: 1 }), row({ kind: 'unknown', name: 'mine', fate: 'Yours' })],
      result([], ['mill']),
    );
    assert.deepEqual(
      items.map(({ name, why }) => [name, why]),
      [
        ['Clones', 'Not read'],
        ['mill', 'Its record did not read'],
      ],
    );
  });
});

test('readWords: how many were read, in digits a person reads', () => {
  assert.equal(readWords(184_000), '184,000 files and folders read');
});
