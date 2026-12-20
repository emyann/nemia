/**
 * `bin/ae-claude-job.ts` as the worker runs it: a process of its own, given a spawn request's path on its argv, its session's
 * input on its stdin and the Agent SDK's messages on its stdout. The real bin, the real `query()`, and a stand-in Claude Code the
 * SDK spawns through `AE_CLAUDE_EXECUTABLE`, which records the argv it was given and does what the test needs.
 *
 * What it holds, each a rule the bin states and nothing else proves:
 *
 * - a job's session is denied by Claude Code itself (`permissionPrompts: 'none'`, `sdk.d.ts:2280`) — the argv the SDK gives it
 *   carries `--permission-prompts=none` (the joined form from SDK 0.3.295; read through `sdkArgValue`, which takes either and
 *   refuses an absent flag), so no decision of this process is asked for, which is the point: a decision held here would die with
 *   this process, unanswered;
 * - a session that ends with no result line leaves 1 and says so, rather than being read as a session that said nothing;
 * - a request `attachedOptions` refuses never starts Claude Code: the bin leaves 1 with the refusal's own words, which the worker
 *   records as an attempt that could not start;
 * - a SIGTERM aborts the session: the bin ends, and the Claude Code it started is gone with it;
 * - a `rate_limit_event` the session receives is kept on the heard file the runner named, as the store's newest (`keepHeard`);
 * - a task that asked for Code Mode is ended where Claude Code refused it with a reason word (a stand-in that never ends and gives no
 *   result, so only the bin's own end of it leaves), and goes on where Claude Code says a continued session runs without it, with no
 *   reason word, its words on stderr;
 * - a session Claude Code refuses to start for the updated Consumer Terms leaves 1 with the reason in words that say what to do (a
 *   stand-in that, as Claude Code 2.1.353 does, writes the startup result only under `CLAUDE_CODE_STARTUP_FAILURE_RESULTS`, then exits 1).
 *
 * A boundary test: real processes, the bin's and the Claude Code the SDK spawns for it, and nothing of either stood in for.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { scratch } from 'test-kit/scratch';
import { sdkArgValue } from './sdk-argv.ts';
import { until, WAITED } from '../src/waits/index.ts';
import { claudeHeardFile, readHeard } from '../src/harness/claude/heard.ts';

const BIN = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'ae-claude-job.ts');

/**
 * A stand-in Claude Code in `dir` that writes the argv it was started with to `argv.json` and then runs `after`, a line of
 * JavaScript. The Agent SDK spawns it with node, so its shebang is this node, and its argv is read the same either way.
 */
const standIn = (dir: string, after: string) => {
  const at = path.join(dir, 'claude.js');
  fs.writeFileSync(
    at,
    [
      `#!${process.execPath}`,
      `const fs = require('node:fs');`,
      `fs.writeFileSync(${JSON.stringify(path.join(dir, 'argv.json'))}, JSON.stringify(process.argv.slice(2)));`,
      after,
      '',
    ].join('\n'),
    { mode: 0o755 },
  );
  return at;
};

/**
 * `after`, run once the SDK's `initialize` request has been read off stdin: the request is written to `initialize.json` and its
 * settings confirmed (`settings_applied`), which the SDK waits for before it goes on, as Claude Code confirms them.
 */
const confirmingSettings = (dir: string, after: string) =>
  [
    `require('node:readline').createInterface({ input: process.stdin }).once('line', (line) => {`,
    `  const sent = JSON.parse(line);`,
    `  fs.writeFileSync(${JSON.stringify(path.join(dir, 'initialize.json'))}, JSON.stringify(sent.request));`,
    `  process.stdout.write(JSON.stringify({ type: 'control_response', response: { subtype: 'success', request_id: sent.request_id, response: { settings_applied: true } } }) + '\\n');`,
    `  ${after.replaceAll('\n', ' ')}`,
    `});`,
  ].join('\n');

/** The spawn request `request` written where the bin reads one, as the runner writes it, with the files it named (`io`). */
const requestFile = (dir: string, request: object, io: object = {}) => {
  const at = path.join(dir, 'spawn.request.json');
  fs.writeFileSync(at, JSON.stringify({ request, io }));
  return at;
};

/** The bin run on the request at `at`, its stdin closed at once; answers its exit code and what it printed. */
const ranBin = (at: string, env: Record<string, string>, onPid?: (pid: number) => void) =>
  new Promise<{ code: number | null; signal: NodeJS.Signals | null; err: string }>((done) => {
    const child = spawn(process.execPath, [BIN, at], { env: { ...process.env, ...env }, stdio: ['pipe', 'pipe', 'pipe'] });
    let err = '';
    child.stderr.on('data', (d: Buffer) => (err += d.toString()));
    child.stdout.resume();
    child.stdin.end();
    onPid?.(child.pid!);
    child.on('close', (code, signal) => done({ code, signal, err }));
  });

