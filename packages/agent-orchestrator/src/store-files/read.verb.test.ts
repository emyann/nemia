/**
 * The files of a run's steps as a read answers them, on a real folder: which reads look at the disk, seen by a watching spy on `fs`, what a
 * page holds, what a file opened is said to be and what is written of it. Where a read takes its files from and what is said of one opened
 * are proved (`contracts/products-read.contract.ts`); here is that the reads ask them.
 */
import { describe, test, vi } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect, Layer } from 'effect';
import { aStore, ID, runOf, stepAt, type Store } from '../../test/products-stage.ts';
import { StoreRoot } from '../config/root.store.ts';
import type { EngineService } from '../runtime-client.ts';
import { RunDoor } from '../runs/runs.store.ts';
import { namedProducts, productOpened, runProducts, stepProducts } from './read.verb.ts';

const run = Effect.runPromise;

/** `read` over the store `s`. */
const asked = <A, E>(s: Store, read: Effect.Effect<A, E, StoreRoot | EngineService>) =>
  run(read.pipe(Effect.provide(Layer.mergeAll(Layer.succeed(RunDoor)(s.door), Layer.succeed(StoreRoot)(s.home), s.engine))));

/** The looks `read` takes at a run's files folders, each the path looked at from `artifacts`. */
const looksOf = async (read: () => Promise<unknown>) => {
  const spies = (['lstat', 'readdir', 'readFile', 'open'] as const).map((name) => vi.spyOn(fs.promises, name));
  try {
    await read();
    return spies.flatMap((spy) => spy.mock.calls.map(([at]) => String(at))).filter((at) => at.includes('/artifacts'));
  } finally {
    for (const spy of spies) spy.mockRestore();
  }
};

/** A store whose run is over, its step `make` having left `files`. */
const finished = async (files: Readonly<Record<string, string>>) => {
  const s = await aStore();
  await run(s.door.runs.create(runOf({ make: stepAt('make', true) })));
  s.left('make', files);
  await s.over();
  return s;
};

const pathsOf = (page: { readonly items: readonly { readonly relativePath?: string }[] }) => page.items.map((file) => file.relativePath);

describe('where a read looks', () => {
  test('a finished run is answered off its rows: its totals, its files, those named, with no look at a files folder', async () => {
    const s = await finished({ 'a.md': 'one', 'deep/b.png': 'four' });
    await s.pass();
    const looks = await looksOf(async () => {
      assert.deepEqual([...(await asked(s, runProducts(ID)))], [['make', { count: 2, size: 7, gone: 0, deeper: false, error: null }]]);
      assert.deepEqual(pathsOf(await asked(s, stepProducts(ID, 'make'))), ['a.md', 'deep/b.png']);
      assert.deepEqual([...(await asked(s, namedProducts(ID, 'make', ['deep/b.png', 'never.md']))).keys()], ['deep/b.png']);
    });
    assert.deepEqual(looks, []);
  });

  test('a run never listed is listed as it is opened, and its files are in the first answer', async () => {
    const s = await finished({ 'a.md': 'one', 'deep/b.png': 'four' });
    assert.deepEqual(await s.folders(), []);
    assert.equal((await asked(s, runProducts(ID))).get('make')?.count, 2);
    assert.deepEqual(await s.rows(), { make: { 'a.md': 'kept', 'deep/b.png': 'kept' } });
  });

  test('a step at work shows a file just written and no row of it; its run looks at the top alone', async () => {
    const s = await aStore();
    await run(s.door.runs.create(runOf({ make: stepAt('make', false) })));
    s.left('make', { 'a.md': 'one', 'deep/b.png': 'four', 'given/x': 'x' });
    const looks = await looksOf(async () => {
      assert.deepEqual((await asked(s, runProducts(ID))).get('make'), { count: 1, size: 3, gone: 0, deeper: true, error: null });
    });
    assert.ok(
      looks.every((at) => !at.includes('/deep/') && !at.endsWith('/deep')),
      looks.join(' '),
    );
    const page = await asked(s, stepProducts(ID, 'make'));
    assert.deepEqual([page.count, page.size, pathsOf(page)], [2, 7, ['a.md', 'deep/b.png']]);
    assert.equal((await asked(s, namedProducts(ID, 'make', ['deep/b.png']))).get('deep/b.png')?.size, 4);
    assert.deepEqual(await s.folders(), []);
  });

  test('a step signed off whose check is at work shows what the check adds, and the rows say it once the check ended', async () => {
    const s = await aStore();
    await run(s.door.runs.create(runOf({ make: stepAt('make', true) })));
    s.left('make', { 'a.md': 'one' });
    await s.pass();
    const checked = (verdict: string) =>
      run(
        s.ks.within((tx) =>
          tx.rows.run(
            `INSERT INTO checks (run, step, try, name, verdict) VALUES (?, 'make', 1, 'unit', ?)
             ON CONFLICT DO UPDATE SET verdict = excluded.verdict`,
            [ID, verdict],
          ),
        ),
      );
    await checked('unfinished');
    s.left('make', { 'shot.png': 'two' });
    assert.deepEqual(pathsOf(await asked(s, stepProducts(ID, 'make'))), ['a.md', 'shot.png']);
    assert.deepEqual(await s.rows(), { make: { 'a.md': 'kept' } });
    await checked('passed');
    assert.deepEqual(pathsOf(await asked(s, stepProducts(ID, 'make'))), ['a.md', 'shot.png']);
    assert.deepEqual(await s.rows(), { make: { 'a.md': 'kept', 'shot.png': 'kept' } });
  });

  test('a folder that does not read fails the page of its files, and is never an empty one', async (c) => {
    if (process.getuid?.() === 0) return c.skip('root reads what a mode forbids');
    const s = await finished({ 'a.md': 'one' });
    fs.chmodSync(s.folder('make'), 0o000);
    c.onTestFinished(() => fs.chmodSync(s.folder('make'), 0o755));
    await assert.rejects(asked(s, stepProducts(ID, 'make')));
    assert.notEqual((await asked(s, runProducts(ID))).get('make')?.error, null);
  });
});

