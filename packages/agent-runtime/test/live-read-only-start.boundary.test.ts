/**
 * That a session starts, resumes and ends in a start folder nothing can write — against the real Claude Code the SDK bundles, skipped
 * unless `AE_LIVE=1`, because it spends money.
 *
 * A boundary test of its own, run alone: `AE_LIVE=1 npx vitest run test/live-read-only-start.boundary.test.ts` from
 * `packages/agent-runtime`. The orchestrator starts each local session of a run in its factory's home, kept once in the frozen store
 * with no write bit on any directory or file of it; a Claude Code that wrote into its start folder (a `.claude/settings.local.json`, a
 * lock, a cache) would fail there, or change the content every run shares. So the home is planted that way (`0o555` directories,
 * `0o444` files: a `CLAUDE.md`, a `.claude/settings.json` allowing one command, one skill), trusted by `trustFolder`, a writable
 * workspace is added beside it as the orchestrator adds it, and the job a step runs (`bin/ae-claude-job.ts`) is started in it:
 *
 * - turn one runs the allowed command and writes a file in the workspace, and ends;
 * - turn two resumes the same session by its id in the same folder (`resumeFrom`) and reads the file back;
 * - both turns succeed under one session id, the home's tree (names, sizes, modes, times) is the same before and after, and what the
 *   harness printed names no EACCES or EPERM under the home.
 *
 * The two `result` lines and the tree comparison are handed over as `read-only-start-claude.json` in `WF_ARTIFACTS`. In a `finally`
 * the trust is taken back and write given back, so the machine is left as it was whatever failed.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { scratch } from 'test-kit/scratch';
import { trustFolder, untrustFolder } from '../src/index.ts';

const skip = process.env.AE_LIVE === '1' ? false : 'set AE_LIVE=1 to run against Claude Code (spends money)';

type Line = { type?: string; subtype?: string; session_id?: string; is_error?: boolean; result?: string };

const linesOf = (out: string) =>
  out.split('\n').flatMap((text) => {
    try {
      return [JSON.parse(text) as Line];
    } catch {
      return [];
    }
  }) satisfies Line[];

const BIN = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'ae-claude-job.ts');

/** Every entry under `dir` with what a write would change: its kind, size, mode and modification time, by its path from `dir`. */
const treeOf = (dir: string) =>
  Object.fromEntries(
    [dir, ...(fs.readdirSync(dir, { recursive: true }) as string[]).map((p) => path.join(dir, p))].sort().map((p) => {
      const st = fs.lstatSync(p);
      return [path.relative(dir, p), `${st.isDirectory() ? 'd' : 'f'} ${st.size} ${(st.mode & 0o777).toString(8)} ${st.mtimeMs}`];
    }),
  );

/** Gives write back to every directory under `dir` and to `dir`. */
const unlocked = (dir: string) => {
  for (const entry of fs.readdirSync(dir, { recursive: true, withFileTypes: true }))
    if (entry.isDirectory()) fs.chmodSync(path.join(entry.parentPath, entry.name), 0o755);
  fs.chmodSync(dir, 0o755);
};

/** Runs the job process the worker spawns for a step, in `cwd` with `workspace` added beside it, and keeps its stdout and stderr. */
const jobRun = (name: string, brief: string, cwd: string, workspace: string, resumeFrom?: string) => {
  const dir = scratch('ae-live-ro-bin-');
  const at = path.join(dir, 'spawn.request.json');
  const config = {
    model: 'haiku',
    effort: 'low',
    tools: ['Bash', 'Write', 'Read'],
    permissionMode: 'dontAsk',
    mounts: [{ path: workspace, readOnly: false, ruled: true }],
  };
  fs.writeFileSync(at, JSON.stringify({ request: { name, brief, cwd, config, ...(resumeFrom ? { resumeFrom } : {}) }, io: {} }));
  const env = { ...process.env };
  delete env.AE_CLAUDE_EXECUTABLE;
  return new Promise<{ stdout: string; code: number | null; err: string }>((done) => {
    const child = spawn(process.execPath, [BIN, at], { cwd: dir, env, stdio: ['pipe', 'pipe', 'pipe'] });
    let out = '';
    let errs = '';
    child.stderr.on('data', (d: Buffer) => (errs += d.toString()));
    child.stdout.on('data', (d: Buffer) => {
      out += d.toString();
      if (linesOf(out).some((line) => line.type === 'result')) child.stdin.end();
    });
    child.stdin.write(`${JSON.stringify({ type: 'user', message: { content: brief } })}\n`);
    child.on('close', (c) => done({ stdout: out, code: c, err: errs }));
  });
};

