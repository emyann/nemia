/**
 * The factory ledger over a scratch store: an edit made outside Nemia is found by whichever look comes next, a stopped daemon's first
 * among them; a write of Nemia's hides none made before it and is reported as none, though it failed or another was under way; a write
 * happens whatever becomes of its ledger; what an entry says of files added, changed and removed; and a tree that did not move is not
 * read. What a look decides is proved (`contracts/outside-edit.contract.ts`): here is what it is handed, and what is done with it.
 */
import { test, vi } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { scratch } from 'test-kit/scratch';
import { isOutsideEdit } from 'objects';
import { StoreRoot } from '../config/root.store.ts';
import { keyspaceAt } from '../keyspace/keyspace.store.ts';
import { auditFile } from './audit.store.ts';
import { auditRead } from './audit.verb.ts';
import { factoryLooked, nemiaWrites } from './ledger.store.ts';

const PLAN = 'tree/workflows/dev/plan.md';

/** A store with one factory, `team`: a workflow of two files and an agent; and where a file of the factory is. */
function store() {
  const home = scratch('wf-ledger-');
  const at = (file: string) => path.join(home, 'factories', 'team', file);
  const put = (file: string, text: string | Buffer) => {
    fs.mkdirSync(path.dirname(at(file)), { recursive: true });
    fs.writeFileSync(at(file), text);
  };
  put('tree/workflows/dev/WORKFLOW.md', '---\ndescription: Dev.\n---\n');
  put(PLAN, 'one\ntwo\nthree\n');
  put('tree/workflows/agents/scribe.md', 'Write it.\n');
  return { home, at, put };
}

/** One look at the factory, its files asked to have been still for `stillAsked`: how many entries it recorded, and its print. */
const look = (home: string, stillAsked = 0, was?: string) => Effect.runPromise(factoryLooked(home, 'team', { stillAsked, was }));

/** The edits made outside the audit log of `home` holds, oldest first. */
const edits = async (home: string) =>
  (await Effect.runPromise(Effect.provideService(auditRead({ limit: null }), StoreRoot, home))).items.filter(isOutsideEdit).reverse();

/** A write of Nemia's on the factory, its act `act`. */
const written = (home: string, act: () => void) => Effect.runPromise(nemiaWrites(home, 'team', Effect.sync(act)));

test('an edit made while nothing looked is found by the first look of a ledger opened afresh over the same store', async () => {
  const { home, put } = store();
  await look(home);
  put(PLAN, 'one\n2\nthree\n');
  const again = scratch('wf-ledger-again-');
  fs.cpSync(home, again, { recursive: true });
  assert.equal((await look(again)).recorded, 1);
  const [edit] = await edits(again);
  assert.deepEqual(edit?.objectRef, { resource: 'workflows', name: 'dev', namespace: 'team' });
  assert.deepEqual(edit?.files, [
    { path: PLAN, change: 'changed', added: 1, removed: 1, diff: ['@@ -1,3 +1,3 @@', ' one', '-two', '+2', ' three'].join('\n') },
  ]);
  assert.equal((await look(again)).recorded, 0, 'it is reported once');
});

test('an edit made just before a write of Nemia’s is one entry, holding what was edited and none of what Nemia wrote', async () => {
  const { home, put } = store();
  await look(home);
  put(PLAN, 'one\nby hand\nthree\n');
  await written(home, () => put(PLAN, 'one\nby Nemia\nthree\n'));
  await look(home);
  const all = await edits(home);
  assert.equal(all.length, 1);
  assert.match(all[0]?.files[0]?.diff ?? '', /\+by hand/);
  assert.doesNotMatch(all[0]?.files[0]?.diff ?? '', /by Nemia/);
});

test('a write that fails is closed: what it left is Nemia’s, and an edit after it is still found', async () => {
  const { home, put } = store();
  await look(home);
  const failing = nemiaWrites(
    home,
    'team',
    Effect.andThen(
      Effect.sync(() => put(PLAN, 'half\n')),
      Effect.fail('refused' as const),
    ),
  );
  assert.equal(await Effect.runPromise(Effect.flip(failing)), 'refused');
  assert.equal((await look(home)).recorded, 0);
  put(PLAN, 'by hand\n');
  assert.equal((await look(home)).recorded, 1);
});

test('of two writes under way at once, neither’s files are reported: not while the other is open, nor after both', async () => {
  const { home, put } = store();
  await look(home);
  const inner = nemiaWrites(
    home,
    'team',
    Effect.sync(() => put(PLAN, 'inner\n')),
  );
  const outer = Effect.gen(function* () {
    put('tree/workflows/agents/scribe.md', 'outer\n');
    yield* inner;
    return yield* factoryLooked(home, 'team', { stillAsked: 0, was: undefined });
  });
  assert.equal((await Effect.runPromise(nemiaWrites(home, 'team', outer))).recorded, 0);
  assert.equal((await look(home)).recorded, 0);
});

