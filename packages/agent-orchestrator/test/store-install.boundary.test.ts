/**
 * What a step's worktree is given when it is cut, on git and npm for real: what `.worktreeinclude` lists from the main checkout, a
 * `node_modules` of its own by hard links or by `npm ci`, the lines `nemia start` and `nemia start <folder>` refuse, a worktree a
 * dying pass left, read by its `.git`, a cancel that lands while a worktree is cut, and a tree installed again from the lockfile its
 * branch moved to before a check or a try is filed in it. An install is a task of the engine, which this file's board runs as it is
 * filed, on npm for real and with no wall (`walled-install.boundary.test.ts` has the wall), so the pass after it reads its end. The
 * test place models no ignore rule and no link, and no stand-in starts `npm`, so these keep the git place; the rest of the run store is
 * walked in store.test.ts.
 *
 * Its store is its own at `ROOT`, given as `ENV`.
 */
import { runIds, runRecord, runText } from '../testing.ts';
import { refusedFor } from './assessed.ts';
import { beforeAll, describe, test, vi, type TestContext } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { Effect } from 'effect';
import { type TaskSpec, ForgetRefused } from 'agent-runtime';
import type { TaskPhase } from '../src/run.ts';
import { scratch } from 'test-kit/scratch';
import { promised } from './promised.ts';
import { runGiven, runOver } from './placed.ts';
import { advanceRun, cancelRun, forgetRun, retryRun, startRun, startPlan, runWith as runEngine, gitPlaceLayer } from '../src/runner.ts';
import { LINE_NAME } from '../src/run.ts';
import { UNPROVISIONED } from '../src/check/index.ts';
import { isInstallTask } from '../src/workspace/index.ts';
import type { Env } from '../src/config/config.store.ts';

