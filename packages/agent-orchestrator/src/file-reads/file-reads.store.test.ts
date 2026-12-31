/**
 * The files a reading request reads (`file-reads.store.ts`), on a folder of its own with the memory given: each path asked of the disk
 * once in a look, what a second look opens, each edit by hand shown by the next look, whose look a program reads in, and what is let go.
 * When kept content is trusted is proved (`contracts/kept-file.contract.ts`); that the store asks it is here.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Deferred, Effect, Fiber } from 'effect';
import { scratch } from 'test-kit/scratch';
import { afterEach, describe, test, vi } from 'vitest';
import { fileReads, FileReads, fileReadsMemo, lookClosed, lookOpened, readingIn, type FileReadsMemo } from './file-reads.store.ts';

const ROOT = scratch('wf-file-reads-');
const LONG_AGO = new Date('2020-01-01T00:00:00Z');
const CALLS = ['readFileSync', 'readdirSync', 'statSync', 'lstatSync', 'existsSync', 'realpathSync'] as const;

let made = 0;
/** A new folder holding `files`. */
const folder = (files: Record<string, string> = {}) => {
  const dir = path.join(ROOT, String(made++));
  fs.mkdirSync(dir);
  for (const [name, text] of Object.entries(files)) fs.writeFileSync(path.join(dir, name), text);
  return dir;
};

/** What `run` answers in a look of its own on `memo`. */
const inLook = <A>(memo: FileReadsMemo, run: () => A) => {
  const held = lookOpened({ memo, look: undefined });
  try {
    return readingIn(held, run);
  } finally {
    lookClosed(held);
  }
};

/** The calls of `fs` made while `run` runs, as `<call> <name>`. */
const callsOf = (run: () => unknown) => {
  const spies = CALLS.map((call) => ({ call, spy: vi.spyOn(fs, call) }));
  run();
  const calls = spies.flatMap(({ call, spy }) => spy.mock.calls.map(([at]) => `${call} ${path.basename(String(at))}`));
  for (const { spy } of spies) spy.mockRestore();
  return calls.sort();
};

/** Waits until the file system's clock has ticked, so a write made after moves a change time. */
const ticked = () => {
  const probe = path.join(ROOT, 'probe');
  const at = () => {
    fs.writeFileSync(probe, '');
    return fs.lstatSync(probe).ctimeMs;
  };
  for (const was = at(); at() === was;);
};

/** Moves the clock past the settling time, so what is read from now on had been left alone when it was read. */
const later = () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.advanceTimersByTime(60_000);
};

const thrownBy = (run: () => unknown) => {
  try {
    run();
  } catch (err) {
    const { code, syscall, path: at, message } = err as NodeJS.ErrnoException;
    return { code, syscall, at, message };
  }
  return undefined;
};

afterEach(() => {
  vi.useRealTimers();
});

describe('one look asks the disk once', () => {
  test('a file, a folder and a missing path, each asked every way twice', () => {
    const dir = folder({ 'a.md': 'one' });
    const [file, gone] = [path.join(dir, 'a.md'), path.join(dir, 'gone.md')];
    const ask = () => {
      assert.equal(fileReads.readFileSync(file, 'utf8'), 'one');
      assert.deepEqual(fileReads.readFileSync(file), Buffer.from('one'));
      assert.equal(fileReads.statSync(file).isFile(), true);
      assert.equal(fileReads.existsSync(file), true);
      assert.deepEqual(fileReads.readdirSync(dir), ['a.md']);
      assert.equal(fileReads.readdirSync(dir, { withFileTypes: true })[0]?.isFile(), true);
      assert.equal(fileReads.realpathSync(file), fs.realpathSync.native(file));
      assert.equal(fileReads.existsSync(gone), false);
      assert.equal(fileReads.lstatSync(gone, { throwIfNoEntry: false }), undefined);
      assert.equal(fileReads.statSync(gone, { throwIfNoEntry: false }), undefined);
    };
    const calls = callsOf(() =>
      inLook(fileReadsMemo(), () => {
        ask();
        ask();
      }),
    );
    const name = path.basename(dir);
    assert.deepEqual(
      calls,
      [
        'existsSync gone.md',
        `lstatSync ${name}`,
        'lstatSync a.md',
        'lstatSync gone.md',
        'readFileSync a.md',
        `readdirSync ${name}`,
        'realpathSync a.md',
      ].sort(),
    );
  });

  test('each call throws what fs throws, asked once', () => {
    const dir = folder({ 'a.md': 'one' });
    const asks = [path.join(dir, 'gone'), path.join(dir, 'a.md', 'under'), dir, path.join(dir, 'a.md')].flatMap((at) =>
      (['readFileSync', 'readdirSync', 'statSync', 'lstatSync', 'realpathSync'] as const).map((call) => ({ call, at })),
    );
    inLook(fileReadsMemo(), () => {
      for (const { call, at } of asks)
        assert.deepEqual(
          thrownBy(() => fileReads[call](at)),
          thrownBy(() => fs[call](at)),
          `${call} ${at}`,
        );
      assert.deepEqual(
        callsOf(() => asks.forEach(({ call, at }) => thrownBy(() => fileReads[call](at)))),
        [],
      );
    });
  });

  test('sorting a list answered changes no later answer', () => {
    const dir = folder({ a: '', b: '' });
    inLook(fileReadsMemo(), () => {
      fileReads.readdirSync(dir).reverse();
      fileReads.readdirSync(dir, { withFileTypes: true }).pop();
      assert.deepEqual(fileReads.readdirSync(dir), ['a', 'b']);
    });
  });
});