describe("a page of a step's files", () => {
  const names = [...Array.from({ length: 249 }, (_, i) => `f${i}.txt`), 'deep/é/ \u{1F600}.md', '\u{FF5E}.md'];
  const left = Object.fromEntries(names.map((name) => [name, 'x']));

  const stepPage = (s: Store, from: string) => asked(s, stepProducts(ID, 'make', { from, limit: 100 }));

  const walked = async (s: Store) => {
    const pages: string[][] = [];
    for (let from: string | null = ''; from !== null;) {
      const page: Awaited<ReturnType<typeof stepPage>> = await stepPage(s, from);
      pages.push(page.items.map((file) => file.relativePath ?? ''));
      from = page.next;
    }
    return pages;
  };

  test('each file is on one page, in the same order off the disk while its step works as off its rows after', async () => {
    const s = await aStore();
    await run(s.door.runs.create(runOf({ make: stepAt('make', false) })));
    s.left('make', left);
    const working = await walked(s);
    await run(s.door.runs.rewrite(runOf({ make: stepAt('make', true) })));
    await s.pass();
    const done = await walked(s);
    assert.deepEqual(done, working);
    assert.deepEqual(
      done.map((page) => page.length),
      [100, 100, 51],
    );
    assert.deepEqual(new Set(done.flat()), new Set(names));
    assert.deepEqual(pathsOf(await asked(s, stepProducts(ID, 'make', { from: 'f7.txt', limit: 1 }))), ['f7.txt']);
  });

  test('its totals weigh the kept alone and count the gone, of which each says which it is, with its size', async () => {
    const s = await finished({ a: '1', b: '22', c: '333' });
    await s.pass();
    await run(
      s.ks.within((tx) =>
        Effect.andThen(
          tx.rows.run("UPDATE products SET state = 'removed' WHERE path = 'b'", []),
          tx.rows.run("UPDATE products SET state = 'lost' WHERE path = 'c'", []),
        ),
      ),
    );
    const { items, ...totals } = await asked(s, stepProducts(ID, 'make'));
    assert.deepEqual(totals, { count: 3, size: 1, gone: 2, next: null });
    assert.deepEqual(
      items.map((file) => ('state' in file ? [file.state, file.size, 'url' in file] : [])),
      [
        ['kept', 1, true],
        ['removed', 2, false],
        ['lost', 3, false],
      ],
    );
  });
});

