/**
 * A Secret's value on the real path, on real processes: a factory's local server names a key, a step that names the server is held until
 * the key is set, and its session is then started by the real engine, worker and job on a stand-in for Claude Code that starts the server
 * as Claude Code does, beside a remote server whose Authorization header names the same key. Each server has the value. The session's own
 * environment, every command line of the machine and every file under the store, the engine's and the database included, do not, while it
 * runs and once it has ended, but for the Secret's own file: not even once the session has printed the value, said it in its closeout and
 * been denied a call that holds it, nor once a check, a factory's program, as
 * its controller files it, and a `nemia exec` given one have printed it, whole and split over two writes. What is kept says `***` in its
 * place.
 *
 * What a program saw it says by digest, since what it writes is under the store that is searched.
 */
import { beforeAll, describe, test, vi } from 'vitest';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { until } from 'agent-runtime/testing';
import { scratch } from 'test-kit/scratch';
import { allowBare } from 'test-kit/unwalled';
import { runRecord, writeFactoryServers } from '../testing.ts';
import { main } from '../src/cli/main.ts';
import type { Env } from '../src/config/config.store.ts';
import { DEFAULT_NAMESPACE, type FactoryListing } from '../src/factory/factory.ts';
import { packageFolder, packageHash } from '../src/factory/local-servers/install.store.ts';
import { execTaskId } from '../src/exec/exec.ts';
import { gitPlaceLayer } from '../src/place/builtin.verb.ts';
import { advanceRun, engine, runWith, startRun } from '../src/runner.ts';
import { engineOf } from '../src/runtime-client.ts';
import { declaredPrograms, programsBeat } from '../src/program/program.verb.ts';
import { engineSecretOf } from '../src/secret/index.ts';
import { secretFiles } from '../src/secret/secret.store.ts';
import { CHECK_PRIORITY, EXEC_PRIORITY } from '../src/status/status.ts';
import { RETRY } from '../src/retry/commands.verb.ts';
import { runOver } from './placed.ts';
import { staged, story } from './story.ts';
import { handled } from './typed.ts';

const ROOT = allowBare(fs.realpathSync(scratch('wf-secret-leak-')));
const HERE = fs.realpathSync(scratch('wf-secret-leak-here-'));
const BIN = fs.realpathSync(scratch('wf-secret-leak-bin-'));
const ENV: Env = { ...process.env, WF_ROOT: ROOT, WF_VERIFY_REST: '1', WF_MAX_CONCURRENT: '4', WF_MAX_RUNS: undefined };
staged({ runWith, main, engineOf, env: ENV });
const over = runOver(runWith, gitPlaceLayer, ENV);

/** The value searched for, unlike anything else a store holds. */
const VALUE = 'planted-value-7f3a91c2e8';
const digest = (text: string) => createHash('sha256').update(text).digest('hex');

/** The server's program: says by digest what it was given, and stays up until its session ends. */
const SERVER = `#!/usr/bin/env node
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { TOKEN = '', LEVEL } = process.env;
fs.writeFileSync(path.join(process.argv[2], 'server.json'), JSON.stringify({ token: createHash('sha256').update(TOKEN).digest('hex'), level: LEVEL }));
process.stdin.resume();
process.stdin.on('end', () => process.exit(0));
`;

/**
 * Claude Code as the SDK runs it, as far as a server goes: it starts each it is handed, says its own environment, and waits for `go`. Then
 * it leaks the value of its server: in a message whose line comes in two writes, on stderr, in a call it was denied, and in its closeout.
 */
