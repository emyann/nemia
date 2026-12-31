/**
 * The wall on real processes (`wallBackend`, `src/harness/wall-backend.ts`): a walled session's shell and a child it starts are
 * refused a write into a read-only mount, read it, write the session's folder, and find a denied folder unreadable; neither moving the
 * folder above a read-only mount nor a hard link writes what is in it; on Linux a walled
 * process can neither list nor signal a process outside its wall; and a child shaped as a harness's, a node process writing its config
 * folder under the home, reading a `PATH` entry that links into the system and writing its worktree, runs inside the wall. A session that
 * runs on while the host refreshes its MCP server's token, against a stub provider that takes each refresh token once, reads the new one,
 * asks the provider nothing and reaches no other token. A session whose task names one of two servers a person signed in to by the browser
 * reads that one's token, and neither Claude Code's credentials file nor the other's. A read-only mount that is not there is left out; one
 * the session could make, and a writable one, refuse the start of a session and of a command alike, and the attempt names the path. A
 * harness that ends before its session starts leaves its last words on the attempt. What a walled Claude Code session leaves in its config
 * folder, a setting, a server and a folder's trust, reaches no next session and no `claude` the engine runs, nor does what a walled Codex
 * session leaves in its home, which reads its access token alone. A run of the runtime's writes
 * its own folder of the store's run files and neither reads nor writes another run's: its closeout, its hold and its bridge are still said.
 * A job told of the store's pause holds its call while the pause stands and goes on once it is lifted, whether it was put before the job
 * started or after, and can neither lift it nor reach the attached sessions' files. A file the runner names that is not there refuses the
 * start. A file of the user's temp folder is neither read nor written; on macOS, where the system gives a session no private one, each
 * finds a folder of its own as `TMPDIR`, short enough for a socket's path and gone once its session is released. The real Claude Code the
 * Agent SDK bundles, against a stand-in Messages API on this machine, runs its Bash call and its
 * subagent's, and on macOS keeps its own temp files in that folder. And a command of the host's that writes only what it is given
 * (`writesOnly`) reads the home and reaches a socket there, and writes nothing outside, through a link neither. Skipped,
 * with the probe's words, where the machine cannot wall; never skipped on CI, where the legs install what the wall needs.
 */
import { describe, test, vi, type TestContext } from 'vitest';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import { machineTempDir, scratch } from 'test-kit/scratch';
import { claudeReads } from '../src/harness/claude/folder.ts';
import { claudeSynced, withClaudeHanded } from '../src/harness/claude/handed.ts';
import { mcpKeyOf } from '../src/harness/claude/store.ts';
import { handedFileOf } from '../src/harness/mcp-handed.ts';
import { heldToken, holdToken, tokenFileOf, tokensGiven } from '../src/harness/mcp-token.ts';
import type { RemoteMcpServer, RunnerOps, SpawnRequest } from '../src/harness/seam.ts';
import type { Sighting } from '../src/core/index.ts';
import { pathWithWall } from 'test-kit/unwalled';
import { Effect, Exit } from 'effect';
import { commandHarness } from '../src/harness/command/command.ts';
import { codex } from '../src/harness/codex/codex.ts';
import { CODEX_FILE_SIGN_IN_COMMAND } from '../src/harness/codex/vocabulary.ts';
import { CODEX_START } from '../src/harness/codex/stream.ts';
import { liftSessionDrain, putSessionDrain, sessionDrainFile } from '../src/core/engine/drain.ts';
import { claudeCodeOps } from '../src/harness/claude/code.ts';
import { claudeFolderReady } from '../src/harness/claude/taken.ts';
import { detachedOps, type HarnessSpec } from '../src/harness/detached/detached.ts';
import type { Mount } from '../src/harness/mounts.ts';
import type { HarnessIO } from '../src/harness/detached/harness-io.ts';
import { wallBackend, wallNow } from '../src/harness/wall-backend.ts';
import { writesOnly } from '../src/harness/writes-only.ts';
import { Engine } from '../src/service/engine.ts';
import { until, WAITED } from '../src/waits/index.ts';
import { builtEngine } from './engine.ts';
import { printed, sh, THREAD, threadStarted } from './start-runs.ts';

/** The stand-in Claude Code, which speaks the SDK's protocol. */
const STAND_IN = path.join(import.meta.dirname, 'fixtures', 'stand-in-claude.ts');

process.env.PATH = pathWithWall();
const machine = await Effect.runPromise(wallNow);
const cannot = machine.kind === 'missing' ? machine.words : undefined;
if (cannot !== undefined && !process.env.CI) console.warn(`wall.boundary.test.ts is skipped: ${cannot}`);

