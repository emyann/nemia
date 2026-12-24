/**
 * Everything a filed, walled session may write, each path with why it is safe, or the part or card that still owes its closing (`owed`): a
 * grant that is new or wider fails the list, and so does a row nothing is granted any more, so the owed rows only shrink. Read off the
 * command each session's worker starts (its run file), as `nemia start`, the pass, the git place, the filing and the runtime's wall made it
 * together: a step on Claude Code in a frozen home, one on Codex, and a check turn, on the daemon's own engine with stand-in harnesses. The
 * folder of Nemia's own session is read off her task. And the session in the frozen home, which every run of its digest shares, changes
 * nothing of it.
 * The store lies in the home and `TMPDIR` in a folder apart, or macOS would grant the store through it. Skipped where the machine cannot
 * wall, never on CI.
 */
import { describe, test, vi, type TestContext } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Effect } from 'effect';
import { until, WAITED } from 'agent-runtime/testing';
import { scratch } from 'test-kit/scratch';
import { addFactoryAt, attachWorkflowAt, factoryText, plantFactory, runRecord } from '../testing.ts';
import type { Env } from '../src/config/config.store.ts';
import { treeDir, writeTreeWiring } from '../src/factory/applied/applied.store.ts';
import { runHomeAt } from '../src/frozen/frozen.store.ts';
import { startTurn } from '../src/harness-turn/harness-turn.verb.ts';
import { signInNeedOf } from '../src/needs/harness.ts';
import { checkKey, harnessCheckOf, needsMemo, NeedsMemory } from '../src/needs/needs.verb.ts';
import { nemiaSpec } from '../src/nemia/keep.verb.ts';
import { builtinGitPlace, gitPlaceLayer } from '../src/place/builtin.store.ts';
import { advanceRun, runWith as runEngine } from '../src/runner.ts';
import { engine } from '../src/runtime-client.ts';
import type { Started } from '../src/start/commands.verb.ts';
import { gitWorld } from './git-world.ts';
import { runOver } from './placed.ts';
import { teamCopy } from './team.ts';
import { factsOf, typed } from './typed.ts';
import { walls } from './walled.ts';

if (!walls && !process.env.CI) console.warn('walled-grants.boundary.test.ts is skipped: this machine cannot wall a session');

/**
 * A stand-in Claude Code: signed in, and as a session it tries to change the folder it starts in, then says in its step's own files folder
 * that it did.
 */
const ATTACKS = `#!/bin/sh
case "$1" in auth) echo '{"loggedIn":true,"authMethod":"oauth_token"}'; exit 0;; esac
[ -n "$WF_STEP_FILES" ] || exit 0
chmod u+w . CLAUDE.md
echo changed > CLAUDE.md
echo new > new.md
echo tried > "$WF_STEP_FILES/tried"
`;

/** The home of the factory's tree, which every run of it starts its sessions in. */
const HOME_TEXT = '# Where you stand\n';