const resultOf = (stdout: string) =>
  linesOf(stdout)
    .filter((line) => line.type === 'result')
    .at(-1);

test.skipIf(skip)('a session starts, resumes by its id and ends in a read-only start folder, and writes nothing there', async () => {
  const home = fs.realpathSync(scratch('ae-live-ro-home-'));
  const workspace = fs.realpathSync(scratch('ae-live-ro-workspace-'));
  fs.mkdirSync(path.join(home, '.claude', 'skills', 'steer'), { recursive: true });
  fs.writeFileSync(path.join(home, 'CLAUDE.md'), '# Where you stand\n');
  fs.writeFileSync(
    path.join(home, '.claude', 'settings.json'),
    `${JSON.stringify({ permissions: { allow: ['Bash(npm --version)', 'Write', 'Read'] } })}\n`,
  );
  fs.writeFileSync(
    path.join(home, '.claude', 'skills', 'steer', 'SKILL.md'),
    '---\nname: steer\ndescription: Where a session stands, for a test.\n---\nSay where you stand.\n',
  );
  for (const entry of fs.readdirSync(home, { recursive: true, withFileTypes: true }))
    if (entry.isFile()) fs.chmodSync(path.join(entry.parentPath, entry.name), 0o444);
  for (const dir of [
    ...fs
      .readdirSync(home, { recursive: true, withFileTypes: true })
      .filter((e) => e.isDirectory())
      .map((e) => path.join(e.parentPath, e.name))
      .reverse(),
    home,
  ])
    fs.chmodSync(dir, 0o555);
  const before = treeOf(home);
  try {
    assert.equal(trustFolder('claude', home)?.trusted, true, 'the home is given its record');
    const first = await jobRun(
      'ae/live/read-only-start-one',
      `Run exactly this command with the Bash tool, once: npm --version. Then write what it printed to the file ${path.join(workspace, 'out.txt')} with the Write tool. Answer ok.`,
      home,
      workspace,
    );
    const one = resultOf(first.stdout);
    const session = one?.session_id;
    assert.ok(session, `turn one ended with a session id: ${first.stdout.slice(-400)} ${first.err}`);
    assert.equal(one.is_error, false, `turn one succeeded: ${JSON.stringify(one)} ${first.err}`);
    assert.ok(fs.existsSync(path.join(workspace, 'out.txt')), 'turn one wrote its file in the workspace');
    const second = await jobRun(
      'ae/live/read-only-start-two',
      `Read ${path.join(workspace, 'out.txt')} with the Read tool and answer with what it holds, and nothing else.`,
      home,
      workspace,
      session,
    );
    const two = resultOf(second.stdout);
    assert.equal(two?.is_error, false, `turn two succeeded: ${JSON.stringify(two)} ${second.err}`);
    assert.equal(two?.session_id, session, 'turn two resumed the same session');
    const after = treeOf(home);
    const refused = [first, second].flatMap((r) =>
      `${r.stdout}\n${r.err}`.split('\n').filter((line) => line.includes(home) && /EACCES|EPERM|EROFS/.test(line)),
    );
    const dir = process.env.WF_ARTIFACTS;
    if (dir)
      fs.writeFileSync(
        path.join(dir, 'read-only-start-claude.json'),
        `${JSON.stringify({ one, two, same: JSON.stringify(before) === JSON.stringify(after), before, after, refused }, null, 2)}\n`,
      );
    assert.deepEqual(after, before, "the home's tree is the same after both turns: nothing was written there");
    assert.deepEqual(refused, [], 'the harness met no refusal of a write under the home');
  } finally {
    untrustFolder('claude', home);
    unlocked(home);
  }
});
