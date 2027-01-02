/**
 * What the Storage page says of a reading (src/lib/storage.ts): its rows in blocks of one fate each that add up to the read, the blocks the
 * map draws, when a thing leaves, and sizes in words.
 */
import assert from 'node:assert/strict';
import { DISK_KINDS, DISK_PARTS, STORAGE_FATES, type StorageRow } from 'objects';
import { describe, test } from 'vitest';
import { bytesIn, daysWords, factoryDays, mapBlocks, roundSize, storageBlocks, whenWords } from '../src/lib/storage.ts';

/** A row of `bytes`. */
const row = (of: Partial<StorageRow>) =>
  ({ part: 'other', kind: 'other', bytes: 1024, unread: 0, fate: 'Kept', ...of }) satisfies StorageRow as StorageRow;

/** Every kind in each fate, each row of a size of its own. */
const everyKind = DISK_PARTS.flatMap((part) => DISK_KINDS[part].map((kind) => ({ part, kind })))
  .flatMap((of) => STORAGE_FATES.map((fate) => ({ ...of, fate, ...(fate === 'Leaves' ? { until: 'Idle' as const } : {}) })))
  .map((of, at) => row({ ...of, bytes: 1_000_000 + at ** 4 }));

/** The name, the fate and the bytes of each block of `parts`. */
const said = (parts: readonly StorageRow[]) => storageBlocks(parts).map(({ name, fate, bytes }) => [name, fate, bytes]);

describe('storageBlocks', () => {
  test('the blocks add up to the read, and those of a fate to its rows', () => {
    const blocks = storageBlocks(everyKind);
    for (const fate of STORAGE_FATES)
      assert.equal(
        bytesIn(blocks.filter((block) => block.fate === fate)),
        everyKind.filter((one) => one.fate === fate).reduce((sum, one) => sum + (one.bytes ?? 0), 0),
        fate,
      );
  });
  test('two factories, one that never removes, give a kept and a leaving Worktrees', () => {
    const [part, kind] = ['worktrees', 'checkout'] as const;
    const parts = [
      row({ part, kind, factory: 'a', bytes: 2, days: { succeeded: null, failed: null } }),
      row({ part, kind, factory: 'b', bytes: 3, fate: 'Leaves', until: 'Days', days: { succeeded: 3, failed: 7 } }),
    ];
    assert.deepEqual(said(parts), [
      ['Worktrees', 'Leaves', 3],
      ['Worktrees', 'Kept', 2],
    ]);
  });
  test('what no run owns is Left behind, and each old release and unknown name is a block of its own', () => {
    const parts = [
      row({ part: 'worktrees', kind: 'checkout', bytes: 9, fate: 'Leaves', until: 'Notice' }),
      row({ part: 'runs', kind: 'work', bytes: 8, fate: 'Yours' }),
      row({ kind: 'old-release', name: 'v1', bytes: 7, fate: 'Yours' }),
      row({ kind: 'old-release', name: 'v2', bytes: 6, fate: 'Yours' }),
      row({ kind: 'unknown', name: 'backups', bytes: 5, fate: 'Yours' }),
      row({ kind: 'unknown', bytes: 4, fate: 'Yours' }),
    ];
    assert.deepEqual(said(parts), [
      ['Left behind', 'Leaves', 9],
      ['Left behind', 'Yours', 8],
      ['Old release', 'Yours', 7],
      ['Old release', 'Yours', 6],
      ['backups', 'Yours', 5],
      ['Unknown names', 'Yours', 4],
    ]);
  });
  test('REFUSED: a part that did not read has no size, never zero, and is not in the map', () => {
    const blocks = storageBlocks([row({ kind: 'clones', bytes: null, unread: 1 })]);
    assert.equal(blocks[0]?.bytes, null);
    assert.deepEqual(mapBlocks(blocks), []);
  });
});

describe('mapBlocks', () => {
  test('parts too small to read are summed by fate, named and counted, and the map still holds every kibibyte', () => {
    const big = row({ kind: 'clones', bytes: 1024 * 1000 });
    const parts = [
      big,
      row({ kind: 'caches' }),
      row({ kind: 'uploads', bytes: 2048 }),
      row({ kind: 'imported', fate: 'Leaves', until: 'Notice' }),
    ];
    const drawn = mapBlocks(storageBlocks(parts));
    assert.deepEqual(
      drawn.map(({ name, line, more, weight, fate }) => [name, line, more, weight, fate]),
      [
        ['Clones', 'Repositories', undefined, 1000, 'Kept'],
        ['Imported records', 'From an upgrade', 'After a week’s notice', 1, 'Leaves'],
        ['Small parts', '2 parts', 'Uploads 2 KB, Caches 1 KB', 3, 'Kept'],
      ],
    );
  });
});

test('whenWords: what each wait says, the days first, then the soonest date', () => {
  const days = (succeeded: number | null, failed: number | null) => row({ until: 'Days', days: { succeeded, failed } });
  const notice = (at?: string) => row({ until: 'Notice', ...(at === undefined ? {} : { at }) });
  const rows: [string, StorageRow[]][] = [
    ['3 days after a run succeeds, 7 after it fails', [days(3, 7), row({ until: 'Idle' })]],
    ['1 day after its run ends', [days(1, 1)]],
    ['3 days after a run succeeds, else kept', [days(3, null)]],
    ['7 days after a run fails, else kept', [days(null, 7)]],
    ['By its factory’s days', [days(3, 7), days(4, 7)]],
    ['30 days after its run ends', [row({ until: 'Days', days: { transcripts: 30 } })]],
    ['From 8 Jan', [notice('2027-01-09T00:00:00.000Z'), notice('2027-01-08T00:00:00.000Z')]],
    ['After a week’s notice', [notice()]],
    ['Once a newer one is installed', [row({ until: 'Newer' })]],
    ['Once nothing runs on it', [row({ until: 'Unused' })]],
    ['After its run rests', [row({ until: 'Idle' })]],
  ];
  for (const [words, held] of rows) assert.equal(whenWords(held), words);
});

test('roundSize: one decimal under ten, none from there, and the next unit once a figure rounds into it', () => {
  const GB = 1024 ** 3;
  const rows: [number, string][] = [
    [0, '0 B'],
    [1023, '1023 B'],
    [1024, '1 KB'],
    [8.7 * GB, '8.7 GB'],
    [9.96 * GB, '10 GB'],
    [10 * GB, '10 GB'],
    [GB - 1, '1 GB'],
    [2 * 1024 * GB, '2 TB'],
  ];
  for (const [bytes, words] of rows) assert.equal(roundSize(bytes), words);
});

test('factoryDays and daysWords: each factory’s days gathered over its rows, in words', () => {
  const parts = [
    row({ factory: 'b', days: { succeeded: 3, failed: 7 } }),
    row({ factory: 'b', days: { transcripts: 30 } }),
    row({ factory: 'a', days: { succeeded: 1, failed: null } }),
    row({ factory: 'c' }),
  ];
  assert.deepEqual(
    factoryDays(parts).map(({ factory, days }) => [factory, daysWords(days)]),
    [
      ['a', '1 day, for good if failed'],
      ['b', '3 days, 7 if failed, transcripts 30'],
    ],
  );
  assert.equal(daysWords({ succeeded: null, failed: null, transcripts: undefined }), 'for good');
});
