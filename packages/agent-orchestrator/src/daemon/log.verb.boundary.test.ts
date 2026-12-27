/**
 * The daemon's log read a page at a time (`daemonLog`), on real files and real child programs: a file that grows, and one put in its
 * place; the journal, on a stand-in for `journalctl` that honours the two options a page rests on (`--reverse`, `--after-cursor`) and
 * does not end by itself where it has more than a page, so a read that waited for its end would hang; and a process that finds its own
 * output.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { scratch } from 'test-kit/scratch';
import type { DaemonOutput } from './log.ts';
import { daemonLog, DaemonLogHost, type DaemonLogQuery } from './log.verb.ts';

const HOME = scratch('nemia-daemon-log-');

/** An output that goes nowhere a log is kept: a pipe's. */
const PIPE: DaemonOutput = { stdout: '1:1', stderr: '1:2', journal: null, unit: null, files: [] };

/** The read of the log at `query`, by a daemon that sees `seen` of its output and reads the journal by `journalctl`. */
const readOf = (seen: () => DaemonOutput, query: DaemonLogQuery, journalctl = 'journalctl', home = HOME) =>
  daemonLog(home, query).pipe(Effect.provideService(DaemonLogHost, { seen, journalctl }));

/** What the read is refused with, or failed. */
const failureOf = (...args: Parameters<typeof readOf>) => Effect.runPromise(Effect.flip(readOf(...args)));

/** Asserts the read is refused as `tag`, for `field` where one is named. */
const refused = async (args: Parameters<typeof readOf>, tag: string, field?: string) => {
  const failure = await failureOf(...args);
  assert.equal(failure._tag, tag, failure.message);
  if (field !== undefined) assert.equal('details' in failure ? failure.details?.causes?.[0]?.field : undefined, field);
};

describe('a log kept in a file', () => {
  const file = path.join(HOME, 'own.log');
  const seen = () => {
    const { dev, ino } = fs.statSync(file, { bigint: true });
    const id = `${dev}:${ino}`;
    return { ...PIPE, stdout: id, files: [{ path: file, id }] };
  };
  const page = (query: DaemonLogQuery) => Effect.runPromise(readOf(seen, query));

  test('the last lines, those before them and those printed since are its lines, none lost or twice', async () => {
    fs.writeFileSync(file, 'one\ntwo\nthree\n');
    const last = await page({ limit: '2' });
    assert.deepEqual([last.source, last.name, last.lines], ['file', file, ['two', 'three']]);
    const earlier = await page({ limit: '2', before: last.before });
    assert.deepEqual([earlier.lines, earlier.before], [['one'], undefined]);
    assert.deepEqual((await page({ from: last.next })).lines, []);
    fs.appendFileSync(file, 'four\n');
    assert.deepEqual((await page({ from: last.next })).lines, ['four']);
  });

  test('REFUSED: a position kept after its file was emptied or another took its place, one of the journal, a word, two positions and no count', async () => {
    fs.writeFileSync(file, 'one\ntwo\n');
    const { next = '' } = await page({});
    const forged = `${next.split('.')[0]}.${Buffer.from('s=1').toString('base64url')}`;
    await refused([seen, { before: forged }], 'Invalid', 'query.before');
    await refused([seen, { from: 'yesterday' }], 'Invalid', 'query.from');
    await refused([seen, { from: next, before: next }], 'Invalid', 'query.before');
    await refused([seen, { limit: '0' }], 'Invalid', 'query.limit');
    fs.truncateSync(file);
    fs.appendFileSync(file, 'new\n');
    await refused([seen, { from: next }], 'Invalid', 'query.from');
    await refused([seen, { before: next }], 'Invalid', 'query.before');
    fs.appendFileSync(file, 'and\n');
    assert.deepEqual((await page({ from: next })).lines, [], 'a position at the very end is still read on from');
    fs.writeFileSync(`${file}.new`, 'other\n');
    fs.renameSync(`${file}.new`, file);
    await refused([seen, { from: next }], 'Invalid', 'query.from');
  });
});

