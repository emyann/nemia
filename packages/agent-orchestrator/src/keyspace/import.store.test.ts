/**
 * What a kind's import does on disk (`kindKeyspace`, `import.store.ts`), on a toy kind over a scratch store: a file becomes its record and
 * is moved aside under `imported/`, a file at a held key is moved aside unwritten, a file over the ceiling stops the import whole naming
 * it, a file that does not read stays where it is, a file planted after the first open is imported by the next, and a read of a store
 * with nothing to import makes no file. In a program run under `importsAskedOnce` the folders are asked about once, so a file planted
 * after waits for the next run of it, and a refused import is asked again. An import due inside a GET's look
 * reads the disk. Which act each file gets is `importAct`'s, proved by `contracts/kind-import.contract.ts`.
 */
import { test, vi } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Cause, Effect, Exit } from 'effect';
import { scratch } from 'test-kit/scratch';
import { FileReads, fileReadsMemo, lookOpened } from '../file-reads/file-reads.store.ts';
import { asideOf, IMPORT_FRESH, importsAskedOnce, kindKeyspace, kindKeyspaceHeld, namesIn, type ImportKind } from './import.store.ts';
import { keyspaceFile, RECORD_CEILING } from './keyspace.store.ts';

/**
 * A toy kind: each `toys/<name>.json` that reads as JSON, a row of the `conversions` table (a doc table), at
 * `/registry/conversions/<name>`.
 */
const TOYS: ImportKind = {
  name: 'toys',
  folders: (home) => [path.join(home, 'toys')],
  files: (home) =>
    namesIn(path.join(home, 'toys'), '.json').map((name) => {
      const file = path.join(home, 'toys', `${name}.json`);
      return {
        file,
        key: `/registry/conversions/${name}`,
        aside: asideOf(home, file),
        read: (text: string) => {
          try {
            JSON.parse(text);
            return { value: text };
          } catch {
            return { unreadable: 'it is no JSON' };
          }
        },
      };
    }),
};

