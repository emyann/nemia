/**
 * Whole scans of what Nemia fills outside the store (`scanStarted`, `scanStopped`, `scanNow`), each in its real thread over planted
 * folders, on a store at a scratch path that is not the default: one runs at a time, in one process or two; what the last whole one found
 * outlives a stop, a failure and a restart; and what it counts, where, once. What becomes of a folder, and which it reaches, are laws
 * (`contracts/scan-folder.contract.ts`): here each is wired.
 */
import { afterEach, beforeEach, describe, test, vi } from 'vitest';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Worker } from 'node:worker_threads';
import { Effect, FiberHandle, Layer, ManagedRuntime } from 'effect';
import type { StorageScan } from 'objects';
import { scratch } from 'test-kit/scratch';
import { configGiven } from '../../test/config-given.ts';
import { addFactoryAt, plantFactory } from '../../testing.ts';
import { ScanFiber, scanFiberLayer, scanNow, scanStarted, scanStopped } from './scan.verb.ts';

const BASE = scratch('wf-scan-');

let root!: string;
let store!: string;
let made: Worker[] = [];
let ended: (() => Promise<void>)[] = [];
const onWorker = (worker: Worker) => void made.push(worker);

beforeEach(() => {
  root = fs.realpathSync(fs.mkdtempSync(path.join(BASE, 's-')));
  store = path.join(root, 'a', 'store');
  fs.mkdirSync(store, { recursive: true });
  made = [];
  ended = [];
  process.on('worker', onWorker);
});
afterEach(async () => {
  process.off('worker', onWorker);
  for (const end of ended) await end();
  vi.restoreAllMocks();
});

/** An app over the store: its scan verbs, and `over`, once the scan it runs has ended. */
const appOf = (program?: URL, env: Record<string, string> = {}) => {
  const given = { AE_ROOT: path.join(root, 'engine'), XDG_CACHE_HOME: path.join(root, 'cache'), ...env };
  const runtime = ManagedRuntime.make(Layer.merge(configGiven(store, given), scanFiberLayer(given, program)));
  const close = () => runtime.dispose();
  ended.push(close);
  return {
    start: () => runtime.runPromise(scanStarted()),
    stop: () => runtime.runPromise(scanStopped()),
    now: () => runtime.runPromise(scanNow()),
    over: () => runtime.runPromise(Effect.flatMap(ScanFiber, ({ fiber }) => FiberHandle.awaitEmpty(fiber))),
    close,
  };
};

/** One whole scan, and what it found. */
const scanned = async (env: Record<string, string> = {}) => {
  const app = appOf(undefined, env);
  await app.start();
  await app.over();
  const { phase, message, last } = await app.now();
  assert.equal(phase, 'Succeeded', message);
  assert.ok(last);
  return last;
};
const rowOf = ({ folders }: NonNullable<StorageScan['last']>, at: string) => folders.find((folder) => folder.path === at);

/** A file of `kb` kilobytes under the scratch root. */
const file = (at: string, kb = 8) => {
  const full = path.join(root, at);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, Buffer.alloc(kb * 1024, 1));
  return full;
};
const blocks = (at: string) => fs.lstatSync(at).blocks * 512;
/** The blocks of a folder and of each name given in it. */
const held = (at: string, ...names: string[]) => blocks(at) + names.reduce((n, name) => n + blocks(path.join(at, name)), 0);

const filed = (name: string, ...volumes: string[]) => addFactoryAt(store, { name, volumes });

/** The scan's file, as text. */
const kept = () => fs.readFileSync(path.join(store, 'storage-scan.json'), 'utf8');

/** A thread's program, written here: it takes what the real one takes. */
const programOf = (lines: string) =>
  new URL(
    `data:text/javascript,${encodeURIComponent(`import fs from 'node:fs'; import { parentPort, workerData } from 'node:worker_threads'; ${lines}`)}`,
  );

