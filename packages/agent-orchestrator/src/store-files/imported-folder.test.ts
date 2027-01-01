/**
 * The folder of old files earlier releases moved aside, `imported/`, over sweeps of the disk (`diskOnce`) on a store of scratch: the feed
 * says it once, with its size and when it goes; it is there until then, whatever sweeps pass, and its read-only folders go with it after; a
 * file named `keep` holds it, its notice starting anew once that is gone; the runtime's own `engine/imported/` is never touched. A daemon
 * killed while it removes the folder is finished by the next, which says it removed once. And `nemia doctor`'s words of it
 * (`importedSaid`) say the same date.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { testEngine } from 'agent-runtime/testing';
import { DAY, FIRST, placedOn, plantedAt, strayLinesOf, sweptOn } from '../../test/strays-stage.ts';
import { openedAt, type Store } from '../../test/products-stage.ts';
import { scratch } from 'test-kit/scratch';
import { importedSaid, IMPORTED_KEY } from './imported-folder.store.ts';
import { Effect } from 'effect';

const ROOT = scratch('wf-imported-folder-');
const engine = testEngine();

/** `use` over a store whose `imported/` holds a card and a read-only folder, and whose runtime keeps an `imported/` of its own. */
const swept = (use: (s: Store, folder: string) => Promise<void>) =>
  openedAt(fs.mkdtempSync(path.join(ROOT, 's-')), async (s) => {
    plantedAt(s, 'imported/inbox/old.md', 4096);
    plantedAt(s, 'imported/frozen/r-1/workflow/abc/build.md', 4096);
    plantedAt(s, 'engine/imported/tasks/t.jsonl');
    for (const at of ['abc', '']) fs.chmodSync(path.join(s.home, 'imported/frozen/r-1/workflow', at), 0o555);
    await use(s, path.join(s.home, 'imported'));
    assert.ok(fs.existsSync(path.join(s.home, 'engine/imported/tasks/t.jsonl')), "the runtime's own copy is its own sweep's");
  });

const reasonsOf = async (s: Store) => (await strayLinesOf(s)).map(({ reason }) => reason);

const date = (day: number) => new Date(FIRST + day * DAY).toISOString().slice(0, 10);

test('the folder is said once with its size and its date, is there until that date, and goes after it with its read-only folders', () =>
  swept(async (s, folder) => {
    for (const day of [0, 0.1, 6.99]) {
      await sweptOn(s, engine, day);
      assert.ok(fs.existsSync(path.join(folder, 'inbox/old.md')), `it is there on day ${day}`);
      const lines = await strayLinesOf(s);
      assert.deepEqual(
        lines.map(({ reason, waits }) => [reason, waits]),
        [['StrayFilesFound', undefined]],
      );
      assert.ok(lines[0]?.note.includes(date(7)), 'the line says when it goes');
      assert.match(lines[0]?.note ?? '', /\d+(\.\d+)? KB/, 'and what it takes');
      assert.ok((await placedOn(s, engine, day, importedSaid()))?.includes(date(7)), 'and nemia doctor says so too');
    }
    await sweptOn(s, engine, 7);
    assert.equal(fs.existsSync(folder), false);
    await sweptOn(s, engine, 8);
    assert.deepEqual(await reasonsOf(s), ['StrayFilesFound', 'StrayFilesRemoved']);
    assert.equal(await placedOn(s, engine, 8, importedSaid()), undefined);
  }));

test('a file named keep holds the folder past its date, and its notice starts anew once that is gone', () =>
  swept(async (s, folder) => {
    await sweptOn(s, engine, 0);
    fs.writeFileSync(path.join(folder, 'keep'), '');
    await sweptOn(s, engine, 30);
    assert.ok(fs.existsSync(path.join(folder, 'inbox/old.md')));
    assert.ok((await placedOn(s, engine, 30, importedSaid()))?.includes('imported/keep'));
    fs.rmSync(path.join(folder, 'keep'));
    await sweptOn(s, engine, 31);
    assert.ok(fs.existsSync(folder), 'its date is past, and it is said again first');
    await sweptOn(s, engine, 37.9);
    assert.ok(fs.existsSync(folder));
    await sweptOn(s, engine, 38);
    assert.equal(fs.existsSync(folder), false);
  }));

test('a removal a kill cut short is finished by the next sweep, and said once', () =>
  swept(async (s, folder) => {
    const marked = (removing: boolean) => JSON.stringify({ at: FIRST, bytes: 4096, removing });
    await Effect.runPromise(s.ks.docWrite(IMPORTED_KEY, { verb: 'create', expected: null, value: marked(true) }));
    fs.rmSync(path.join(folder, 'inbox'), { recursive: true });
    await sweptOn(s, engine, 7);
    assert.equal(fs.existsSync(folder), false);
    assert.deepEqual(await reasonsOf(s), ['StrayFilesRemoved']);
    await Effect.runPromise(s.ks.docWrite(IMPORTED_KEY, { verb: 'create', expected: null, value: marked(true) }));
    await sweptOn(s, engine, 8);
    assert.deepEqual(await reasonsOf(s), ['StrayFilesRemoved', 'StrayFilesRemoved'], 'gone whole before it was said');
    await Effect.runPromise(s.ks.docWrite(IMPORTED_KEY, { verb: 'create', expected: null, value: marked(false) }));
    await sweptOn(s, engine, 9);
    assert.equal((await reasonsOf(s)).length, 2, 'one a person moved out before its date is not said removed');
  }));
