/**
 * The files steps left, by the client against a served store (`served.ts`): `nemia get products`, a page of them with what they all come to
 * and the command of the next, `-w` and a label refused; `nemia download`, which writes one out and never over another file; and
 * `nemia delete`, after which it is listed as removed.
 */
import { afterAll, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { keepSteps, plantRun, plantRunStatus, RunId, runDoorAt } from 'agent-orchestrator/testing';
import type { ProductList } from 'objects';
import { scratch } from 'test-kit/scratch';
import { servedStore, write } from './served.ts';

const R = 'r-files';
const store = await servedStore('nemia-cli-products-', (root) => {
  for (const [name, text] of [
    ['a.md', 'one'],
    ['b.md', 'two!'],
  ] as const)
    write(path.join(root, 'runs', R, 'artifacts', 'write', name), text);
  plantRun(
    root,
    R,
    JSON.stringify({
      id: R,
      place: { kind: 'folder' },
      workspace: path.join(root, 'runs', R, 'work'),
      brief: 'Leave files.',
      createdAt: '2026-12-30T10:00:00.000Z',
      workflowDir: path.join(root, 'no-such-workflow'),
      stepsFiles: keepSteps(root, [{ name: 'write', after: [], body: 'Write it.', harness: 'codex', workspace: 'folder' }]),
      steps: { write: { taskId: 't-write', handedOff: 't-write' } },
    }),
  );
});
afterAll(() => store.stop());

const id = RunId.read(R);
await runDoorAt(store.root, ({ products }) => products.list(id, () => Effect.succeed([])));

/** The run said over and closed, as the run controller leaves one with nothing left to do. */
const runOver = async () => {
  const { metadata, spec, status } = JSON.parse((await store.nemia(['get', `runs/${R}`, '-o', 'json'])).out);
  plantRunStatus(store.root, R, JSON.stringify({ metadata, spec, status: { ...status, state: 'finished' } }));
  await runDoorAt(store.root, ({ runs }) => Effect.flatMap(runs.stamps(), (stamps) => runs.close(id, stamps.get(R) ?? '')));
};

/** The name of the product at `file`. */
const nameOf = async (file: string) => {
  const listed = await store.nemia(['get', 'products', '-o', 'json']);
  assert.equal(listed.code, 0, listed.err);
  const { items } = JSON.parse(listed.out) as ProductList;
  return items.find((one) => one.spec.path === file)?.metadata.name ?? '';
};

test('`nemia get products` prints a page of the files, what they all come to, and the command of the next page, which reads on', async () => {
  const listed = await store.nemia(['get', 'products', '--field-selector', `spec.run=${R}`, '--limit', '1']);
  assert.equal(listed.code, 0, listed.err);
  assert.match(listed.out, /^NAME +RUN +STEP +PATH +STATE +SIZE\nr-files\.\S+ +r-files +write +a\.md +kept +3 B\n$/);
  assert.match(listed.err, /2 kept, 7 B/);
  const next = /more: nemia (get products .*--continue \S+)/.exec(listed.err)?.[1]?.split(' ');
  assert.ok(next, listed.err);
  const last = await store.nemia(next);
  assert.match(last.out, / b\.md /);
  assert.doesNotMatch(last.err, /more:/);
});

test('`-o name` prints the names of one page, and the command of the next beside them', async () => {
  const listed = await store.nemia(['get', 'products', '-o', 'name', '--limit', '1']);
  assert.match(listed.out, /^products\/r-files\.\S+\n$/);
  const next = /more: nemia (get products -o name .*--continue \S+)/.exec(listed.err)?.[1]?.split(' ');
  assert.ok(next, listed.err);
  const last = await store.nemia(next);
  assert.match(last.out, /^products\/r-files\.\S+\n$/);
  assert.notEqual(last.out, listed.out);
  assert.doesNotMatch(last.err, /more:/);
});

test('REFUSED: a watch of them, a label and a limit of none, each with what to type instead', async () => {
  for (const [more, fix] of [
    [['-w'], 'nemia get products'],
    [['-l', 'a=b'], '--field-selector'],
    [['--limit', '0'], '--limit'],
  ] as const) {
    const refused = await store.nemia(['get', 'products', ...more]);
    assert.equal(refused.code, 2, refused.err);
    assert.ok(refused.err.includes(fix), refused.err);
  }
});

test('`nemia download` writes a file out, and never over one that is there', async () => {
  const out = path.join(scratch('nemia-cli-download-'), 'got.md');
  const name = await nameOf('b.md');
  const got = await store.nemia(['download', name, '--out', out]);
  assert.equal(got.code, 0, got.err);
  assert.equal(fs.readFileSync(out, 'utf8'), 'two!');
  fs.writeFileSync(out, 'mine');
  const again = await store.nemia(['download', name, '--out', out]);
  assert.equal(again.code, 2, again.err);
  assert.equal(fs.readFileSync(out, 'utf8'), 'mine');
  assert.equal((await store.nemia(['download', 'r-files.9.0000000000000000', '--out', out])).code, 2);
});

test('`nemia delete products/<name>` removes one once its run is over, and it is listed as removed', async () => {
  const name = await nameOf('a.md');
  const inPlay = await store.nemia(['delete', `products/${name}`]);
  assert.notEqual(inPlay.code, 0, inPlay.err);
  assert.ok(inPlay.err.includes(`nemia cancel ${R}`), inPlay.err);
  await runOver();
  const removed = await store.nemia(['delete', `products/${name}`]);
  assert.equal(removed.code, 0, removed.err);
  const one = await store.nemia(['get', `products/${name}`]);
  assert.match(one.out, /removed/);
  const gone = await store.nemia(['download', name]);
  assert.notEqual(gone.code, 0, gone.err);
  assert.match(gone.err, /was removed/);
});

test('`nemia delete runs/<name> --products keep` keeps its files, which are listed as those of a run that is gone and deleted from there', async () => {
  const deleted = await store.nemia(['delete', `runs/${R}`, '--products', 'keep']);
  assert.equal(deleted.code, 0, deleted.err);
  assert.match(deleted.out, /kept 1 file /);
  const gone = ['get', 'products', '-o', 'name', '--field-selector', 'status.owner=removed'];
  const [name, ...more] = (await store.nemia(gone)).out.trim().split('\n');
  assert.deepEqual(more, []);
  const removed = await store.nemia(['delete', name ?? '']);
  assert.equal(removed.code, 0, removed.err);
  assert.equal((await store.nemia(gone)).out, '');
  assert.ok(!fs.existsSync(path.join(store.root, 'runs', R)));
});
