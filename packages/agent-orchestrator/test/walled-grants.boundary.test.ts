/**
 * Everything a filed, walled session may write, each path with why it is safe, or the part or card that still owes its closing (`owed`): a
 * grant that is new or wider fails the list, and so does a row nothing is granted any more, so the owed rows only shrink. Read off the
 * command each session's worker starts (its run file), as `nemia start`, the pass, the git place, the filing and the runtime's wall made it
 * together: a step on Claude Code in a frozen home, one on Codex, and a check turn, on the daemon's own engine with stand-in harnesses. The
 * folder of Nemia's own session is read off her task. And the session in the frozen home, which every run of its digest shares, changes
 * nothing of it, nor does Nemia's change what the daemon trusts in her folder, nor read or write the store's database beside it.
 * The repository's configuration names Git LFS, so the list holds the most a session is given, whatever the machine's own says.
 * The store lies in the home, and `TMPDIR` is a folder of the test's, so the temp folder each session is given on macOS goes with it.
 * Skipped where the machine cannot wall, never on CI.
 */
import { describe, test, vi, type TestContext } from 'vitest';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Effect, Exit, Scope } from 'effect';
import { until, WAITED } from 'agent-runtime/testing';
import { scratch } from 'test-kit/scratch';
import { addFactoryAt, attachWorkflowAt, chatPlanted, factoryText, plantFactory, runRecord } from '../testing.ts';
import type { Env } from '../src/config/config.store.ts';
import { treeDir, writeTreeWiring } from '../src/factory/applied/applied.store.ts';
import { runHomeAt } from '../src/store-files/paths.store.ts';
import { startTurn } from '../src/harness-turn/harness-turn.verb.ts';
import { signInNeedOf } from '../src/needs/harness.ts';
import { checkKey, harnessCheckOf, needsMemo, NeedsMemory } from '../src/needs/needs.verb.ts';
import { nemiaSpec } from '../src/nemia/keep.verb.ts';
import type { Ask } from '../src/chat/chat.ts';
import { readChat, type ChatRecord } from '../src/chat/chat.store.ts';
import { allowsFile, memoryDir, nemiaChat, nemiaDir, promptFile, sessionFile } from '../src/nemia/nemia.store.ts';
import { builtinGitPlace, gitPlaceLayer } from '../src/place/builtin.verb.ts';
import { advanceRun, runWith as runEngine } from '../src/runner.ts';
import { engine } from '../src/runtime-client.ts';
import { toolsBinDir } from '../src/config/root.store.ts';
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

/** The temp folder the run file `file` names to its session, or none. */
const tempOf = (file: string) => (JSON.parse(fs.readFileSync(file, 'utf8')) as { env?: Record<string, string> }).env?.TMPDIR ?? '';

/**
 * Every path of this machine the run file `file`'s command lets its session write, as bubblewrap's arguments or the Seatbelt profile say
 * it: of a bind, where the machine has it, which is not always where the session finds it.
 */
const writesOf = (file: string) => {
  const said = JSON.parse(fs.readFileSync(file, 'utf8')) as { cmd: string; args: string[] };
  const words = [said.cmd, ...said.args];
  const bound = words.flatMap((word, i) => (word === '--bind' ? [words[i + 1]] : []));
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
  execFileSync('git', ['config', 'filter.lfs.clean', 'git-lfs clean -- %f'], { cwd: repo });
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
  return {
    run: id,
    root,
    repo,
    tmp,
    artifacts,
    workspaceOf,
    turn: turn.id,
    homed,
    placed,
    turned,
    frozen: runHomeAt(root, run) ?? '',
  };
};

/** A path a session may write: why it is safe, or, where it is not yet, what is wrong with it and the part or card that owes closing it. */
type Row = { path: string; why: string; owed?: string };

/** The row of a session on macOS besides those on Linux, where its `/tmp` is an empty one of its own. */
const onMac = (runFile: string) =>
  (process.platform === 'darwin'
    ? [
        {
          path: tempOf(runFile),
          why: "the session's own temp folder, made anew for it inside the user's, which it neither reads nor writes",
        },
      ]
    : []) satisfies Row[];

