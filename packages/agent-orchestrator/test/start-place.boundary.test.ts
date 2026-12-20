/**
 * `nemia start` opens a repository run's place (`openPlace`), the one its program is given (`PlaceService`). Its `open` answers the
 * record's base, branch and repository, and the record names no place: a record written when it named one (`placeSkill`) still reads. A
 * place that refuses the start refuses it in its words, and nothing is written. A SIGINT to `nemia start` is not passed on to the
 * process group of the git `open` runs, which outlives it. Its store is its own at `ROOT`.
 */
import { plantRun, runFolderNames, runIds, runsNow, runText } from '../testing.ts';
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { Effect } from 'effect';
import { nodeChild } from './child.ts';
import { scratch } from 'test-kit/scratch';
import { typed } from './typed.ts';
import { engine } from '../src/runner.ts';
import { teamCopy } from './team.ts';
import { placeOver } from './place-over.ts';
import { startRun } from '../src/start/start.verb.ts';
import { StoreRoot } from '../src/config/root.store.ts';
import { PlaceService } from '../src/place/place.store.ts';
import { gitPlaceLayer, builtinGitPlace } from '../src/place/builtin.store.ts';

import { Invalid } from '../src/refusal/refusal.ts';

const ROOT = scratch('wf-start-place-');
const rooted = runsNow(ROOT);

/** The command run on its entry's handler, as the api runs it (`typed`): a child imports it to start a run in a process of its own. */
const TYPED = path.join(import.meta.dirname, 'typed.ts');
/** The package's entry, whose real engine and built-in git place a run started here is given. */
const RUNNER = path.join(import.meta.dirname, '..', 'src', 'runner.ts');

/** A workflow folder of `implement`, and, when `landing`, an ending `ship` that lands on its check once approved. */
function workflow(name: string, landing: boolean) {
  const dir = path.join(ROOT, 'workflows', name);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
  fs.writeFileSync(path.join(dir, 'implement.md'), '---\nkind: step\nplace: git\neffort: high\n---\nBuild it.\n');
  if (landing) fs.writeFileSync(path.join(dir, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
  fs.writeFileSync(
    path.join(dir, 'ship.md'),
    '---\nkind: step\nafter: implement\nplace: git\ngate: true\ncheck: npm test\n---\nShip it.\n',
  );
  return dir;
}

const LANDING = workflow('landing', true);
const PLAIN = workflow('plain', false);

/** A repository with one commit on `trunk`, so a run has a base and a branch to record. */
function aRepo() {
  const repo = fs.mkdtempSync(path.join(ROOT, 'repo-'));
  const git = (...args: string[]) =>
    execFileSync('git', ['-c', 'user.email=t@t', '-c', 'user.name=t', ...args], { cwd: repo, stdio: 'ignore' });
  git('init', '-q', '-b', 'trunk');
  git('commit', '-q', '--allow-empty', '-m', 'base');
  return repo;
}

/** The run ids the store holds, and the directories under its `runs/`. */
const written = () => {
  const runs = path.join(ROOT, 'runs');
  return {
    runs: rooted.runs.list().map((r) => r.id),
    dirs: fs.existsSync(runs) ? fs.readdirSync(runs).filter((f) => fs.statSync(path.join(runs, f)).isDirectory()) : [],
  };
};

/**
 * `startRun` of `workflowDir` on `repo`, given the place `layer` holds, the package's git place by default: the run's record, or the
 * refusal it failed with.
 */
async function started(workflowDir: string, repo: string, layer = gitPlaceLayer) {
  const program = startRun({ brief: 'add a flag', repo, workflowDir, isolate: true });
  const exit = await Effect.runPromiseExit(program.pipe(Effect.provide(layer), Effect.provideService(StoreRoot, ROOT)));
  if (exit._tag === 'Success') return exit.value;
  throw Effect.runSync(Effect.flip(Effect.failCause(exit.cause)));
}

/** What `started` is refused with, as `Invalid` with exit 2: the refusal. */
async function refusedWith(workflowDir: string, repo: string, layer = gitPlaceLayer) {
  try {
    await started(workflowDir, repo, layer);
  } catch (err) {
    assert.ok(err instanceof Invalid, `Invalid expected, got ${String(err)}`);
    assert.equal(err.exitCode, 2);
    return err;
  }
  return assert.fail('the start was not refused');
}

test("a start opens the place it is given: the record's base, branch and repository are open's, and it names no place", async () => {
  const repo = aRepo();
  const run = await started(LANDING, repo);
  const head = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: repo, encoding: 'utf8' }).trim();
  assert.ok(!run.place);
  assert.equal(run.baseRef, head);
  assert.equal(run.branch, 'trunk');
  assert.equal(run.repo, repo);
  assert.equal(run.workspace, repo);
  assert.ok(!('placeSkill' in run) && !('placeSkill' in rooted.runs.read(run.id)), 'no place is named on a new record');
});

test("a start brings a clone up to its remote first: the record's base is the commit pushed since the clone was made", async () => {
  const remote = aRepo();
  const clone = path.join(fs.mkdtempSync(path.join(ROOT, 'clone-')), 'repo');
  execFileSync('git', ['clone', '-q', remote, clone]);
  execFileSync('git', ['-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-q', '--allow-empty', '-m', 'since'], { cwd: remote });
  const newest = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: remote, encoding: 'utf8' }).trim();
  assert.equal((await started(PLAIN, clone)).baseRef, newest);
});

