/**
 * A Secret's value on the real path, on real processes, given to what a workflow runs: a step's session, on a stand-in for Claude Code, a
 * check, a command node and a command a person asks in the run's folder. Each has the value its own `env:` names and no other's, takes the
 * new value at its next start, and waits while its key has none, no try spent. No file of either store, the engine's and the database
 * included, holds a value, plain or encoded, but the Secret's own.
 *
 * What a process saw it says by digest, since what it writes is under the store that is searched.
 */
import { beforeAll, describe, test, vi } from 'vitest';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Effect, Stream } from 'effect';
import { until } from 'agent-runtime/testing';
import { scratch } from 'test-kit/scratch';
import { allowBare } from 'test-kit/unwalled';
import { runRecord } from '../testing.ts';
import { main } from '../src/cli/main.ts';
import type { Env } from '../src/config/config.store.ts';
import { execIn } from '../src/exec/exec.verb.ts';
import { DEFAULT_NAMESPACE } from '../src/factory/factory.ts';
import { gitPlaceLayer } from '../src/place/builtin.verb.ts';
import { RETRY } from '../src/retry/commands.verb.ts';
import { advanceRun, engine, runWith, startRun } from '../src/runner.ts';
import { engineOf } from '../src/runtime-client.ts';
import { secretFiles } from '../src/secret/secret.store.ts';
import { gitWorld } from './git-world.ts';
import { runOver } from './placed.ts';
import { staged, story } from './story.ts';
import { handled } from './typed.ts';

const ROOT = allowBare(fs.realpathSync(scratch('wf-secret-steps-')));
const HERE = fs.realpathSync(scratch('wf-secret-steps-here-'));
const BIN = fs.realpathSync(scratch('wf-secret-steps-bin-'));
const ENV: Env = { ...process.env, WF_ROOT: ROOT, WF_VERIFY_REST: '1', WF_MAX_CONCURRENT: '4', WF_MAX_RUNS: undefined };
staged({ runWith, main, engineOf, env: ENV });
const over = runOver(runWith, gitPlaceLayer, ENV);

/** The values searched for, unlike anything else a store holds: the session's, the check's, the command's and the command's second. */
const VALUES = {
  step: 'planted-step-1f8e02d7',
  check: 'planted-check-93ab55c0',
  node: 'planted-node-c4410e6b',
  again: 'planted-again-7d20f1aa',
  lone: 'planted-lone-58bd03c6',
};
const digest = (text: string) => createHash('sha256').update(text).digest('hex');

/** What a process says of its environment: each variable by its name, a planted one by digest, null for one it has not. */
const SAID = `const { createHash } = require('node:crypto');
module.exports = () => Object.fromEntries(['STEP_TOKEN', 'CHECK_TOKEN', 'NODE_TOKEN', 'LEVEL'].map((name) => [
  name, process.env[name] === undefined ? null : name === 'LEVEL' ? process.env[name] : createHash('sha256').update(process.env[name]).digest('hex')]));
`;

/** Claude Code as the SDK runs it, as far as a step's environment goes: says it into its files folder and ends its turn. */
const CLAUDE = `#!/usr/bin/env node
const fs = require('node:fs');
const path = require('node:path');
const said = require(${JSON.stringify(path.join(BIN, 'said.cjs'))});
const line = (value) => process.stdout.write(JSON.stringify(value) + '\\n');
require('node:readline').createInterface({ input: process.stdin }).on('line', (text) => {
  const { type, request, request_id } = JSON.parse(text);
  if (type === 'control_request') return line({ type: 'control_response', response: { subtype: 'success', request_id, response: { mcp_servers_applied: true, settings_applied: true } } });
  if (type !== 'user') return;
  fs.mkdirSync(process.env.WF_STEP_FILES, { recursive: true });
  fs.writeFileSync(path.join(process.env.WF_STEP_FILES, 'said.json'), JSON.stringify(said()));
  line({ type: 'system', subtype: 'init', session_id: '5ec2e7000000000000000002', model: 'stand-in', permissionMode: 'auto', tools: [], mcp_servers: [] });
  line({ type: 'result', subtype: 'success', is_error: false, session_id: '5ec2e7000000000000000002', num_turns: 1, result: 'done', total_cost_usd: 0,
    structured_output: { apiVersion: 'nemia/v1', outcome: 'done', summary: 'looked', body: null, artifacts: [], needs: null } });
}).on('close', () => process.exit(0));
`;