describe('a second look', () => {
  test('opens no file and lists no folder that stands as it was', () => {
    const dir = folder({ 'a.md': 'one' });
    const memo = fileReadsMemo();
    const ask = () => inLook(memo, () => [fileReads.readdirSync(dir), fileReads.readFileSync(path.join(dir, 'a.md'), 'utf8')]);
    later();
    ask();
    assert.deepEqual(callsOf(ask), [`lstatSync ${path.basename(dir)}`, 'lstatSync a.md'].sort());
  });

  test('reads each of many edits made at the same size, some within one tick of the file system', () => {
    const file = path.join(folder({ a: '100' }), 'a');
    const memo = fileReadsMemo();
    for (let text = 101; text < 200; text++) {
      fs.writeFileSync(file, String(text));
      assert.equal(
        inLook(memo, () => fileReads.readFileSync(file, 'utf8')),
        String(text),
      );
    }
  });

  const edits: Record<string, (dir: string) => void> = {
    'a file rewritten at the same size, its modified time put back': (dir) => {
      fs.writeFileSync(path.join(dir, 'a.md'), 'two');
      fs.utimesSync(path.join(dir, 'a.md'), LONG_AGO, LONG_AGO);
    },
    'a file replaced by a rename': (dir) => {
      fs.writeFileSync(path.join(dir, 'next'), 'two');
      fs.renameSync(path.join(dir, 'next'), path.join(dir, 'a.md'));
    },
    'a file added to a folder': (dir) => fs.writeFileSync(path.join(dir, 'b.md'), ''),
    'a link pointed elsewhere': (dir) => {
      fs.unlinkSync(path.join(dir, 'link'));
      fs.symlinkSync('other', path.join(dir, 'link'));
    },
    'the file a link points to rewritten': (dir) => fs.writeFileSync(path.join(dir, 'target'), 'new'),
  };
  for (const [what, act] of Object.entries(edits))
    test(`shows ${what}`, () => {
      const dir = folder({ 'a.md': 'one', target: 'old', other: 'its' });
      fs.symlinkSync('target', path.join(dir, 'link'));
      fs.utimesSync(path.join(dir, 'a.md'), LONG_AGO, LONG_AGO);
      const memo = fileReadsMemo();
      const ask = () =>
        inLook(memo, () => ({
          names: fileReads.readdirSync(dir),
          file: fileReads.readFileSync(path.join(dir, 'a.md'), 'utf8'),
          link: fileReads.readFileSync(path.join(dir, 'link'), 'utf8'),
        }));
      later();
      const before = ask();
      ticked();
      act(dir);
      const after = ask();
      assert.notDeepEqual(after, before);
      assert.deepEqual(after, {
        names: fs.readdirSync(dir),
        file: fs.readFileSync(path.join(dir, 'a.md'), 'utf8'),
        link: fs.readFileSync(path.join(dir, 'link'), 'utf8'),
      });
    });
});