describe('a log kept in the journal', () => {
  const program = (name: string, body: string) => {
    const at = path.join(HOME, name);
    fs.writeFileSync(at, `#!${process.execPath}\n${body}`, { mode: 0o755 });
    return at;
  };
  const JOURNAL = path.join(HOME, 'entries.json');
  const journalctl = program(
    'journalctl.cjs',
    `const texts = JSON.parse(require('node:fs').readFileSync(${JSON.stringify(JOURNAL)}, 'utf8'));
const entries = texts.map((MESSAGE, i) => ({ __CURSOR: 's=1;i=' + (i + 1), MESSAGE }));
const after = process.argv.find((arg) => arg.startsWith('--after-cursor='))?.slice('--after-cursor='.length);
if (process.argv.includes('--reverse')) entries.reverse();
const left = entries.slice(after === undefined ? 0 : entries.findIndex((entry) => entry.__CURSOR === after) + 1);
process.stdout.write(left.map((entry) => JSON.stringify(entry) + '\\n').join(''));
if (left.length > 2) setInterval(() => {}, 1000);
`,
  );
  const seen = () => ({ ...PIPE, journal: PIPE.stderr, unit: { name: 'nemia.service', user: true } });
  const page = (query: DaemonLogQuery) => Effect.runPromise(readOf(seen, query, journalctl));

  test('the last lines oldest first, those before them and those printed since, stopped once the page is full', async () => {
    fs.writeFileSync(JOURNAL, JSON.stringify(['one', 'two', 'three', 'four']));
    const last = await page({ limit: '2' });
    assert.deepEqual([last.source, last.name, last.lines], ['journal', 'nemia.service', ['three', 'four']]);
    const earlier = await page({ limit: '2', before: last.before });
    assert.deepEqual([earlier.lines, earlier.before], [['one', 'two'], undefined]);
    const none = await page({ from: last.next });
    assert.deepEqual([none.lines, none.next], [[], last.next]);
    fs.writeFileSync(JOURNAL, JSON.stringify(['one', 'two', 'three', 'four', 'five']));
    const since = await page({ from: last.next });
    assert.deepEqual(since.lines, ['five']);
    assert.deepEqual((await page({ before: since.before, limit: '1' })).lines, ['four']);
  });

  test('a page of long lines ends at its bytes, one line at least', async () => {
    const long = 'x'.repeat(200 * 1024);
    fs.writeFileSync(JOURNAL, JSON.stringify(['one', long, `${long}${long}`]));
    const last = await page({});
    assert.deepEqual(
      last.lines.map((line) => line.length),
      [2 * long.length],
    );
    assert.deepEqual((await page({ before: last.before })).lines, ['one', long]);
  });

  test('REFUSED: no program, one that ends in an error and one that shows nothing, each in words of its own', async () => {
    const silent = program('silent.cjs', '');
    const denied = program('denied.cjs', "process.stderr.write('no permission here'); process.exitCode = 1;");
    const failures = await Promise.all([path.join(HOME, 'missing'), denied, silent].map((journal) => failureOf(seen, {}, journal)));
    assert.deepEqual(
      failures.map((failure) => failure._tag),
      ['JournalUnread', 'JournalUnread', 'JournalUnread'],
    );
    assert.ok(failures[1]?.message.includes('no permission here'), 'what the program said is kept');
    assert.equal(new Set(failures.map((failure) => failure.message)).size, 3);
  });
});

test('REFUSED: a daemon that prints to a pipe keeps no log', () => refused([() => PIPE, {}], 'NotFound', 'daemon.log'));

test('REFUSED: a store whose daemon is another process, whatever this one prints', async () => {
  const home = scratch('nemia-daemon-log-held-');
  const lease = { pid: process.ppid, by: 'api', url: 'http://127.0.0.1:1', startedAt: new Date().toISOString(), cwd: home, every: 60_000 };
  fs.writeFileSync(path.join(home, 'daemon.json'), JSON.stringify(lease));
  await refused([() => PIPE, {}, 'journalctl', home], 'Conflict');
});

test("a process whose output is the store's daemon.log finds it by itself, though it inherited another's JOURNAL_STREAM", () => {
  const home = scratch('nemia-daemon-log-own-');
  const log = path.join(home, 'daemon.log');
  const answer = path.join(home, 'answer.json');
  const run = `import fs from 'node:fs';
import { Effect } from 'effect';
import { daemonLog } from ${JSON.stringify(path.join(import.meta.dirname, 'log.verb.ts'))};
fs.writeSync(1, 'the daemon says this\\n');
fs.writeFileSync(${JSON.stringify(answer)}, JSON.stringify(await Effect.runPromise(daemonLog(${JSON.stringify(home)}, {}))));`;
  const fd = fs.openSync(log, 'a');
  const ran = spawnSync(process.execPath, ['--input-type=module', '--eval', run], {
    cwd: import.meta.dirname,
    env: { ...process.env, JOURNAL_STREAM: '9:99' },
    stdio: ['ignore', fd, 'pipe'],
    encoding: 'utf8',
  });
  fs.closeSync(fd);
  assert.equal(ran.status, 0, ran.stderr);
  const read = JSON.parse(fs.readFileSync(answer, 'utf8')) as { name: string; lines: string[] };
  assert.deepEqual([fs.realpathSync(read.name), read.lines], [fs.realpathSync(log), ['the daemon says this']]);
});