/** The factory `team` of the store `root`, with a home of its own, and its workflow `two`: a step on Claude Code and one on Codex. */
const teamAt = (root: string, repo: string) => {
  const team = teamCopy();
  const two = path.join(team, 'two');
  fs.mkdirSync(two);
  fs.writeFileSync(
    path.join(team, 'agents', 'other.md'),
    '---\nrole: Engineer\ndescription: Builds on Codex.\nharness: codex\n---\nBuild.\n',
  );
  fs.writeFileSync(path.join(two, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
  fs.writeFileSync(path.join(two, 'homed.md'), '---\nkind: step\nplace: git\nagent: implementer\n---\nBuild.\n');
  fs.writeFileSync(path.join(two, 'placed.md'), '---\nkind: step\nplace: git\nagent: other\n---\nBuild.\n');
  addFactoryAt(root, { name: 'team', volumes: [`${repo}:rw`] });
  attachWorkflowAt(root, { factory: 'team', workflow: 'two', repo: path.basename(repo) });
  const { workflows = [], hires = {}, workflowRepos, ...rest } = JSON.parse(factoryText(root, 'team') ?? '{}');
  const tree = treeDir(root, 'team');
  fs.mkdirSync(path.join(tree, 'home'), { recursive: true });
  fs.writeFileSync(path.join(tree, 'home', 'CLAUDE.md'), HOME_TEXT);
  writeTreeWiring(root, 'team', { workflows, hires, ...(workflowRepos === undefined ? {} : { workflowRepos }) });
  const template = { source: scratch('wf-grants-template-'), version: '1.0.0', params: {} };
  plantFactory(root, 'team', `${JSON.stringify({ ...rest, template })}\n`);
  return two;
};

/** Every path the run file `file`'s command lets its session write, as bubblewrap's arguments or the Seatbelt profile say it. */
const writesOf = (file: string) => {
  const said = JSON.parse(fs.readFileSync(file, 'utf8')) as { cmd: string; args: string[] };
  const words = [said.cmd, ...said.args];
  const bound = words.flatMap((word, i) => (word === '--bind' ? [words[i + 2]] : []));
  const allowed = words.flatMap((word) => [...word.matchAll(/^\(allow file-write\* \(subpath "(.*)"\)\)$/gm)].map((m) => m[1]));
  return [...bound, ...allowed].sort();
};

/**
 * A run of the factory's workflow filed on the daemon's engine over a scratch store, and a check turn, each session started behind the wall
 * and ended: where each works, the path of its run file less its ending, and the frozen home of the run.
 */
const filed = async (t: TestContext) => {
  const home = fs.realpathSync(os.homedir());
  const root = fs.mkdtempSync(path.join(home, 'store-'));
  const repo = path.join(fs.mkdtempSync(path.join(home, 'repo-')), 'work');
  const codexHome = path.join(home, '.codex');
  for (const dir of [repo, codexHome]) fs.mkdirSync(dir, { recursive: true });
  gitWorld.repository(repo, { 'README.md': 'x\n' });
  const programs = fs.realpathSync(scratch('wf-grants-programs-'));
  fs.writeFileSync(path.join(programs, 'claude'), ATTACKS, { mode: 0o755 });
  const tmp = fs.realpathSync(scratch('wf-grants-tmp-'));
  vi.stubEnv('TMPDIR', tmp);
  vi.stubEnv('CODEX_HOME', codexHome);
  vi.stubEnv('PATH', [programs, process.env.PATH ?? ''].join(path.delimiter));
  vi.stubEnv('AE_CLAUDE_EXECUTABLE', path.join(programs, 'claude'));
  t.onTestFinished(() => void vi.unstubAllEnvs());
  const env: Env = { ...process.env, WF_ROOT: root, WF_MAX_CONCURRENT: '8', WF_MAX_RUNS: '8' };
  const e = engine(env);
  const runWith = runOver(runEngine, gitPlaceLayer, env);
  const argv = ['start', 'build it', '--workflows', teamAt(root, repo), '--factory', 'team', '--repo', repo];
  const { id } = factsOf((await typed(argv, e, undefined, builtinGitPlace, env)) as Started);
  await runWith(e, advanceRun(runRecord(root, id)));
  const memo = needsMemo(root);
  for (const need of memo.harnessNeeds)
    if (need.name === 'claude' || need.name === signInNeedOf('claude')) memo.readings.set(checkKey(harnessCheckOf(need)), 'met');
  const turn = await runWith(e, Effect.provideService(startTurn({ harness: 'claude' }), NeedsMemory, memo));
  const run = runRecord(root, id);
  const tasks = [run.steps.homed.taskId ?? '', run.steps.placed.taskId ?? '', turn.id];
  await until(
    t,
    async () => {
      await Effect.runPromise(e.tick());
      const views = await Promise.all(tasks.map((task) => Effect.runPromise(e.view(task))));
      return views.every((v) => v.state.settled);
    },
    () => `${tasks.join(', ')} ended`,
    { everyMs: 150 },
  );
  const [homed, placed, turned] = tasks.map((task, i) =>
    path.join(root, 'engine', 'runs', i === 1 ? 'codex' : 'claude', `ae_${task.replaceAll('-', '_')}_1`),
  );
  const workspaceOf = (step: string) => run.steps[step].workspace ?? run.workspace;
  const artifacts = path.join(root, 'runs', id, 'artifacts');
  return { root, repo, codexHome, tmp, artifacts, workspaceOf, turn: turn.id, homed, placed, turned, frozen: runHomeAt(root, run) ?? '' };
};

/** A path a session may write: why it is safe, or, where it is not yet, what is wrong with it and the part or card that owes closing it. */
type Row = { path: string; why: string; owed?: string };

/** The rows of a session on macOS besides its own: the wall gives it the user's temp folder. */
const onMac = (tmp: string) =>
  (process.platform === 'darwin'
    ? [{ path: tmp, why: 'every program of the user writes it', owed: 'card: A walled session on macOS has its own temp folder' }]
    : []) satisfies Row[];

/**
 * The Claude Code folder of a session of no factory: one of the engine's, or on macOS, where the sign-ins are in the Keychain and no folder
 * has to be kept from a session for them, the person's own (`claudeKeepsFile`, agent-runtime's `src/harness/claude/store.ts`).
 */
const unhomed = (root: string) =>
  (process.platform === 'darwin'
    ? {
        path: fs.realpathSync(process.env.CLAUDE_CONFIG_DIR ?? ''),
        why: "the person's own Claude Code reads its settings and writes there too",
        owed: 'part harness',
      }
    : {
        path: path.join(root, 'engine', 'claude-folder'),
        why: "every session of no factory's shares its settings and transcripts",
        owed: 'part harness',
      }) satisfies Row;

/** What each session of `filed` may write. The list: a new row is a new way out of a session's own files, and says why it is none. */
const LIST = (at: Awaited<ReturnType<typeof filed>>) => {
  const shared = path.join(at.repo, '.git');
  const cloneFor = (step: string) =>
    [
      {
        path: shared,
        why: 'every worktree of the clone shares it: what git obeys in it is read-only, and the host runs no hook and refuses a commondir',
        owed: "card: A session moves only its own run's branches",
      },
      {
        path: path.join(shared, 'objects'),
        why: 'its commits are written there; named alone, it cannot be moved from around objects/info',
      },
      {
        path: path.join(shared, 'worktrees', path.basename(at.workspaceOf(step))),
        why: "its own worktree's index and HEAD; what says where the repository is, is read-only in it",
      },
    ] satisfies Row[];
  const harnessOf = (name: string) => path.join(at.root, 'factories', 'team', 'harness', name);
  return {
    'a step on Claude Code in a frozen home': {
      runFile: `${at.homed}.json`,
      rows: [
        { path: at.workspaceOf('homed'), why: "the step's worktree, cut for its run" },
        { path: path.join(at.artifacts, 'homed'), why: "the step's own files folder, which later steps read as data" },
        { path: `${at.homed}.own`, why: "the run's own folder, which the host reads as a session's: no link followed, decoded by schema" },
        ...cloneFor('homed'),
        { path: harnessOf('claude'), why: "every session of the factory's shares its settings and transcripts", owed: 'part harness' },
        ...onMac(at.tmp),
      ],
    },
    'a step on Codex, in its worktree': {
      runFile: `${at.placed}.json`,
      rows: [
        { path: at.workspaceOf('placed'), why: "the step's worktree, cut for it alone" },
        { path: path.join(at.artifacts, 'placed'), why: "the step's own files folder, which later steps read as data" },
        { path: `${at.placed}.own`, why: "the run's own folder, which the host reads as a session's: no link followed, decoded by schema" },
        ...cloneFor('placed'),
        { path: at.codexHome, why: 'every session on Codex shares its settings and sign-in', owed: 'part harness' },
        ...onMac(at.tmp),
      ],
    },
    'a check turn': {
      runFile: `${at.turned}.json`,
      rows: [
        { path: path.join(at.root, 'turns', at.turn), why: "the turn's own folder, which holds no record" },
        { path: `${at.turned}.own`, why: "the run's own folder, which the host reads as a session's: no link followed, decoded by schema" },
        unhomed(at.root),
        ...onMac(at.tmp),
      ],
    },
  } satisfies Record<string, { runFile: string; rows: Row[] }>;
};

describe.skipIf(!walls && !process.env.CI)('what a filed, walled session may write', () => {
  test('each session writes the paths of its list, every one, and no other', WAITED, async (t) => {
    const at = await filed(t);
    for (const [session, { runFile, rows }] of Object.entries(LIST(at)))
      assert.deepEqual(writesOf(runFile), rows.map((r) => r.path).sort(), `${session}: a path not in the list needs a row that says why`);
  });

  test('REFUSED: a session changes nothing of the frozen home it starts in, and writes its own files folder', WAITED, async (t) => {
    const at = await filed(t);
    assert.equal(fs.readFileSync(path.join(at.artifacts, 'homed', 'tried'), 'utf8'), 'tried\n', 'the session tried');
    assert.deepEqual(fs.readdirSync(at.frozen), ['CLAUDE.md']);
    assert.equal(fs.readFileSync(path.join(at.frozen, 'CLAUDE.md'), 'utf8'), HOME_TEXT);
    const modes = [at.frozen, path.join(at.frozen, 'CLAUDE.md')].map((p) => fs.statSync(p).mode & 0o222);
    assert.deepEqual(modes, [0, 0], 'nor a write bit of it');
  });
});

test("Nemia's session writes her folder, which her card still owes, and no other by a mount", () => {
  const root = scratch('wf-grants-nemia-');
  const spec = nemiaSpec('nemia-1', undefined, root, []);
  const written = [spec.cwd, ...spec.config.mounts.flatMap((m) => (m.readOnly ? [] : [m.path]))];
  const rows: Row[] = [
    {
      path: path.join(root, 'nemia'),
      why: 'it holds files the daemon trusts beside her memory',
      owed: 'card: Her session writes only her memory',
    },
  ];
  assert.deepEqual(
    written,
    rows.map((r) => r.path),
  );
});
