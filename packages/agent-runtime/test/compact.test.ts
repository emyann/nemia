/**
 * The output already on disk is reduced once (`compactRuns`, `harness/detached/compact.ts`): of each run whose worker has ended, one at a
 * time, its log and its stdout rewritten to what their readers read, what was read kept anew, and the whole then kept once; output at
 * work, in parts, or with no run file, a capture refused by its reader or read otherwise once kept, and a log that is not its two
 * streams, are left and named. Whether a worker is there is asked of `alive`,
 * so no process is started.
 */
import { beforeAll, describe, test } from 'vitest';
import { Effect } from 'effect';
import { teardowns } from 'test-kit/checkpoints';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { compactRuns as compacting } from '../src/harness/detached/compact.ts';
import { ioCounts } from '../src/core/engine/tally.ts';
import { commandHarness } from '../src/harness/command/command.ts';
import type { HarnessSpec } from '../src/harness/detached/detached.ts';
import { claudeStreamKept, claudeStreamOutput } from '../src/harness/detached/output.ts';
import { keptSaid, replaceCapture } from '../src/harness/detached/said.ts';
import { CONVERSATION_STREAM, resultLine, stream } from './reader-streams.ts';
import { scratch } from 'test-kit/scratch';
import { story } from 'test-kit/checkpoints';

const spec: HarnessSpec = {
  name: 'sh',
  can: [],
  command: () => ({ cmd: 'sh', args: ['-c', 'true'] }),
  readOutput: claudeStreamOutput,
  keepOutput: claudeStreamKept,
  streams: true,
};

/** The pass, run to its report. */
const compactRuns = (...asked: Parameters<typeof compacting>) => Effect.runPromise(compacting(...asked));

/** A stream its reader refuses: a denial whose call id is a number. */
const REFUSED = [
  stream.init,
  stream.toolResult('x'),
  JSON.stringify({ ...JSON.parse(stream.denied('b', 'Bash')), tool_use_id: 7 }),
  '',
].join('\n');

/** The pid `alive` finds, and one it does not. */
const LIVE = 4242;
const GONE = 4343;

/** What the run `ended` wrote on stderr, before its stdout, and so its log. */
const WARNING = 'a warning\n';
const LOGGED = `${WARNING}${CONVERSATION_STREAM}`;

/** The run `base` of `dir` as its worker leaves it: its run file in `state`, with `more` on it, and its output's `files` by their ends. */
const writeRun = (dir: string, base: string, state: string, pid: number, files: Record<string, string>, more: object = {}) => {
  const run = { name: base, state, pid, exitCode: 0, logFile: path.join(dir, `${base}.log`), heartbeatAt: new Date().toISOString() };
  fs.writeFileSync(path.join(dir, `${base}.json`), JSON.stringify({ ...run, ...more }));
  for (const [end, text] of Object.entries(files)) fs.writeFileSync(path.join(dir, `${base}.${end}`), text);
};

/** A folder of runs, one of each kind the pass tells apart, and a log no run file names. */
const runsIn = () => {
  const dir = path.join(scratch('ae-compact-'), 'runs', 'sh');
  fs.mkdirSync(dir, { recursive: true });
  const write = (base: string, state: string, pid: number, log: string) => writeRun(dir, base, state, pid, { log });
  writeRun(dir, 'ended', 'done', GONE, { log: LOGGED, stdout: CONVERSATION_STREAM, stderr: WARNING });
  write('refused', 'failed', GONE, REFUSED);
  write('working', 'working', LIVE, CONVERSATION_STREAM);
  write('unstarted', 'working', 0, CONVERSATION_STREAM);
  write('orphan', 'working', GONE, CONVERSATION_STREAM);
  write('compact', 'done', GONE, claudeStreamKept(CONVERSATION_STREAM));
  fs.writeFileSync(path.join(dir, 'stray.log'), CONVERSATION_STREAM);
  return dir;
};

/** Every file in `dir`, by name, its text and modification time. */
const filesIn = (dir: string) =>
  Object.fromEntries(
    fs.readdirSync(dir).map((f) => [f, [fs.readFileSync(path.join(dir, f), 'utf8'), fs.statSync(path.join(dir, f)).mtimeMs]]),
  );

const alive = (pid: number) => pid === LIVE;

const whole = Buffer.byteLength(CONVERSATION_STREAM);
const kept = Buffer.byteLength(claudeStreamKept(CONVERSATION_STREAM));
const warned = Buffer.byteLength(WARNING);
const ORDER = `0 ${warned} ${kept}\n`;

