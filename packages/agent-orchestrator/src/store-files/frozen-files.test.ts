/**
 * What runs froze as the layer keeps it (`frozen-files.store.ts`), where no story reaches: a write that fails, a content that is gone as
 * it is moved aside, and a skill looked for in a run's home.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { contentKept, homeSkillText, movedAside } from './frozen-files.store.ts';
import { frozenDir } from './paths.store.ts';

const HEX = 'a'.repeat(64);

test('REFUSED: content whose write fails halfway is thrown, and leaves no folder of it', () => {
  const home = scratch('wf-frozen-files-');
  const file = (at: string) => ({ path: at, mode: 0o644, bytes: Buffer.from(at) });
  assert.throws(() => contentKept(home, HEX, [file('a/b.txt'), file('a/b.txt/c.txt')]), { code: /^(ENOTDIR|EEXIST)$/ });
  assert.deepEqual(fs.readdirSync(frozenDir(home)), []);
});

test('content already gone is moved aside as nothing', () => {
  const home = scratch('wf-frozen-files-');
  assert.equal(movedAside(home, HEX), undefined);
});

test("a skill's text is read in the folder of the run's home its harness reads, and none is found elsewhere or for a run with no home", () => {
  const home = scratch('wf-frozen-files-');
  const at = path.join(frozenDir(home, HEX), '.claude', 'skills', 'look');
  fs.mkdirSync(at, { recursive: true });
  fs.writeFileSync(path.join(at, 'SKILL.md'), 'Look.');
  const run = { id: 'r-1', frozenHome: HEX };
  assert.equal(homeSkillText(home, run, ['.claude', 'skills'], 'look'), 'Look.');
  assert.equal(homeSkillText(home, run, ['.agents', 'skills'], 'look'), undefined);
  assert.equal(homeSkillText(home, { id: 'r-1' }, ['.claude', 'skills'], 'look'), undefined);
});