const CLAUDE = `#!/usr/bin/env node
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { createHash } = require('node:crypto');
const line = (value) => process.stdout.write(JSON.stringify(value) + '\\n');
let out;
let servers = [];
const worked = () => {
  if (!fs.existsSync(path.join(out, 'go')) || !fs.existsSync(path.join(out, 'server.json'))) return void setTimeout(worked, 25);
  const token = servers[0].env.TOKEN;
  const message = { id: 'msg_1', type: 'message', role: 'assistant', model: 'stand-in', content: [{ type: 'text', text: 'it is ' + token }], usage: { input_tokens: 1, output_tokens: 1 } };
  const [head, tail] = JSON.stringify({ type: 'assistant', uuid: 'a-1', session_id: '5ec2e7000000000000000001', parent_tool_use_id: null, message }).split(token);
  process.stdout.write(head + token.slice(0, 9));
  process.stderr.write('the token is ' + token + '\\n');
  setTimeout(() => {
    process.stdout.write(token.slice(9) + tail + '\\n');
    ended(token);
  }, 50);
};
const ended = (token) => {
  line({ type: 'result', subtype: 'success', is_error: false, session_id: '5ec2e7000000000000000001', num_turns: 1, result: 'done with ' + token, total_cost_usd: 0,
    permission_denials: [{ tool_name: 'Bash', tool_use_id: 't-1', tool_input: { command: 'curl ' + token } }],
    structured_output: { apiVersion: 'nemia/v1', outcome: 'done', summary: 'looked with ' + token, body: null, artifacts: [], needs: null, ...(fs.existsSync(path.join(out, 'again')) ? { again: true } : {}) } });
};
const taken = (said) => {
  if (said.type === 'control_request') {
    if (said.request.subtype === 'initialize') {
      const given = Object.values(said.request.mcpServers ?? {});
      servers = given.filter((s) => s.command !== undefined);
      out = servers[0].args[0];
      for (const { command, args, env } of servers) spawn(command, args, { env: { ...process.env, ...env }, stdio: ['pipe', 'ignore', 'ignore'] });
      const own = Object.values(process.env).map((v) => createHash('sha256').update(v).digest('hex'));
      const sent = given.filter((s) => s.command === undefined).map((s) => createHash('sha256').update(s.headers.Authorization).digest('hex'));
      fs.writeFileSync(path.join(out, 'agent.json'), JSON.stringify({ own, sent, argv: process.argv.slice(2), keys: servers.map((s) => Object.keys(s).sort()) }));
    }
    line({ type: 'control_response', response: { subtype: 'success', request_id: said.request_id, response: { mcp_servers_applied: true, settings_applied: true } } });
    return;
  }
  if (said.type !== 'user') return;
  line({ type: 'system', subtype: 'init', session_id: '5ec2e7000000000000000001', model: 'stand-in', permissionMode: 'auto', tools: [], mcp_servers: [] });
  worked();
};
require('node:readline').createInterface({ input: process.stdin }).on('line', (text) => taken(JSON.parse(text))).on('close', () => process.exit(0));
`;

const NOTES = {
  type: 'stdio',
  package: { registryType: 'npm', identifier: 'acme-notes', version: '1.0.0' },
  args: ['${WF_STEP_FILES}'],
  env: { LEVEL: 'info', TOKEN: { valueFrom: { secretKeyRef: { name: 'github', key: 'token' } } } },
} as const;

/** A remote server beside it, whose Authorization header is the same key's value, whole. */
const API = {
  type: 'http',
  url: 'https://api.example/mcp',
  headers: { Authorization: { valueFrom: { secretKeyRef: { name: 'github', key: 'token' } } } },
} as const;

/**
 * Each file under the store that holds `text`, the value where none is given, hidden ones and the database's among them, but the Secret's
 * own.
 */
const holding = (text = VALUE) =>
  fs
    .readdirSync(ROOT, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile())
    .map((e) => path.join(e.parentPath, e.name))
    .filter((file) => file !== path.join(ROOT, 'secrets', DEFAULT_NAMESPACE, 'github'))
    .filter((file) => {
      try {
        return fs.readFileSync(file).includes(text);
      } catch {
        return false;
      }
    });

/** Every command line of the machine that holds the value; none where the machine has no `/proc` to read them from. */
const spelled = () =>
  !fs.existsSync('/proc/self/cmdline')
    ? []
    : fs
        .readdirSync('/proc')
        .filter((pid) => /^\d+$/.test(pid))
        .filter((pid) => {
          try {
            return fs.readFileSync(`/proc/${pid}/cmdline`).includes(VALUE);
          } catch {
            return false;
          }
        });