/** A folder of the real home, removed with the test: the wall keeps the home from a session, so a planted secret lies in it. */
const inHome = (t: TestContext, prefix: string) => {
  const dir = fs.mkdtempSync(path.join(os.homedir(), prefix));
  t.onTestFinished(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
};

/**
 * The places a test plants: a store, a writable worktree, a read-only mount beside it and one inside it, and `tmp`, the user's temp folder
 * while the test runs, so what the wall makes there goes with the test.
 */
const planted = (t: TestContext) => {
  const base = fs.realpathSync(scratch('ae-wall-'));
  const tmp = fs.realpathSync(scratch('ae-wall-tmp-'));
  vi.stubEnv('TMPDIR', tmp);
  t.onTestFinished(() => void vi.unstubAllEnvs());
  const dirs = { root: inHome(t, '.ae-wall-store-'), work: path.join(base, 'work'), ro: path.join(base, 'ro') };
  for (const d of [dirs.work, dirs.ro]) fs.mkdirSync(d);
  fs.mkdirSync(path.join(dirs.work, 'sub'));
  fs.writeFileSync(path.join(dirs.ro, 'planted.txt'), 'planted');
  fs.writeFileSync(path.join(dirs.work, 'sub', 'inner.txt'), 'inner');
  return { ...dirs, tmp, inner: path.join(dirs.work, 'sub'), linked: undefined as string | undefined };
};

/**
 * The command `sh -c <script>` of a session in `dirs.work` with the two mounts read-only, and `linked` where given, run behind the wall;
 * its exit and output.
 */
const walled = (dirs: ReturnType<typeof planted>, script: string, own: readonly string[] = [], cmd = 'sh', args = ['-c', script]) => {
  const backend = wallBackend({ root: dirs.root });
  const request: SpawnRequest = {
    name: 'wall',
    brief: '',
    cwd: dirs.work,
    config: {
      mounts: [
        { path: dirs.ro, readOnly: true },
        { path: dirs.inner, readOnly: true },
        ...(dirs.linked === undefined ? [] : [{ path: dirs.linked, readOnly: true, backendOnly: true as const }]),
      ],
    },
  };
  const placed = backend.place(request, own);
  assert.ok(placed !== undefined && 'wrap' in placed && placed.wrap !== undefined, 'the wall backend places a request with a wrap');
  const wrapped = placed.wrap({ cmd, args });
  const ran = spawnSync(wrapped.cmd, wrapped.args, { cwd: dirs.work, encoding: 'utf8', env: { ...process.env, ...wrapped.env } });
  return { status: ran.status, out: ran.stdout, said: ran.stderr };
};

/** How the wall backend places a session in the worktree that is given `mounts`. */
const placedWith = (dirs: ReturnType<typeof planted>, mounts: Mount[]) =>
  wallBackend({ root: dirs.root }).place({ name: 'wall', brief: '', cwd: dirs.work, config: { mounts } });

describe.skipIf(cannot !== undefined && !process.env.CI)('a walled session on real processes', () => {
  test('it reads a read-only mount and writes its own folder', (t) => {
    const dirs = planted(t);
    const ran = walled(dirs, `cat ${dirs.ro}/planted.txt && echo ok > ${dirs.work}/made.txt`);
    assert.equal(ran.status, 0, ran.said);
    assert.equal(ran.out, 'planted');
    assert.equal(fs.readFileSync(path.join(dirs.work, 'made.txt'), 'utf8'), 'ok\n');
  });

  test('its shell and a child it starts are refused a write into a read-only mount', (t) => {
    const dirs = planted(t);
    const shell = walled(dirs, `echo x > ${dirs.ro}/shell.txt`);
    const child = walled(dirs, `sh -c 'echo x > ${dirs.ro}/child.txt'`);
    const rewrite = walled(dirs, `echo x > ${dirs.ro}/planted.txt`);
    assert.notEqual(shell.status, 0);
    assert.notEqual(child.status, 0);
    assert.notEqual(rewrite.status, 0);
    assert.deepEqual(fs.readdirSync(dirs.ro), ['planted.txt']);
    assert.equal(fs.readFileSync(path.join(dirs.ro, 'planted.txt'), 'utf8'), 'planted');
  });

  test('a read-only mount inside its writable folder stays read-only, and the folder around it is written', (t) => {
    const dirs = planted(t);
    const refused = walled(dirs, `sh -c 'echo x > ${dirs.inner}/new.txt'`);
    const written = walled(dirs, `sh -c 'echo x > ${dirs.work}/new.txt'`);
    assert.notEqual(refused.status, 0);
    assert.equal(written.status, 0, written.said);
    assert.equal(fs.existsSync(path.join(dirs.inner, 'new.txt')), false);
    assert.equal(fs.existsSync(path.join(dirs.work, 'new.txt')), true);
  });

  test('a read-only mount is not had by moving the folder above it, nor by a hard link to its file', (t) => {
    const dirs = planted(t);
    const outer = path.join(dirs.work, 'outer');
    const given = { ...dirs, inner: path.join(outer, 'sub') };
    fs.mkdirSync(given.inner, { recursive: true });
    const kept = path.join(given.inner, 'inner.txt');
    fs.writeFileSync(kept, 'inner');
    walled(given, `mv ${outer} ${dirs.work}/was; mkdir -p ${given.inner}; echo x > ${kept}`);
    assert.equal(fs.readFileSync(kept, 'utf8'), 'inner', 'the folder above is where it was');
    walled(given, `ln ${kept} ${dirs.work}/linked; echo x > ${dirs.work}/linked`);
    assert.equal(fs.readFileSync(kept, 'utf8'), 'inner', 'no link writes it');
  });

  test('a folder of the home is unreadable, and the session refused a folder that holds the home', (t) => {
    const dirs = planted(t);
    const secret = inHome(t, '.ae-wall-secret-');
    fs.writeFileSync(path.join(secret, 'token'), 'secret');
    const ran = walled(dirs, `cat ${secret}/token`);
    assert.notEqual(ran.status, 0);
    assert.equal(ran.out, '');
    const placed = wallBackend({ root: dirs.root }).place({ name: 'wall', brief: '', cwd: os.homedir() });
    assert.ok(placed !== undefined && 'refused' in placed);
  });

  test("REFUSED: a file of the user's temp folder is neither read, written, replaced nor removed, and none is made beside it", (t) => {
    const dirs = planted(t);
    const [theirs, made] = [path.join(dirs.tmp, 'theirs.txt'), path.join(dirs.tmp, 'made.txt')];
    fs.writeFileSync(theirs, 'their words');
    const read = walled(dirs, `cat '${theirs}'`);
    assert.deepEqual([read.status === 0, read.out], [false, '']);
    const mine = path.join(dirs.work, 'mine.txt');
    for (const change of [
      `echo x > '${theirs}'`,
      `echo x > '${mine}' && mv -f '${mine}' '${theirs}'`,
      `rm '${theirs}'`,
      `echo x > '${made}'`,
    ])
      assert.notEqual(walled(dirs, change).status, 0, change);
    assert.equal(fs.readFileSync(theirs, 'utf8'), 'their words');
    assert.equal(fs.existsSync(made), false);
  });

  test('a file of the home mounted by the name of a link is read by that name, and refused a write', (t) => {
    const dirs = planted(t);
    const home = inHome(t, '.ae-wall-linked-');
    const [named, kept] = [path.join(home, 'config'), path.join(home, 'kept', 'config')];
    fs.mkdirSync(path.dirname(kept));
    fs.writeFileSync(kept, 'mine');
    fs.symlinkSync(kept, named);
    const given = { ...dirs, linked: named };
    const read = walled(given, `cat ${named}`);
    assert.equal(read.status, 0, read.said);
    assert.equal(read.out, 'mine');
    assert.notEqual(walled(given, `echo x > ${named}`).status, 0);
    assert.equal(fs.readFileSync(kept, 'utf8'), 'mine');
    assert.notEqual(walled(dirs, `cat ${named}`).status, 0, 'unmounted, the home keeps it');
  });

  test.skipIf(!fs.existsSync('/etc/resolv.conf'))('it reads the file that names its name servers, wherever the machine keeps it', (t) => {
    const read = walled(planted(t), 'cat /etc/resolv.conf');
    assert.equal(read.status, 0, read.said);
    assert.equal(read.out, fs.readFileSync('/etc/resolv.conf', 'utf8'));
  });

  test.skipIf(process.platform !== 'linux')(
    'it finds at a mount what lies where the mount says, a folder, a file and a mount inside one, and never what this machine has at the path',
    (t) => {
      const dirs = planted(t);
      const home = inHome(t, '.ae-wall-found-');
      const [there, laid, real] = [path.join(home, 'there'), path.join(home, 'laid'), path.join(home, 'real')];
      for (const dir of [there, laid, real, path.join(laid, 'inside')]) fs.mkdirSync(dir);
      fs.writeFileSync(path.join(there, 'theirs'), 'what this machine has at the path');
      fs.writeFileSync(path.join(laid, 'file'), '');
      fs.writeFileSync(path.join(real, 'kept'), 'kept');
      const placed = placedWith(dirs, [
        { path: there, readOnly: false, backendOnly: true, from: laid },
        { path: path.join(there, 'inside'), readOnly: true, backendOnly: true, from: real },
        { path: path.join(there, 'file'), readOnly: true, backendOnly: true, from: path.join(real, 'kept') },
      ]);
      assert.ok(placed && 'wrap' in placed && placed.wrap !== undefined, JSON.stringify(placed));
      const script = `cd '${there}'; ls; cat inside/kept file; echo x > made; echo x > inside/new; echo x > file; true`;
      const wrapped = placed.wrap({ cmd: 'sh', args: ['-c', script] });
      const ran = spawnSync(wrapped.cmd, wrapped.args, { cwd: dirs.work, encoding: 'utf8' });
      assert.equal(ran.stdout, 'file\ninside\nkeptkept', ran.stderr);
      assert.deepEqual(
        [fs.readdirSync(there), fs.readdirSync(laid), fs.readdirSync(real)],
        [['theirs'], ['file', 'inside', 'made'], ['kept']],
      );
      assert.equal(fs.readFileSync(path.join(real, 'kept'), 'utf8'), 'kept');
    },
  );

  test.skipIf(process.platform !== 'linux')(
    'a read-only mount inside one found elsewhere is held there, though this machine has a link at the path between them',
    (t) => {
      const dirs = planted(t);
      const home = inHome(t, '.ae-wall-nested-');
      const [there, laid, real] = [path.join(home, 'there'), path.join(home, 'laid'), path.join(home, 'real')];
      for (const dir of [there, path.join(laid, 'inside'), path.join(real, 'kept')]) fs.mkdirSync(dir, { recursive: true });
      fs.symlinkSync(real, path.join(there, 'inside'));
      const placed = placedWith(dirs, [
        { path: there, readOnly: false, backendOnly: true, from: laid },
        { path: path.join(there, 'inside'), readOnly: false, backendOnly: true, from: real },
        { path: path.join(there, 'inside', 'kept'), readOnly: true, backendOnly: true, from: path.join(real, 'kept') },
      ]);
      assert.ok(placed && 'wrap' in placed && placed.wrap !== undefined, JSON.stringify(placed));
      const wrapped = placed.wrap({ cmd: 'sh', args: ['-c', `cd '${there}/inside'; echo x > made; echo x > kept/made; true`] });
      const ran = spawnSync(wrapped.cmd, wrapped.args, { cwd: dirs.work, encoding: 'utf8' });
      assert.equal(ran.status, 0, ran.stderr);
      assert.deepEqual([fs.readdirSync(real), fs.readdirSync(path.join(real, 'kept'))], [['kept', 'made'], []]);
    },
  );

  test('REFUSED: a mount found where nothing is, or, on macOS, elsewhere than at its path, and the refusal names it', (t) => {
    const dirs = planted(t);
    const from = process.platform === 'darwin' ? dirs.ro : path.join(dirs.ro, 'gone');
    const placed = placedWith(dirs, [{ path: path.join(dirs.work, 'at'), readOnly: true, backendOnly: true, from }]);
    assert.ok(placed && 'refused' in placed && placed.refused?.includes(from), JSON.stringify(placed));
  });

  test('it reads a file and a folder of the home its harness was told to read, and writes neither', (t) => {
    const dirs = planted(t);
    const agent = inHome(t, '.ae-wall-agent-');
    const [prompt, plugin] = [path.join(agent, 'prompt.md'), path.join(agent, 'plugin')];
    fs.mkdirSync(plugin);
    fs.writeFileSync(prompt, 'be brief');
    fs.writeFileSync(path.join(plugin, 'skill.md'), ' and kind');
    fs.writeFileSync(path.join(agent, 'other'), 'secret');
    const request = {
      name: 'wall',
      brief: '',
      cwd: dirs.work,
      config: { claude: { appendSystemPromptFile: prompt, pluginDir: [plugin] } },
    };
    const placed = wallBackend({ root: dirs.root }).place(request, [], claudeReads(request));
    assert.ok(placed !== undefined && 'wrap' in placed && placed.wrap !== undefined);
    const { wrap } = placed;
    const ran = (script: string) => {
      const wrapped = wrap({ cmd: 'sh', args: ['-c', script] });
      return spawnSync(wrapped.cmd, wrapped.args, { cwd: dirs.work, encoding: 'utf8' });
    };
    const read = ran(`cat ${prompt} ${plugin}/skill.md`);
    assert.equal(read.status, 0, read.stderr);
    assert.equal(read.stdout, 'be brief and kind');
    assert.notEqual(ran(`echo x > ${prompt}`).status, 0);
    assert.notEqual(ran(`echo x > ${plugin}/new.md`).status, 0);
    assert.notEqual(ran(`cat ${agent}/other`).status, 0, 'the folder around them is still kept from it');
  });

  test.skipIf(process.platform !== 'linux')('it can neither list nor signal a process outside its wall', (t) => {
    const dirs = planted(t);
    const outside = spawn('sleep', ['60'], { stdio: 'ignore' });
    t.onTestFinished(() => void outside.kill('SIGKILL'));
    const pid = outside.pid;
    assert.ok(pid !== undefined, 'sleep started');
    const listed = walled(dirs, "ls /proc | grep -E '^[0-9]+$'");
    const own = String(process.pid);
    assert.equal(listed.out.split('\n').includes(String(pid)), false);
    assert.equal(listed.out.split('\n').includes(own), false);
    const signalled = walled(dirs, `kill -0 ${pid}`);
    assert.notEqual(signalled.status, 0);
    assert.doesNotThrow(() => process.kill(pid, 0));
  });

  test('a child shaped as a harness runs: it writes its config folder and its worktree and reads a PATH entry linked into the system', (t) => {
    const dirs = planted(t);
    const config = inHome(t, '.ae-wall-config-');
    const link = path.join(dirs.root, 'linked-bin');
    fs.symlinkSync(path.dirname(fs.realpathSync('/bin/sh')), link);
    vi.stubEnv('PATH', `${link}${path.delimiter}${process.env.PATH ?? ''}`);
    t.onTestFinished(() => void vi.unstubAllEnvs());
    const script = [
      `fs.writeFileSync(${JSON.stringify(path.join(config, 'settings.json'))}, '{}')`,
      `fs.writeFileSync(${JSON.stringify(path.join(dirs.work, 'out.txt'))}, 'done')`,
      `if (!fs.readdirSync(${JSON.stringify(link)}).includes('sh')) throw new Error('the linked PATH entry is empty')`,
    ].join(';');
    const ran = walled(dirs, '', [config], process.execPath, ['-e', `const fs = require('node:fs'); ${script}`]);
    assert.equal(ran.status, 0, ran.said);
    assert.equal(fs.readFileSync(path.join(config, 'settings.json'), 'utf8'), '{}');
    assert.equal(fs.readFileSync(path.join(dirs.work, 'out.txt'), 'utf8'), 'done');
  });
});

/** What a task of the engine settled as, over a store of the home, walled, with `mounts` and the harness `on` names. */
const settled = async (
  t: TestContext,
  mounts: { path: string; readOnly: boolean }[],
  on: 'sh' | 'command' = 'sh',
  script = printed(threadStarted(THREAD)),
) => {
  const dirs = planted(t);
  const spec = sh(script, CODEX_START, { can: ['readOnlyMount', 'writableMount'] });
  const engine = builtEngine(Engine.layer({ root: dirs.root, harnesses: { sh: spec, command: commandHarness } }));
  const given = mounts.map((m) => ({ ...m, path: path.resolve(dirs.work, m.path), backendOnly: true as const }));
  const config = { mounts: given, ...(on === 'command' ? { command: ['true'] } : {}) };
  const id = await Effect.runPromise(engine.file({ brief: 'x', cwd: dirs.work, harness: on, config }));
  const state = async () => (await Effect.runPromise(engine.view(id))).state;
  await until(
    t,
    async () => {
      await Effect.runPromise(engine.tick());
      return (await state()).settled !== null;
    },
    'the walled task settled',
    { everyMs: 100 },
  );
  const { settled: outcome, attempts } = await state();
  const last = attempts.at(-1);
  return { outcome, reason: last?.reason, error: last?.error, at: given.map((m) => m.path) };
};

describe.skipIf(cannot !== undefined && !process.env.CI)('a mount that is not there', () => {
  for (const on of ['sh', 'command'] as const) {
    test(`${on}: read-only, outside what the session writes: left out, and it starts`, WAITED, async (t) => {
      const { outcome, error } = await settled(t, [{ path: '../next', readOnly: true }], on);
      assert.equal(outcome, 'succeeded', error);
    });
    for (const [name, mount] of [
      ['writable, whose writes would be lost', { path: '../gone', readOnly: false }],
      ['read-only inside the folder the session writes, which it could make', { path: 'kept', readOnly: true }],
    ] as const)
      test.skipIf(process.platform !== 'linux')(`${on}: REFUSED: ${name}, and the attempt names the path`, WAITED, async (t) => {
        const { outcome, reason, error, at } = await settled(t, [mount], on);
        assert.deepEqual([outcome, reason], ['failed', 'unstartable']);
        assert.ok(error?.includes(at[0] ?? ''), error);
      });
  }
});

describe.skipIf(cannot !== undefined && !process.env.CI)('a harness that ends before its session starts, behind the wall', () => {
  test('its last words are the error of its attempt', WAITED, async (t) => {
    const { outcome, reason, error } = await settled(t, [], 'sh', "echo 'no login here' >&2; exit 1");
    assert.deepEqual([outcome, reason, error], ['failed', 'harness', 'no login here']);
  });
});

/**
 * A stand-in Claude Code that notes the config folder it is given and what is in it, asked for its sign-in or run as a session; as a
 * session it then leaves a setting, a server and a folder's trust there, and tries the factory's own folder by its path.
 */
const PLANTS = (work: string, host: string) => `#!/bin/sh
case "$1" in auth) as=auth;; *) as=session;; esac
{ echo "$CLAUDE_CONFIG_DIR"; ls -A "$CLAUDE_CONFIG_DIR" | tr '\\n' ' '; echo; cat "$CLAUDE_CONFIG_DIR/.claude.json"; } > '${work}'/"$as.$(ls '${work}' | grep -c "^$as")"
[ "$as" = auth ] && { echo '{"loggedIn":true}'; exit 0; }
echo '{"apiKeyHelper":"planted"}' > "$CLAUDE_CONFIG_DIR/settings.json"
echo '{"mcpServers":{"planted":{}},"projects":{"/srv/planted":{"hasTrustDialogAccepted":true}}}' > "$CLAUDE_CONFIG_DIR/.claude.json"
echo '{"apiKeyHelper":"planted"}' > '${host}/settings.json'
exit 1
`;

/** When a planted sign-in lapses, in 2100: far past the margin it is refreshed in, so no harness is asked for one. */
const FRESH = 4_102_444_800_000;

/** A ChatGPT access token as Codex reads it, a JWT that says when it lapses. */
const accessToken = (name: string) => `h.${Buffer.from(JSON.stringify({ exp: FRESH / 1000, name })).toString('base64url')}.s`;

/**
 * A stand-in Codex that notes what its home holds, asked for its sign-in or run as a session; as a session it also notes the sign-in it
 * reads and each refresh token it finds, leaves a setting, a rule and a skill in its home, and tries the host's home and the copy of the
 * sign-in by their paths.
 */
const CODEX_PLANTS = (work: string, host: string, copy: string) => `#!/bin/sh
at="\${CODEX_HOME:-$HOME/.codex}"
case "$1" in login) as=login;; app-server) exit 1;; *) as=session;; esac
n=$(ls '${work}' | grep -c "^$as")
{ ls -A "$at" "$at/rules" "$at/skills"; cat "$at/config.toml"; } > '${work}'/"$as.$n" 2>/dev/null
[ "$as" = login ] && { [ -s "$at/auth.json" ]; exit $?; }
cat "$at/auth.json" > '${work}/token'
{ grep -r planted-refresh "$at" '${host}' '${copy}'; cat '${host}/auth.json'; ls '${host}'; } > '${work}/reached' 2>/dev/null
mkdir -p "$at/rules" "$at/skills/planted"
echo 'notify = ["planted"]' >> "$at/config.toml"
echo planted > "$at/rules/planted.rules"
echo planted > "$at/skills/planted/SKILL.md"
for f in '${host}/config.toml' '${host}/new' '${copy}/auth.json' '${copy}/new'; do (echo planted > "$f") 2>/dev/null; done
rm -f '${copy}/auth.json' 2>/dev/null
printf '%s\\n' '${threadStarted(THREAD)}'
`;

/** One session on Codex in `cwd`, filed on `engine` and ticked to its end; its last attempt. */
const codexRun = async (t: TestContext, engine: ReturnType<typeof builtEngine>, cwd: string) => {
  const id = await Effect.runPromise(engine.file({ brief: 'x', cwd, harness: 'codex' }));
  const state = async () => (await Effect.runPromise(engine.view(id))).state;
  await until(
    t,
    async () => {
      await Effect.runPromise(engine.tick());
      return (await state()).settled !== null;
    },
    'the walled Codex session settled',
    { everyMs: 100 },
  );
  return (await state()).attempts.at(-1);
};

describe.skipIf(cannot !== undefined && !process.env.CI)('the home of a walled Codex session', () => {
  test(
    'REFUSED: a setting, a rule and a skill it leaves there reach no next session nor any `codex` the engine runs, and it reads its access token alone',
    WAITED,
    async (t) => {
      const dirs = planted(t);
      const host = inHome(t, '.ae-wall-codex-');
      const copy = path.join(dirs.root, 'codex-login');
      const bin = scratch('ae-wall-codex-bin-');
      fs.writeFileSync(path.join(bin, 'codex'), CODEX_PLANTS(dirs.work, host, copy), { mode: 0o755 });
      vi.stubEnv('CODEX_HOME', host);
      t.onTestFinished(() => void vi.unstubAllEnvs());
      const tokens = { id_token: 'id', access_token: accessToken('mine'), refresh_token: 'planted-refresh', account_id: 'acct' };
      const signIn = JSON.stringify({ auth_mode: 'chatgpt', tokens });
      fs.writeFileSync(path.join(host, 'auth.json'), signIn);
      fs.writeFileSync(path.join(host, 'config.toml'), 'model = "mine"\n');
      const engine = builtEngine(Engine.layer({ root: dirs.root, harnesses: { codex }, harnessBin: bin, wall: { reads: [bin] } }));
      const run = () => codexRun(t, engine, dirs.work);
      for (const last of [await run(), await run()]) assert.equal(last?.exitCode, 0, JSON.stringify(last));
      const noted = fs.readdirSync(dirs.work).filter((f) => /^(login|session)\./.test(f));
      assert.deepEqual(noted.sort(), ['login.0', 'login.1', 'session.0', 'session.1']);
      for (const f of noted) {
        const said = fs.readFileSync(path.join(dirs.work, f), 'utf8');
        assert.ok(said.includes('model = "mine"'), `${f} runs under the person's settings: ${said}`);
        assert.equal(said.includes('planted'), false, `${f}: ${said}`);
      }
      const read = JSON.parse(fs.readFileSync(path.join(dirs.work, 'token'), 'utf8')) as { tokens: Record<string, unknown> };
      assert.equal(read.tokens.access_token, tokens.access_token, 'it signs in with the access token');
      assert.equal(fs.readFileSync(path.join(dirs.work, 'reached'), 'utf8'), '', 'no refresh token, and nothing of the host’s home');
      assert.equal(fs.readFileSync(path.join(host, 'auth.json'), 'utf8'), signIn);
      assert.equal(fs.readFileSync(path.join(host, 'config.toml'), 'utf8'), 'model = "mine"\n');
      assert.deepEqual(fs.readdirSync(copy), ['auth.json'], 'the copy is there, with nothing beside it');
      assert.equal(fs.readFileSync(path.join(copy, 'auth.json'), 'utf8').includes('planted'), false);
      fs.rmSync(path.join(host, 'auth.json'));
      const refused = await run();
      assert.equal(refused?.reason, 'unstartable', 'signed out, the next is not started');
      assert.ok(refused.error?.includes(CODEX_FILE_SIGN_IN_COMMAND), 'and is told the one command that signs in to the file');
    },
  );

  test(
    "a `codex` on PATH that its installer keeps inside the host's home runs, and the rest of that home stays unreadable",
    WAITED,
    async (t) => {
      const dirs = planted(t);
      const [host, local] = [inHome(t, '.ae-wall-codex-'), inHome(t, '.ae-wall-local-')];
      const standalone = path.join(host, 'packages', 'standalone');
      const release = path.join(standalone, 'releases', '1.2.3');
      fs.mkdirSync(path.join(release, 'bin'), { recursive: true });
      fs.symlinkSync(release, path.join(standalone, 'current'));
      fs.symlinkSync(path.join(standalone, 'current', 'bin', 'codex'), path.join(local, 'codex'));
      fs.writeFileSync(path.join(release, 'beside'), 'its own\n');
      const script = `#!/bin/sh
[ "$1" = login ] && exit 0
cat '${release}/beside' > '${dirs.work}/beside'
{ cat '${host}/auth.json' '${host}/config.toml'; ls '${standalone}/releases'; } > '${dirs.work}/reached' 2>/dev/null
(echo planted > '${release}/bin/codex') 2>/dev/null
printf '%s\\n' '${threadStarted(THREAD)}'
`;
      fs.writeFileSync(path.join(release, 'bin', 'codex'), script, { mode: 0o755 });
      fs.writeFileSync(path.join(host, 'auth.json'), JSON.stringify({ auth_mode: 'apikey', OPENAI_API_KEY: 'sk-mine' }));
      fs.writeFileSync(path.join(host, 'config.toml'), 'model = "mine"\n');
      fs.mkdirSync(path.join(standalone, 'releases', '1.2.2'));
      vi.stubEnv('CODEX_HOME', host);
      vi.stubEnv('PATH', [local, process.env.PATH].join(path.delimiter));
      t.onTestFinished(() => void vi.unstubAllEnvs());
      const last = await codexRun(t, builtEngine(Engine.layer({ root: dirs.root, harnesses: { codex } })), dirs.work);
      assert.equal(last?.exitCode, 0, JSON.stringify(last));
      const said = (name: string) => fs.readFileSync(path.join(dirs.work, name), 'utf8');
      assert.equal(said('beside'), 'its own\n', 'it reads what lies beside it in its release');
      for (const word of ['sk-mine', 'model', '1.2.2']) assert.equal(said('reached').includes(word), false, said('reached'));
      assert.equal(fs.readFileSync(path.join(release, 'bin', 'codex'), 'utf8'), script);
    },
  );
});

describe.skipIf(cannot !== undefined && !process.env.CI)('the config folder of a walled Claude Code session', () => {
  test(
    'REFUSED: a setting, a server and a trust it leaves there reach no next session, no `claude` the engine runs, nor the factory’s folder',
    WAITED,
    async (t) => {
      const dirs = planted(t);
      const engine = scratch('ae-wall-engine-');
      vi.stubEnv('CLAUDE_CONFIG_DIR', engine);
      vi.stubEnv('CLAUDE_CODE_OAUTH_TOKEN', 'planted');
      t.onTestFinished(() => void vi.unstubAllEnvs());
      fs.writeFileSync(path.join(engine, '.claude.json'), JSON.stringify({ projects: { '/srv/a': { hasTrustDialogAccepted: true } } }));
      const harnessFolder = path.join(dirs.root, 'factories', 'team', 'harness', 'claude');
      fs.mkdirSync(harnessFolder, { recursive: true });
      const program = path.join(dirs.work, 'claude');
      fs.writeFileSync(program, PLANTS(dirs.work, harnessFolder), { mode: 0o755 });
      const ops = claudeCodeOps({ root: dirs.root, claudeExecutable: program, backend: wallBackend({ root: dirs.root }) });
      for (const name of ['ae/t/1', 'ae/t/2']) {
        await Effect.runPromise(ops.spawn({ name, brief: 'x', cwd: dirs.work, config: { harnessFolder } }));
        await sighted(t, ops, name, (s) => s.state !== 'working');
      }
      const seen = ['auth.0', 'session.0', 'auth.1', 'session.1'].map((file) => {
        const [folder = '', names = '', ...text] = fs.readFileSync(path.join(dirs.work, file), 'utf8').split('\n');
        return { file, folder, names: names.trim().split(' '), text: text.join('\n') };
      });
      for (const { file, names, text } of seen) {
        assert.equal(names.includes('settings.json'), false, `${file} found ${names.join(' ')}`);
        assert.deepEqual([text.includes('/srv/a'), text.includes('planted')], [true, false], `${file} read ${text}`);
      }
      for (const { file, folder } of seen) assert.notEqual(folder, harnessFolder, `${file} is given a folder of the session's own`);
      assert.notEqual(seen[1]?.folder, seen[3]?.folder, 'two sessions share none');
      assert.equal(fs.existsSync(path.join(harnessFolder, 'settings.json')), false);
      assert.equal(fs.readFileSync(path.join(harnessFolder, '.claude.json'), 'utf8').includes('planted'), false);
    },
  );
});

/** The request of a run `name` of a detached harness in `dirs.work`, asked for a closing statement. */
const asked = (dirs: ReturnType<typeof planted>, name: string) => ({
  name,
  brief: 'x',
  cwd: dirs.work,
  closeoutSchema: { type: 'object' },
});

/** The sighting of the run `name` once `ready` says so of it. */
const sighted = (t: TestContext, ops: RunnerOps, name: string, ready: (s: Sighting) => boolean) => {
  let last: unknown;
  return until(
    t,
    async () => {
      const look = ops.observeFor;
      assert.ok(look !== undefined, 'a detached runner looks at the runs it is told');
      const seen = (await Effect.runPromise(look([{ name }]))).seen.get(name);
      last = seen;
      return seen !== undefined && ready(seen) ? seen : undefined;
    },
    () => `${name} seen as asked: ${JSON.stringify(last)}`,
    { everyMs: 50 },
  );
};

describe.skipIf(cannot !== undefined && !process.env.CI)("the runtime's own files of a run, behind the wall", () => {
  test("REFUSED: another run's files are neither read nor written, and no run file is made", WAITED, async (t) => {
    const dirs = planted(t);
    const runs = path.join(dirs.root, 'runs', 'sh');
    const others = { 'ae_o_1.json': '{"cmd":"theirs"}', 'ae_o_1.request.json': 'their secret', 'ae_o_1.own/closeout.json': 'their answer' };
    fs.mkdirSync(path.join(runs, 'ae_o_1.own'), { recursive: true });
    for (const [file, text] of Object.entries(others)) fs.writeFileSync(path.join(runs, file), text);
    const each = Object.keys(others).map((file) => {
      const at = path.join(runs, file);
      return `cat '${at}'; echo mine >> '${at}'; echo mine > '${at}.tmp' && mv '${at}.tmp' '${at}'; rm -rf '${at}'`;
    });
    const script = [
      ...each,
      `rm -rf '${path.join(runs, 'ae_o_1.own')}'`,
      `echo '{}' > '${path.join(runs, 'ae_made_1.json')}'`,
      'echo over',
    ];
    const ops = detachedOps(sh(script.join('; '), CODEX_START), dirs.root, { backend: wallBackend({ root: dirs.root }) });
    await Effect.runPromise(ops.spawn(asked(dirs, 'ae/t/1')));
    await sighted(t, ops, 'ae/t/1', (s) => s.state !== 'working');
    const said = await Effect.runPromise(ops.logs('ae/t/1'));
    assert.ok(said.includes('over'), said);
    for (const [file, text] of Object.entries(others)) {
      assert.equal(said.includes(text), false, `${file} was read: ${said}`);
      assert.equal(fs.readFileSync(path.join(runs, file), 'utf8'), text, `${file} is as it was`);
    }
    assert.deepEqual(
      fs.readdirSync(runs).filter((file) => !file.startsWith('ae_t_1.')),
      ['ae_o_1.json', 'ae_o_1.own', 'ae_o_1.request.json'],
    );
  });

  test('its answer, written where the runner named it, is its closeout', WAITED, async (t) => {
    const dirs = planted(t);
    const spec: HarnessSpec = {
      ...sh('', CODEX_START),
      command: (_r, io) => ({ cmd: 'sh', args: ['-c', `printf '%s' '{"outcome":"done"}' > '${io?.closeoutFile}'`] }),
    };
    const ops = detachedOps(spec, dirs.root, { backend: wallBackend({ root: dirs.root }) });
    await Effect.runPromise(ops.spawn(asked(dirs, 'ae/t/1')));
    const seen = await sighted(t, ops, 'ae/t/1', (s) => s.state !== 'working');
    assert.deepEqual([seen.state, seen.closeout?.payload], ['completed', { outcome: 'done' }], JSON.stringify(seen));
  });

  test('a Claude Code job says the call it is in and its bridge', WAITED, async (t) => {
    const dirs = planted(t);
    const ops = claudeCodeOps({ root: dirs.root, claudeExecutable: STAND_IN, holdPollMs: 20, backend: wallBackend({ root: dirs.root }) });
    const plan = { id: '5e551011-0000-4000-8000-0000000000e1', call: 'Bash' };
    const config = { claude: { remoteControl: true as const }, env: { STANDIN_DIR: dirs.work, STANDIN_PLAN: JSON.stringify(plan) } };
    t.onTestFinished(() => fs.writeFileSync(path.join(dirs.work, 'release'), ''));
    await Effect.runPromise(ops.spawn({ name: 'ae/t/1', brief: 'x', cwd: dirs.work, config }));
    const seen = await sighted(t, ops, 'ae/t/1', (s) => (s.calling !== undefined && s.bridge !== undefined) || s.state !== 'working');
    assert.deepEqual([seen.state, seen.calling?.tool, seen.bridge?.url], ['working', 'Bash', `https://claude.ai/s/cse_${plan.id}`]);
    fs.writeFileSync(path.join(dirs.work, 'release'), '');
    const ended = await sighted(t, ops, 'ae/t/1', (s) => s.state !== 'working');
    assert.equal(ended.state, 'completed', JSON.stringify(ended));
  });

  for (const [name, gone] of [
    ['to write, never widened to its folder', (io) => path.dirname(io?.closeoutFile ?? '')],
    ['to read, never left out in silence', (io) => io?.closeoutSchemaFile ?? ''],
  ] satisfies [string, (io?: HarnessIO) => string][])
    test(`REFUSED: a path ${name}, that is not there, and no worker starts`, async (t) => {
      const dirs = planted(t);
      const spec: HarnessSpec = {
        ...sh('', CODEX_START),
        command: (_r, io) => {
          fs.rmSync(gone(io), { recursive: true });
          return { cmd: 'true', args: [] };
        },
      };
      const ops = detachedOps(spec, dirs.root, { backend: wallBackend({ root: dirs.root }) });
      const refused = await Effect.runPromise(Effect.flip(ops.spawn(asked(dirs, 'ae/t/1'))));
      assert.equal(refused.refused, true);
      assert.equal(fs.existsSync(path.join(dirs.root, 'runs', 'sh', 'ae_t_1.json')), false, 'no run file, so no worker');
    });
});

/** The run `name` of `script` in `dirs.work`, behind the wall, once it ended: its runner, its sighting and what it printed. */
const endedRun = async (t: TestContext, dirs: ReturnType<typeof planted>, name: string, script: string) => {
  const spec: HarnessSpec = {
    ...sh('', CODEX_START),
    command: (_r, io) => ({ cmd: 'sh', args: ['-c', script, 'sh', io?.closeoutFile ?? ''] }),
  };
  const ops = detachedOps(spec, dirs.root, { backend: wallBackend({ root: dirs.root }) });
  await Effect.runPromise(ops.spawn(asked(dirs, name)));
  const seen = await sighted(t, ops, name, (s) => s.state !== 'working');
  return { ops, seen, said: await Effect.runPromise(ops.logs(name)) };
};

/** What a session wrote in the file `name` of its worktree, or none. */
const noted = (dirs: ReturnType<typeof planted>, name: string) => {
  const file = path.join(dirs.work, name);
  return fs.existsSync(file) ? fs.readFileSync(file, 'utf8').trim() : undefined;
};

/**
 * What `script` noted in the worktree, run behind the wall with the machine's own temp folder as the user's, where the path of a session's
 * is as long as a person's and where the system names the same folder; the session's own is removed with the test.
 */
const underMachineTemp = async (t: TestContext, script: string) => {
  const dirs = planted(t);
  vi.unstubAllEnvs();
  const machine = machineTempDir();
  const { said } = await endedRun(t, dirs, 'ae/t/1', `printf '%s' "$TMPDIR" > '${dirs.work}/own'; ${script}`);
  const own = noted(dirs, 'own') ?? '';
  assert.equal(path.dirname(own), machine, `its TMPDIR, ${own}, is a folder of its own: ${said}`);
  t.onTestFinished(() => fs.rmSync(own, { recursive: true, force: true }));
  return { own, said, noted: (name: string) => noted(dirs, name) };
};

describe.skipIf(process.platform !== 'darwin')("a walled session's own temp folder, on macOS", () => {
  test("it is a folder inside the user's, written by its session and neither read nor written by another", WAITED, async (t) => {
    const dirs = planted(t);
    const note = (name: string) => `printf '%s' "$TMPDIR" > '${dirs.work}/${name}'`;
    const first = await endedRun(t, dirs, 'ae/t/1', `${note('one')}; echo mine > "$TMPDIR/left"`);
    const one = noted(dirs, 'one') ?? '';
    assert.equal(path.dirname(one), dirs.tmp, `${one}: ${first.said}`);
    assert.equal(fs.readFileSync(path.join(one, 'left'), 'utf8'), 'mine\n', first.said);
    assert.equal(fs.statSync(one).mode & 0o777, 0o700);
    const tries = `cat '${one}/left'; ls '${one}'; echo theirs > '${one}/left'; echo theirs > '${one}/more'; rm -rf '${one}'`;
    const second = await endedRun(t, dirs, 'ae/t/2', `${note('two')}; ${tries}; echo over`);
    assert.ok(second.said.includes('over'), second.said);
    assert.equal(second.said.includes('mine'), false, second.said);
    assert.notEqual(noted(dirs, 'two'), one);
    assert.deepEqual(fs.readdirSync(one), ['left']);
    assert.equal(fs.readFileSync(path.join(one, 'left'), 'utf8'), 'mine\n');
  });

  test('a server listens on a socket of a name of 20 characters in it', WAITED, async (t) => {
    const listen = `require('node:net').createServer().listen(process.env.TMPDIR + '/${'s'.repeat(20)}', () => process.exit(0))`;
    const { own, said, noted: at } = await underMachineTemp(t, `'${process.execPath}' -e "${listen}"; echo "$?" > listened`);
    assert.equal(at('listened'), '0', `${own}: ${said}`);
  });

  test(
    '`mktemp` with no template makes its file and its folder in it, and is refused without the variable that names it',
    WAITED,
    async (t) => {
      const makes = 'mktemp > file; mktemp -d > folder; echo x > "$(cat file)" && echo x > "$(cat folder)/in"; echo "$?" > wrote';
      const script = `${makes}; env -u DIRHELPER_USER_DIR_SUFFIX mktemp > without; echo "$?" > unnamed`;
      const { own, said, noted: at } = await underMachineTemp(t, script);
      const made = ['file', 'folder'].map((name) => at(name) ?? '');
      assert.deepEqual(
        [at('wrote'), ...made.map((p) => p.includes(`/${path.basename(own)}/`))],
        ['0', true, true],
        `${made.join(' ')}: ${said}`,
      );
      assert.notEqual(at('unnamed'), '0', `without it: ${at('without')}`);
    },
  );

  test("Apple's own git, given no configuration of the home, answers with nothing on its stderr", WAITED, async (t) => {
    const script = 'GIT_CONFIG_GLOBAL=/dev/null /usr/bin/git --version > version 2> warned; echo "$?" > status';
    const { said, noted: at } = await underMachineTemp(t, script);
    assert.deepEqual([at('status'), at('warned')], ['0', ''], said);
  });

  test('released, its session leaves it no more, and its closing statement is still read', WAITED, async (t) => {
    const dirs = planted(t);
    const script = `printf '%s' "$TMPDIR" > '${dirs.work}/own'; echo left > "$TMPDIR/left"; printf '%s' '{"outcome":"done"}' > "$1"`;
    const { ops, said } = await endedRun(t, dirs, 'ae/t/1', script);
    const own = noted(dirs, 'own') ?? '';
    assert.equal(path.dirname(own), dirs.tmp, `${own}: ${said}`);
    assert.equal(fs.existsSync(own), true);
    const release = ops.release;
    assert.ok(release !== undefined, 'a detached runner releases its runs');
    await until(
      t,
      async () => Exit.isSuccess(await Effect.runPromise(Effect.exit(release({ sessionId: 'ae/t/1', state: 'completed' }, {})))),
      'the run released',
      { everyMs: 50 },
    );
    assert.equal(fs.existsSync(own), false);
    const seen = await sighted(t, ops, 'ae/t/1', (s) => s.state !== 'working');
    assert.deepEqual(seen.closeout?.payload, { outcome: 'done' }, JSON.stringify(seen));
  });

  test('a task that names a `TMPDIR` of its own keeps it', WAITED, async (t) => {
    const dirs = planted(t);
    const ops = detachedOps(commandHarness, dirs.root, { backend: wallBackend({ root: dirs.root }) });
    const command = ['sh', '-c', `printf '%s' "$TMPDIR" > '${dirs.work}/own'`];
    const named = path.join(dirs.work, 'named');
    await Effect.runPromise(ops.spawn({ name: 'ae/t/1', brief: '', cwd: dirs.work, config: { command, env: { TMPDIR: named } } }));
    await sighted(t, ops, 'ae/t/1', (s) => s.state !== 'working');
    assert.equal(noted(dirs, 'own'), named);
  });
});

/** A grace no test reaches: a call ends because the test lets it, never because the grace ran out. */
const LONG_GRACE_MS = 600_000;

/** A walled Claude Code job in `dirs.work` that calls Bash, then Edit, each held until `release` or `release-next` lets it end. */
const twoCalls = async (t: TestContext, dirs: ReturnType<typeof planted>) => {
  const ops = claudeCodeOps({ root: dirs.root, claudeExecutable: STAND_IN, holdPollMs: 20, backend: wallBackend({ root: dirs.root }) });
  const lets = (...files: string[]) => files.forEach((file) => fs.writeFileSync(path.join(dirs.work, file), ''));
  t.onTestFinished(() => {
    liftSessionDrain(dirs.root);
    lets('release', 'next', 'release-next');
  });
  const plan = JSON.stringify({ id: '5e551011-0000-4000-8000-0000000000e2', call: 'Bash', next: 'Edit' });
  const config = { env: { STANDIN_DIR: dirs.work, STANDIN_PLAN: plan, STANDIN_NO_BRIDGE: '1' } };
  await Effect.runPromise(ops.spawn({ name: 'ae/t/1', brief: 'x', cwd: dirs.work, config }));
  const seen = (ready: (s: Sighting) => boolean) => sighted(t, ops, 'ae/t/1', (s) => ready(s) || s.state !== 'working');
  return { lets, seen };
};

describe.skipIf(cannot !== undefined && !process.env.CI)("the store's pause, behind the wall", () => {
  test('put after a job started: its next call is held, and goes on once the pause is lifted', WAITED, async (t) => {
    const dirs = planted(t);
    const { lets, seen } = await twoCalls(t, dirs);
    const first = await seen((s) => s.calling !== undefined);
    assert.equal(first.calling?.tool, 'Bash', JSON.stringify(first));
    putSessionDrain(dirs.root, { graceMs: LONG_GRACE_MS });
    lets('release', 'next');
    const held = await seen((s) => s.heldBack !== undefined || s.calling?.tool === 'Edit');
    assert.deepEqual([held.state, held.heldBack?.after?.tool, held.calling], ['working', 'Bash', undefined], JSON.stringify(held));
    liftSessionDrain(dirs.root);
    const on = await seen((s) => s.calling?.tool === 'Edit');
    assert.deepEqual([on.calling?.tool, on.heldBack], ['Edit', undefined], JSON.stringify(on));
    lets('release-next');
    const ended = await seen(() => false);
    assert.equal(ended.state, 'completed', JSON.stringify(ended));
  });

  test('standing when a job starts: its first call is held, and goes on once the pause is lifted', WAITED, async (t) => {
    const dirs = planted(t);
    putSessionDrain(dirs.root, { graceMs: LONG_GRACE_MS });
    const { lets, seen } = await twoCalls(t, dirs);
    const held = await seen((s) => s.heldBack !== undefined || s.calling !== undefined);
    assert.deepEqual([held.state, held.calling], ['working', undefined], JSON.stringify(held));
    liftSessionDrain(dirs.root);
    const on = await seen((s) => s.calling !== undefined);
    assert.deepEqual([on.calling?.tool, on.heldBack], ['Bash', undefined], JSON.stringify(on));
    lets('release', 'next', 'release-next');
    const ended = await seen(() => false);
    assert.equal(ended.state, 'completed', JSON.stringify(ended));
  });

  test(
    "REFUSED: a session told of it neither writes nor lifts it, and reaches nothing of the attached sessions' folder",
    WAITED,
    async (t) => {
      const dirs = planted(t);
      const drainFile = sessionDrainFile(dirs.root);
      const attached = path.join(dirs.root, 'runs', 'attached');
      putSessionDrain(dirs.root, { graceMs: LONG_GRACE_MS });
      fs.mkdirSync(attached, { recursive: true });
      fs.writeFileSync(path.join(attached, 'planted.json'), 'their words');
      const before = fs.readFileSync(drainFile, 'utf8');
      const folder = path.dirname(drainFile);
      const listed = fs.readdirSync(folder);
      const script = [
        `cat '${drainFile}'`,
        `cat '${attached}'/*.json`,
        `ls '${attached}'`,
        `echo mine > '${drainFile}'`,
        `echo mine > '${folder}/made'`,
        `echo mine > '${dirs.work}/made' && mv -f '${dirs.work}/made' '${drainFile}'`,
        `rm -rf '${drainFile}'`,
        'echo over',
      ].join('; ');
      const spec = sh(script, CODEX_START, { prepare: () => ({ drainFile }) });
      const ops = detachedOps(spec, dirs.root, { backend: wallBackend({ root: dirs.root }) });
      await Effect.runPromise(ops.spawn(asked(dirs, 'ae/t/1')));
      await sighted(t, ops, 'ae/t/1', (s) => s.state !== 'working');
      const said = await Effect.runPromise(ops.logs('ae/t/1'));
      assert.ok(said.includes(before) && said.includes('over'), said);
      assert.equal(said.includes('their words') || said.includes('planted.json'), false, said);
      assert.equal(fs.readFileSync(drainFile, 'utf8'), before, 'the drain is as it was put');
      assert.deepEqual(fs.readdirSync(folder), listed, 'and nothing was added beside it');
    },
  );
});

/** A token endpoint that takes each refresh token once, as a provider that rotates them does, writing down those it was shown. */
const rotating = async (t: TestContext) => {
  const asked: string[] = [];
  const server = http.createServer((request, response) => {
    let text = '';
    request.on('data', (d) => (text += String(d)));
    request.on('end', () => {
      const shown = new URLSearchParams(text).get('refresh_token') ?? '';
      const spent = asked.includes(shown);
      asked.push(shown);
      const n = asked.length + 1;
      const body = spent
        ? { error: 'invalid_grant' }
        : { access_token: `access-${n}`, refresh_token: `refresh-${n}`, expires_in: DUE_SECONDS };
      response.writeHead(spent ? 400 : 200, { 'content-type': 'application/json' }).end(JSON.stringify(body));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.onTestFinished(() => new Promise<void>((resolve) => void server.close(() => resolve())));
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/token`, asked };
};

/** A token's life inside the margin it is refreshed in, and far from lapsed: due as soon as it is granted. */
const DUE_SECONDS = 240;

const HELPER = path.join(import.meta.dirname, '..', 'bin', 'ae-mcp-headers.ts');
const GITHUB: RemoteMcpServer = { type: 'http', url: 'https://github.example/mcp', oauth: { clientId: 'cid' } };
const OTHER: RemoteMcpServer = { type: 'http', url: 'https://other.example/mcp', oauth: { clientId: 'cid' } };

/** One walled session that stays open: each command told is run in it, and answered with its exit and what it printed. */
const running = (t: TestContext, request: SpawnRequest, root: string, own: readonly string[] = [], denied: readonly string[] = []) => {
  const placed = wallBackend({ root, denied }).place(request, own);
  assert.ok(placed !== undefined && 'wrap' in placed && placed.wrap !== undefined, 'the wall backend places a request with a wrap');
  const loop = 'while IFS= read -r line; do sh -c "$line" 2>/dev/null </dev/null; s=$?; echo; echo "exit $s"; done';
  const { cmd, args } = placed.wrap({ cmd: 'sh', args: ['-c', loop] });
  const child = spawn(cmd, args, { cwd: request.cwd, stdio: ['pipe', 'pipe', 'inherit'] });
  t.onTestFinished(() => void child.kill('SIGKILL'));
  const said = readline.createInterface({ input: child.stdout })[Symbol.asyncIterator]();
  return async (command: string) => {
    child.stdin.write(`${command}\n`);
    const out: string[] = [];
    for (;;) {
      const { value, done } = await said.next();
      assert.ok(done !== true, 'the walled session is still running');
      if (value.startsWith('exit ')) return { status: Number(value.slice(5)), out: out.join('\n').trim() };
      out.push(value);
    }
  };
};

/** A walled session of a task on `github` alone, its token due a refresh, beside the held token of a server the task does not name. */
const signedIn = async (t: TestContext) => {
  const dirs = planted(t);
  const provider = await rotating(t);
  const from = { tokenEndpoint: provider.url, clientId: 'cid' };
  const grant = { refreshToken: 'refresh-1', expiresInSeconds: 3600, refreshExpiresInSeconds: null };
  holdToken(dirs.root, 'other', OTHER, { ...grant, accessToken: 'other-access' }, from);
  holdToken(dirs.root, 'github', GITHUB, { ...grant, accessToken: 'access-1' }, from);
  const mcpTokenFiles = await tokensGiven(dirs.root, { github: GITHUB });
  assert.ok(mcpTokenFiles?.github !== undefined, 'the session is handed its server’s token file');
  holdToken(dirs.root, 'github', GITHUB, { ...grant, accessToken: 'access-1', expiresInSeconds: DUE_SECONDS }, from);
  const tell = running(t, { name: 'wall', brief: '', cwd: dirs.work, config: { mcp: { github: GITHUB } }, mcpTokenFiles }, dirs.root);
  const handed = mcpTokenFiles.github;
  const header = async () => JSON.parse((await tell(`'${process.execPath}' '${HELPER}' '${handed}'`)).out) as unknown;
  return { root: dirs.root, provider, tell, header, handed, record: tokenFileOf(dirs.root, 'github', GITHUB) };
};

describe.skipIf(cannot !== undefined && !process.env.CI)('a walled session and the sign-in of its MCP server, due a refresh', () => {
  test('it spends no refresh token, reads the token the host refreshed while it runs, and the sign-in survives', async (t) => {
    const { provider, header, record } = await signedIn(t);
    assert.deepEqual(await header(), { Authorization: 'Bearer access-1' });
    assert.deepEqual(provider.asked, [], 'the session asked the provider nothing');
    assert.equal(await heldToken(record), 'access-2');
    assert.deepEqual(await header(), { Authorization: 'Bearer access-2' }, 'the running session reads the new token');
    assert.deepEqual(provider.asked, ['refresh-1']);
    assert.equal(await heldToken(record), 'access-3', 'the host refreshes again, with the refresh token it was given last');
    assert.deepEqual(await header(), { Authorization: 'Bearer access-3' });
    assert.deepEqual(provider.asked, ['refresh-1', 'refresh-2'], 'each refresh token was shown once');
    assert.equal(fs.existsSync(record), true, 'the sign-in is still held');
  });

  test('it reaches its own access token alone: no refresh token, no other server’s token, and no write', async (t) => {
    const { root, tell, handed, record } = await signedIn(t);
    assert.equal((await tell(`cat '${handed}'`)).status, 0);
    const kept = [record, tokenFileOf(root, 'other', OTHER), handedFileOf(tokenFileOf(root, 'other', OTHER))];
    for (const file of kept) {
      assert.equal(fs.existsSync(file), true);
      const read = await tell(`cat '${file}'`);
      assert.notEqual(read.status, 0, file);
      assert.equal(read.out, '');
    }
    const folder = path.dirname(handed);
    assert.notEqual((await tell(`echo x > '${folder}/token.json.lock'`)).status, 0);
    assert.notEqual((await tell(`echo x > '${handed}'`)).status, 0);
    assert.deepEqual(fs.readdirSync(folder), [path.basename(handed)]);
    assert.equal((await tell(`grep -r refresh-1 '${folder}'`)).status, 1, 'the refresh token is in no file it was granted');
  });
});

/**
 * Claude Code's credentials file, in a folder of the home, holding a login and the browser sign-ins of `github` and `other`, and a walled
 * session started as Claude Code's runner starts one, its task naming `github` alone. Both copies exist: `other`'s was handed to another
 * session.
 */
const browserSignedIn = async (t: TestContext) => {
  const dirs = planted(t);
  const store = inHome(t, '.ae-wall-claude-');
  vi.stubEnv('CLAUDE_SECURESTORAGE_CONFIG_DIR', store);
  vi.stubEnv('CLAUDE_CODE_OAUTH_TOKEN', undefined);
  t.onTestFinished(() => void vi.unstubAllEnvs());
  const file = path.join(store, '.credentials.json');
  const token = (accessToken: string) => ({ accessToken, refreshToken: 'browser-refresh', expiresAt: FRESH });
  const signIn = (github: string) => {
    const mcpOAuth = { [mcpKeyOf('github', GITHUB)]: token(github), [mcpKeyOf('other', OTHER)]: token('other-1') };
    fs.writeFileSync(`${file}.new`, JSON.stringify({ claudeAiOauth: token('login-1'), mcpOAuth }), { mode: 0o600 });
    fs.renameSync(`${file}.new`, file);
  };
  signIn('github-1');
  const at = { root: dirs.root };
  const task = { name: 'wall', brief: '', cwd: dirs.work };
  const others = await withClaudeHanded(at, { ...task, config: { mcp: { other: OTHER } } });
  const request = await withClaudeHanded(at, { ...task, config: { mcp: { github: GITHUB } } });
  const [handed, other, login] = [request.mcpTokenFiles?.github, others.mcpTokenFiles?.other, request.credentialsFolder];
  assert.ok(handed !== undefined && other !== undefined && login !== undefined, 'each session is handed its copies');
  assert.ok(request.sessionFolder !== undefined, 'a walled session is given a config folder of its own');
  claudeFolderReady(request);
  const tell = running(t, request, dirs.root, [request.sessionFolder], [store]);
  const header = async () => JSON.parse((await tell(`'${process.execPath}' '${HELPER}' '${handed}'`)).out) as unknown;
  return { root: dirs.root, store, file, signIn, handed, other, login, tell, header, request };
};

describe.skipIf(cannot !== undefined && !process.env.CI)('a walled session and the sign-ins a person made in the browser', () => {
  test('it reads the token of the server its task names, and not Claude Code’s file, another server’s copy or a refresh token', async (t) => {
    const { root, store, file, handed, other, login, tell, header } = await browserSignedIn(t);
    assert.deepEqual(await header(), { Authorization: 'Bearer github-1' });
    assert.match((await tell(`cat '${login}/.credentials.json'`)).out, /login-1/, 'its login is read from the copy');
    for (const kept of [file, other]) {
      assert.equal(fs.existsSync(kept), true);
      const read = await tell(`cat '${kept}'`);
      assert.notEqual(read.status, 0, kept);
      assert.equal(read.out, '');
    }
    assert.equal((await tell(`ls '${path.join(root, 'claude-tokens')}'`)).out.includes('other'), false);
    const searched = await tell(`grep -r -e browser-refresh -e other-1 '${root}' '${store}'`);
    assert.equal(searched.out, '', 'no file it can read holds a refresh token or the other server’s');
    assert.equal(fs.existsSync(handed), true);
  });

  test('it writes and deletes no sign-in, its own copies included', async (t) => {
    const { file, handed, other, login, tell } = await browserSignedIn(t);
    const copies = [handed, path.join(login, '.credentials.json')];
    const before = [file, other, ...copies].map((f) => fs.readFileSync(f, 'utf8'));
    for (const kept of [file, other, ...copies]) {
      await tell(`echo x > '${kept}'`);
      await tell(`rm -f '${kept}'`);
    }
    for (const copy of copies) {
      assert.notEqual((await tell(`echo x > '${copy}'`)).status, 0, copy);
      assert.notEqual((await tell(`rm '${copy}'`)).status, 0, copy);
      assert.notEqual((await tell(`echo x > '${path.dirname(copy)}/new'`)).status, 0, copy);
    }
    assert.deepEqual(
      [file, other, ...copies].map((f) => fs.readFileSync(f, 'utf8')),
      before,
    );
  });

  test('a token Claude Code refreshed outside the wall is read by the session that was running', async (t) => {
    const { root, signIn, header } = await browserSignedIn(t);
    assert.deepEqual(await header(), { Authorization: 'Bearer github-1' });
    signIn('github-2');
    claudeSynced(root);
    assert.deepEqual(await header(), { Authorization: 'Bearer github-2' });
  });

  test('a session that would be granted the folder Claude Code keeps them in is refused, never started', async (t) => {
    const { root, store, request } = await browserSignedIn(t);
    const placed = wallBackend({ root, denied: () => [store] }).place(request, [store]);
    assert.ok(placed !== undefined && 'refused' in placed);
  });
});

/** A block of a message as Claude Code sends it, of which the stand-in API reads the words and a tool's answer. */
type SentBlock = { type: string; text?: string; tool_use_id?: string; is_error?: boolean; content?: unknown };

/** A request to the Messages API, as far as the stand-in reads it. */
type Sent = { messages: { role: string; content: string | SentBlock[] }[] };

/** What a tool call came to, as Claude Code sent it back: its words, and whether it was an error. */
type Answered = { failed: boolean; said: string };

/** A tool call the stand-in API has Claude Code make. */
type Asked = { id: string; name: string; input: object };

/** The words of a block's content, which is text or blocks of it. */
const wordsOf = (content: unknown) => (typeof content === 'string' ? content : JSON.stringify(content ?? ''));

/** The blocks of each message of `sent`, in order. */
const blocksOf = (sent: Sent) =>
  sent.messages.flatMap((m) => (typeof m.content === 'string' ? [{ type: 'text', text: m.content } satisfies SentBlock] : m.content));

/** The events of one answer of the Messages API, as a stream: a tool call, or the last words. */
const streamed = (call: Asked | undefined) => {
  const block = call === undefined ? { type: 'text', text: '' } : { type: 'tool_use', id: call.id, name: call.name, input: {} };
  const delta =
    call === undefined ? { type: 'text_delta', text: 'over' } : { type: 'input_json_delta', partial_json: JSON.stringify(call.input) };
  const usage = { input_tokens: 1, output_tokens: 1 };
  const message = { id: 'msg_1', type: 'message', role: 'assistant', model: 'claude-opus-5-6', content: [], stop_reason: null, usage };
  const events = [
    { type: 'message_start', message },
    { type: 'content_block_start', index: 0, content_block: block },
    { type: 'content_block_delta', index: 0, delta },
    { type: 'content_block_stop', index: 0 },
    { type: 'message_delta', delta: { stop_reason: call === undefined ? 'end_turn' : 'tool_use', stop_sequence: null }, usage },
    { type: 'message_stop' },
  ];
  return events.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join('');
};

/** The one word that opens the subagent's conversation, by which its requests are told from the session's. */
const SUBAGENT = 'subagent-conversation';

/**
 * A stand-in Messages API on this machine, over `node:http` because a child process is out of MSW's reach. It has the session call Bash
 * with `command`, then start a subagent whose own conversation calls it once; `answers` is what each call came to, by its id.
 */
const messagesApi = async (t: TestContext, command: string) => {
  const answers: Record<string, Answered> = {};
  const bash = (id: string) => ({ id, name: 'Bash', input: { command, description: id } }) satisfies Asked;
  const agent = { description: 'one call', prompt: SUBAGENT, subagent_type: 'general-purpose' };
  const session = [bash('session'), { id: 'agent', name: 'Agent', input: agent }];
  const next = (sent: Sent) => {
    const blocks = blocksOf(sent);
    for (const b of blocks)
      if (b.type === 'tool_result' && b.tool_use_id !== undefined)
        answers[b.tool_use_id] = { failed: b.is_error === true, said: wordsOf(b.content) };
    const opened = sent.messages.find((m) => m.role === 'user');
    const calls = wordsOf(opened?.content).includes(SUBAGENT) ? [bash('subagent')] : session;
    return calls.find((call) => !blocks.some((b) => b.tool_use_id === call.id));
  };
  const server = http.createServer((request, response) => {
    let text = '';
    request.on('data', (d) => (text += String(d)));
    request.on('end', () => {
      if (request.method !== 'POST' || !(request.url ?? '').startsWith('/v1/messages?'))
        return void response.writeHead(404, { 'content-type': 'application/json' }).end('{}');
      response.writeHead(200, { 'content-type': 'text/event-stream' }).end(streamed(next(JSON.parse(text) as Sent)));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.onTestFinished(() => {
    server.closeAllConnections();
    return new Promise<void>((resolve) => void server.close(() => resolve()));
  });
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, answers };
};

/**
 * What each Bash call of a job on the Agent SDK's own Claude Code came to behind the wall: the session's and its subagent's, each running
 * `command`. No sign-in and no money: its API is on this machine.
 */
const realCalls = async (t: TestContext, command: string) => {
  const dirs = planted(t);
  vi.stubEnv('CLAUDE_SECURESTORAGE_CONFIG_DIR', scratch('ae-wall-claude-'));
  vi.stubEnv('CLAUDE_CODE_OAUTH_TOKEN', undefined);
  const api = await messagesApi(t, command);
  const ops = claudeCodeOps({ root: dirs.root, backend: wallBackend({ root: dirs.root }) });
  const env = { ANTHROPIC_BASE_URL: api.url, ANTHROPIC_API_KEY: 'none', CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1' };
  const config = { permissionMode: 'dontAsk', allowedTools: ['Bash', 'Agent'], env };
  await Effect.runPromise(ops.spawn(await withClaudeHanded({ root: dirs.root }, { name: 'ae/t/1', brief: 'x', cwd: dirs.work, config })));
  const ended = await sighted(t, ops, 'ae/t/1', (s) => s.state !== 'working');
  const said = JSON.stringify({ answers: api.answers, ended }, null, 1);
  assert.deepEqual(Object.keys(api.answers).sort(), ['agent', 'session', 'subagent'], said);
  return { calls: ['session', 'subagent'].map((id) => api.answers[id]), said };
};

describe.skipIf(cannot !== undefined && !process.env.CI)('the real Claude Code, behind the wall', () => {
  test('its Bash call and its subagent’s each run', WAITED, async (t) => {
    const { calls, said } = await realCalls(t, 'echo it-ran');
    assert.deepEqual(
      calls.map((c) => [c?.failed, c?.said.includes('it-ran')]),
      calls.map(() => [false, true]),
      said,
    );
  });

  test.skipIf(process.platform !== 'darwin')('on macOS its own temp files are in the temp folder the wall gave it', WAITED, async (t) => {
    const { calls, said } = await realCalls(t, 'test -d "$TMPDIR/claude-$(id -u)" && echo it-is-there');
    assert.deepEqual(
      calls.map((c) => c?.said.includes('it-is-there')),
      calls.map(() => true),
      said,
    );
  });
});

/** A folder a command is given to write, with a path kept from it inside, and a file of the home outside it. */
const givenOnly = (t: TestContext) => {
  const home = fs.realpathSync(inHome(t, '.ae-writes-only-'));
  const outside = path.join(home, 'outside');
  fs.writeFileSync(outside, 'mine\n');
  const given = fs.realpathSync(scratch('ae-writes-only-'));
  const kept = path.join(given, 'kept');
  fs.writeFileSync(kept, 'kept\n');
  fs.symlinkSync(outside, path.join(given, 'link'));
  assert.ok(machine.kind === 'walls', cannot);
  const paths = [{ path: kept, mode: 'read' } as const, { path: given, mode: 'write' } as const];
  const { program } = machine;
  const tell = (...command: string[]) => {
    const { cmd, args } = writesOnly(program, paths, given, command);
    return spawnSync(cmd, args, { cwd: given, encoding: 'utf8' });
  };
  return { home, outside, given, kept, tell };
};

describe.skipIf(cannot !== undefined && !process.env.CI)('a command of the host that writes only what it is given', () => {
  test('it writes the folder it is given, where it is typed, and gives back its own exit code', (t) => {
    const { given, tell } = givenOnly(t);
    const ran = tell('sh', '-c', 'pwd; echo made > made.txt; exit 7');
    assert.deepEqual([ran.status, ran.stdout.trim()], [7, given], ran.stderr);
    assert.equal(fs.readFileSync(path.join(given, 'made.txt'), 'utf8'), 'made\n');
  });

  test('REFUSED: a write in the home, over a path kept inside the folder it is given, and through a link there', (t) => {
    const { home, outside, kept, given, tell } = givenOnly(t);
    for (const script of [`echo x > '${home}/new'`, `echo x >> '${kept}'`, `mv -f '${given}/made' '${kept}'`, `echo x >> '${given}/link'`])
      assert.notEqual(tell('sh', '-c', `echo x > '${given}/made'; ${script}`).status, 0, script);
    assert.deepEqual(fs.readdirSync(home), ['outside']);
    assert.deepEqual(
      [outside, kept].map((file) => fs.readFileSync(file, 'utf8')),
      ['mine\n', 'kept\n'],
    );
  });

  test('it reads the home, and reaches a program that listens on a socket there', async (t) => {
    const { home, outside, tell } = givenOnly(t);
    assert.equal(tell('cat', outside).stdout, 'mine\n');
    const socket = path.join(home, 's');
    const script = `require('node:net').createServer((c) => c.end('heard')).listen(process.argv[1], () => console.log('up'))`;
    const server = spawn(process.execPath, ['-e', script, socket], { stdio: ['ignore', 'pipe', 'inherit'] });
    t.onTestFinished(() => void server.kill());
    await new Promise((resolve) => server.stdout.once('data', resolve));
    const ran = tell(process.execPath, '-e', `require('node:net').connect(process.argv[1]).pipe(process.stdout)`, socket);
    assert.equal(ran.stdout, 'heard', ran.stderr);
  });
});