/** A program held in one read the thread cannot be ended out of, as a network mount that is gone holds one, until `letGo`. */
const blocked = () => {
  const pipe = path.join(root, 'pipe');
  execFileSync('mkfifo', [pipe]);
  const letGo = () => fs.closeSync(fs.openSync(pipe, fs.constants.O_RDWR | fs.constants.O_NONBLOCK));
  ended.unshift(async () => letGo());
  return {
    program: programOf(
      `const counts = { names: 7, folders: { read: 0, total: 1 } }; parentPort.postMessage({ counts }); fs.readFileSync(${JSON.stringify(pipe)}); parentPort.postMessage({ counts, found: [] });`,
    ),
    letGo,
  };
};
/** Once the next thread made has said its first words, and so is on its way into what holds it: asked before its scan starts. */
const spoke = () => new Promise<void>((resolve) => void process.once('worker', (thread) => thread.once('message', () => resolve())));

describe('one scan at a time, and the last whole result outlives what ends without one', () => {
  test('two starts at once run one thread, and the second answers the first', async () => {
    filed('mill', `${path.dirname(file('data/one'))}:ro`);
    const { program } = blocked();
    const app = appOf(program);
    const speaking = spoke();
    const [one, two] = await Promise.all([app.start(), app.start()]);
    assert.deepEqual([one.phase, two.phase, two.startedAt], ['Running', 'Running', one.startedAt]);
    await speaking;
    assert.equal(made.length, 1);
  });

  test('stopped in a read that never comes back: the stop answers at once, the scan is said stopped, and what comes late changes nothing', async () => {
    filed('mill', `${path.dirname(file('data/one'))}:ro`);
    const before = await scanned();
    const { program, letGo } = blocked();
    const app = appOf(program);
    const speaking = spoke();
    await app.start();
    await speaking;
    assert.equal((await app.now()).phase, 'Running', 'a read of the scan waits on nothing');
    const thread = made.at(-1);
    const stopped = await app.stop();
    assert.notEqual(thread?.threadId, -1, 'the stop answered while the thread was still in its read');
    assert.deepEqual([stopped.phase, stopped.last], ['Stopped', before]);
    const text = kept();
    letGo();
    await thread?.terminate();
    assert.equal(kept(), text);
    await assert.rejects(app.stop(), (err: { _tag?: string; details?: { causes?: { reason: string }[] } }) => {
      assert.deepEqual([err._tag, err.details?.causes?.map((cause) => cause.reason)], ['NotFound', ['NotScanning']]);
      return true;
    });
  });

  test('a thread that dies: failed, with why, and the last whole result kept', async () => {
    filed('mill', `${path.dirname(file('data/one'))}:ro`);
    const before = await scanned();
    const app = appOf(programOf('process.exit(3);'));
    await app.start();
    await app.over();
    const { phase, message, last } = await app.now();
    assert.deepEqual([phase, last], ['Failed', before]);
    assert.ok(message);
  });

  test('ended with the daemon: one that closed says so, one that was killed is found so, and a new start runs', async () => {
    filed('mill', `${path.dirname(file('data/one'))}:ro`);
    const before = await scanned();
    const { program } = blocked();
    const closed = appOf(program);
    await closed.start();
    await closed.close();
    assert.deepEqual([(await appOf().now()).phase, (await appOf().now()).last], ['Failed', before]);
    const text = JSON.parse(kept()) as { scan: Record<string, unknown> };
    const { message: _message, ...scan } = text.scan;
    const gone = { ...text, scan: { ...scan, end: null, process: { pid: 2 ** 22 + 1 }, spokeAt: new Date().toISOString() } };
    fs.writeFileSync(path.join(store, 'storage-scan.json'), JSON.stringify(gone));
    const killed = await appOf().now();
    assert.deepEqual([killed.phase, killed.last], ['Failed', before]);
    assert.ok(killed.message);
    assert.notEqual((await scanned()).startedAt, before.startedAt);
  });

  test('another process that serves the store runs one: a start here answers it and writes nothing, and a stop here stops it', async () => {
    const { program } = blocked();
    const app = appOf(program);
    const speaking = spoke();
    await app.start();
    await speaking;
    const own = JSON.parse(kept()) as { scan: Record<string, unknown> };
    const theirs = JSON.stringify({
      ...own,
      scan: { ...own.scan, id: 'theirs', process: { pid: process.ppid }, spokeAt: new Date().toISOString() },
    });
    fs.writeFileSync(path.join(store, 'storage-scan.json'), theirs);
    await app.over();
    assert.equal(kept(), theirs, 'the scan that lost the file ends, and writes nothing');
    const second = appOf();
    const threads = made.length;
    assert.equal((await second.start()).startedAt, own.scan.startedAt);
    assert.equal(made.length, threads);
    assert.equal(kept(), theirs);
    assert.equal((await second.stop()).phase, 'Stopped');
  });

  test('before any scan: none, and nothing said as zero', async () => {
    assert.deepEqual(await appOf().now(), { phase: 'None', startedAt: null, elapsedMs: null, names: null, folders: null, last: null });
  });
});

