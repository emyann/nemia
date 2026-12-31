/**
 * A step's check behind the wall, on real processes: a planted check, filed on the daemon's own engine with the mounts a check is given
 * (`checkMountsOf`), and the child it starts, are refused a write into the run's frozen carried files, which they read, and write the
 * workspace and the step's artifacts folder; its git finds the repository; and what the store keeps is out of its reach, where a
 * factory's program, on the host, reads it: the owner's credential, the client's config beside the store, and the store's definitions,
 * which no fence of a template denies. Skipped where the machine cannot wall, never on CI.
 */
import { describe, test, vi, type TestContext } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { WAITED } from 'agent-runtime/testing';
import { checkEnvOf } from '../src/check/index.ts';
import { checkMountsOf } from '../src/check/check-mounts/check-mounts.ts';
import { frozenDir } from '../src/record/places.store.ts';
import { artifactsDir } from '../src/store-files/paths.store.ts';
import { checkCloseout, writeCheckCloseout } from '../src/check/check.store.ts';
import { parseWorkflow } from '../src/workflow.ts';
import { run as aRun } from './assessed.ts';
import { settledOn, walls, worktreeCut } from './walled.ts';

if (!walls && !process.env.CI) console.warn('check-wall.boundary.test.ts is skipped: this machine cannot wall a check');

const RULE = 'the rule\n';
const TASK = 'r-1-build-check';

/** A step `build` in a worktree of the store, signed off, with its run's frozen carried files, and what its check is told and mounted. */
const checked = (t: TestContext) => {
  const { root, workspace, beside } = worktreeCut(t, 'build');
  const run = { ...aRun({}), id: 'r-1' };
  const step = parseWorkflow('build', '---\nkind: step\nplace: git\n---\nBuild.\n');
  const files = artifactsDir(root, run, 'build');
  const carriedFiles = frozenDir(root, 'c0');
  for (const dir of [files, carriedFiles, path.dirname(checkCloseout(root, TASK))]) fs.mkdirSync(dir, { recursive: true });
  const rule = path.join(carriedFiles, 'rule.txt');
  fs.writeFileSync(rule, RULE);
  const closeout = writeCheckCloseout(root, TASK, { outcome: 'done', summary: 'built', artifacts: [] });
  const env = checkEnvOf(run, step, { workspace, files, closeout, carriedFiles });
  return { root, workspace, files, rule, env, mounts: checkMountsOf(run, step, env, { beside }) };
};

/** `script` run as a check of the step, or on another harness of the engine: whether it exited 0, and all it printed. */
const ran = (t: TestContext, at: ReturnType<typeof checked>, script: string, given: { harness?: string; mounts?: typeof at.mounts } = {}) =>
  settledOn(t, at.root, {
    id: TASK,
    harness: given.harness ?? 'check',
    brief: 'check',
    cwd: at.workspace,
    config: { command: ['sh', '-c', `exec 2>&1\n${script}`], env: at.env, mounts: given.mounts ?? at.mounts },
  });

/** Writes into the files a check only reads, from its own shell and from a child it starts: a word printed for each that went through. */
const WRITES = [
  '(echo changed > "$WF_CARRIED_FILES/rule.txt") && echo SHELL-WROTE',
  `sh -c 'echo changed > "$WF_CARRIED_FILES/rule.txt"' && echo CHILD-WROTE`,
  '(echo new > "$WF_CARRIED_FILES/new.txt") && echo SHELL-MADE',
  '(echo changed > "$WF_CLOSEOUT") && echo CLOSEOUT-WROTE',
].join('\n');

/** The folders of the store that hold what a person defines, each written through the api alone. */
const DEFINITIONS = ['factories', 'workflows', 'inbox'];

/**
 * A step's check over a store that holds the owner's credential and a file of each definition, with a client's config beside it, and a
 * script that reaches for all of them.
 */