describe('whose look', () => {
  test('a closed look, and none, read the disk', () => {
    const file = path.join(folder({ a: 'one' }), 'a');
    const held = lookOpened({ memo: fileReadsMemo(), look: undefined });
    readingIn(held, () => {
      assert.equal(fileReads.readFileSync(file, 'utf8'), 'one');
      fs.writeFileSync(file, 'two');
      assert.equal(fileReads.readFileSync(file, 'utf8'), 'one');
      lookClosed(held);
      assert.equal(fileReads.readFileSync(file, 'utf8'), 'two');
    });
    fs.writeFileSync(file, 'six');
    assert.equal(fileReads.readFileSync(file, 'utf8'), 'six');
  });

  test('a fiber with no look, resumed by code that has one, reads the disk', async () => {
    const file = path.join(folder({ a: 'one' }), 'a');
    const gate = Deferred.makeUnsafe<void>();
    const other = Effect.runFork(Effect.map(Deferred.await(gate), () => fileReads.readFileSync(file, 'utf8')));
    readingIn(lookOpened({ memo: fileReadsMemo(), look: undefined }), () => {
      assert.equal(fileReads.readFileSync(file, 'utf8'), 'one');
      fs.writeFileSync(file, 'two');
      Effect.runSync(Deferred.succeed(gate, undefined));
    });
    assert.equal(await Effect.runPromise(Fiber.join(other)), 'two');
  });

  test('a fiber given a look reads in it', () => {
    const file = path.join(folder({ a: 'one' }), 'a');
    const held = lookOpened({ memo: fileReadsMemo(), look: undefined });
    const read = Effect.provideService(
      Effect.sync(() => fileReads.readFileSync(file, 'utf8')),
      FileReads,
      held,
    );
    assert.equal(Effect.runSync(read), 'one');
    assert.deepEqual(
      callsOf(() => Effect.runSync(read)),
      [],
    );
  });
});

describe('what the memory keeps', () => {
  test('the file read longest ago goes first, and one over the most is not kept', () => {
    const big = 'x'.repeat(900 * 1024);
    const names = Array.from({ length: 20 }, (_, i) => `f${i}`);
    const dir = folder({ ...Object.fromEntries(names.map((name) => [name, big])), huge: 'x'.repeat(1024 * 1024) });
    const memo = fileReadsMemo();
    const read = (name: string) => inLook(memo, () => fileReads.readFileSync(path.join(dir, name)));
    later();
    read('huge');
    assert.equal(memo.kept.size, 0);
    read('f0');
    for (const name of names) {
      read(name);
      read('f0');
    }
    assert.ok(memo.weight <= 16 * 1024 * 1024);
    assert.equal(
      [...memo.kept.values()].reduce((sum, one) => sum + one.weight, 0),
      memo.weight,
    );
    assert.deepEqual(
      callsOf(() => read('f0')),
      ['lstatSync f0'],
    );
    assert.deepEqual(
      callsOf(() => read('f1')),
      ['lstatSync f1', 'readFileSync f1'],
    );
  });

  test('a builtin file is read once, in a look and out of one, and asked no stat', () => {
    const memo = fileReadsMemo();
    const file = path.join(import.meta.dirname, '..', '..', 'package.json');
    const ask = () => [
      fileReads.readFileSync(file, 'utf8'),
      fileReads.lstatSync(`${path.dirname(file)}/skills/none`, { throwIfNoEntry: false }),
    ];
    assert.deepEqual(
      callsOf(() => readingIn({ memo, look: undefined }, ask)),
      ['lstatSync none', 'readFileSync package.json'],
    );
    assert.deepEqual(
      callsOf(() => {
        inLook(memo, ask);
        readingIn({ memo, look: undefined }, ask);
      }),
      [],
    );
  });

  test('verified, content that differs from the disk under the same mark throws', () => {
    const file = path.join(folder({ a: 'one' }), 'a');
    const memo = fileReadsMemo(() => true);
    const read = () => inLook(memo, () => fileReads.readFileSync(file, 'utf8'));
    later();
    read();
    assert.equal(read(), 'one');
    for (const [key, kept] of memo.kept) memo.kept.set(key, { ...kept, answer: { value: Buffer.from('two') } });
    assert.throws(read, (err) => err instanceof Error && !('code' in err), 'a defect is said, and no error of the disk');
  });
});