describe('compactRuns over a folder of runs: a keep that reads otherwise rewrites nothing, a count writes nothing, the rewrite keeps what the count said, then a second pass finds nothing', () => {
  let dir!: string;
  let before!: { [k: string]: (string | number)[] };
  let done!: Awaited<ReturnType<typeof compactRuns>>;
  beforeAll(() => {
    const t = teardowns();
    dir = runsIn();
    before = filesIn(dir);
    return t.end;
  });
  const s = story(test);
  s.test('a capture whose kept text reads otherwise is left whole, and named, though its output is kept once', async () => {
    const dropsResult = (output: string) => claudeStreamKept(output).replace(/\n[^\n]*"type":"result"[^\n]*/, '');
    const report = await compactRuns({ ...spec, keepOutput: dropsResult }, dir, { dry: true, alive });
    assert.equal(report.compacted, 2, 'its two streams, read out of the whole log');
    assert.deepEqual(
      report.left.filter((l) => l.name.startsWith('ended')),
      [
        { name: 'ended.log', why: 'its reader reads it otherwise once kept' },
        { name: 'ended.stdout', why: 'its reader reads it otherwise once kept' },
      ],
    );
    assert.deepEqual(filesIn(dir), before);
  });
  s.test('a count writes nothing, and says what the rewrite then does', async () => {
    const counted = await compactRuns(spec, dir, { dry: true, alive });
    assert.deepEqual(filesIn(dir), before, 'nothing written');
    done = await compactRuns(spec, dir, { dry: false, alive });
    assert.deepEqual(done, counted);
    assert.equal(done.captures, 9);
    assert.equal(done.compacted, 4, "the ended run's log, stdout and stderr, and the log of a working run whose worker is gone");
    assert.equal(done.before, 6 * whole + 2 * warned + Buffer.byteLength(REFUSED) + kept);
    assert.equal(done.after, 3 * whole + warned + ORDER.length + Buffer.byteLength(REFUSED) + 3 * kept);
  });
  s.test('each capture left is named with why, and kept whole', () => {
    const { left } = done;
    assert.deepEqual(
      left.map(({ name, why }) => [name, why.replace(/: .*/s, ': …')]),
      [
        ['refused.log', 'its reader refuses it: …'],
        ['stray.log', 'no run file names it'],
        ['unstarted.log', 'its worker is at work'],
        ['working.log', 'its worker is at work'],
      ],
    );
    assert.match(left[0].why, /tool_use_id/, "the reader's words");
    const after = filesIn(dir);
    for (const { name } of left) assert.deepEqual(after[name], before[name], `${name} byte for byte`);
    assert.deepEqual(after['compact.log'], before['compact.log'], 'a capture already kept is left as it is');
  });
  s.test(
    'a rewritten capture keeps its time, reads as before, and what was read is kept under its new key; the order stands for the streams',
    () => {
      for (const [name, text] of [
        ['ended.log', LOGGED],
        ['orphan.log', CONVERSATION_STREAM],
      ] as const) {
        const file = path.join(dir, name);
        assert.equal(fs.readFileSync(file, 'utf8'), claudeStreamKept(text), name);
        assert.ok(Math.abs(fs.statSync(file).mtimeMs - Number(before[name][1])) < 0.01, `${name} keeps its time`);
      }
      assert.equal(fs.readFileSync(path.join(dir, 'ended.order'), 'utf8'), ORDER);
      assert.deepEqual(
        ['ended.stdout', 'ended.stderr'].filter((name) => fs.existsSync(path.join(dir, name))),
        [],
      );
      const { size, mtimeMs } = fs.statSync(path.join(dir, 'ended.log'));
      assert.deepEqual(keptSaid(path.join(dir, 'ended.said'), { size, mtimeMs }), claudeStreamOutput(CONVERSATION_STREAM));
      assert.deepEqual(
        fs.readdirSync(dir).filter((f) => f.endsWith('.tmp')),
        [],
        'nothing left half written',
      );
    },
  );
  s.test('a second pass rewrites nothing more', async () => {
    const again = await compactRuns(spec, dir, { dry: false, alive });
    assert.equal(again.compacted, 0);
    assert.equal(again.before, again.after);
  });
});