describe("a Secret's value reaches the process of the server that names it, and nothing else holds it", () => {
  let e!: ReturnType<typeof engine>;
  let id = '';
  const files = () => path.join(ROOT, 'runs', id, 'artifacts', 'see');
  const said = (name: string) => JSON.parse(fs.readFileSync(path.join(files(), name), 'utf8'));
  beforeAll(() => {
    vi.stubEnv('AE_CLAUDE_EXECUTABLE', path.join(BIN, 'claude'));
    fs.writeFileSync(path.join(BIN, 'claude'), CLAUDE, { mode: 0o755 });
    const installed = path.join(packageFolder(ROOT, packageHash(NOTES.package)), 'node_modules');
    fs.mkdirSync(path.join(installed, 'acme-notes'), { recursive: true });
    fs.mkdirSync(path.join(installed, '.bin'));
    fs.writeFileSync(path.join(installed, 'acme-notes', 'package.json'), JSON.stringify({ name: 'acme-notes', bin: 'cli.js' }));
    fs.writeFileSync(path.join(installed, 'acme-notes', 'cli.js'), SERVER, { mode: 0o755 });
    fs.symlinkSync('../acme-notes/cli.js', path.join(installed, '.bin', 'acme-notes'));
    fs.mkdirSync(path.join(ROOT, 'workflows', 'agents'), { recursive: true });
    fs.writeFileSync(path.join(ROOT, 'workflows', 'agents', 'scout.md'), '---\nmcp: notes, api\n---\nYou look.\n');
    const dir = path.join(ROOT, 'workflows', 'look');
    fs.mkdirSync(dir);
    fs.writeFileSync(path.join(dir, 'WORKFLOW.md'), '---\ndescription: Looks.\n---\n');
    fs.writeFileSync(path.join(dir, 'see.md'), '---\nkind: step\nagent: scout\nworkspace: folder\n---\nLook.\n');
    writeFactoryServers(ROOT, DEFAULT_NAMESPACE, { notes: NOTES, api: API });
    e = engine({ ...ENV, AE_CLAUDE_EXECUTABLE: path.join(BIN, 'claude') });
  });
  const s = story(test);
  const advanced = () => over(e, advanceRun(runRecord(ROOT, id)));

  s.test('with no value set the step is held, no try spent, and the note says the Secret, the key and the command', async () => {
    id = (await over(e, startRun({ brief: 'look', repo: HERE, workflowDir: path.join(ROOT, 'workflows', 'look') }))).id;
    const { filed, notes, wakeAt } = await advanced();
    assert.deepEqual(filed, []);
    assert.equal(wakeAt, undefined, 'it asks for no early pass: the write of the value wakes it');
    assert.ok(
      notes.some((note) => note.startsWith('see:') && note.includes(`nemia factory secret set ${DEFAULT_NAMESPACE} github token`)),
      notes.join('\n'),
    );
    assert.equal(runRecord(ROOT, id).steps['see']?.taskId, null, 'no task is filed');
  });

  s.test('a Secret whose file cannot be read holds the step, names the file, and the pass goes on', async () => {
    const file = path.join(ROOT, 'secrets', DEFAULT_NAMESPACE, 'github');
    fs.mkdirSync(file, { recursive: true });
    const { filed, notes } = await advanced();
    fs.rmdirSync(file);
    assert.deepEqual(filed, []);
    assert.ok(
      notes.some((note) => note.startsWith('see:') && note.includes(file)),
      notes.join('\n'),
    );
  });

  s.test('once set, the server has the value and the session does not; no file and no command line holds it while it runs', async (t) => {
    secretFiles(ROOT).secrets.set(DEFAULT_NAMESPACE, 'github', 'token', VALUE, new Date().toISOString());
    assert.deepEqual((await advanced()).filed, ['see']);
    await until(
      t,
      async () => {
        await over(e, e.tick());
        return fs.existsSync(path.join(files(), 'server.json')) && fs.existsSync(path.join(files(), 'agent.json'));
      },
      'the server started',
      { everyMs: 50 },
    );
    assert.deepEqual(said('server.json'), { token: digest(VALUE), level: 'info' });
    const agent = said('agent.json') as { own: string[]; sent: string[]; argv: string[]; keys: string[][] };
    assert.deepEqual(agent.sent, [digest(VALUE)], 'the remote server is sent its header whole');
    assert.ok(agent.own.length > 0 && !agent.own.includes(digest(VALUE)), "the agent's own environment has no such value");
    assert.deepEqual(agent.keys, [['args', 'command', 'env', 'type']]);
    assert.deepEqual(spelled(), []);
    assert.deepEqual(holding(), []);
  });

  s.test('once it has ended, no file of either store holds the value, though the task names the Secret', async (t) => {
    fs.writeFileSync(path.join(files(), 'go'), '');
    await until(
      t,
      async () => {
        await over(e, e.tick());
        await advanced();
        return (await over(e, e.view(`${id}-see`))).state.settled !== null;
      },
      'the step ended',
      { everyMs: 50 },
    );
    const view = await over(e, e.view(`${id}-see`));
    assert.equal(view.state.settled, 'succeeded', JSON.stringify(view.state.attempts));
    assert.notDeepEqual(holding(`secret/${DEFAULT_NAMESPACE}/github/token`), [], 'the search covers the files of the task that names it');
    assert.deepEqual(holding(), []);
    assert.equal(said('closeout.json').summary, 'looked with ***', 'the closeout is kept, masked');
    assert.notDeepEqual(holding('curl ***'), [], 'the call it was denied is kept, masked');
  });

  s.test('a check, a program and a command of `nemia exec` that print the value leave it in no file, whole or in two writes', async (t) => {
    const secretEnv = { TOKEN: engineSecretOf(DEFAULT_NAMESPACE, { name: 'github', key: 'token' }) };
    const leak = 'all=$TOKEN; head=${all%????}; printf "%s" "a $head"; sleep 0.1; printf "%s b\\n" "${all#"$head"}"; echo "$all" >&2';
    const given = (id: string, command: string) => ({
      id,
      brief: 'leak',
      cwd: HERE,
      config: { command: ['sh', '-c', command], secretEnv },
    });
    const factory = {
      name: DEFAULT_NAMESPACE,
      file: '/f/default.json',
      volumes: [],
      workflows: [],
      hires: {},
      schedules: {},
      tree: HERE,
      programs: { leaks: { run: `${leak}; exec sleep 600`, writes: [], env: { TOKEN: NOTES.env.TOKEN } } },
    } as FactoryListing;
    const declared = declaredPrograms([factory], ROOT);
    const program = declared[0]?.id ?? assert.fail('it is declared');
    const command = execTaskId(id, 1);
    await over(e, e.file({ ...given('leaks-check', `${leak}; exit 1`), harness: 'check', priority: CHECK_PRIORITY }));
    await over(e, e.file({ ...given(command, leak), harness: 'check', priority: EXEC_PRIORITY }));
    await over(e, programsBeat(declared));
    const printed = async (task: string) =>
      [(await over(e, e.output(task, 'stdout'))) ?? '', (await over(e, e.output(task, 'stderr'))) ?? ''] as const;
    const settled = async (task: string) => (await over(e, e.view(task))).state.settled !== null;
    await until(
      t,
      async () => {
        await over(e, e.tick());
        return (await settled('leaks-check')) && (await settled(command)) && (await printed(program))[0].split('\n').length === 3;
      },
      'each has printed it',
      { everyMs: 50 },
    );
    assert.deepEqual(holding(), [], 'while the program runs');
    await over(e, e.stop(program));
    await until(
      t,
      async () => {
        await over(e, e.tick());
        return settled(program);
      },
      'the program stopped',
      { everyMs: 50 },
    );
    for (const task of ['leaks-check', command]) assert.deepEqual(await printed(task), ['a *** b\n', '***\n'], task);
    assert.deepEqual(await printed(program), ['a *** b\n***\n', ''], 'a program prints one stream');
    assert.deepEqual(holding(), []);
  });

  s.test(
    'a Secret removed between the filing and the spawn starts nothing, and the step tried again is held until it is set',
    async (t) => {
      const first = id;
      id = (await over(e, startRun({ brief: 'look again', repo: HERE, workflowDir: path.join(ROOT, 'workflows', 'look') }))).id;
      assert.notEqual(id, first);
      const { secrets } = secretFiles(ROOT);
      assert.deepEqual((await advanced()).filed, ['see']);
      secrets.remove(DEFAULT_NAMESPACE, 'github');
      const task = `${id}-see`;
      await until(
        t,
        async () => {
          await over(e, e.tick());
          return (await over(e, e.view(task))).state.settled !== null;
        },
        'the attempt ended',
        { everyMs: 50 },
      );
      assert.deepEqual(
        (await over(e, e.view(task))).state.attempts.map(({ reason }) => reason),
        ['unstartable'],
      );
      assert.ok(
        JSON.stringify((await over(e, e.view(task))).state.attempts).includes(`nemia factory secret set ${DEFAULT_NAMESPACE} github token`),
        'the refusal says the command that sets the key',
      );
      assert.equal(fs.existsSync(path.join(files(), 'server.json')), false);
      await advanced();
      await handled(RETRY, { runId: id, step: 'see' }, { e, env: ENV });
      const { filed, notes } = await advanced();
      assert.deepEqual(filed, []);
      assert.ok(
        notes.some((note) => note.includes('nemia factory secret set')),
        notes.join('\n'),
      );
    },
  );

  s.test('a round a review asks for is held while the Secret has no value', async (t) => {
    const dir = path.join(ROOT, 'workflows', 'look-twice');
    fs.mkdirSync(dir);
    fs.writeFileSync(path.join(dir, 'WORKFLOW.md'), '---\ndescription: Looks twice.\n---\n');
    const head = '---\nkind: step\nagent: scout\nworkspace: folder\n';
    fs.writeFileSync(path.join(dir, 'see.md'), `${head}---\nLook.\n`);
    fs.writeFileSync(path.join(dir, 'judge.md'), `${head}after: see\nloop: see\noutput: again.json\n---\nJudge.\n`);
    const again = { type: 'object', properties: { again: { type: 'boolean' } }, required: ['again'], additionalProperties: false };
    fs.writeFileSync(path.join(dir, 'again.json'), JSON.stringify(again));
    const { secrets } = secretFiles(ROOT);
    secrets.set(DEFAULT_NAMESPACE, 'github', 'token', VALUE, new Date().toISOString());
    id = (await over(e, startRun({ brief: 'look twice', repo: HERE, workflowDir: dir }))).id;
    const judge = path.join(ROOT, 'runs', id, 'artifacts', 'judge');
    fs.mkdirSync(files(), { recursive: true });
    fs.writeFileSync(path.join(files(), 'go'), '');
    let notes: readonly string[] = [];
    const passed = async (done: () => boolean) => {
      notes = (await advanced()).notes;
      await over(e, e.tick());
      return done();
    };
    await until(t, () => passed(() => fs.existsSync(path.join(judge, 'server.json'))), 'the judge started', { everyMs: 50 });
    const first = runRecord(ROOT, id).steps['see']?.taskId;
    secrets.remove(DEFAULT_NAMESPACE, 'github');
    fs.writeFileSync(path.join(judge, 'again'), '');
    fs.writeFileSync(path.join(judge, 'go'), '');
    const waits = () => notes.some((note) => note.startsWith('see:') && note.includes('nemia factory secret set'));
    await until(t, () => passed(waits), 'the round is held', { everyMs: 50 });
    assert.equal(runRecord(ROOT, id).steps['see']?.taskId, first, 'no round is filed');
  });
});
