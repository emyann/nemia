/**
 * Where a step's session starts, from `nemia start` to the tick's filings — a person's story on the stage (`story.ts`). A factory made
 * from a template, whose tree (`treeDir`) holds a home (`home/CLAUDE.md`) and its wiring, its worked-on repository switched to load its
 * memory files: the start keeps the home once in the store (`frozen/<hex>/`), writes nothing of it under `runs/<id>/`, and records
 * `frozenHome` and the switches (`worked`); the first filing of implement starts its session in that folder, its workspace added beside it;
 * and a try of it starts there again. The folder is trusted by its harness's own record before its first session, in the scratch
 * `.claude.json` the seat gives (`CLAUDE_CONFIG_DIR`): at the start, again at a filing that finds it gone, never while the file does not
 * read (the step left unfiled with a note); `nemia delete runs` leaves the content and its trust to the sweep; a start whose home cannot
 * be trusted is refused, and leaves no run.
 * What `filedConfig` makes of a home, row by row, is `src/filed/session-start/session-start.test.ts`.
 *
 * The store is the file's own, at `ROOT`, given as `ENV`.
 */
import { runFolderNames, runIds, runRecord } from '../testing.ts';
import { beforeAll, describe, test } from 'vitest';
import { teardowns } from 'test-kit/checkpoints';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { teamCopy } from './team.ts';
import { staged, story } from './story.ts';
import { advanceRun, forgetRun, retryRun, runWith } from '../src/runner.ts';
import { addFactoryAt, attachWorkflowAt, factoryText, plantFactory } from '../testing.ts';
import { treeDir, writeTreeWiring } from '../src/factory/applied/applied.store.ts';
import { engineOf } from '../src/runtime-client.ts';
import { runHomeAt } from '../src/store-files/paths.store.ts';
import { frozenKey } from '../src/frozen/frozen-keys.ts';
import { keyspaceAt, keyspaceFile } from '../src/keyspace/keyspace.store.ts';
import { Effect } from 'effect';
import { main } from '../src/cli/main.ts';
import type { Env } from '../src/config/config.store.ts';
import { factsOf, typed as onHandler } from './typed.ts';
import type { Started } from '../src/start/commands.verb.ts';
import { COMMAND_WORDS } from 'objects';
import type { Place } from '../src/runner.ts';
import type { Engine } from '../src/cli/flags.ts';

const ROOT = scratch('wf-home-start-');
const ENV: Env = { ...process.env, WF_ROOT: ROOT, WF_VERIFY_REST: '1', WF_MAX_RUNS: '100' };
/**
 * A command line as a person types it: a verb the client holds (`objects`' `COMMAND_WORDS`) run on its entry's handler (`typed`), as the
 * api runs it; any other through this CLI's `main`.
 */
const typedOrMain = (argv: string[], e?: Engine, _demand?: unknown, place?: Place, env?: Env) =>
  (COMMAND_WORDS.some((w) => w.name === argv[0] || w.name.startsWith(`${argv[0]} `))
    ? onHandler(argv, e, undefined, place, env)
    : main(argv, e, undefined, place, env)) satisfies Promise<unknown>;
const stage = staged({ runWith, main: typedOrMain, engineOf, env: ENV });

/** Each task the stage's engine was filed, by id, as the run handed it. */
const filings = () => new Map(stage.board().specs.map((spec) => [spec.id, spec]));
/** The task filed for `step` of the run `id` now. */
const filedFor = (id: string, step: string) => filings().get(runRecord(ROOT, id).steps[step].taskId!)!;
/** One pass of the run `id`, on the stage's engine. */
const pass = (id: string) => stage.runWith(stage.board().e, advanceRun(runRecord(ROOT, id)));
/** What `nemia start` answers: what its handler answered, and the facts the client words (`StartedAnswer`). */
const started = async (argv: string[]) => factsOf((await stage.main(['start', ...argv])) as Started);