test('a harness that cuts nothing has its output kept once: what is at work, in parts, or more than its streams is left and named, and what is done is not opened again', async () => {
  const dir = scratch('ae-compact-');
  const both = { log: 'out\nerr\n', stdout: 'out\n', stderr: 'err\n' };
  writeRun(dir, 'done', 'done', GONE, both);
  writeRun(dir, 'killed', 'working', GONE, both);
  const only = await compactRuns(commandHarness, dir, { dry: false, alive });
  assert.deepEqual([only.captures, only.compacted, only.left], [6, 4, []]);
  const { reads } = ioCounts();
  assert.deepEqual(await compactRuns(commandHarness, dir, { dry: false, alive }), {
    captures: 2,
    compacted: 0,
    before: only.after,
    after: only.after,
    left: [],
  });
  assert.equal(ioCounts().reads, reads, 'neither a capture nor a run file is read');

  writeRun(dir, 'working', 'working', LIVE, both);
  writeRun(dir, 'long', 'done', GONE, both, { keep: { stream: { least: 1, most: 2 }, log: { least: 1, most: 2 } } });
  writeRun(dir, 'other', 'failed', GONE, { ...both, log: `the scope's words\n${both.log}` });
  const before = filesIn(dir);
  const { compacted, left } = await compactRuns(commandHarness, dir, { dry: false, alive });
  assert.deepEqual([compacted, left.map((l) => l.name)], [0, ['long.stdout', 'other.stdout', 'working.log']]);
  assert.equal(new Set(left.map((l) => l.why)).size, 3, 'each for its own reason');
  assert.deepEqual(filesIn(dir), before);
});

test('a capture that changed since it was read is not written over: left whole, with nothing beside it', () => {
  const dir = scratch('ae-compact-');
  const file = path.join(dir, 'a.log');
  fs.writeFileSync(file, CONVERSATION_STREAM);
  const { size, mtimeMs } = fs.statSync(file);
  const kept = claudeStreamKept(CONVERSATION_STREAM);
  fs.appendFileSync(file, 'a line written after the read\n');
  assert.equal(replaceCapture(file, { size, mtimeMs }, kept), undefined, 'its size moved');
  const later = new Date(mtimeMs + 5_000);
  fs.writeFileSync(file, CONVERSATION_STREAM);
  fs.utimesSync(file, later, later);
  assert.equal(replaceCapture(file, { size, mtimeMs }, kept), undefined, 'its time moved, its size the same');
  fs.writeFileSync(path.join(dir, 'a.order'), ORDER);
  assert.equal(replaceCapture(file, fs.statSync(file), kept), undefined, 'its streams are read out of it by its order');
  fs.rmSync(path.join(dir, 'a.order'));
  assert.equal(fs.readFileSync(file, 'utf8'), CONVERSATION_STREAM);
  assert.deepEqual(fs.readdirSync(dir), ['a.log'], 'no file of its own left beside it');
  assert.ok(replaceCapture(file, fs.statSync(file), kept), 'and with its key as it is, written');
  assert.equal(fs.readFileSync(file, 'utf8'), kept);
});

test('a run whose cut could not be made is left as it is, and the next pass cuts it, then keeps it once', async () => {
  const dir = scratch('ae-compact-');
  writeRun(dir, 'ended', 'done', GONE, { log: LOGGED, stdout: CONVERSATION_STREAM, stderr: WARNING });
  const textsIn = () => Object.fromEntries(Object.entries(filesIn(dir)).map(([name, [text]]) => [name, text]));
  const before = textsIn();
  let touched = 0;
  const touching = (output: string) => {
    touched++;
    for (const end of ['log', 'stdout']) fs.utimesSync(path.join(dir, `ended.${end}`), touched, touched);
    return claudeStreamKept(output);
  };
  const failed = await compactRuns({ ...spec, keepOutput: touching }, dir, { dry: false, alive });
  assert.deepEqual([failed.compacted, failed.left.map((l) => l.name)], [0, ['ended.log', 'ended.stdout']]);
  assert.deepEqual(textsIn(), before, 'no order is written, and no stream goes');
  assert.deepEqual((await compactRuns(spec, dir, { dry: false, alive })).left, []);
  assert.equal(fs.readFileSync(path.join(dir, 'ended.log'), 'utf8'), claudeStreamKept(LOGGED));
  assert.equal(fs.readFileSync(path.join(dir, 'ended.order'), 'utf8'), ORDER);
  assert.equal(fs.existsSync(path.join(dir, 'ended.stdout')), false);
});

test('a capture that changes while compact reads it is left whole, and named', async () => {
  const dir = runsIn();
  const log = path.join(dir, 'ended.log');
  const writes = (output: string) => {
    fs.appendFileSync(log, 'late\n');
    return claudeStreamKept(output);
  };
  const report = await compactRuns({ ...spec, keepOutput: writes }, dir, { dry: false, alive });
  assert.deepEqual(
    report.left.find((l) => l.name === 'ended.log'),
    {
      name: 'ended.log',
      why: 'it changed while it was read, or could not be written',
    },
  );
  assert.ok(fs.readFileSync(log, 'utf8').startsWith(LOGGED), 'its text as written, never the kept one');
  assert.deepEqual(
    fs.readdirSync(dir).filter((f) => f.endsWith('.tmp')),
    [],
  );
});