const TELL = `node ${path.join(BIN, 'tell.cjs')}`;
const named = (key: string) => `{ valueFrom: { secretKeyRef: { name: github, key: ${key} } } }`;

/** A value as it is, and as a file could hold it otherwise: in base64, in hex and in a URL. */
const spellings = (value: string) => [
  value,
  Buffer.from(value).toString('base64').replace(/=+$/, ''),
  Buffer.from(value).toString('hex'),
  encodeURIComponent(value),
];

/** Each file under both stores that holds `texts`, hidden ones and the database's among them, but the Secret's own. */
const holding = (texts: readonly string[] = Object.values(VALUES).flatMap(spellings)) =>
  fs
    .readdirSync(ROOT, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile())
    .map((e) => path.join(e.parentPath, e.name))
    .filter((file) => !file.startsWith(path.join(ROOT, 'secrets') + path.sep))
    .filter((file) => {
      try {
        const bytes = fs.readFileSync(file);
        return texts.some((text) => bytes.includes(text));
      } catch {
        return false;
      }
    });

const NONE = { STEP_TOKEN: null, CHECK_TOKEN: null, NODE_TOKEN: null, LEVEL: null };

describe("a Secret's value reaches the step, the check and the command that name it, each its own", () => {
  let e!: ReturnType<typeof engine>;
  let id = '';
  beforeAll(() => {
    vi.stubEnv('AE_CLAUDE_EXECUTABLE', path.join(BIN, 'claude'));
    gitWorld.repository(HERE, { 'README.md': 'x\n' });
    fs.writeFileSync(path.join(BIN, 'said.cjs'), SAID);
    fs.writeFileSync(path.join(BIN, 'tell.cjs'), "console.log(JSON.stringify(require('./said.cjs')()));\n");
    fs.writeFileSync(path.join(BIN, 'claude'), CLAUDE, { mode: 0o755 });
    const dir = path.join(ROOT, 'workflows', 'look');
    fs.mkdirSync(dir, { recursive: true });
    fs.mkdirSync(path.join(ROOT, 'workflows', 'agents'));
    fs.writeFileSync(path.join(ROOT, 'workflows', 'agents', 'scout.md'), '---\ndescription: Looks.\n---\nYou look.\n');
    fs.writeFileSync(path.join(dir, 'WORKFLOW.md'), '---\ndescription: Looks.\n---\n');
    fs.writeFileSync(
      path.join(dir, 'see.md'),
      `---\nkind: step\nplace: git\nenv:\n  LEVEL: info\n  STEP_TOKEN: ${named('step')}\nchecks:\n  - name: ask\n    run: ${TELL}\n    env:\n      CHECK_TOKEN: ${named('check')}\n---\nLook.\n`,
    );
    fs.writeFileSync(
      path.join(dir, 'tell.md'),
      `---\nkind: command\nagent: scout\nplace: git\nafter: see\nrun: ${TELL} && test -e ${path.join(BIN, 'pass')}\nenv:\n  NODE_TOKEN: ${named('node')}\n---\n`,
    );
    const lone = path.join(ROOT, 'workflows', 'lone');
    fs.mkdirSync(lone);
    fs.writeFileSync(path.join(lone, 'WORKFLOW.md'), '---\ndescription: Checks.\n---\n');
    const keyed = `run: ${TELL} && test -e ${path.join(BIN, 'good')}\n    env:\n      CHECK_TOKEN: ${named('lone')}`;
    fs.writeFileSync(
      path.join(lone, 'one.md'),
      `---\nkind: step\nplace: git\nretries: 0\nchecks:\n  - name: check\n    ${keyed}\n---\nLook.\n`,
    );
    fs.writeFileSync(
      path.join(lone, 'several.md'),
      `---\nkind: step\nplace: git\nretries: 0\nchecks:\n  - name: ask\n    ${keyed}\n  - name: free\n    after: []\n    run: ${TELL}\n---\nLook.\n`,
    );
    e = engine({ ...ENV, AE_CLAUDE_EXECUTABLE: path.join(BIN, 'claude') });
  });
  const s = story(test);
  const set = (key: string, value: string) =>
    secretFiles(ROOT).secrets.set(DEFAULT_NAMESPACE, 'github', key, value, new Date().toISOString());
  const advanced = () => over(e, advanceRun(runRecord(ROOT, id)));
  const settled = async (task: string) => (await over(e, e.view(task))).state.settled;
  const ended = (t: Parameters<typeof until>[0], task: string) =>
    until(
      t,
      async () => {
        await over(e, e.tick());
        await advanced();
        return (await settled(task)) !== null;
      },
      `${task} ended`,
      { everyMs: 50 },
    );
  const printed = async (task: string) => JSON.parse((await over(e, e.output(task, 'stdout'))) ?? '') as Record<string, string | null>;
  const waits = (notes: readonly string[], step: string, key: string) =>
    notes.some((note) => note.startsWith(`${step}:`) && note.includes(`nemia factory secret set ${DEFAULT_NAMESPACE} github ${key}`));

  s.test('a step whose key has no value is held, no try spent, and its note says the command that sets it', async () => {
    id = (await over(e, startRun({ brief: 'look', repo: HERE, workflowDir: path.join(ROOT, 'workflows', 'look') }))).id;
    const { filed, notes } = await advanced();
    assert.deepEqual(filed, []);
    assert.ok(waits(notes, 'see', 'step'), notes.join('\n'));
    assert.equal(runRecord(ROOT, id).steps['see']?.taskId, null, 'no task is filed');
  });

  s.test('its session has its value and none of its neighbours', async (t) => {
    set('step', VALUES.step);
    assert.deepEqual((await advanced()).filed, ['see']);
    await ended(t, `${id}-see`);
    assert.equal(await settled(`${id}-see`), 'succeeded');
    const said: unknown = JSON.parse(fs.readFileSync(path.join(ROOT, 'runs', id, 'artifacts', 'see', 'said.json'), 'utf8'));
    assert.deepEqual(said, { ...NONE, LEVEL: 'info', STEP_TOKEN: digest(VALUES.step) });
  });

  s.test('its check waits for its own key, and has its own value alone once it is set', async (t) => {
    const held = await advanced();
    assert.ok(waits(held.notes, 'see', 'check'), held.notes.join('\n'));
    assert.deepEqual(held.checked, []);
    assert.ok(waits((await advanced()).notes, 'see', 'check'), 'and it still says so at the next pass');
    set('check', VALUES.check);
    assert.deepEqual((await advanced()).checked, ['see']);
    const task = runRecord(ROOT, id).steps['see']?.check?.tasks?.['ask'];
    assert.ok(task);
    await ended(t, task);
    assert.deepEqual(await printed(task), { ...NONE, CHECK_TOKEN: digest(VALUES.check) });
  });

  s.test('a command node waits for its key, then has its value, and its next try has the new one', async (t) => {
    const held = await advanced();
    assert.deepEqual(held.filed, []);
    assert.ok(waits(held.notes, 'tell', 'node'), held.notes.join('\n'));
    set('node', VALUES.node);
    assert.deepEqual((await advanced()).filed, ['tell']);
    await ended(t, `${id}-tell`);
    assert.deepEqual(await printed(`${id}-tell`), { ...NONE, NODE_TOKEN: digest(VALUES.node) });
    set('node', VALUES.again);
    fs.writeFileSync(path.join(BIN, 'pass'), '');
    await advanced();
    await handled(RETRY, { runId: id, step: 'tell' }, { e, env: ENV });
    await advanced();
    const task = runRecord(ROOT, id).steps['tell']?.taskId;
    assert.ok(task && task !== `${id}-tell`);
    await ended(t, task);
    assert.deepEqual(await printed(task), { ...NONE, NODE_TOKEN: digest(VALUES.again) });
  });

  s.test("a command a person asks in the run's folder has the value it names", async () => {
    const asked = { runId: id, command: TELL, caller: { kind: 'user', name: 'owner' } as const };
    const env = { STEP_TOKEN: { valueFrom: { secretKeyRef: { name: 'github', key: 'step' } } } };
    await over(e, Effect.flatMap(execIn({ ...asked, env }, 10), Stream.runDrain).pipe(Effect.raceFirst(ticking(e))));
    assert.deepEqual(await printed(`${id}-exec.1`), { ...NONE, STEP_TOKEN: digest(VALUES.step) });
  });

  s.test("a lone check that waits leaves no record, and a step's other checks are filed while one of them waits", async (t) => {
    id = (await over(e, startRun({ brief: 'look', repo: HERE, workflowDir: path.join(ROOT, 'workflows', 'lone') }))).id;
    assert.deepEqual((await advanced()).filed, ['one', 'several']);
    await ended(t, `${id}-one`);
    await ended(t, `${id}-several`);
    await advanced();
    const held = await advanced();
    assert.ok(waits(held.notes, 'one', 'lone') && waits(held.notes, 'several', 'lone'), held.notes.join('\n'));
    assert.deepEqual(held.checked, []);
    const { one, several } = runRecord(ROOT, id).steps;
    assert.equal(one?.check, undefined, 'the lone check is not on the record, or it would never be filed');
    const free = several?.check?.tasks?.['free'];
    assert.ok(free);
    await ended(t, free);
    assert.deepEqual(await printed(free), NONE);
    set('lone', VALUES.lone);
    assert.deepEqual((await advanced()).checked, ['one', 'several']);
    const task = runRecord(ROOT, id).steps['one']?.check?.taskId;
    assert.ok(task);
    await ended(t, task);
    assert.deepEqual(await printed(task), { ...NONE, CHECK_TOKEN: digest(VALUES.lone) });
  });

  s.test('a recheck waits for the key of its check alone, and runs once it has a value', async (t) => {
    const before = runRecord(ROOT, id).steps['one']?.check?.taskId;
    secretFiles(ROOT).secrets.unset(DEFAULT_NAMESPACE, 'github', 'lone');
    fs.writeFileSync(path.join(BIN, 'good'), '');
    await advanced();
    await handled(RETRY, { runId: id, step: 'one', mode: 'recheck' }, { e, env: ENV });
    const held = await advanced();
    assert.ok(waits(held.notes, 'one', 'lone'), held.notes.join('\n'));
    assert.equal(runRecord(ROOT, id).steps['one']?.check?.taskId, before, 'no try is spent while it waits');
    set('lone', VALUES.lone);
    await advanced();
    const task = runRecord(ROOT, id).steps['one']?.check?.taskId;
    assert.ok(task && task !== before);
    await ended(t, task);
    assert.equal(await settled(task), 'succeeded');
  });

  s.test('no file of either store holds a value, plain or encoded, though the tasks name the Secret', () => {
    assert.notDeepEqual(holding([`secret/${DEFAULT_NAMESPACE}/github/step`]), [], 'the search covers the files of the task that names it');
    assert.deepEqual(holding(), []);
  });
});

/** The engine passing until what it is raced with ends. */
const ticking = (e: ReturnType<typeof engine>) => Effect.forever(Effect.andThen(e.tick(), Effect.sleep(20)));