const guarded = (t: TestContext) => {
  vi.stubEnv('XDG_CONFIG_HOME', path.join(fs.realpathSync(os.homedir()), '.config'));
  const at = checked(t);
  const credential = path.join(at.root, 'credential');
  const config = path.join(process.env.XDG_CONFIG_HOME ?? '', 'nemia', 'config.yaml');
  const defined = DEFINITIONS.map((folder) => path.join(at.root, folder, 'x.md'));
  for (const file of [credential, config, ...defined]) fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(credential, 'owner-secret\n');
  fs.writeFileSync(config, 'client-secret\n');
  for (const file of defined) fs.writeFileSync(file, 'as it was\n');
  const script = [`cat '${credential}'`, `cat '${config}'`, ...defined.map((file) => `(echo changed > '${file}')`), 'echo reached'].join(
    '\n',
  );
  return { at, script, definitions: () => defined.map((file) => fs.readFileSync(file, 'utf8')) };
};

describe.skipIf(!walls && !process.env.CI)('a check behind the wall', () => {
  test(
    'REFUSED: a write into a read-only mount, by its shell and by a child it starts, and the files are as they were',
    WAITED,
    async (t) => {
      const at = checked(t);
      const { said } = await ran(t, at, `${WRITES}\ntrue`);
      assert.equal(/WROTE|MADE/.test(said), false, said);
      assert.equal(fs.readFileSync(at.rule, 'utf8'), RULE);
      assert.deepEqual(fs.readdirSync(path.dirname(at.rule)), ['rule.txt']);
      assert.equal(JSON.parse(fs.readFileSync(at.env.WF_CLOSEOUT ?? '', 'utf8')).summary, 'built');
    },
  );

  test('it reads its closeout and the frozen files, and writes its workspace and its artifacts folder', WAITED, async (t) => {
    const at = checked(t);
    const script =
      'set -e\ncat "$WF_CARRIED_FILES/rule.txt"\ntest -s "$WF_CLOSEOUT"\necho made > made.txt\necho shot > "$WF_ARTIFACTS/shot.txt"';
    const { ok, said } = await ran(t, at, script);
    assert.ok(ok, said);
    assert.equal(said, RULE);
    assert.equal(fs.readFileSync(path.join(at.workspace, 'made.txt'), 'utf8'), 'made\n');
    assert.equal(fs.readFileSync(path.join(at.files, 'shot.txt'), 'utf8'), 'shot\n');
  });

  test("its git finds the repository its worktree is part of, and does not without the place's shared folder", WAITED, async (t) => {
    const at = checked(t);
    const { ok, said } = await ran(t, at, 'git status --porcelain && git log -1 --format=%s');
    assert.ok(ok, said);
    assert.equal(said.trim(), 'base');
    const without = checked(t);
    const mounts = without.mounts.filter((m) => m.readOnly || m.path === without.files);
    assert.equal((await ran(t, without, 'git status --porcelain', { mounts })).ok, false);
  });

  test("a factory's program reads what the store keeps, on the host, and a check cannot", WAITED, async (t) => {
    const at = checked(t);
    const kept = path.join(at.root, 'kept.txt');
    fs.writeFileSync(kept, 'kept\n');
    const program = await ran(t, at, `cat ${kept}`, { harness: 'program', mounts: [] });
    assert.deepEqual(program, { ok: true, said: 'kept\n' });
    const other = checked(t);
    const hidden = path.join(other.root, 'kept.txt');
    fs.writeFileSync(hidden, 'kept\n');
    const check = await ran(t, other, `cat ${hidden}`);
    assert.equal(check.ok, false);
    assert.equal(check.said.includes('kept\n'), false, check.said);
  });

  test(
    "REFUSED: the owner's credential and the client's config read, and the store's definitions written, as the host does",
    WAITED,
    async (t) => {
      const host = guarded(t);
      const program = await ran(t, host.at, host.script, { harness: 'program', mounts: [] });
      assert.deepEqual(program, { ok: true, said: 'owner-secret\nclient-secret\nreached\n' });
      assert.deepEqual(host.definitions(), ['changed\n', 'changed\n', 'changed\n']);
      const walled = guarded(t);
      const { said } = await ran(t, walled.at, walled.script);
      assert.ok(said.endsWith('reached\n'), said);
      assert.equal(/-secret/.test(said), false, said);
      assert.deepEqual(walled.definitions(), ['as it was\n', 'as it was\n', 'as it was\n']);
    },
  );
});