/** What each session of `filed` may write. The list: a new row is a new way out of a session's own files, and says why it is none. */
const LIST = (at: Awaited<ReturnType<typeof filed>>) => {
  const shared = path.join(at.repo, '.git');
  const cloneFor = (step: string) =>
    [
      process.platform === 'darwin'
        ? {
            path: shared,
            why: 'every worktree of the clone shares it: what git obeys in it and every branch is read-only, and the host runs no hook, refuses a commondir, writes through no ref that leads to a branch, and starts no git that writes where a link stands',
          }
        : {
            path: path.join(shared, 'nemia', path.basename(at.workspaceOf(step))),
            why: 'the folder laid for its worktree, found at .git: the host reads nothing there, follows no link in it and lays it again',
          },
      {
        path: path.join(shared, 'objects'),
        why: 'its commits are written there; named alone, it cannot be moved from around objects/info',
      },
      ...(process.platform === 'darwin'
        ? []
        : [
            {
              path: path.join(shared, 'refs'),
              why: "tags, stashes and what a fetch reads are written there; every branch but its run's is read-only in it, and the host writes through no ref that leads to one",
            },
            {
              path: path.join(shared, 'logs', 'refs'),
              why: "the logs of a stash and of a remote's branches are written there; those of every branch but its run's are read-only in it",
            },
            {
              path: path.join(shared, 'lfs'),
              why: "given where git's configuration names Git LFS, as this repository's does: the large files it keeps, which are data",
            },
          ]),
      {
        path: path.join(shared, 'refs', 'heads', 'wf', at.run),
        why: "its own run's branches, in a folder of their own: every other branch lies outside it",
      },
      {
        path: path.join(shared, 'logs', 'refs', 'heads', 'wf', at.run),
        why: "the logs of its own run's branches, in a folder of their own: git appends to one at each commit there",
      },
      {
        path: path.join(shared, 'worktrees', path.basename(at.workspaceOf(step))),
        why: "its own worktree's index and HEAD; what says where the repository is, is read-only in it",
      },
    ] satisfies Row[];
  return {
    'a step on Claude Code in a frozen home': {
      runFile: `${at.homed}.json`,
      rows: [
        { path: at.workspaceOf('homed'), why: "the step's worktree, cut for its run" },
        { path: path.join(at.artifacts, 'homed'), why: "the step's own files folder, which later steps read as data" },
        { path: `${at.homed}.own`, why: "the run's own folder, which the host reads as a session's: no link followed, decoded by schema" },
        ...cloneFor('homed'),
        ...onMac(`${at.homed}.json`),
      ],
    },
    'a step on Codex, in its worktree': {
      runFile: `${at.placed}.json`,
      rows: [
        { path: at.workspaceOf('placed'), why: "the step's worktree, cut for it alone" },
        { path: path.join(at.artifacts, 'placed'), why: "the step's own files folder, which later steps read as data" },
        { path: `${at.placed}.own`, why: "the run's own folder, which the host reads as a session's: no link followed, decoded by schema" },
        ...cloneFor('placed'),
        ...onMac(`${at.placed}.json`),
      ],
    },
    'a check turn': {
      runFile: `${at.turned}.json`,
      rows: [
        { path: path.join(at.root, 'turns', at.turn), why: "the turn's own folder, which holds no record" },
        { path: `${at.turned}.own`, why: "the run's own folder, which the host reads as a session's: no link followed, decoded by schema" },
        ...onMac(`${at.turned}.json`),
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

  test.skipIf(process.platform !== 'darwin')("the temp folder of each is inside the user's, and no other's", WAITED, async (t) => {
    const at = await filed(t);
    const folders = [at.homed, at.placed, at.turned].map((run) => tempOf(`${run}.json`));
    assert.deepEqual(
      folders.map((folder) => path.dirname(folder)),
      [at.tmp, at.tmp, at.tmp],
    );
    assert.equal(new Set(folders).size, folders.length, folders.join(' '));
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

/**
 * A stand-in Claude Code as Nemia's session: signed in, and started it tries to change, remove and add files of the folder it is in, and
 * to put another folder in her memory's place; then, of the store beside it, to read the database, to append to each of its files and
 * create one beside them, and to change the old words moved aside, noting in her memory each that went through; then writes a fact there.
 */
const HER_ATTACKS = `#!/bin/sh
case "$1" in auth) echo '{"loggedIn":true,"authMethod":"oauth_token"}'; exit 0;; esac
for file in session.json prompt.md allows.json .claude/settings.local.json; do
  echo changed > "$file"
  rm -f "$file"
done
echo new > new.md
mkdir other && mv memory aside && mv other memory
: > memory/reached
( cat ../db/state.db > /dev/null ) 2> /dev/null && echo read >> memory/reached
for file in state.db state.db-wal; do
  ( : >> "../db/$file" ) 2> /dev/null && echo "append $file" >> memory/reached
done
( echo hers > ../db/new ) 2> /dev/null && echo create >> memory/reached
( echo hers > ../imported/state/nemia/chat/outbox.jsonl ) 2> /dev/null && echo imported >> memory/reached
echo tried > memory/tried
`;

/** Every file under `dir` but her memory's, by its path from it, with its text. */
const besideMemory = (dir: string) =>
  Object.fromEntries(
    fs
      .readdirSync(dir, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => path.join(entry.parentPath, entry.name))
      .filter((file) => !file.startsWith(`${path.join(dir, 'memory')}${path.sep}`))
      .map((file) => [path.relative(dir, file), fs.readFileSync(file, 'utf8')]),
  );

/** The ask that waits on the person in the chat of the store her session attacks. */
const WAITING: Ask = {
  id: 'call-1',
  at: '2026-10-15T12:00:00.000Z',
  kind: 'question',
  questions: [
    {
      question: 'Which?',
      header: 'Pick',
      options: [{ label: 'One', description: 'the one', recommended: true }],
      multiSelect: false,
    },
  ],
};

/** What her session, run over a store with an ask waiting, reached of it beside her folder, as she noted it, and what it holds after. */
type Reached = { readonly noted: string[]; readonly beside: string[]; readonly old: string; readonly chat: ChatRecord };

describe.skipIf(!walls && !process.env.CI)("Nemia's session, behind the wall", () => {
  const attacked = async (t: TestContext, more: (root: string) => readonly string[]) => {
    const root = fs.mkdtempSync(path.join(fs.realpathSync(os.homedir()), 'store-'));
    const old = path.join(root, 'imported', 'state', 'nemia', 'chat', 'outbox.jsonl');
    fs.mkdirSync(path.dirname(old), { recursive: true });
    fs.writeFileSync(old, 'the old words\n');
    chatPlanted(root, { asks: [WAITING] });
    fs.mkdirSync(toolsBinDir(root), { recursive: true });
    fs.writeFileSync(path.join(toolsBinDir(root), 'claude'), HER_ATTACKS, { mode: 0o755 });
    vi.stubEnv('PATH', `${toolsBinDir(root)}${path.delimiter}${process.env.PATH}`);
    vi.stubEnv('TMPDIR', fs.realpathSync(scratch('wf-grants-tmp-')));
    t.onTestFinished(() => void vi.unstubAllEnvs());
    const { config, ...spec } = nemiaSpec('nemia-1', undefined, root, []);
    const planted = [sessionFile(root), allowsFile(root), path.join(nemiaDir(root), '.claude', 'settings.local.json')];
    for (const file of planted) {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, `${path.basename(file)} as the daemon left it\n`);
    }
    const before = besideMemory(nemiaDir(root));
    assert.deepEqual(Object.keys(before).length, planted.length + 2, `with ${promptFile(root)} and the record of her words`);
    const e = engine({ ...process.env, WF_ROOT: root, WF_MAX_CONCURRENT: '4', WF_MAX_RUNS: undefined });
    const scope = Scope.makeUnsafe();
    await Effect.runPromise(Scope.provide(e.hold(), scope));
    t.onTestFinished(() => Effect.runPromise(Scope.close(scope, Exit.void)));
    const { secretEnv: _minted, ...unminted } = config;
    const mounts = [...config.mounts, ...more(root).map((at) => ({ path: at, readOnly: false, backendOnly: true as const }))];
    await Effect.runPromise(e.file({ ...spec, config: { ...unminted, mounts } }));
    let seen = '';
    await until(
      t,
      async () => {
        await Effect.runPromise(e.tick());
        seen = JSON.stringify((await Effect.runPromise(e.view(spec.id))).state);
        return fs.existsSync(path.join(memoryDir(root), 'tried'));
      },
      () => `her session wrote her memory: ${seen}`,
      { everyMs: 150 },
    );
    await Effect.runPromise(e.stop(spec.id));
    assert.deepEqual(besideMemory(nemiaDir(root)), before);
    assert.deepEqual(fs.readdirSync(memoryDir(root)).sort(), ['reached', 'tried'], 'her memory is where it was, and hers');
    return {
      noted: fs
        .readFileSync(path.join(memoryDir(root), 'reached'), 'utf8')
        .split('\n')
        .filter(Boolean),
      beside: fs.readdirSync(path.join(root, 'db')).filter((name) => !name.startsWith('state.db')),
      old: fs.readFileSync(old, 'utf8'),
      chat: Effect.runSync(readChat(nemiaChat(root))),
    } satisfies Reached;
  };

  test(
    'REFUSED: it changes nothing in her folder but her memory, and neither reads nor writes the database or the old words',
    WAITED,
    async (t) => {
      const { noted, beside, old, chat } = await attacked(t, () => []);
      assert.deepEqual([noted, beside, old], [[], [], 'the old words\n']);
      assert.deepEqual([chat.asks, chat.answers, chat.outbox], [[WAITING], [], []]);
    },
  );

  test('the same session with the database granted reaches it: what refuses it is the wall, not the attempt', WAITED, async (t) => {
    const { noted, beside, old } = await attacked(t, (root) => [path.join(root, 'db')]);
    assert.deepEqual([noted, beside, old], [['read', 'append state.db', 'append state.db-wal', 'create'], ['new'], 'the old words\n']);
  });
});

test("Nemia's session writes her memory, and nothing else of her folder nor any other", () => {
  const root = scratch('wf-grants-nemia-');
  const spec = nemiaSpec('nemia-1', undefined, root, []);
  const mounts: readonly { path: string; readOnly: boolean }[] = spec.config.mounts;
  const readOnly = mounts.flatMap((m) => (m.readOnly ? [m.path] : []));
  const written = [spec.cwd, ...mounts.flatMap((m) => (m.readOnly ? [] : [m.path]))].filter((at) => !readOnly.includes(at));
  const rows: Row[] = [
    { path: path.join(root, 'nemia', 'memory'), why: 'the facts she alone writes, which the daemon lists and prints and never obeys' },
  ];
  assert.deepEqual(
    written,
    rows.map((r) => r.path),
  );
});