describe('what a scan reads, and where', () => {
  test('it writes nothing where it looks: names, sizes, modes and times stand, and a folder nobody may write scans whole', async () => {
    const data = path.dirname(file('data/one'));
    file('data/in/two', 20);
    const standing = () =>
      ['', 'one', 'in', 'in/two'].map((name) => {
        const { size, mode, mtimeMs, ctimeMs } = fs.lstatSync(path.join(data, name));
        return [name, size, mode, mtimeMs, ctimeMs];
      });
    for (const at of ['in', '']) fs.chmodSync(path.join(data, at), 0o555);
    filed('mill', `${data}:ro`);
    const before = standing();
    const row = rowOf(await scanned(), data);
    assert.deepEqual(standing(), before);
    for (const at of ['', 'in']) fs.chmodSync(path.join(data, at), 0o755);
    assert.deepEqual([row?.bytes, row?.names, row?.unread], [held(data, 'one', 'in', 'in/two'), 4, 0]);
  });

  test('a volume is one row whoever mounts it, kept where one factory writes it; a clone in the store is in none', async () => {
    const shared = path.dirname(file('shared/one'));
    const read = path.dirname(file('read/one'));
    file('a/store/clones/mill/x');
    filed('mill', `${shared}:ro`, `${read}:ro`, `${path.join(store, 'clones', 'mill')}:rw`);
    filed('yard', `${shared}:rw`);
    const last = await scanned();
    assert.deepEqual(last.folders.map((folder) => folder.path).sort(), [read, shared]);
    const row = rowOf(last, shared);
    assert.deepEqual(
      row?.mounts.map(({ factory, readOnly }) => [factory, readOnly]),
      [
        ['mill', true],
        ['yard', false],
      ],
    );
    assert.deepEqual([row?.fate, rowOf(last, read)?.fate], ['Kept', 'Yours']);
    assert.equal(last.bytes, held(shared, 'one') + held(read, 'one'));
  });

  test('a volume that is missing says so, and the runtime’s store and the command line’s cache are rows only where they are there', async () => {
    const lost = path.join(root, 'lost');
    fs.mkdirSync(lost);
    filed('mill', `${lost}:ro`);
    fs.rmdirSync(lost);
    file('cache/nemia/homes/x');
    const last = await scanned();
    assert.deepEqual(
      last.folders.map(({ kind, path: at, bytes, unsized, fate }) => [kind, at, bytes === null, unsized, fate]),
      [
        ['Volume', lost, true, 'Missing', 'Kept'],
        ['Client', path.join(root, 'cache', 'nemia'), false, undefined, 'Kept'],
      ],
    );
  });

  test('counted once: a volume inside another, the store inside one, and a file of two names', async () => {
    file('a/one');
    const inner = path.dirname(file('a/inner/two', 40));
    file('a/store/runs/big', 400);
    fs.linkSync(path.join(root, 'a/one'), path.join(root, 'a/one-again'));
    fs.linkSync(path.join(root, 'a/one'), path.join(inner, 'one-too'));
    filed('mill', `${path.join(root, 'a')}:ro`, `${inner}:ro`);
    const last = await scanned();
    assert.equal(last.bytes, held(path.join(root, 'a'), 'one') + held(inner, 'two'));
    assert.equal(rowOf(last, path.join(root, 'a'))?.elsewhere, 0);
  });

  test('no link is followed out of a folder, and a home is not walked, whoever mounts it', async () => {
    const data = path.dirname(file('data/one'));
    file('large/big', 800);
    fs.symlinkSync(path.join(root, 'large'), path.join(data, 'out'));
    fs.writeFileSync(path.join(os.homedir(), 'mine'), 'x');
    filed('mill', `${data}:ro`, `${os.homedir()}:ro`);
    const last = await scanned();
    assert.equal(rowOf(last, data)?.bytes, held(data, 'one', 'out'));
    const home = rowOf(last, fs.realpathSync(os.homedir()));
    assert.deepEqual([home?.bytes, home?.unsized, home?.names], [null, 'Home', 0]);
  });

  test('a harness’s own folder is not entered from a volume that holds it, and is read where a person mounted it', async () => {
    const data = path.dirname(file('data/one'));
    const mine = path.dirname(file('data/harness/session', 80));
    filed('mill', `${data}:ro`);
    const env = { CLAUDE_CONFIG_DIR: mine };
    const left = await scanned(env);
    assert.deepEqual(
      left.folders.map(({ path: at, bytes, elsewhere }) => [at, bytes, elsewhere]),
      [[data, held(data, 'one'), 1]],
    );
    filed('yard', `${mine}:ro`);
    const row = rowOf(await scanned(env), mine);
    assert.deepEqual([row?.kind, row?.bytes, row?.fate], ['Volume', held(mine, 'session'), 'Kept']);
  });

  test('a volume read-only everywhere with a repository further down is Yours, and says it was judged at its root', async () => {
    file('deep/x/repo/.git/HEAD');
    file('flat/x/one');
    file('repo/.git/HEAD');
    filed('mill', ...['deep', 'flat', 'repo'].map((name) => `${path.join(root, name)}:ro`));
    const last = await scanned();
    assert.deepEqual(
      ['deep', 'flat', 'repo'].map((name) => {
        const row = rowOf(last, path.join(root, name));
        return [row?.fate, row?.judgedAt];
      }),
      [
        ['Yours', 'Root'],
        ['Yours', undefined],
        ['Kept', undefined],
      ],
    );
  });

  test('a repository that is a volume of its own, or in one, is further down in the volume around it too', async () => {
    file('around/repo/.git/HEAD');
    file('outer/inner/x/repo/.git/HEAD');
    const asked = ['around', 'around/repo', 'outer', 'outer/inner'];
    filed('mill', ...asked.map((name) => `${path.join(root, name)}:ro`));
    const last = await scanned();
    assert.deepEqual(
      asked.map((name) => {
        const row = rowOf(last, path.join(root, name));
        return [row?.fate, row?.judgedAt];
      }),
      [
        ['Yours', 'Root'],
        ['Kept', undefined],
        ['Yours', 'Root'],
        ['Yours', 'Root'],
      ],
    );
  });

  test('what did not read is said: a name and a folder inside, a volume whose root does not list, and a factory whose record is broken', async () => {
    const data = path.dirname(file('data/one'));
    const shut = path.join(data, 'shut');
    const nameless = path.join(data, 'nameless');
    const closed = path.dirname(file('closed/one'));
    file('data/shut/two');
    file('data/nameless/three');
    filed('mill', `${data}:ro`, `${closed}:ro`);
    plantFactory(store, 'yard', '{ not json');
    const inside = held(data, 'one', 'shut', 'nameless');
    fs.chmodSync(shut, 0o000);
    fs.chmodSync(nameless, 0o444);
    fs.chmodSync(closed, 0o000);
    ended.push(async () => {
      for (const at of [shut, nameless, closed]) fs.chmodSync(at, 0o755);
    });
    const last = await scanned();
    const [row, none] = [rowOf(last, data), rowOf(last, closed)];
    assert.deepEqual([row?.bytes, row?.names, row?.unread], [inside, 5, 2]);
    assert.deepEqual([none?.bytes, none?.unsized, none?.fate], [null, 'Unread', 'Kept']);
    assert.deepEqual([last.unread, last.factoriesUnread], [2, ['yard']]);
  });

  test('a folder on another file system is not entered, and is counted elsewhere', async () => {
    const { dev } = fs.statSync('/dev');
    const apart = fs
      .readdirSync('/dev')
      .map((name) => fs.lstatSync(path.join('/dev', name)))
      .filter((stat) => stat.isDirectory() && stat.dev !== dev);
    assert.ok(apart.length > 0 || process.platform !== 'linux', 'Linux keeps file systems of their own under /dev');
    filed('mill', '/dev:ro');
    assert.equal(rowOf(await scanned(), '/dev')?.elsewhere, apart.length);
  });

  test('it rests three times as long as it read, at each empty folder too', async () => {
    const wide = path.join(root, 'wide');
    for (let n = 0; n < 40; n += 1) fs.mkdirSync(path.join(wide, String(n)), { recursive: true });
    const rests = path.join(root, 'rests');
    const program = path.join(root, 'clocked.mjs');
    fs.writeFileSync(
      program,
      `import fs from 'node:fs'; import { syncBuiltinESMExports } from 'node:module'; import timers from 'node:timers/promises';
      let now = 0; performance.now = () => (now += 10);
      timers.setTimeout = async (ms) => fs.appendFileSync(${JSON.stringify(rests)}, ms + ' '); syncBuiltinESMExports();
      await import(${JSON.stringify(new URL('./scan-worker.verb.ts', import.meta.url).href)});`,
    );
    filed('mill', `${wide}:ro`);
    const app = appOf(pathToFileURL(program));
    await app.start();
    await app.over();
    const { phase, message } = await app.now();
    assert.equal(phase, 'Succeeded', message);
    const rested = fs.readFileSync(rests, 'utf8').trim().split(' ').map(Number);
    assert.ok(rested.length >= 40, `${rested.length} rests for 40 empty folders`);
    assert.deepEqual([...new Set(rested)], [30], 'each read lasted 10 ms on this clock');
  });

  test('no path of a scanned folder is read on this thread, its links’ own target among them', async () => {
    const data = path.dirname(file('data/one'));
    const link = path.join(root, 'link');
    fs.symlinkSync(data, link);
    filed('mill', `${link}:ro`);
    const calls = (['lstatSync', 'statSync', 'readdirSync', 'realpathSync', 'readFileSync', 'openSync', 'existsSync'] as const).map(
      (name) => vi.spyOn(fs, name),
    );
    const promised = (['lstat', 'stat', 'readdir', 'realpath', 'readFile', 'open'] as const).map((name) => vi.spyOn(fs.promises, name));
    const last = await scanned();
    const asked = [...calls, ...promised].flatMap((spy) => spy.mock.calls.map(([at]) => String(at)));
    assert.ok(asked.length > 0, 'the spies see this thread');
    assert.deepEqual(
      asked.filter((at) => at.startsWith(data) || at.startsWith(link)),
      [],
    );
    assert.ok(rowOf(last, data), 'and the folder was read');
  });
});