describe('one file opened', () => {
  const headOf = (s: Store) => run(s.ks.head);
  const opened = async (s: Store, file: string) => {
    const { said, bytes } = await asked(s, productOpened(ID, 'make', file));
    return bytes === null ? said : bytes.toString();
  };

  test('kept by its row and gone from the disk, it is lost, its row says so with its size, and its run is announced once', async () => {
    const s = await finished({ 'a.md': 'one', b: '2' });
    await s.pass();
    assert.equal(await opened(s, 'a.md'), 'one');
    fs.rmSync(path.join(s.folder('make'), 'a.md'));
    const before = await headOf(s);
    assert.equal(await opened(s, 'a.md'), 'lost');
    assert.deepEqual(
      (await s.folders())[0]?.products.map((p) => [p.path, p.state, p.size]),
      [
        ['a.md', 'lost', 3],
        ['b', 'kept', 1],
      ],
    );
    const after = await headOf(s);
    assert.equal(after, before + 1);
    assert.equal(await opened(s, 'a.md'), 'lost');
    assert.equal(await headOf(s), after);
  });

  test('its step deleted it since it was listed, and signed off: the folder is listed first, so it is absent and never lost', async () => {
    const s = await finished({ 'a.md': 'one' });
    await s.pass();
    fs.rmSync(path.join(s.folder('make'), 'a.md'));
    await run(
      s.ks.within((tx) =>
        Effect.andThen(tx.rows.run('UPDATE product_folders SET try = 0', []), tx.rows.run('UPDATE runs SET products_seen = 0', [])),
      ),
    );
    assert.equal(await opened(s, 'a.md'), 'absent');
  });

  test('of a run whose files Nemia removed, it is removed; a path nothing is said of is absent', async () => {
    const s = await finished({ 'a.md': 'one' });
    await run(s.door.runs.dropFiles(ID));
    assert.equal(await opened(s, 'a.md'), 'removed');
    assert.equal(await opened(s, 'never.md'), 'absent');
  });

  test('a link put at its path, or on the way to it, serves nothing and leaves its row kept', async () => {
    const s = await finished({ 'a.md': 'one', 'deep/b': '2' });
    await s.pass();
    const out = path.join(s.home, 'out');
    fs.mkdirSync(out);
    fs.writeFileSync(path.join(out, 'b'), 'secret');
    for (const at of ['a.md', 'deep']) fs.rmSync(path.join(s.folder('make'), at), { recursive: true });
    fs.symlinkSync(path.join(out, 'b'), path.join(s.folder('make'), 'a.md'));
    fs.symlinkSync(out, path.join(s.folder('make'), 'deep'));
    assert.deepEqual([await opened(s, 'a.md'), await opened(s, 'deep/b')], ['absent', 'absent']);
    assert.deepEqual(await s.rows(), { make: { 'a.md': 'kept', 'deep/b': 'kept' } });
  });
});

describe('how a picture compared to the base', () => {
  const kept = { base: 'c1', at: 'differs' as const };
  const compare = async (s: Store) => {
    const row = (await asked(s, namedProducts(ID, 'make', ['a.png']))).get('a.png');
    assert.ok(row);
    await run(s.door.products.compared(ID, 'make', [{ ...row, compared: kept }]));
  };
  const known = async (s: Store) => (await asked(s, namedProducts(ID, 'make', ['a.png']))).get('a.png')?.compared;

  test('is kept on its row with nothing announced, and forgotten once the file is written again', async () => {
    const s = await aStore();
    await run(s.door.runs.create(runOf({ make: stepAt('make', true) })));
    s.left('make', { 'a.png': 'one' });
    await s.pass();
    const before = await run(s.ks.head);
    await compare(s);
    assert.deepEqual([await known(s), await run(s.ks.head)], [kept, before]);
    await run(s.door.runs.rewrite(runOf({ make: stepAt('make', true, { n: 2 }) })));
    s.left('make', { 'a.png': 'another' });
    await s.pass();
    assert.equal(await known(s), null);
  });

  test('of a file written since it was read is not kept', async () => {
    const s = await finished({ 'a.png': 'one' });
    await s.pass();
    const row = (await asked(s, namedProducts(ID, 'make', ['a.png']))).get('a.png');
    assert.ok(row);
    await run(s.door.products.compared(ID, 'make', [{ ...row, size: 9, compared: kept }]));
    assert.equal(await known(s), null);
  });
});