const ROOT = scratch('wf-store-install-');
const WORKFLOW = path.join(ROOT, 'workflow');
fs.mkdirSync(path.join(ROOT, 'runs'), { recursive: true });
fs.mkdirSync(WORKFLOW, { recursive: true });
fs.writeFileSync(path.join(WORKFLOW, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
fs.writeFileSync(path.join(WORKFLOW, 'implement.md'), '---\nkind: step\nplace: git\n---\nimplement it\n');
fs.writeFileSync(path.join(WORKFLOW, 'review.md'), '---\nkind: step\nafter: implement\nplace: git\n---\nreview it\n');

const ENV: Env = { ...process.env, WF_ROOT: ROOT, WF_VERIFY_REST: '1', WF_MAX_CONCURRENT: undefined, WF_MAX_RUNS: undefined };
const runWith = runOver(runEngine, gitPlaceLayer, ENV);
const runPlaced = runGiven(gitPlaceLayer, ENV);

/** A repository with one commit, so `nemia start` has a base to record. */
const aRepo = () => {
  const repo = fs.mkdtempSync(path.join(ROOT, 'repo-'));
  const git = (...args: string[]) =>
    execFileSync('git', ['-c', 'user.email=t@t', '-c', 'user.name=t', ...args], { cwd: repo, stdio: 'ignore' });
  git('init', '-q');
  git('commit', '-q', '--allow-empty', '-m', 'base');
  return repo;
};

const gitOut = (cwd: string, ...args: string[]) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();

/**
 * An engine board a test settles by hand. It keeps what each task was filed with — so a view carries
 * the closeout schema the run really asked for — and counts every filing. Each task's session is its
 * own (`native-<id>`), and a settled task carries the exit code it is given, as a detached one does.
 *
 * Beside the engine it hands back what a test sets or reads on it:
 * - `said`: what the engine journalled as said to each task (`say`), in order: its view's `state.said`.
 * - `deaf`: tasks whose session is not given the words: `say` rejects, with no exit code, and journals nothing.
 * - `waiting`: what the harness says each task's session waits for, as `claude agents` says it: the engine carries it onto the view
 *   (`TaskView.waitingFor`).
 * - `denials`: what the harness denied each task's last attempt, as the runtime records it on the attempt's end (`Attempt.denials`):
 *   once it has settled.
 * - `closedOut`: whether each task's last attempt gave the statement it was asked for, as the runtime reports it (`Attempt.closedOut`):
 *   once it has settled, its attempt ended `done` by its harness with the fact beside it. Absent, the attempt carries no such key, as
 *   an older journal's does.
 *
 * The `npm` of an install it is filed is run then and there, in its folder, and its end and its words are the task's.
 */
const board = () => {
  type Filed = TaskSpec & { id: string };
  const tasks = new Map<
    string,
    { spec: Filed; phase: TaskPhase; closeout?: unknown; exitCode?: number; reason?: string | string[]; usage?: object }
  >();
  const filings: string[] = [];
  const stopped: string[] = [];
  const logs = new Map<string, string>();
  const outputs = new Map<string, string>();
  const said = new Map<string, Array<{ at: string; attempt: number; text: string }>>();
  const deaf = new Set<string>();
  const waiting = new Map<string, string>();
  const denials = new Map<string, Array<{ tool: string; what?: string }>>();
  const closedOut = new Map<string, boolean>();
  const forgets: { taskIds: string[]; yes: boolean }[] = [];
  const endOf = (reason: string) =>
    reason === 'budget' ? { ended: 'failed', reason: 'harness', limit: 'budget' } : { ended: 'failed', reason };
  let clock = Date.parse('2026-09-14T16:00:00.000Z');
  const e = promised({
    view: async (id: string) => {
      const t = tasks.get(id);
      const settled = t && ['succeeded', 'failed', 'stopped'].includes(t.phase) ? t.phase : null;
      const reasons = Array.isArray(t?.reason) ? t.reason : [t?.reason];
      return {
        id,
        phase: t?.phase ?? 'pending',
        sessionId: t ? 's' : null,
        ...(waiting.get(id) ? { waitingFor: waiting.get(id) } : {}),
        state: {
          brief: t?.spec.brief ?? '',
          closeoutSchema: t?.spec.closeoutSchema,
          settled,
          stopRequested: false,
          said: said.get(id) ?? [],
          /**
           * An attempt given a reason ended `failed` with it, as the engine records a session that went quiet unsigned, or broke. What it
           * consumed is on it once it has settled, and not before: a job writes its cost as it prints its result. Given several
           * reasons, one attempt ended with each, in order, and the last carries what the task settled with. `budget` is no end the
           * runtime judges: its harness's cut is carried on a failed end as `limit`, as the runtime records it.
           */
          attempts:
            !t || t.phase === 'pending'
              ? []
              : reasons.map((reason, i) =>
                  i < reasons.length - 1
                    ? { n: i + 1, ...endOf(reason!), nativeId: `native-${id}`, exitCode: null, usage: null }
                    : {
                        n: i + 1,
                        nativeId: `native-${id}`,
                        closeout: t.closeout,
                        exitCode: t.exitCode ?? null,
                        usage: settled && t.usage ? t.usage : null,
                        ...(reason ? endOf(reason) : { ended: null }),
                        ...(settled && denials.get(id) ? { denials: denials.get(id) } : {}),
                        ...(settled && !reason && closedOut.has(id)
                          ? { ended: 'succeeded', reason: 'harness', closedOut: closedOut.get(id) }
                          : {}),
                      },
                ),
        },
      };
    },
    file: async (spec: Filed) => {
      filings.push(spec.id);
      tasks.set(spec.id, { spec, phase: 'pending' });
      if (isInstallTask(spec.id)) {
        const { command, env } = spec.config as { command: string[]; env: Record<string, string> };
        const [npm, ...args] = command;
        const ran = spawnSync(npm, args, { cwd: spec.cwd, encoding: 'utf8', env: { ...process.env, ...env } });
        outputs.set(`${spec.id}.stdout`, ran.stdout);
        outputs.set(`${spec.id}.stderr`, ran.stderr);
        settle(spec.id, ran.status === 0 ? 'succeeded' : 'failed', undefined, ran.status ?? undefined);
      }
      return spec.id;
    },
    /** What is still to end on the board: no install is, each having ended as it was filed. */
    unfinished: async () => ({ views: [], unreadable: [] }),
    stop: async (id: string) => {
      stopped.push(id);
    },
    logs: async (id: string) => logs.get(id) ?? '(no output yet)',
    /** A stream of a task's latest attempt the runtime kept, by `<id>.<stream>`: none where a test set none, as for a check run before. */
    output: async (id: string, stream: string) => outputs.get(`${id}.${stream}`),
    /**
     * The engine's `say`, as far as a run can tell it: refused in its words, exit code 2, for empty words, a task it has no record of, one
     * settled and one not started; rejected with no exit code for a session not given the words; otherwise journalled on the task, and
     * returned.
     */
    say: async (id: string, text: string) => {
      const refuse = (why: string) => Object.assign(new Error(`say: ${why}`), { exitCode: 2 });
      if (!text.trim()) throw refuse('`text` is empty. Give the words the session should hear.');
      const t = tasks.get(id);
      if (!t) throw refuse(`\`${id}\` is not a task on this board. \`ae ls\`, or \`list()\`, gives the ones it has.`);
      if (['succeeded', 'failed', 'stopped'].includes(t.phase))
        throw refuse(`\`${id}\` has settled (${t.phase}): no session of it is running to hear anything.`);
      if (t.phase === 'pending') throw refuse(`\`${id}\` has not started an attempt yet, so there is no session to hear anything.`);
      if (deaf.has(id)) throw new Error(`say: ae/${id}/1 was not given the words (connect ECONNREFUSED). Nothing was journalled.`);
      const entry = { at: new Date((clock += 60_000)).toISOString(), attempt: 1, text };
      said.set(id, [...(said.get(id) ?? []), entry]);
      return entry;
    },
    /**
     * The engine's `forget`, as far as a run can tell it: refused whole for a task not settled, naming it; otherwise each task taken off
     * the board with `yes`, its journal 1 KB and its 2 lines in the feed, and each call counted on `forgets`.
     */
    forget: async (ids: string[], options?: { yes?: boolean }) => {
      forgets.push({ taskIds: [...ids], yes: options?.yes === true });
      for (const id of ids)
        if (!['succeeded', 'failed', 'stopped'].includes(tasks.get(id)?.phase ?? 'pending'))
          throw new ForgetRefused({ reason: 'WrongState', taskId: id, message: `forget: \`${id}\` has not settled: stop it first.` });
      if (options?.yes) for (const id of ids) tasks.delete(id);
      return { forgotten: options?.yes === true, tasks: ids.map((taskId) => ({ taskId, journalBytes: 1024, feedLines: 2, sessions: [] })) };
    },
  });
  const settle = (id: string, phase: TaskPhase, closeout?: unknown, exitCode?: number, reason?: string | string[], usage?: object) =>
    Object.assign(tasks.get(id)!, { phase, closeout, exitCode, reason, usage });
  return { e, tasks, filings, stopped, forgets, settle, logs, outputs, said, deaf, waiting, denials, closedOut };
};

/** A workflow folder: `implement`, with whatever frontmatter it is given, and `review` after it. */
const folder = (implementKeys = '') => {
  const dir = fs.mkdtempSync(path.join(ROOT, 'wf-'));
  fs.writeFileSync(path.join(dir, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
  fs.writeFileSync(
    path.join(dir, 'implement.md'),
    `---\nkind: step\nplace: git\n${implementKeys ? `${implementKeys}\n` : ''}---\nimplement it\n`,
  );
  fs.writeFileSync(path.join(dir, 'review.md'), '---\nkind: step\nafter: implement\nplace: git\n---\nreview it\n');
  return dir;
};

/** A run this file started on a repository: a repository run, whose repository and base branch are on its record. */

/**
 * A main checkout with npm workspaces: `packages/x`, a lockfile npm wrote, committed; then, as a person's
 * checkout has them, gitignored things — a `node_modules` written by hand (`x` linked, `third` main's
 * own, npm's `.package-lock.json`), so no registry is asked. npm's record of what it installed is what the
 * lockfile named, as npm would leave it; the run reads the disk instead.
 */
const aNodeRepo = (include?: string) => {
  const repo = fs.mkdtempSync(path.join(ROOT, 'node-repo-'));
  const put = (rel: string, text: string) => {
    fs.mkdirSync(path.dirname(path.join(repo, rel)), { recursive: true });
    fs.writeFileSync(path.join(repo, rel), text);
  };
  put('package.json', JSON.stringify({ name: 'fixture', private: true, workspaces: ['packages/*'] }));
  put('packages/x/package.json', JSON.stringify({ name: 'x', version: '1.0.0' }));
  put('packages/x/index.js', "module.exports = 'x';\n");
  put('.gitignore', 'node_modules\n.env.local\nconfig/local/\nescape\n');
  if (include !== undefined) put('.worktreeinclude', include);
  execFileSync('npm', ['install', '--package-lock-only', '--offline', '--no-audit', '--no-fund'], { cwd: repo, stdio: 'ignore' });
  const git = (...args: string[]) =>
    execFileSync('git', ['-c', 'user.email=t@t', '-c', 'user.name=t', ...args], { cwd: repo, stdio: 'ignore' });
  git('init', '-q');
  git('add', '-A');
  git('commit', '-q', '-m', 'base');
  put('node_modules/third/index.js', "module.exports = 'third';\n");
  fs.copyFileSync(path.join(repo, 'package-lock.json'), path.join(repo, 'node_modules', '.package-lock.json'));
  fs.symlinkSync('../packages/x', path.join(repo, 'node_modules', 'x'));
  return repo;
};

/** Whether the run waits for an install whose end no pass of it has read yet. */
const waitsForInstall = (id: string) => Object.values(runRecord(ROOT, id).installs ?? {}).some((install) => !install.told);

/**
 * The run's passes until none waits for an install, and the last one's answer: at most one for the checkout, one for the worktree and the
 * one that files. A pass that waits files nothing; what every pass noted is added to `notes`.
 */
const pastInstalls = async (e: import('agent-runtime').EngineShape, id: string, notes: string[] = []) => {
  for (let waits = 0; ; waits += 1) {
    const pass = await runWith(e, advanceRun(runRecord(ROOT, id)));
    notes.push(...pass.notes);
    if (!waitsForInstall(id)) return pass;
    assert.deepEqual([pass.filed, pass.checked, pass.tried], [[], [], []], 'nothing is filed while its install is at work');
    assert.ok(waits < 2, `still waiting for an install: ${String(pass.notes)}`);
  }
};

/** `nemia start` as a person types it: worktrees, the default. */
const isolated = async (repo: string) => await runPlaced(startRun({ brief: 'add a flag', repo, workflowDir: folder() }));

test("a step's worktree gets what .worktreeinclude lists from the main checkout — a file, a directory — and a node_modules of its own, never a copy", async () => {
  const repo = aNodeRepo(
    ['# what a worktree needs', '/.env.local', 'config/local/', 'node_modules', 'missing.txt', 'escape', 'notes.txt', ''].join('\n'),
  );
  fs.writeFileSync(path.join(repo, '.env.local'), 'TOKEN=main\n');
  fs.writeFileSync(path.join(repo, 'notes.txt'), 'TOKEN=main\n');
  fs.mkdirSync(path.join(repo, 'config/local/deeper'), { recursive: true });
  fs.writeFileSync(path.join(repo, 'config/local/deeper/a.json'), '{"from":"main"}\n');
  const outside = fs.mkdtempSync(path.join(ROOT, 'outside-'));
  fs.writeFileSync(path.join(outside, 'secret'), "not the step's\n");
  fs.symlinkSync(outside, path.join(repo, 'escape'));

  const run = await isolated(repo);
  fs.appendFileSync(path.join(repo, '.worktreeinclude'), `../${path.basename(outside)}/secret\n`);
  const { e, tasks } = board();
  const pass = await runWith(e, advanceRun(runRecord(ROOT, run.id)));
  const wt = runRecord(ROOT, run.id).steps.implement.workspace!;
  assert.equal(wt, path.join(ROOT, 'worktrees', run.id, LINE_NAME), 'a worktree, as shipped');

  assert.equal(
    fs.readFileSync(path.join(wt, '.env.local'), 'utf8'),
    'TOKEN=main\n',
    "a listed file arrives, `/.env.local` anchored at the root as Claude Code's gitignore syntax writes it",
  );
  assert.equal(
    fs.readFileSync(path.join(wt, 'config/local/deeper/a.json'), 'utf8'),
    '{"from":"main"}\n',
    'a listed directory arrives, whole',
  );
  assert.ok(!fs.existsSync(path.join(wt, 'escape')), 'a listed path that leads out of the repository through a link is not copied');
  assert.ok(!fs.existsSync(path.join(wt, '..', path.basename(outside))), 'nor one that climbs out');
  assert.ok(
    !fs.existsSync(path.join(wt, 'notes.txt')),
    "nor one git does not ignore: copied, the hand-off's `git add -A` would commit it onto the run's branch",
  );
  assert.equal(gitOut(wt, 'status', '--porcelain'), '', 'so the cut leaves nothing for the hand-off to commit');

  assert.ok(
    fs.lstatSync(path.join(wt, 'node_modules')).isDirectory(),
    "`node_modules` was listed, and is not a copy: a directory of the worktree's own",
  );
  assert.ok(fs.lstatSync(path.join(wt, 'node_modules/third')).isDirectory());
  assert.equal(
    fs.statSync(path.join(wt, 'node_modules/third/index.js')).ino,
    fs.statSync(path.join(repo, 'node_modules/third/index.js')).ino,
    "main's packages are hardlinked into it",
  );
  assert.equal(
    fs.realpathSync(path.join(wt, 'node_modules/x')),
    fs.realpathSync(path.join(wt, 'packages/x')),
    'its workspace package is its own',
  );
  assert.ok(!fs.existsSync(path.join(wt, 'node_modules/.package-lock.json')), "without the file npm keeps for main's tree");

  assert.equal(pass.notes.length, 4, 'a line added after `nemia start` is refused by the cut');
  const [skipped, outsideNote, escaped, ignored] = pass.notes;
  assert.ok(skipped.startsWith('implement: .worktreeinclude: skipped missing.txt'), skipped);
  assert.ok(skipped.endsWith('not in the main checkout'), skipped);
  assert.equal(outsideNote, `implement: .worktreeinclude: refused "../${path.basename(outside)}/secret" is outside the repository`);
  assert.ok(escaped.startsWith('implement: .worktreeinclude: refused "escape"'), escaped);
  assert.ok(escaped.endsWith('outside the repository'), escaped);
  assert.ok(ignored.startsWith('implement: .worktreeinclude: refused "notes.txt"'), ignored);
  assert.ok(ignored.includes('is not gitignored'), ignored);
  assert.doesNotMatch(tasks.get(`${run.id}-implement`)!.spec.brief, /npm ci/, 'links cost nothing, and the brief says nothing of them');
});

test("a worktree whose main packages could only be linked — its store on another filesystem — says so in the run's notes: a fenced step's reads under them are denied", async () => {
  const run = await isolated(aNodeRepo());
  // oxlint-disable-next-line landmines-testing/no-test-doubles -- EXDEV, which one scratch disk cannot give
  vi.spyOn(fs, 'linkSync').mockImplementation(() => {
    throw Object.assign(new Error("EXDEV: cross-device link not permitted, link 'a' -> 'b'"), { code: 'EXDEV', syscall: 'link' });
  });
  const { e } = board();
  const pass = await runWith(e, advanceRun(runRecord(ROOT, run.id)));
  const wt = runRecord(ROOT, run.id).steps.implement.workspace!;
  assert.ok(fs.lstatSync(path.join(wt, 'node_modules/third')).isSymbolicLink());
  assert.deepEqual(pass.notes, [
    "implement: node_modules: main's packages linked, not hardlinked — EXDEV: cross-device link not permitted, link 'a' -> 'b'; a fenced step's reads under it leave its worktree and are denied",
  ]);
});

test('nemia start refuses a .worktreeinclude line outside the repository, by name, before a run is written', async () => {
  const repo = aNodeRepo('/.env.local\n../x\nC:\\x\n.git/hooks\n');
  const runs = runIds(ROOT).length;
  await assert.rejects(() => isolated(repo), refusedFor('Invalid', 'FieldValueInvalid', { field: 'place' }));
  assert.equal(runIds(ROOT).length, runs);
  assert.ok(
    await runPlaced(startRun({ brief: 'add a flag', repo, workflowDir: folder(), isolate: false })),
    '--no-worktree cuts nothing and copies nothing, so it has nothing to refuse',
  );
  assert.ok(
    isolated(aNodeRepo('# for claude --worktree\n/.env.local\n/config/local/\n')),
    'a file written for Claude Code, anchored lines and all, starts a run',
  );
});

test('a worktree whose lockfile asks for what the main checkout has not installed gets its own tree from npm ci before the step is filed, and the step is told why', async () => {
  const repo = aNodeRepo();
  fs.mkdirSync(path.join(repo, 'packages/y'), { recursive: true });
  fs.writeFileSync(path.join(repo, 'packages/y/package.json'), JSON.stringify({ name: 'y', version: '1.0.0' }));
  fs.writeFileSync(path.join(repo, 'packages/y/index.js'), "module.exports = 'y';\n");
  execFileSync('npm', ['install', '--package-lock-only', '--offline', '--no-audit', '--no-fund'], { cwd: repo, stdio: 'ignore' });
  for (const args of [
    ['add', '-A'],
    ['commit', '-q', '-m', 'add y'],
  ]) {
    execFileSync('git', ['-c', 'user.email=t@t', '-c', 'user.name=t', ...args], { cwd: repo, stdio: 'ignore' });
  }
  assert.ok(
    !fs.existsSync(path.join(repo, 'node_modules/y')),
    'main has not installed y: it landed in the lockfile, committed, and nobody has run `npm install` in main since',
  );
  assert.match(
    fs.readFileSync(path.join(repo, 'node_modules/.package-lock.json'), 'utf8'),
    /node_modules\/y/,
    "though npm's record of main's tree says it has, after --package-lock-only",
  );

  const run = await isolated(repo);
  const { e, tasks } = board();
  const pass = await pastInstalls(e, run.id);
  const wt = runRecord(ROOT, run.id).steps.implement.workspace!;
  assert.equal(
    fs.readFileSync(path.join(wt, 'package-lock.json'), 'utf8'),
    fs.readFileSync(path.join(repo, 'package-lock.json'), 'utf8'),
    'the lockfiles agree, byte for byte, and are ahead of the tree links would point at',
  );
  assert.deepEqual(pass.filed, ['implement']);
  assert.ok(fs.existsSync(path.join(wt, 'node_modules/.package-lock.json')), 'npm installed a tree here');
  assert.equal(
    fs.realpathSync(path.join(wt, 'node_modules/y')),
    fs.realpathSync(path.join(wt, 'packages/y')),
    'with the package the lockfile names',
  );
  assert.ok(!fs.existsSync(path.join(wt, 'node_modules/third')), "and nothing of main's in it");
  assert.deepEqual(pass.notes, [
    'implement: node_modules: installed with npm ci — package-lock.json asks for packages the main checkout has not installed',
  ]);

  const brief = tasks.get(`${run.id}-implement`)!.spec.brief;
  const at = brief.indexOf('## Where to look');
  assert.ok(at >= 0 && brief.indexOf('`npm ci`', at) > at, 'told under Where to look');
  assert.ok(brief.indexOf('`npm ci`', at) < brief.indexOf('## When you are finished'), 'before the closeout, which stays last');
});

test('a pass that dies after cutting a worktree does not wedge every pass after it', async () => {
  const run = await isolated(aNodeRepo());
  const { e, filings } = board();
  const died = new Error('the tick died here');
  const { file } = promised({
    file: async () => {
      throw died;
    },
  });
  const dying = { ...e, file };
  await assert.rejects(runWith(dying, advanceRun(runRecord(ROOT, run.id))), (err: unknown) => err === died);
  const wt = path.join(ROOT, 'worktrees', run.id, LINE_NAME);
  assert.ok(fs.existsSync(path.join(wt, '.git')), 'the worktree and its branch were made');

  const pass = await runWith(e, advanceRun(runRecord(ROOT, run.id)));
  assert.deepEqual([pass.filed, filings], [['implement'], [`${run.id}-implement`]]);
  assert.equal(runRecord(ROOT, run.id).steps.implement?.workspace, wt, 'in the worktree that pass cut');
});

/** Git in a checkout, as a person types it there. */
const gitIn = (cwd: string, ...args: string[]) =>
  execFileSync('git', ['-c', 'user.email=t@t', '-c', 'user.name=t', ...args], {
    cwd,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();

/** A workflow of one step, `implement`: its branch is the run's result. */
const oneStep = () => {
  const dir = fs.mkdtempSync(path.join(ROOT, 'one-'));
  fs.writeFileSync(path.join(dir, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
  fs.writeFileSync(path.join(dir, 'implement.md'), '---\nkind: step\nplace: git\n---\nimplement it\n');
  return dir;
};

const runsWritten = () => runIds(ROOT).length;

/** A card's text: its frontmatter keys, and its body. */
const cardText = (keys: string, body: string) => `---\n${keys}\n---\n${body}\n`;

/** A plan folder holding these files, by name — a function of the folder, so a card can name a workflow by a path from it. */
const aPlan = (files: (dir: string) => Record<string, string>) => {
  const dir = fs.mkdtempSync(path.join(ROOT, 'plan-'));
  for (const [file, text] of Object.entries(files(dir))) fs.writeFileSync(path.join(dir, file), text);
  return dir;
};

test("REFUSED: nemia start <folder> of a card on the repository whose .worktreeinclude its place's open refuses, before any run is written", async () => {
  const repo = aRepo();
  fs.writeFileSync(path.join(repo, '.worktreeinclude'), '../x\n');
  const plan = aPlan(() => ({ 'a.md': cardText(`workflow: ${oneStep()}`, 'the root') }));
  const before = runsWritten();
  await assert.rejects(runPlaced(startPlan({ dir: plan, repo })), refusedFor('Invalid', 'FieldValueInvalid', { field: 'place' }));
  assert.equal(runsWritten(), before);
});

const worktreesOf = (repo: string) =>
  gitIn(repo, 'worktree', 'list', '--porcelain')
    .split('\n')
    .filter((l) => l.startsWith('worktree '))
    .map((l) => l.slice('worktree '.length));
const under = (...parts: string[]) => fs.existsSync(path.join(ROOT, ...parts));

/**
 * A pass held after it has cut its first step's worktree and before it files anything there: the engine keeps it waiting for its answer on
 * the worktree's install, which is due, the branch's lockfile asking for what the checkout has not installed. `release` lets it go, and
 * answers with what the pass did.
 */
const heldInCut = async (b: ReturnType<typeof board>, brief: string) => {
  const repo = aNodeRepo();
  lockfileGains(repo, 'y');
  let reached!: () => void;
  let letGo!: () => void;
  const asked = new Promise<void>((resolve) => (reached = resolve));
  const answered = new Promise<void>((resolve) => (letGo = resolve));
  const run = await runPlaced(startRun({ brief, repo, workflowDir: folder() }));
  const e = {
    ...b.e,
    view: (id: string) =>
      isInstallTask(id)
        ? Effect.promise(() => {
            reached();
            return answered;
          }).pipe(Effect.andThen(b.e.view(id)))
        : b.e.view(id),
  };
  const pass = runWith(e, advanceRun(runRecord(ROOT, run.id)));
  await asked;
  const wt = path.join(ROOT, 'worktrees', run.id, LINE_NAME);
  assert.ok(worktreesOf(repo).includes(wt), 'the pass has cut the worktree, and not filed the step');
  return {
    run,
    wt,
    release: () => {
      letGo();
      return pass;
    },
  };
};

test("REFUSED at shipped defaults: a pass that read a run before `nemia cancel` and is still cutting its step's worktree files nothing, no install either, once the run is called off and forgotten under it: no session on the board, no record, no worktree made again", async () => {
  const b = board();
  const { run, release } = await heldInCut(b, 'called off while it is cut');
  assert.deepEqual((await runWith(b.e, cancelRun(run.id))).plan, { kind: 'cancel', stop: [] }, 'nothing in flight to stop');
  assert.equal((await runWith(b.e, forgetRun(run.id))).kind, 'forgotten');
  await release();

  assert.deepEqual(b.filings, [], 'the step is not filed into a worktree that is gone');
  assert.ok(runText(ROOT, run.id) === undefined && !under('runs', run.id) && !under('worktrees', run.id), 'nothing of the run made again');
});

test("REFUSED at shipped defaults: a pass still cutting a step's worktree when `nemia cancel` lands files no session for it — the worktree it cut stays, and `nemia delete runs` then forgets the run, with nothing in flight", async () => {
  const b = board();
  const { run, wt, release } = await heldInCut(b, 'cancelled while it is cut');
  await runWith(b.e, cancelRun(run.id));
  const pass = await release();
  assert.deepEqual([pass.filed, b.filings, b.stopped], [[], [], []], 'nothing filed, so nothing to stop');
  assert.equal(runRecord(ROOT, run.id).steps.implement.taskId, null);
  const forgot = await runWith(b.e, forgetRun(run.id));
  assert.deepEqual([forgot.kind, forgot.removed], ['forgotten', [wt]]);
});

/** `aNodeRepo`, as Nemia keeps a factory's repository named by URL: moved under the store's `clones/`, and never installed. */
const aClone = () => {
  const made = aNodeRepo();
  const clone = path.join(ROOT, 'clones', 'localhost', 'o', path.basename(made));
  fs.mkdirSync(path.dirname(clone), { recursive: true });
  fs.renameSync(made, clone);
  fs.rmSync(path.join(clone, 'node_modules'), { recursive: true });
  return clone;
};

/**
 * An `npm` first on PATH for the rest of the test, which appends a line to `calls` each time it runs, says `npm error boom` and exits 1:
 * what an install the run did not need would leave, and an install that fails.
 */
const failingNpm = (t: TestContext) => {
  const bin = fs.mkdtempSync(path.join(ROOT, 'bin-'));
  const calls = path.join(bin, 'calls');
  fs.writeFileSync(path.join(bin, 'npm'), `#!/bin/sh\necho "$@" >> '${calls}'\necho 'npm error boom' >&2\nexit 1\n`, { mode: 0o755 });
  const PATH = process.env.PATH;
  process.env.PATH = `${bin}${path.delimiter}${PATH}`;
  t.onTestFinished(() => {
    process.env.PATH = PATH;
  });
  return { calls };
};

/** Whether a worktree's `node_modules` was made from its checkout's tree — hardlinked, its workspace package its own — and not by npm. */
const linkedFromCheckout = (wt: string, pkg = 'x') =>
  !fs.existsSync(path.join(wt, 'node_modules/.package-lock.json')) &&
  fs.realpathSync(path.join(wt, 'node_modules', pkg)) === fs.realpathSync(path.join(wt, 'packages', pkg));

describe('a clone nobody installed is installed at its first cut, its worktree hardlinked from it; a later cut installs nothing; a lockfile the clone follows to is installed into it, not into each worktree', () => {
  let clone!: string;
  let first!: import('../src/start/start.verb.ts').StartedRun;
  let e!: import('agent-runtime').EngineShape;
  let tasks!: ReturnType<typeof board>['tasks'];
  let pass!: import('../src/runner.ts').Advanced;
  let wt!: string;
  beforeAll(async () => {
    clone = aClone();
    first = await isolated(clone);
    ({ e, tasks } = board());
    pass = await pastInstalls(e, first.id);
    assert.deepEqual(pass.filed, ['implement']);
    assert.ok(fs.lstatSync(path.join(clone, 'node_modules')).isDirectory(), 'the clone has a node_modules of its own now');
    wt = runRecord(ROOT, first.id).steps.implement.workspace!;
    assert.ok(linkedFromCheckout(wt), "the worktree's is the clone's, hardlinked: no npm ci of its own");
    assert.equal(pass.notes.length, 1, String(pass.notes));
    assert.ok(pass.notes[0].startsWith(`implement: node_modules: ${clone} installed`), pass.notes[0]);
    assert.doesNotMatch(tasks.get(`${first.id}-implement`)!.spec.brief, /npm ci/, 'the step is told nothing to do');
    assert.equal(gitOut(clone, 'status', '--porcelain'), '', "npm wrote nothing git tracks: the clone's follow still fast-forwards");
  });
  test('a later cut on the current clone runs no npm', async (st) => {
    const { calls } = failingNpm(st);
    const again = await isolated(clone);
    const later = await runWith(e, advanceRun(runRecord(ROOT, again.id)));
    assert.ok(!fs.existsSync(calls), 'npm was not run');
    assert.deepEqual(later.notes, []);
    assert.ok(linkedFromCheckout(runRecord(ROOT, again.id).steps.implement.workspace!));
  });
  test('a lockfile the clone moved to is installed into the clone, and the worktree hardlinked from it', async () => {
    fs.mkdirSync(path.join(clone, 'packages/y'), { recursive: true });
    fs.writeFileSync(path.join(clone, 'packages/y/package.json'), JSON.stringify({ name: 'y', version: '1.0.0' }));
    fs.writeFileSync(path.join(clone, 'packages/y/index.js'), "module.exports = 'y';\n");
    execFileSync('npm', ['install', '--package-lock-only', '--offline', '--no-audit', '--no-fund'], { cwd: clone, stdio: 'ignore' });
    gitIn(clone, 'add', '-A');
    gitIn(clone, 'commit', '-q', '-m', 'add y');
    const moved = await isolated(clone);
    const cut = await pastInstalls(e, moved.id);
    assert.equal(cut.notes.length, 1, String(cut.notes));
    assert.ok(cut.notes[0].includes('node_modules/y'), cut.notes[0]);
    assert.ok(fs.existsSync(path.join(clone, 'node_modules/y')), "the clone's tree has y");
    assert.ok(linkedFromCheckout(runRecord(ROOT, moved.id).steps.implement.workspace!, 'y'), 'and the worktree no npm ci of its own');
  });
});

test("a clone whose install fails gives its step failed with npm's words and tells it to run npm ci, and the next cut tries again", async (t) => {
  const clone = aClone();
  const { calls } = failingNpm(t);
  const run = await isolated(clone);
  const { e, tasks } = board();
  const pass = await pastInstalls(e, run.id);
  assert.deepEqual(pass.filed, ['implement'], 'the step is filed all the same');
  assert.ok(!fs.existsSync(path.join(clone, 'node_modules')), 'the clone has no tree, and none was made');
  assert.ok(
    pass.notes.some((n) => n.startsWith(`implement: node_modules: ${clone} not installed`) && n.includes('npm error boom')),
    String(pass.notes),
  );
  const brief = tasks.get(`${run.id}-implement`)!.spec.brief;
  const at = brief.indexOf('## Where to look');
  assert.ok(at >= 0 && brief.indexOf('npm error boom', at) > at, "npm's words, under Where to look");
  assert.ok(brief.indexOf('`npm ci`', at) > at, 'and what to run');

  await pastInstalls(e, (await isolated(clone)).id);
  assert.equal(fs.readFileSync(calls, 'utf8').trim().split('\n').length, 2, 'read again at the next cut, and tried again');
});

test('a clone whose install fails is said so where the worktree then needs an install of its own', async (t) => {
  const clone = aClone();
  const { e } = board();
  await pastInstalls(e, (await isolated(clone)).id);
  lockfileGains(clone, 'y');
  failingNpm(t);
  const notes: string[] = [];
  await pastInstalls(e, (await isolated(clone)).id, notes);
  const told = notes.filter((n) => n.startsWith(`implement: node_modules: ${clone} not installed`));
  assert.equal(told.length, 1, `said once: ${notes.join('; ')}`);
  assert.ok(told[0].includes('npm error boom'), told[0]);
});

test("a person's checkout nobody installed is left as it is: no install, and its worktree has no node_modules", async (t) => {
  const repo = aNodeRepo();
  fs.rmSync(path.join(repo, 'node_modules'), { recursive: true });
  const { calls } = failingNpm(t);
  const run = await isolated(repo);
  const { e } = board();
  const pass = await runWith(e, advanceRun(runRecord(ROOT, run.id)));
  assert.deepEqual(pass.notes, []);
  assert.ok(!fs.existsSync(calls), 'npm was not run');
  assert.ok(!fs.existsSync(path.join(repo, 'node_modules')));
  assert.ok(!fs.existsSync(path.join(runRecord(ROOT, run.id).steps.implement.workspace!, 'node_modules')));
});

/** How a step signs off, as the board settles it. */
const SIGNED = { outcome: 'done', summary: 'did it', artifacts: [], needs: null };

/**
 * The worktree's branch moved to a lockfile that names a new workspace package, `packages/<name>`, committed: as a merge of its base
 * moves it.
 */
const lockfileGains = (wt: string, name: string) => {
  fs.mkdirSync(path.join(wt, 'packages', name), { recursive: true });
  fs.writeFileSync(path.join(wt, 'packages', name, 'package.json'), JSON.stringify({ name, version: '1.0.0' }));
  fs.writeFileSync(path.join(wt, 'packages', name, 'index.js'), `module.exports = '${name}';\n`);
  execFileSync('npm', ['install', '--package-lock-only', '--offline', '--no-audit', '--no-fund'], { cwd: wt, stdio: 'ignore' });
  gitIn(wt, 'add', '-A');
  gitIn(wt, 'commit', '-q', '-m', `add ${name}`);
};

/** Whether `name` resolves, in the worktree's tree, to the worktree's own `packages/<name>`. */
const resolvesHere = (wt: string, name: string) => {
  try {
    return fs.realpathSync(path.join(wt, 'node_modules', name)) === fs.realpathSync(path.join(wt, 'packages', name));
  } catch {
    return false;
  }
};

describe('a worktree whose branch moved to another lockfile is installed from it before its check and its try are filed — and one that cannot be installed files a check that runs no command', () => {
  let repo!: string;
  let third!: string;
  let run!: import('../src/start/start.verb.ts').StartedRun;
  let e!: import('agent-runtime').EngineShape;
  let tasks!: ReturnType<typeof board>['tasks'];
  let settle!: ReturnType<typeof board>['settle'];
  let wt!: string;
  beforeAll(async () => {
    repo = aNodeRepo();
    third = path.join(repo, 'node_modules/third/index.js');
    run = await runPlaced(startRun({ brief: 'add a flag', repo, workflowDir: folder('check: npm test\nretries: 3') }));
    ({ e, tasks, settle } = board());
    await runWith(e, advanceRun(runRecord(ROOT, run.id)));
    wt = runRecord(ROOT, run.id).steps.implement.workspace!;
    assert.ok(linkedFromCheckout(wt), 'cut on lockfile A: hardlinked from the checkout');
  });
  test('the check is filed once the tree is installed from lockfile B', async () => {
    lockfileGains(wt, 'y');
    assert.ok(!resolvesHere(wt, 'y'), 'the tree is still the one cut on lockfile A');
    settle(`${run.id}-implement`, 'succeeded', SIGNED);
    const pass = await pastInstalls(e, run.id);
    const check = tasks.get(`${run.id}-implement-check`);
    assert.ok(check, `the check is filed: ${String(pass.notes)}`);
    assert.ok(resolvesHere(wt, 'y'), 'with the package lockfile B names');
    assert.ok(fs.existsSync(path.join(wt, 'node_modules/.package-lock.json')), 'npm installed it: main has not installed y');
    assert.ok(
      pass.notes.some((n) => n.startsWith('implement: node_modules:') && n.includes('node_modules/y')),
      String(pass.notes),
    );
    assert.ok(!String(check.spec.config?.command).includes('[nemia check]'), 'and its check runs its command alone');
    assert.equal(fs.readFileSync(third, 'utf8'), "module.exports = 'third';\n", "the checkout's files keep their content");
    assert.ok(!fs.existsSync(path.join(repo, 'node_modules/y')), 'and nothing is written under the checkout');
  });
  test('a try is filed on the tree its lockfile names', async () => {
    settle(`${run.id}-implement-check`, 'failed', undefined, 1);
    lockfileGains(wt, 'z');
    const pass = await pastInstalls(e, run.id);
    assert.deepEqual(pass.tried, ['implement']);
    assert.ok(resolvesHere(wt, 'z'), String(pass.notes));
  });
  test("a tree that cannot be installed files a check that runs no command, and says npm's words", async () => {
    const tryId = runRecord(ROOT, run.id).steps.implement.taskId!;
    fs.writeFileSync(path.join(wt, 'package-lock.json'), '{ not a lockfile');
    gitIn(wt, 'commit', '-qam', 'a lockfile npm cannot read');
    settle(tryId, 'succeeded', SIGNED);
    const pass = await pastInstalls(e, run.id);
    const checkId = runRecord(ROOT, run.id).steps.implement.check?.taskId;
    const script = String(checkId && tasks.get(checkId)?.spec.config?.command);
    assert.ok(script.includes(UNPROVISIONED), script);
    assert.ok(!script.includes('npm test'), 'the command is not run on the wrong tree');
    assert.ok(
      pass.notes.some((n) => n.startsWith('implement: node_modules: not provisioned')),
      String(pass.notes),
    );
  });
  test('the run waits on the person, and the try they ask for is filed all the same, told what npm said and to run npm ci', async () => {
    settle(runRecord(ROOT, run.id).steps.implement.check!.taskId, 'failed');
    const waited = await runWith(e, advanceRun(runRecord(ROOT, run.id)));
    assert.deepEqual(waited.tried, [], 'no verdict on the work, as an ending whose install failed');
    await runWith(e, retryRun(run.id, 'implement', { mode: 'continue' }));
    const pass = await pastInstalls(e, run.id);
    assert.deepEqual(pass.tried, ['implement']);
    const brief = tasks.get(runRecord(ROOT, run.id).steps.implement.taskId!)!.spec.brief;
    const at = brief.indexOf('## Where to look');
    assert.ok(at >= 0 && brief.indexOf('`npm ci`', at) > at, brief);
  });
});