/** The `.claude.json` the harness keeps the trust of the factory `homed` in: its own harness folder's. */
const CONFIG_FILE = path.join(ROOT, 'factories', 'homed', 'harness', 'claude', '.claude.json');
const UNHOMED_FILE = path.join(ROOT, 'factories', 'unhomed', 'harness', 'claude', '.claude.json');
/** The `projects` the harness's file holds now, by folder. */
const projects = () =>
  (fs.existsSync(CONFIG_FILE) ? (JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8')).projects ?? {}) : {}) as Record<
    string,
    { hasTrustDialogAccepted?: boolean }
  >;
/** The `projects` the harness's file holds now, but the record of `dir`. */
const projectsBut = (dir: string) => {
  const all: Record<string, unknown> = projects();
  delete all[fs.realpathSync(dir)];
  return all;
};
/** Whether the harness's file trusts `dir`, by its own record. */
const trusts = (dir: string) => projects()[fs.realpathSync(dir)]?.hasTrustDialogAccepted === true;

/**
 * A factory `name` made from a template, whose tree holds a home (`home/CLAUDE.md`), its worked-on repository switched to load its
 * memory files, and a workflow `plain` of one step, implement: the repository and the workflow's folder.
 */
function homedFactory(name: string) {
  const team = teamCopy();
  const plain = path.join(team, 'plain');
  fs.mkdirSync(plain, { recursive: true });
  fs.writeFileSync(path.join(plain, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
  fs.writeFileSync(path.join(plain, 'implement.md'), '---\nkind: step\nplace: git\nagent: implementer\n---\nBuild what was asked.\n');
  const repo = fs.mkdtempSync(path.join(ROOT, 'repo-'));
  stage.place().world.repository(repo, { 'README.md': 'x\n' });
  addFactoryAt(ROOT, { name, volumes: [`${repo}:rw`] });
  attachWorkflowAt(ROOT, { factory: name, workflow: 'plain', repo: path.basename(repo) });
  const filed = JSON.parse(factoryText(ROOT, name) ?? '{}') as {
    volumes: Array<Record<string, unknown>>;
    workflows?: string[];
    hires?: Record<string, string>;
    workflowRepos?: Record<string, string>;
  };
  const { workflows = [], hires = {}, workflowRepos, ...rest } = filed;
  const tree = treeDir(ROOT, name);
  fs.mkdirSync(path.join(tree, 'home'), { recursive: true });
  fs.writeFileSync(path.join(tree, 'home', 'CLAUDE.md'), '# Where you stand\n');
  writeTreeWiring(ROOT, name, { workflows, hires, ...(workflowRepos === undefined ? {} : { workflowRepos }) });
  const template = { source: scratch('wf-home-template-'), version: '1.0.0', params: {} };
  plantFactory(ROOT, name, `${JSON.stringify({ ...rest, template, volumes: filed.volumes.map((v) => ({ ...v, claudeMd: true })) })}\n`);
  return { repo, plain };
}

test('a factory whose home holds files nobody owns starts as before, and its run keeps its copy whatever is then taken out of the home', async () => {
  const { repo, plain } = homedFactory('unowned');
  const inTree = path.join(treeDir(ROOT, 'unowned'), 'home');
  const files = {
    '.claude/settings.json': '{}\n',
    '.mcp.json': '{"mcpServers":{}}\n',
    '.claude/skills/draw/SKILL.md': '---\nname: draw\n---\n',
  };
  for (const [file, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(inTree, file)), { recursive: true });
    fs.writeFileSync(path.join(inTree, file), text);
  }
  const { id } = await started(['build it', '--workflows', plain, '--factory', 'unowned', '--repo', repo]);
  for (const file of Object.keys(files)) fs.rmSync(path.join(inTree, file));
  const home = runHomeAt(ROOT, runRecord(ROOT, id)) ?? assert.fail('the run has a home');
  for (const [file, text] of Object.entries(files)) assert.equal(fs.readFileSync(path.join(home, file), 'utf8'), text);
});

describe('a run of a factory with a home: frozen at start, its switches recorded, and every filing of a step started in the home kept in the store', () => {
  let repo = '';
  let plain = '';
  beforeAll(() => {
    const t = teardowns();
    ({ repo, plain } = homedFactory('homed'));
    return t.end;
  });
  const s = story(test);
  let id = '';
  let home = '';
  s.test("nemia start keeps the factory's home once in the store and records it, with the switches of the volume it works on", async () => {
    id = (await started(['build it', '--workflows', plain, '--factory', 'homed', '--repo', repo])).id;
    const run = runRecord(ROOT, id);
    assert.equal(typeof run.frozenHome, 'string', 'the digest of the home is recorded');
    assert.equal(run.homeFiles, undefined, 'no copy of its own is named');
    const own = path.join(ROOT, 'runs', id);
    const held = fs.existsSync(own) ? fs.readdirSync(own) : [];
    assert.deepEqual(
      held.filter((name) => !['artifacts', 'inputs', 'work'].includes(name)),
      [],
      `the run's own folder holds home content: ${held.join(', ')}`,
    );
    const keyspace = await Effect.runPromise(keyspaceAt(keyspaceFile(ROOT)));
    const deleted = await Effect.runPromise(
      Effect.result(keyspace.docWrite(frozenKey(run.frozenHome!), { verb: 'delete', expected: null, value: '' })),
    );
    assert.ok(deleted._tag === 'Failure' && deleted.failure.refusal === 'referenced', 'the keyspace refuses to delete a home a run names');
    home = runHomeAt(ROOT, run)!;
    assert.equal(fs.statSync(home).mode & 0o222, 0, 'the home is read-only');
    assert.equal(fs.readFileSync(path.join(home, 'CLAUDE.md'), 'utf8'), '# Where you stand\n');
    assert.deepEqual(run.worked, { claudeMd: true });
  });
  s.test("the start trusts the run's home by its own record, so the allow rules of its settings apply", () => {
    assert.ok(trusts(home), `the harness's file trusts ${home}: ${JSON.stringify(projects())}`);
  });
  s.test('a record taken out of the file by hand is given again by the first filing, and implement is filed', async () => {
    fs.writeFileSync(CONFIG_FILE, `${JSON.stringify({ projects: projectsBut(home) })}\n`);
    assert.equal(trusts(home), false);
    await pass(id);
    assert.ok(trusts(home), 'the filing trusted the home again');
    assert.ok(filedFor(id, 'implement'), 'and filed the step');
  });
  s.test("implement's first filing starts its session in the home, its workspace added beside it, writable", () => {
    const first = filedFor(id, 'implement');
    assert.equal(first.cwd, home);
    const workspace = runRecord(ROOT, id).steps.implement.workspace ?? runRecord(ROOT, id).workspace;
    assert.deepEqual((first.config?.mounts as unknown[] | undefined)?.[0], { path: workspace, readOnly: false, ruled: true });
  });
  s.test('a try of implement starts its session in the home again', async () => {
    const b = stage.board();
    b.settle(`${id}-implement`, 'failed');
    await pass(id);
    await stage.runWith(b.e, retryRun(id, 'implement', { mode: 'fresh' }));
    await pass(id);
    const tried = filedFor(id, 'implement');
    assert.notEqual(tried.id, `${id}-implement`, 'a try is filed');
    assert.equal(tried.cwd, home);
  });
  s.test(
    "REFUSED: a harness's file that does not read leaves the next try unfiled, with a note naming it; mended, the next pass files it",
    async () => {
      const b = stage.board();
      const before = runRecord(ROOT, id).steps.implement.taskId;
      b.settle(before!, 'failed');
      await pass(id);
      const others = projectsBut(home);
      fs.writeFileSync(CONFIG_FILE, '{');
      await stage.runWith(b.e, retryRun(id, 'implement', { mode: 'fresh' }));
      const count = b.specs.length;
      const refused = await pass(id);
      assert.equal(stage.board().specs.length, count, 'the try is not filed');
      assert.ok(
        refused.notes.some((note) => note.startsWith('implement: not filed') && note.includes(CONFIG_FILE)),
        `a note names the file: ${JSON.stringify(refused.notes)}`,
      );
      assert.equal(fs.readFileSync(CONFIG_FILE, 'utf8'), '{', 'and the file is left as it is');
      fs.writeFileSync(CONFIG_FILE, `${JSON.stringify({ projects: others })}\n`);
      await pass(id);
      assert.notEqual(runRecord(ROOT, id).steps.implement.taskId, before, 'the try is filed once the file reads');
      assert.equal(filedFor(id, 'implement').cwd, home);
      assert.ok(trusts(home), 'and the home trusted again');
    },
  );
  s.test('nemia delete runs leaves the home and its trust to the sweep, which takes them back with the content', async () => {
    const b = stage.board();
    const now = runRecord(ROOT, id).steps.implement.taskId;
    b.settle(now!, 'failed');
    await pass(id);
    await stage.runWith(b.e, forgetRun(id));
    assert.ok(fs.existsSync(home), 'the home is kept: another run may name it');
    assert.ok(trusts(home), 'and stays trusted while it is');
  });
});

describe("a start whose run's home cannot be trusted is refused, and leaves no run", () => {
  let repo = '';
  let plain = '';
  beforeAll(() => {
    const t = teardowns();
    ({ repo, plain } = homedFactory('unhomed'));
    return t.end;
  });
  test("REFUSED: a harness's file that does not read refuses the start Invalid, naming the file, and nothing is started", async () => {
    const kept = fs.existsSync(UNHOMED_FILE) ? fs.readFileSync(UNHOMED_FILE, 'utf8') : undefined;
    const runs = () => [...runFolderNames(ROOT), ...runIds(ROOT)].sort();
    const before = runs();
    fs.mkdirSync(path.dirname(UNHOMED_FILE), { recursive: true });
    fs.writeFileSync(UNHOMED_FILE, '[]');
    try {
      await assert.rejects(started(['build it', '--workflows', plain, '--factory', 'unhomed', '--repo', repo]), (err: unknown) => {
        const refused = err as Error & { _tag?: string; exitCode?: number };
        assert.equal(refused._tag, 'Invalid');
        assert.equal(refused.exitCode, 2);
        assert.deepEqual(
          (refused as { details?: { causes?: { reason: string; field?: string }[] } }).details?.causes?.map(({ reason, field }) => [
            reason,
            field,
          ]),
          [['Untrusted', undefined]],
        );
        return true;
      });
      assert.deepEqual(runs(), before, 'no run record and no run folder is left');
      assert.equal(fs.readFileSync(UNHOMED_FILE, 'utf8'), '[]', "the harness's file is left as it is");
    } finally {
      if (kept === undefined) fs.rmSync(UNHOMED_FILE, { force: true });
      else fs.writeFileSync(UNHOMED_FILE, kept);
    }
  });
});
