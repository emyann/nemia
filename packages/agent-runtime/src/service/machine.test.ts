/**
 * The machine's memory read off `/proc/meminfo`'s text: a planted text, never the host's own, so the test says the same on every
 * machine.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { scratch } from 'test-kit/scratch';
import { meminfoOf, sliceFolderOf, sliceMemoryOf } from './machine.ts';

const MEMINFO = [
  'MemTotal:       16318412 kB',
  'MemFree:          812344 kB',
  'MemAvailable:    9437184 kB',
  'Buffers:          301220 kB',
  'Cached:          7012448 kB',
].join('\n');

describe("meminfoOf: the machine's total and available memory in bytes off the kernel's lines, and nothing where either is missing", () => {
  test('both lines: each kibibyte count in bytes', () => {
    assert.deepEqual(meminfoOf(MEMINFO), { totalBytes: 16318412 * 1024, availableBytes: 9 * 2 ** 30 });
  });
  test('no `MemAvailable`, as a kernel before 3.14 writes it: no reading, never a guess from free memory', () => {
    assert.equal(meminfoOf(MEMINFO.replace(/^MemAvailable:.*$/m, '')), undefined);
  });
  test('no `MemTotal`: no reading', () => {
    assert.equal(meminfoOf(MEMINFO.replace(/^MemTotal:.*$/m, '')), undefined);
  });
  test('an empty file: no reading', () => {
    assert.equal(meminfoOf(''), undefined);
  });
});

describe("a slice's memory off its cgroup folder: its ceiling and its working set, and nothing where it has no ceiling or a file is missing", () => {
  const planted = (files: Record<string, string>) => {
    const dir = scratch('ae-slice-');
    for (const [name, text] of Object.entries(files)) fs.writeFileSync(`${dir}/${name}`, text);
    return dir;
  };
  test('a slice nests by the dashes of its name under the user manager', () => {
    assert.equal(
      sliceFolderOf(1000, 'nemia-sessions.slice'),
      '/sys/fs/cgroup/user.slice/user-1000.slice/user@1000.service/nemia.slice/nemia-sessions.slice',
    );
    assert.equal(sliceFolderOf(7, 'sessions.slice'), '/sys/fs/cgroup/user.slice/user-7.slice/user@7.service/sessions.slice');
  });
  test('the working set is its use less the inactive file memory', () => {
    const dir = planted({
      'memory.max': '12884901888\n',
      'memory.current': '5000\n',
      'memory.stat': 'anon 1\ninactive_file 1200\nactive_file 9\n',
    });
    assert.deepEqual(sliceMemoryOf(dir), { maxBytes: 12884901888, usedBytes: 3800 });
  });
  test('a ceiling of max reads no slice', () => {
    assert.equal(sliceMemoryOf(planted({ 'memory.max': 'max\n', 'memory.current': '5\n', 'memory.stat': '' })), undefined);
  });
  test('a missing file reads no slice', () => {
    assert.equal(sliceMemoryOf(planted({ 'memory.max': '100\n' })), undefined);
  });
});
