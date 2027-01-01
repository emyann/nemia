/**
 * The files steps left as one list (`product-list.verb.ts`) and the removal of one (`products.store.ts`, `remove`), on a real store folder:
 * what each selector keeps over two factories, off the rows alone; a page and what the whole comes to; and what a removal does of the file
 * and of its row, its run in play or at rest, the file changed or behind a link.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { aStore, ID, runOf, stepAt, type Store } from '../../test/products-stage.ts';
import { runInPlayFixes } from '../fixes/index.ts';
import { Conflict, Invalid, NotFound } from '../refusal/refusal.ts';
import { runPut } from '../runs/rows.store.ts';
import { RunDoor } from '../runs/runs.store.ts';
import { productBytes, productGet, productRemoved, productsListed } from './product-list.verb.ts';

const OTHER = 'r-2';

/** `program` over the store's own door and engine. */
const on = <A, E>(s: Store, program: Effect.Effect<A, E, Effect.Services<ReturnType<typeof productBytes>>>) =>
  Effect.runPromise(program.pipe(Effect.provideService(RunDoor, s.door), Effect.provide(s.engine)));

/** Two runs over, one of the factory `yard` and one of `mill`, each with its files listed. */
const twoFactories = async () => {
  const s = await aStore();
  await Effect.runPromise(s.door.runs.create({ ...runOf({ make: stepAt('make', true), check: stepAt('check', true) }), factory: 'yard' }));
  await Effect.runPromise(s.door.runs.create({ ...runOf({ make: stepAt('make', true, { id: OTHER }) }, OTHER), factory: 'mill' }));
  s.left('make', { 'a.md': 'one', 'b/c.md': 'three' });
  s.left('check', { 'log.txt': '1234567' });
  s.left('make', { 'z.md': 'ok' }, OTHER);
  await s.over();
  await s.over(OTHER);
  await s.pass();
  return s;
};

const pathsOf = (list: Effect.Success<ReturnType<typeof productsListed>>) => list.items.map((one) => one.spec.path);

/** The product at `file` of the list. */
const named = async (s: Store, file: string) => {
  const found = (await on(s, productsListed(null, {}))).items.find((one) => one.spec.path === file);
  assert.ok(found !== undefined, `${file} is listed`);
  return found;
};

const refusalOf = (s: Store, program: Parameters<typeof on>[1]) => on(s, Effect.flip(program));

describe('the list, over two factories', () => {
  test('is narrowed by each selector, off the rows alone', async () => {
    const s = await twoFactories();
    fs.rmSync(path.join(s.home, 'runs'), { recursive: true });
    const lists = [
      [null, undefined, ['z.md', 'log.txt', 'a.md', 'b/c.md']],
      ['yard', undefined, ['log.txt', 'a.md', 'b/c.md']],
      ['mill', undefined, ['z.md']],
      [null, 'spec.step=make', ['z.md', 'a.md', 'b/c.md']],
      ['yard', 'spec.step=make', ['a.md', 'b/c.md']],
      [null, `spec.run=${ID},spec.step=check`, ['log.txt']],
      [null, 'status.state=removed', []],
      ['nowhere', undefined, []],
    ] as const;
    for (const [factory, fieldSelector, kept] of lists)
      assert.deepEqual(
        pathsOf(await on(s, productsListed(factory, { fieldSelector }))).sort(),
        [...kept].sort(),
        `${factory} ${fieldSelector}`,
      );
    const yard = await on(s, productsListed('yard', {}));
    assert.deepEqual(yard.metadata.totals, {
      kept: { files: 3, bytes: 15 },
      removed: { files: 0, bytes: 0 },
      lost: { files: 0, bytes: 0 },
    });
  });

  test('is read a page at a time, each with what is left and what the whole comes to', async () => {
    const s = await twoFactories();
    const whole = pathsOf(await on(s, productsListed(null, {})));
    const read: string[] = [];
    let next: string | undefined;
    do {
      const page = await on(s, productsListed(null, { limit: 1, continue: next }));
      read.push(...pathsOf(page));
      assert.equal(page.metadata.remainingItemCount, whole.length - read.length);
      assert.equal(page.metadata.totals.kept.files, whole.length);
      next = page.metadata.continue;
    } while (next !== undefined);
    assert.deepEqual(read, whole);
  });

  test('says what each file is shown as, by its name', async () => {
    const s = await aStore();
    await Effect.runPromise(s.door.runs.create(runOf({ make: stepAt('make', true) })));
    s.left('make', { 'bar.PNG': 'x', 'a.md': 'x', 'b.bin': 'x' });
    await s.over();
    await s.pass();
    const { items } = await on(s, productsListed(null, {}));
    assert.deepEqual(Object.fromEntries(items.map(({ spec }) => [spec.path, spec.kind])), {
      'bar.PNG': 'image',
      'a.md': 'text',
      'b.bin': 'other',
    });
  });

  test('refuses a token of no page and a limit of none', async () => {
    const s = await twoFactories();
    for (const query of [{ continue: 'YQ' }, { continue: '?' }, { limit: 0 }, { limit: Number.NaN }, { fieldSelector: 'spec.x=1' }])
      assert.ok((await refusalOf(s, productsListed(null, query))) instanceof Invalid, JSON.stringify(query));
  });
});