test('a write cut off long ago is taken as Nemia’s, and an edit after that is found', async () => {
  const { home, put } = store();
  await look(home);
  await Effect.runPromise(
    Effect.flatMap(keyspaceAt(auditFile(home)), (keyspace) =>
      keyspace.within((tx) =>
        tx.rows.run('INSERT INTO factory_ledger_writes (id, factory, opened_at) VALUES (?, ?, ?)', ['w', 'team', Date.now() - 600_000]),
      ),
    ),
  );
  put(PLAN, 'half\n');
  assert.equal((await look(home)).recorded, 0);
  put(PLAN, 'by hand\n');
  assert.equal((await look(home)).recorded, 1);
});

test('a write whose ledger cannot be opened still happens, and answers what it answers', async () => {
  const { home, at, put } = store();
  fs.mkdirSync(auditFile(home), { recursive: true });
  await written(home, () => put(PLAN, 'written\n'));
  assert.equal(fs.readFileSync(at(PLAN), 'utf8'), 'written\n');
});

test('files added, changed and removed in two definitions are two entries, a file that is no text named with no diff', async () => {
  const { home, at, put } = store();
  put('tree/workflows/dev/old.md', 'old\n');
  await look(home);
  put('tree/workflows/dev/new.md', 'new\n');
  put('tree/workflows/dev/logo.png', Buffer.from([0x89, 0x50, 0x00, 0xff]));
  put(PLAN, 'one\n');
  fs.rmSync(at('tree/workflows/dev/old.md'));
  put('tree/workflows/agents/scribe.md', 'Write it well.\n');
  assert.equal((await look(home)).recorded, 2);
  const said = (await edits(home)).map((edit) => [
    `${edit.objectRef.resource}/${edit.objectRef.name}`,
    edit.files.map((file) => [path.basename(file.path), file.change, file.added, file.removed]),
  ]);
  assert.deepEqual(
    said.sort((a, b) => (String(a[0]) < String(b[0]) ? -1 : 1)),
    [
      ['agents/scribe', [['scribe.md', 'changed', 1, 1]]],
      [
        'workflows/dev',
        [
          ['logo.png', 'added', undefined, undefined],
          ['new.md', 'added', 1, 0],
          ['old.md', 'removed', 0, 1],
          ['plan.md', 'changed', 0, 2],
        ],
      ],
    ],
  );
});

test('a long diff is cut and says so, its counts those of the whole change', async () => {
  const { home, put } = store();
  await look(home);
  put('tree/workflows/dev/long.md', 'a line\n'.repeat(500));
  await look(home);
  const [file] = (await edits(home))[0]?.files ?? [];
  assert.deepEqual([file?.cut, file?.added, file?.diff?.split('\n').length], [true, 500, 200]);
});

test('files that moved a moment ago are left for a later look, which is handed no print to pass them by', async () => {
  const { home, put } = store();
  await look(home);
  put(PLAN, 'by hand\n');
  assert.deepEqual(await look(home, 3_600_000), { recorded: 0, print: undefined });
  assert.equal((await look(home)).recorded, 1);
});

test('a file and a folder that cannot be read hide no edit of the others, and stop no write of Nemia’s', async (t) => {
  if (process.getuid?.() === 0) return t.skip('root reads what a mode forbids');
  const { home, at, put } = store();
  await look(home);
  fs.chmodSync(at('tree/workflows/dev/WORKFLOW.md'), 0o000);
  fs.chmodSync(at('tree/workflows/agents'), 0o000);
  t.onTestFinished(() => fs.chmodSync(at('tree/workflows/agents'), 0o755));
  put(PLAN, 'by hand\n');
  assert.equal((await look(home)).recorded, 1);
  await written(home, () => put(PLAN, 'by Nemia\n'));
  assert.equal((await look(home)).recorded, 0, 'the write was opened and closed');
  fs.chmodSync(at('tree/workflows/dev/WORKFLOW.md'), 0o644);
  fs.chmodSync(at('tree/workflows/agents'), 0o755);
  assert.equal((await look(home)).recorded, 0, 'the ledger kept what they held');
  put('tree/workflows/agents/scribe.md', 'By hand.\n');
  assert.equal((await look(home)).recorded, 1);
});

test('a look at a tree that did not move reads no file of it', async () => {
  const { home, put } = store();
  const { print } = await look(home);
  const reads = vi.spyOn(fs, 'readFileSync');
  const read = () => reads.mock.calls.filter(([file]) => String(file).startsWith(path.join(home, 'factories'))).length;
  assert.deepEqual(await look(home, 0, print), { recorded: 0, print });
  assert.equal(read(), 0);
  put(PLAN, 'by hand\n');
  assert.equal((await look(home, 0, print)).recorded, 1);
  assert.ok(read() > 0);
});