/** Whether the process `pid` is still there, as a signal of 0 answers. */
const alive = (pid: number) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

describe('the job bin, run as the worker runs it: denied by Claude Code, refused before it starts, ended by a SIGTERM', WAITED, () => {
  test("a job's session is denied by Claude Code, and a session with no result leaves 1 saying so", async () => {
    const dir = scratch('ae-job-bin-');
    const claude = standIn(dir, 'process.exit(0);');
    const at = requestFile(dir, { name: 'ae/t/1', brief: 'say it', cwd: dir, config: { tools: ['Read'] } });

    const { code, err } = await ranBin(at, { AE_CLAUDE_EXECUTABLE: claude });

    const argv = JSON.parse(fs.readFileSync(path.join(dir, 'argv.json'), 'utf8')) as string[];
    assert.equal(
      sdkArgValue(argv, '--permission-prompts'),
      'none',
      `Claude Code answers its own prompts, so nothing is asked of a process that would die with its answer: ${argv.join(' ')}`,
    );
    assert.equal(code, 1, `a session that gave no result is no session that said nothing: ${err}`);
    assert.match(err, /no result line/, err);
  });
  test('a request the options refuse starts no Claude Code, and the bin leaves 1 in the refusal’s words', async () => {
    const dir = scratch('ae-job-bin-');
    const claude = standIn(dir, 'process.exit(0);');
    const at = requestFile(dir, {
      name: 'ae/t/2',
      brief: 'b',
      cwd: dir,
      config: { claude: { appendSystemPromptFile: 'a.md', systemPromptFile: 'b.md' } },
    });

    const { code, err } = await ranBin(at, { AE_CLAUDE_EXECUTABLE: claude });

    assert.equal(code, 1, err);
    assert.match(err, /appendSystemPromptFile/, 'the refusal names the first flag');
    assert.match(err, /systemPromptFile/, 'and the second');
    assert.equal(fs.existsSync(path.join(dir, 'argv.json')), false, 'and no Claude Code was started');
  });
  test('a rate_limit_event the session receives is kept on the heard file the runner named, read as its window', async () => {
    const dir = scratch('ae-job-bin-');
    const info = {
      status: 'allowed',
      resetsAt: 1794999600,
      rateLimitType: 'seven_day',
      unifiedWindows: { seven_day: { utilization: 0.4, resetsAt: 1794999600, status: 'allowed' } },
    };
    const lines = [
      { type: 'rate_limit_event', rate_limit_info: info, uuid: '9460ea2c-df7e-4505-8060-efc3e8b2fb89', session_id: 's' },
      { type: 'result', subtype: 'success', is_error: false, result: 'ok', session_id: 's' },
    ].map((l) => JSON.stringify(l));
    const claude = standIn(dir, `process.stdout.write(${JSON.stringify(`${lines.join('\n')}\n`)}, () => process.exit(0));`);
    const heardFile = claudeHeardFile(dir);
    const at = requestFile(dir, { name: 'ae/t/4', brief: 'b', cwd: dir, config: {} }, { heardFile });

    const { code, err } = await ranBin(at, { AE_CLAUDE_EXECUTABLE: claude });

    assert.equal(code, 0, err);
    assert.deepEqual(
      readHeard(heardFile)?.limits.map((l) => [l.key, l.usedPercentage, l.status]),
      [['seven_day', 40, 'allowed']],
    );
  });
  const WITHOUT = "Code Mode is on, but this session isn't using it, so it continues with the ordinary tools. New sessions use Code Mode.";
  test.each([
    {
      case: 'refused with a reason word: the job leaves 1 with its reason',
      notice: { code_mode_refusal: 'admin_unread', text: 'Code Mode is not available.', priority: 'high', color: 'warning' },
      ending: [],
      tail: 'setInterval(() => {}, 1000)',
      code: 1,
      said: /admin_unread/,
    },
    {
      case: 'a continued session told it goes on without, no reason word: the job goes on, leaves 0, and says so in Claude Code’s words',
      notice: { text: WITHOUT, priority: 'medium' },
      ending: [{ type: 'result', subtype: 'success', is_error: false, result: 'ok', session_id: 's' }],
      tail: 'process.exit(0)',
      code: 0,
      said: /this session isn't using it/,
    },
  ])(
    'a task that asked for Code Mode, $case, and the SDK put the switch in the settings env',
    async ({ notice, ending, tail, code: left, said }) => {
      const dir = scratch('ae-job-bin-');
      const lines = [
        {
          type: 'system',
          subtype: 'notification',
          key: 'code-mode-opt-in',
          ...notice,
          uuid: 'a0000000-0000-4000-8000-000000000001',
          session_id: 's',
        },
        {
          type: 'system',
          subtype: 'init',
          tools: ['Bash'],
          claude_code_version: '2.1.333',
          uuid: 'a0000000-0000-4000-8000-000000000002',
          session_id: 's',
        },
        ...ending,
      ].map((l) => JSON.stringify(l));
      const printing = `process.stdout.write(${JSON.stringify(`${lines.join('\n')}\n`)}, () => ${tail});`;
      const claude = standIn(dir, confirmingSettings(dir, printing));
      const at = requestFile(dir, { name: 'ae/t/5', brief: 'b', cwd: dir, config: { claude: { codeMode: true } } });

      const { code, err } = await ranBin(at, { AE_CLAUDE_EXECUTABLE: claude });

      const argv = JSON.parse(fs.readFileSync(path.join(dir, 'argv.json'), 'utf8')) as string[];
      const { settings } = JSON.parse(fs.readFileSync(path.join(dir, 'initialize.json'), 'utf8')) as {
        settings?: { env?: Record<string, string> };
      };
      assert.equal(
        settings?.env?.CLAUDE_CODE_EXPERIMENTAL_CODE_MODE,
        '1',
        `the switch rides the settings' env on the initialize request: ${argv.join(' ')}`,
      );
      assert.ok(!argv.some((a) => a === '--settings' || a.startsWith('--settings=')), 'and no --settings on the command line');
      assert.equal(code, left, err);
      assert.match(err, said, err);
    },
  );
  test.each([
    {
      reason: 'consumer_terms_review_in_terminal',
      errors: ["We've updated our Consumer Terms and Privacy Policy. You must run `claude` to review the updated terms."],
      fix: /run `claude` in a terminal/,
    },
    {
      reason: 'consumer_terms_accept_on_web',
      errors: ["We've updated our Consumer Terms and Privacy Policy. You'll need to accept them at https://claude.ai/terms to continue."],
      fix: /https:\/\/claude\.ai\/terms/,
    },
  ])('a start Claude Code refuses for $reason: the job leaves 1 with the reason and what to do', async ({ reason, errors, fix }) => {
    const dir = scratch('ae-job-bin-');
    const result = {
      type: 'result',
      subtype: 'error_during_execution',
      is_error: true,
      num_turns: 0,
      errors,
      startup_failure_reason: reason,
      session_id: 's',
    };
    const claude = standIn(
      dir,
      `if (process.env.CLAUDE_CODE_STARTUP_FAILURE_RESULTS === '1') process.stdout.write(${JSON.stringify(`${JSON.stringify(result)}\n`)}, () => process.exit(1)); else process.exit(1);`,
    );
    const at = requestFile(dir, { name: 'ae/t/6', brief: 'b', cwd: dir, config: {} });

    const { code, err } = await ranBin(at, { AE_CLAUDE_EXECUTABLE: claude });

    assert.equal(code, 1, err);
    assert.ok(err.includes(reason), err);
    assert.match(err, /Consumer Terms/, err);
    assert.match(err, fix, err);
  });
  test('a SIGTERM ends the session: the bin leaves, and the Claude Code it started is gone with it', async (t) => {
    const dir = scratch('ae-job-bin-');
    const pidFile = path.join(dir, 'claude.pid');
    const claude = standIn(dir, `fs.writeFileSync(${JSON.stringify(pidFile)}, String(process.pid));\nsetInterval(() => {}, 1000);`);
    const at = requestFile(dir, { name: 'ae/t/3', brief: 'b', cwd: dir, config: {} });

    let bin = 0;
    const ending = ranBin(at, { AE_CLAUDE_EXECUTABLE: claude }, (pid) => (bin = pid));
    await until(t, () => fs.existsSync(pidFile), 'the session’s Claude Code started', { everyMs: 50 });
    const child = Number(fs.readFileSync(pidFile, 'utf8'));
    assert.ok(alive(child), 'it is running');

    process.kill(bin, 'SIGTERM');
    const { code, signal } = await ending;
    assert.ok(code !== 0, `the stop is no success: ${code} ${signal}`);
    await until(t, () => !alive(child), 'the Claude Code it started is gone with it', { everyMs: 50 });
  });
});