/** `text` planted as the toy `name`'s file in the store `root`. */
function planted(root: string, name: string, text: string) {
  const file = path.join(root, 'toys', `${name}.json`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
  return file;
}

/** The value of `key` in the store `root`'s keyspace, opened with its toys imported. */
const valueAt = async (root: string, key: string) =>
  Effect.runPromise(Effect.flatMap(kindKeyspace(root, TOYS), (ks) => ks.docGet(key))).then((r) => r?.value);

test('a planted file becomes its record and is moved under imported/', async () => {
  const root = scratch('wf-import-');
  const file = planted(root, 'a', '{"a":1}');
  assert.equal(await valueAt(root, '/registry/conversions/a'), '{"a":1}');
  assert.equal(fs.existsSync(file), false);
  assert.equal(fs.readFileSync(path.join(root, 'imported', 'toys', 'a.json'), 'utf8'), '{"a":1}');
});

test('a file at a key held already is moved aside unwritten, and the record held is kept', async () => {
  const root = scratch('wf-import-');
  planted(root, 'a', '{"a":1}');
  assert.equal(await valueAt(root, '/registry/conversions/a'), '{"a":1}');
  const again = planted(root, 'a', '{"a":2}');
  assert.equal(await valueAt(root, '/registry/conversions/a'), '{"a":1}');
  assert.equal(fs.existsSync(again), false);
  assert.equal(fs.readFileSync(path.join(root, 'imported', 'toys', 'a.json.2'), 'utf8'), '{"a":2}');
});

test('a file over the ceiling stops the import Invalid, and nothing is written or moved', async () => {
  const root = scratch('wf-import-');
  const small = planted(root, 'a', '{"a":1}');
  const big = planted(root, 'b', JSON.stringify({ b: 'x'.repeat(RECORD_CEILING) }));
  const exit = await Effect.runPromiseExit(kindKeyspace(root, TOYS));
  assert.ok(Exit.isFailure(exit));
  const refused = exit.cause.reasons.find(Cause.isFailReason)?.error;
  assert.equal(refused?._tag, 'Invalid');
  assert.deepEqual(refused?.details, { causes: [{ reason: 'FieldValueInvalid', field: path.join('toys', 'b.json') }] });
  assert.ok(fs.existsSync(small) && fs.existsSync(big));
  fs.rmSync(big);
  assert.equal(await valueAt(root, '/registry/conversions/a'), '{"a":1}');
});

test('a file that does not read as its kind is left where it is', async () => {
  const root = scratch('wf-import-');
  const file = planted(root, 'a', 'not json');
  assert.equal(await valueAt(root, '/registry/conversions/a'), undefined);
  assert.equal(fs.readFileSync(file, 'utf8'), 'not json');
});

test('a file planted after the first open is imported by the next', async () => {
  const root = scratch('wf-import-');
  planted(root, 'a', '{"a":1}');
  assert.equal(await valueAt(root, '/registry/conversions/a'), '{"a":1}');
  planted(root, 'b', '{"b":1}');
  assert.equal(await valueAt(root, '/registry/conversions/b'), '{"b":1}');
});

test('an import due again inside one look reads the disk, and takes up a file planted since the look listed the folder', async () => {
  const root = scratch('wf-import-');
  const look = lookOpened({ memo: fileReadsMemo(), look: undefined });
  const open = () => Effect.runPromise(Effect.provideService(Effect.asVoid(kindKeyspace(root, TOYS)), FileReads, look));
  const first = planted(root, 'a', '{"a":1}');
  await open();
  assert.equal(fs.existsSync(first), false);
  const since = planted(root, 'b', '{"b":1}');
  vi.useFakeTimers({ toFake: ['Date'] });
  try {
    vi.setSystemTime(Date.now() + IMPORT_FRESH * 2);
    await open();
  } finally {
    vi.useRealTimers();
  }
  assert.equal(fs.existsSync(since), false);
  assert.equal(fs.readFileSync(path.join(root, 'imported', 'toys', 'b.json'), 'utf8'), '{"b":1}');
});

test('a read of a store with no keyspace and nothing to import makes no file', async () => {
  const root = scratch('wf-import-');
  assert.equal(await Effect.runPromise(kindKeyspaceHeld(root, TOYS)), undefined);
  assert.equal(fs.existsSync(keyspaceFile(root)), false);
});

test("the keyspace's folder and file are its owner's alone", async () => {
  const root = scratch('wf-import-');
  planted(root, 'a', '{"a":1}');
  await valueAt(root, '/registry/conversions/a');
  assert.equal(fs.statSync(path.dirname(keyspaceFile(root))).mode & 0o777, 0o700);
  assert.equal(fs.statSync(keyspaceFile(root)).mode & 0o777, 0o600);
});

test("a keyspace an older release made at the umask's modes is made its owner's alone when it is opened", async () => {
  const root = scratch('wf-import-');
  fs.mkdirSync(path.dirname(keyspaceFile(root)), { recursive: true, mode: 0o755 });
  fs.chmodSync(path.dirname(keyspaceFile(root)), 0o755);
  fs.writeFileSync(keyspaceFile(root), '', { mode: 0o644 });
  fs.chmodSync(keyspaceFile(root), 0o644);
  planted(root, 'a', '{"a":1}');
  await valueAt(root, '/registry/conversions/a');
  assert.equal(fs.statSync(path.dirname(keyspaceFile(root))).mode & 0o777, 0o700);
  assert.equal(fs.statSync(keyspaceFile(root)).mode & 0o777, 0o600);
});

/** The folder `toys/` of `root` with its change time put `ms` before now. */
const aged = (root: string, ms: number) => {
  const when = new Date(Date.now() - ms);
  fs.utimesSync(path.join(root, 'toys'), when, when);
};

/** The times `dir` was listed while `fn` ran. */
const listings = async (dir: string, fn: () => Promise<unknown>) => {
  const spy = vi.spyOn(fs, 'readdirSync');
  try {
    await fn();
    return spy.mock.calls.filter(([at]) => String(at) === dir).length;
  } finally {
    spy.mockRestore();
  }
};

test('a second open over a folder changed long ago lists no folder', async () => {
  const root = scratch('wf-import-');
  planted(root, 'a', '{"a":1}');
  assert.equal(await valueAt(root, '/registry/conversions/a'), '{"a":1}');
  aged(root, IMPORT_FRESH * 10);
  await valueAt(root, '/registry/conversions/a');
  const seen = await listings(path.join(root, 'toys'), () => valueAt(root, '/registry/conversions/a'));
  assert.equal(seen, 0);
});

test('a file planted after the mark moves the change time and is imported', async () => {
  const root = scratch('wf-import-');
  planted(root, 'a', '{"a":1}');
  await valueAt(root, '/registry/conversions/a');
  aged(root, IMPORT_FRESH * 10);
  await valueAt(root, '/registry/conversions/a');
  planted(root, 'b', '{"b":1}');
  assert.equal(await valueAt(root, '/registry/conversions/b'), '{"b":1}');
});

test('a file planted while the mark was fresh is imported though the change time is put back', async () => {
  const root = scratch('wf-import-');
  planted(root, 'a', '{"a":1}');
  await valueAt(root, '/registry/conversions/a');
  const before = fs.statSync(path.join(root, 'toys'));
  planted(root, 'b', '{"b":1}');
  fs.utimesSync(path.join(root, 'toys'), before.atime, before.mtime);
  assert.equal(await valueAt(root, '/registry/conversions/b'), '{"b":1}');
});

/** The times the folder `toys/` of `root` was stat while `program` ran. */
const statsOf = <A, E>(root: string, program: Effect.Effect<A, E>) =>
  Effect.gen(function* () {
    const spy = vi.spyOn(fs, 'statSync');
    return yield* program.pipe(
      Effect.map(() => spy.mock.calls.filter(([at]) => String(at) === path.join(root, 'toys')).length),
      Effect.ensuring(Effect.sync(() => spy.mockRestore())),
    );
  });

test('under importsAskedOnce the second open stats no folder and leaves a file planted since, which the next run of the program imports', async () => {
  const root = scratch('wf-import-');
  const open = Effect.asVoid(kindKeyspace(root, TOYS));
  const pass = importsAskedOnce(
    Effect.gen(function* () {
      yield* open;
      const late = planted(root, 'b', '{"b":1}');
      const stats = yield* statsOf(root, open);
      return { stats, waits: fs.existsSync(late) };
    }),
  );
  planted(root, 'a', '{"a":1}');
  const aside = (name: string) => fs.existsSync(path.join(root, 'imported', 'toys', name));
  assert.deepEqual(await Effect.runPromise(pass), { stats: 0, waits: true });
  assert.deepEqual([aside('a.json'), aside('b.json')], [true, false]);
  await Effect.runPromise(pass);
  assert.equal(aside('b.json'), true);
});

test('under importsAskedOnce a refused import is asked again by the next open', async () => {
  const root = scratch('wf-import-');
  const small = planted(root, 'a', '{"a":1}');
  const big = planted(root, 'b', JSON.stringify({ b: 'x'.repeat(RECORD_CEILING) }));
  const refused = await Effect.runPromise(
    importsAskedOnce(
      Effect.gen(function* () {
        const first = yield* Effect.flip(kindKeyspace(root, TOYS));
        fs.rmSync(big);
        yield* kindKeyspace(root, TOYS);
        return first;
      }),
    ),
  );
  assert.equal(refused._tag, 'Invalid');
  assert.equal(fs.existsSync(small), false);
});

test('REFUSED: a file whose key is under no doc table dies naming the door, and nothing is moved', async () => {
  const root = scratch('wf-import-');
  const kind: ImportKind = {
    name: 'stray',
    folders: (home) => [path.join(home, 'toys')],
    files: (home) =>
      namesIn(path.join(home, 'toys'), '.json').map((name) => ({
        file: path.join(home, 'toys', `${name}.json`),
        key: `/registry/toys/${name}`,
        aside: asideOf(home, path.join(home, 'toys', `${name}.json`)),
        read: (text: string) => ({ value: text }),
      })),
  };
  const file = planted(root, 'a', '{"a":1}');
  const exit = await Effect.runPromiseExit(kindKeyspace(root, kind));
  assert.ok(Exit.isFailure(exit));
  assert.ok(fs.existsSync(file));
});