/** An `init` line as the SDK prints one each turn: every tool and command listed beside what a reader reads. */
const initOf = (version: string, permissionMode = 'default') =>
  JSON.stringify({
    ...JSON.parse(stream.init),
    cwd: '/w',
    claude_code_version: version,
    permissionMode,
    tools: Array.from({ length: 40 }, (_, i) => `Tool${i}`),
    slash_commands: Array.from({ length: 60 }, (_, i) => `command-${i}`),
    mcp_servers: [{ name: 'a', status: 'connected' }],
  });

/** What a kept `init` line says: the fields a reader reads, and no other. */
const keptInit = (version: string, permissionMode = 'default') =>
  JSON.stringify({
    type: 'system',
    subtype: 'init',
    cwd: '/w',
    model: JSON.parse(stream.init).model,
    claude_code_version: version,
    permissionMode,
  });

describe('claudeStreamKept keeps no line twice, and each line it keeps as its reader reads it', () => {
  const turns = (n: number, version: string) =>
    Array.from({ length: n }, () => [initOf(version), stream.calls([`toolu_${n}`, 'Read', { file_path: '/w/a.ts' }])]).flat();
  const rows: [string, string, (kept: string) => void][] = [
    [
      'sixteen turns each printing the same init keep one, cut to what a reader reads',
      turns(16, '2.1.315').join('\n'),
      (kept) =>
        assert.deepEqual(
          kept.split('\n').filter((l) => l.includes('"init"')),
          [keptInit('2.1.315')],
        ),
    ],
    [
      'a later init naming another version of Claude Code is kept, and one naming it again is not',
      [...turns(2, '2.1.315'), ...turns(2, '2.1.316'), initOf('2.1.316')].join('\n'),
      (kept) =>
        assert.deepEqual(
          kept.split('\n').filter((l) => l.includes('"init"')),
          [keptInit('2.1.315'), keptInit('2.1.316')],
        ),
    ],
    [
      'a later init naming another mode is kept, and one naming it again is not: a model that drops `auto` runs a turn in another',
      [initOf('2.1.316', 'auto'), initOf('2.1.316', 'default'), initOf('2.1.316', 'default')].join('\n'),
      (kept) =>
        assert.deepEqual(
          kept.split('\n').filter((l) => l.includes('"init"')),
          [keptInit('2.1.316', 'auto'), keptInit('2.1.316', 'default')],
        ),
    ],
    [
      'a result keeps only the fields its reader reads: its text, its session and its turns go',
      [initOf('2.1.315'), resultLine({ structured_output: { outcome: 'done' }, total_cost_usd: 0.3, result: 'All done.' })].join('\n'),
      (kept) =>
        assert.deepEqual(JSON.parse(kept.split('\n')[1]), {
          type: 'result',
          subtype: 'success',
          structured_output: { outcome: 'done' },
          total_cost_usd: 0.3,
        }),
    ],
    [
      'a hook’s heartbeat, which Claude Code 2.1.323 prints while a hook holds a call, is not kept: nothing reads it',
      [
        initOf('2.1.323'),
        JSON.stringify({
          type: 'tool_progress',
          tool_use_id: 'hook-1',
          tool_name: 'PreToolUse',
          parent_tool_use_id: null,
          elapsed_time_seconds: 30,
          uuid: 'b1',
          session_id: 's1',
          heartbeat: true,
        }),
        stream.calls(['toolu_1', 'Read', { file_path: '/w/a.ts' }]),
      ].join('\n'),
      (kept) => assert.equal(kept.includes('"tool_progress"'), false, 'keeps no `tool_progress` line'),
    ],
    [
      'a call whose input is no record, which the SDK types `unknown`, keeps its id and tool and no input',
      [initOf('2.1.323'), stream.calls(['toolu_n', 'Bash', null], ['toolu_s', 'Read', 'a.ts'])].join('\n'),
      (kept) =>
        assert.deepEqual(JSON.parse(kept.split('\n')[1]).message.content, [
          { type: 'tool_use', id: 'toolu_n', name: 'Bash' },
          { type: 'tool_use', id: 'toolu_s', name: 'Read' },
        ]),
    ],
  ];
  for (const [name, whole, says] of rows)
    test(name, () => {
      const kept = claudeStreamKept(whole);
      says(kept);
      assert.equal(claudeStreamKept(kept), kept, 'kept again, the same');
      assert.deepEqual(claudeStreamOutput(kept), claudeStreamOutput(whole), 'it reads as the whole');
    });
  test('the conversation kept twice is kept the same, and reads as the whole', () => {
    const kept = claudeStreamKept(CONVERSATION_STREAM);
    assert.equal(claudeStreamKept(kept), kept);
    assert.deepEqual(claudeStreamOutput(kept), claudeStreamOutput(CONVERSATION_STREAM));
  });
});