describe('one product', () => {
  test('is read by its name in its own factory alone, and opened', async () => {
    const s = await twoFactories();
    const { metadata } = await named(s, 'a.md');
    assert.equal(metadata.namespace, 'yard');
    assert.equal((await on(s, productGet('yard', metadata.name))).spec.step, 'make');
    assert.ok((await refusalOf(s, productGet('mill', metadata.name))) instanceof NotFound);
    assert.ok((await refusalOf(s, productRemoved('mill', metadata.name))) instanceof NotFound);
    const { opened } = await on(s, productBytes('yard', metadata.name));
    assert.equal(opened.bytes?.toString(), 'one');
  });

  test('removed, its bytes are gone and it stays listed as removed; asked again, nothing is written', async () => {
    const s = await twoFactories();
    const { metadata } = await named(s, 'a.md');
    const after = await on(s, productRemoved('yard', metadata.name));
    assert.deepEqual(after.status, { state: 'removed', size: 3, owner: 'present' });
    assert.ok(!fs.existsSync(path.join(s.folder('make'), 'a.md')));
    assert.ok(fs.existsSync(path.join(s.folder('make'), 'b/c.md')));
    await s.pass();
    assert.deepEqual(await on(s, productGet('yard', metadata.name)), after);
    assert.deepEqual(await on(s, productRemoved('yard', metadata.name)), after);
    const list = await on(s, productsListed('yard', { fieldSelector: 'status.state=removed' }));
    assert.deepEqual([pathsOf(list), list.metadata.totals.removed], [['a.md'], { files: 1, bytes: 3 }]);
    assert.equal((await on(s, productBytes('yard', metadata.name))).opened.said, 'removed');
  });

  test('found gone when it is opened, it is said lost there and in the list', async () => {
    const s = await twoFactories();
    const { metadata } = await named(s, 'a.md');
    fs.rmSync(path.join(s.folder('make'), 'a.md'));
    assert.equal((await on(s, productBytes('yard', metadata.name))).opened.said, 'lost');
    assert.equal((await on(s, productGet('yard', metadata.name))).status.state, 'lost');
    assert.equal((await on(s, productRemoved('yard', metadata.name))).status.state, 'lost');
  });

  test('REFUSED while its run is in play, saying how the run is ended', async () => {
    const s = await twoFactories();
    const { metadata } = await named(s, 'a.md');
    await Effect.runPromise(s.ks.within((tx) => runPut(tx, ID, 'status', { open: 1 })));
    const refused = await refusalOf(s, productRemoved('yard', metadata.name));
    assert.ok(refused instanceof Conflict);
    assert.deepEqual([refused.details?.kind, refused.details?.name], ['Run', ID]);
    assert.deepEqual(refused.details?.remedies, runInPlayFixes(ID));
    assert.ok(fs.existsSync(path.join(s.folder('make'), 'a.md')));
    assert.equal((await on(s, productGet('yard', metadata.name))).status.state, 'kept');
  });

  test('REFUSED where the file was written again since, the row then saying what is there', async () => {
    const s = await twoFactories();
    const { metadata } = await named(s, 'a.md');
    s.left('make', { 'a.md': 'another' });
    assert.ok((await refusalOf(s, productRemoved('yard', metadata.name))) instanceof Conflict);
    assert.equal(fs.readFileSync(path.join(s.folder('make'), 'a.md'), 'utf8'), 'another');
    assert.deepEqual((await on(s, productGet('yard', metadata.name))).status, { state: 'kept', size: 7, owner: 'present' });
    assert.equal((await on(s, productRemoved('yard', metadata.name))).status.state, 'removed');
  });

  test('behind a link, what the link leads to stays', async () => {
    const s = await twoFactories();
    const { metadata } = await named(s, 'b/c.md');
    const away = path.join(s.home, 'away');
    fs.renameSync(path.join(s.folder('make'), 'b'), away);
    fs.symlinkSync(away, path.join(s.folder('make'), 'b'));
    await on(s, productRemoved('yard', metadata.name));
    assert.equal(fs.readFileSync(path.join(away, 'c.md'), 'utf8'), 'three');
  });
});