test('a clone whose remote cannot be read starts from the commit it holds', async () => {
  const remote = aRepo();
  const clone = path.join(fs.mkdtempSync(path.join(ROOT, 'clone-')), 'repo');
  execFileSync('git', ['clone', '-q', remote, clone]);
  const held = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: clone, encoding: 'utf8' }).trim();
  fs.rmSync(remote, { recursive: true });
  assert.equal((await started(PLAIN, clone)).baseRef, held);
});

test('a record written when a run named its place still reads, the name kept as it was written', async () => {
  const run = await started(PLAIN, aRepo());
  const named = { skill: 'git', version: 'a'.repeat(64) };
  plantRun(ROOT, run.id, JSON.stringify({ ...(JSON.parse(runText(ROOT, run.id) ?? '') as object), placeSkill: named }));
  const read = rooted.runs.read(run.id);
  assert.deepEqual([read.id, read.placeSkill], [run.id, named]);
});

test("REFUSED: a start on a directory that is no repository, in the place's words, and nothing is written", async () => {
  const before = written();
  const plain = fs.mkdtempSync(path.join(ROOT, 'plain-'));
  const refused = await refusedWith(PLAIN, plain);
  assert.deepEqual(refused.details, { causes: [{ field: 'place', reason: 'FieldValueInvalid' }] });
  assert.deepEqual(written(), before);
});

test('REFUSED: a start whose place refuses its open is refused in the words of the place it was given, and nothing is written', async () => {
  const repo = aRepo();
  const before = written();
  const asked: string[] = [];
  const refusing = PlaceService.layer(
    placeOver(builtinGitPlace, {
      open: (request) => {
        asked.push(request.root);
        return { refused: 'this place takes no run today: ask again tomorrow' };
      },
    }),
  );
  const refused = await refusedWith(PLAIN, repo, refusing);
  assert.equal(refused.message, 'this place takes no run today: ask again tomorrow');
  assert.deepEqual([asked, written()], [[repo], before]);
  assert.equal((await started(PLAIN, repo)).repo, repo, 'and the git place opens the same repository');
});

/** The processes of the group `pgid` leads, by pid, as `ps` lists them now. */
const groupOf = (pgid: number) =>
  spawnSync('ps', ['-o', 'pid=', '-g', String(pgid)], { encoding: 'utf8' })
    .stdout.split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

/** Kill the group `pgid` leads: false when it has no process left. */
function killGroup(pgid: number) {
  try {
    process.kill(-pgid, 'SIGKILL');
    return true;
  } catch {
    return false;
  }
}

test('a SIGINT to nemia start is not passed on to the group of the git open runs: the start ends, nothing is written, and that group is still there', async (t) => {
  const dir = scratch('wf-start-place-signal-');
  const store = path.join(dir, 'store');
  const bin = path.join(dir, 'bin');
  const said = path.join(dir, 'git-said');
  fs.mkdirSync(bin);
  fs.writeFileSync(
    path.join(bin, 'git'),
    `#!/bin/sh\necho "$$ $PPID" > ${JSON.stringify(`${said}.tmp`)}\nmv ${JSON.stringify(`${said}.tmp`)} ${JSON.stringify(said)}\nexec sleep 120\n`,
    { mode: 0o755 },
  );
  const repo = aRepo();
  const env = {
    ...process.env,
    WF_ROOT: store,
    AE_ROOT: path.join(dir, 'engine'),
    PATH: `${bin}${path.delimiter}${process.env.PATH}`,
  };
  for (const args of [
    ['factory', 'add', 'signal', '--volume', `${repo}:rw`],
    ['factory', 'attach', 'signal', 'dev'],
  ])
    await typed(args, engine(env), undefined, builtinGitPlace, { ...env, PATH: process.env.PATH });
  const argv = ['start', 'add a flag', '--workflows', path.join(teamCopy(), 'dev'), '--repo', repo, '--factory', 'signal'];
  const start = nodeChild(
    `const { typed } = await import(${JSON.stringify(TYPED)}); const { engine, builtinGitPlace } = await import(${JSON.stringify(RUNNER)});` +
      ` await typed(${JSON.stringify(argv)}, engine(process.env), undefined, builtinGitPlace); process.exit(0);`,
    env,
  );
  let pgid = 0;
  t.onTestFinished(() => {
    start.child.kill('SIGKILL');
    if (pgid > 0) killGroup(pgid);
  });
  await start.until(() => fs.existsSync(said), 'the fake git, run by open, says its pid and its parent');
  const [pid, parent] = fs.readFileSync(said, 'utf8').trim().split(' ').map(Number);
  pgid = pid!;
  assert.equal(parent, start.child.pid, 'the git that hangs is run by nemia start itself, no process between');
  assert.equal(spawnSync('ps', ['-o', 'pgid=', '-p', String(pgid)], { encoding: 'utf8' }).stdout.trim(), String(pgid));
  start.child.kill('SIGINT');
  const ended = await start.closed;
  assert.equal(ended.signal, 'SIGINT', `nemia start ended by SIGINT; it said: ${start.err()}`);
  assert.ok(groupOf(pgid).includes(String(pgid)), "the group of open's git outlives the start");
  assert.deepEqual([...runFolderNames(store), ...runIds(store)], [], 'no run written');
});
