/**
 * What a run freezes is kept once in the store, under the digest of its content (`frozen/<hex>`, `/registry/frozen/<hex>`), and its record
 * points to it: a start and a refresh write nothing under `runs/<id>/` but artifacts, inputs, work and home, so a per-run copy cannot come
 * back; two runs of one workflow share one folder per content; the keyspace refuses to delete content a run names; and a refresh writes
 * new content under a new digest, leaves the old as it was, and moves the run's pointers to the new key.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { scratch } from 'test-kit/scratch';
import { staged } from './story.ts';
import { agentDirOf, attachWorkflowAt, plantFactory, runRecord } from '../testing.ts';
import { advanceRun, startRun, runWith as runEngine } from '../src/runner.ts';
import { refreshRun } from '../src/revisions/pin.verb.ts';
import { engineOf } from '../src/runtime-client.ts';
import { main } from '../src/cli/main.ts';
import { keyspaceAt, keyspaceFile } from '../src/keyspace/keyspace.store.ts';
import { frozenKey } from '../src/frozen/frozen-keys.ts';
import { frozenDir } from '../src/record/places.store.ts';
import type { Env } from '../src/config/config.store.ts';

const ROOT = scratch('wf-frozen-store-');
const ENV: Env = { ...process.env, WF_ROOT: ROOT, WF_MAX_CONCURRENT: undefined, WF_MAX_RUNS: undefined };
const stage = staged({ runWith: runEngine, main, engineOf, env: ENV });
const { runWith, runPlaced } = stage;

/** The folders a run may hold of its own: what it makes, what it is given, and its home. */
const OWN = ['artifacts', 'home', 'inputs', 'work'];

let teams = 0;

/** A workflow of one step `build` with a carried folder beside it, its agent and its skill, each named for the team. */
function team(note = "The step's own note.") {
  teams += 1;
  const name = `team-${teams}`;
  const [agent, skill] = [`builder-${teams}`, `build-a-thing-${teams}`];
  const dir = path.join(ROOT, 'workflows', name);
  fs.mkdirSync(path.join(ROOT, 'workflows', 'agents'), { recursive: true });
  fs.mkdirSync(path.join(ROOT, 'workflows', 'skills', skill), { recursive: true });
  fs.mkdirSync(path.join(ROOT, 'workflows', 'carried'), { recursive: true });
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(ROOT, 'workflows', 'carried', 'helper.ts'), `export const team = ${teams};\n`);
  fs.writeFileSync(path.join(dir, 'WORKFLOW.md'), '---\ndescription: A test workflow.\n---\n');
  fs.writeFileSync(path.join(dir, 'build.md'), `---\nplace: git\nagent: ${agent}\n---\n${note}\n`);
  const agentFile = path.join(ROOT, 'workflows', 'agents', `${agent}.md`);
  fs.writeFileSync(agentFile, `---\nskills: ${skill}\n---\nYou build.\n`);
  fs.writeFileSync(
    path.join(ROOT, 'workflows', 'skills', skill, 'SKILL.md'),
    `---\nname: ${skill}\ndescription: Use this when a thing is to be built.\n---\nHow to build a thing.\n`,
  );
  return { dir, agent, skill, agentFile };
}

/** A repository with one commit, so `nemia start` has a base to record. */
const aRepo = () => {
  const repo = fs.mkdtempSync(path.join(ROOT, 'repo-'));
  stage.place().world.repository(repo, {});
  return repo;
};

const started = (dir: string) => runPlaced(startRun({ brief: 'build a thing', repo: aRepo(), workflowDir: dir, isolate: false }));

/** What the keyspace says of deleting `key`: the refusal's name, or `deleted` where it was. */
const deleting = async (key: string) => {
  const keyspace = await Effect.runPromise(keyspaceAt(keyspaceFile(ROOT)));
  const result = await Effect.runPromise(Effect.result(keyspace.write(key, { verb: 'delete', expected: null, value: '' })));
  return result._tag === 'Success' ? 'deleted' : result.failure.refusal;
};

/** Every file under `dir` with its bytes, by its path from it. */
const filesOf = (dir: string) =>
  Object.fromEntries(
    (fs.readdirSync(dir, { recursive: true }) as string[])
      .filter((p) => fs.statSync(path.join(dir, p)).isFile())
      .sort()
      .map((p) => [p, fs.readFileSync(path.join(dir, p), 'utf8')]),
  );

describe('frozen content is kept once, and a run points to it', () => {
  test('a start, a pass and a refresh write nothing under runs/<id>/ but artifacts, inputs, work and home', async () => {
    const t = team();
    const run = await started(t.dir);
    const b = stage.board();
    await runWith(b.e, advanceRun(runRecord(ROOT, run.id)));
    fs.writeFileSync(t.agentFile, `---\nskills: ${t.skill}\n---\nYou build it differently.\n`);
    await runPlaced(refreshRun(run.id));
    await runWith(b.e, advanceRun(runRecord(ROOT, run.id)));
    const held = fs.readdirSync(path.join(ROOT, 'runs', run.id));
    assert.deepEqual(
      held.filter((name) => !OWN.includes(name)),
      [],
      `a run's own folder holds a copy: ${held.join(', ')}`,
    );
    const record = runRecord(ROOT, run.id);
    assert.ok(record.workflowFiles && record.carriedFiles && record.agentFiles?.build, 'the record names what it froze by digest');
  });
  test('two runs of one workflow share one folder per content, each record pointing to it: the keyspace refuses to delete it', async () => {
    const t = team();
    const [first, second] = [await started(t.dir), await started(t.dir)];
    const [a, b] = [runRecord(ROOT, first.id), runRecord(ROOT, second.id)];
    assert.equal(a.workflowFiles, b.workflowFiles);
    assert.equal(a.carriedFiles, b.carriedFiles);
    assert.equal(a.agentFiles?.build, b.agentFiles?.build);
    for (const hex of [a.workflowFiles, a.carriedFiles, a.agentFiles?.build])
      assert.equal(await deleting(frozenKey(hex ?? assert.fail('named'))), 'referenced', 'a live run names it');
    assert.ok(fs.readdirSync(frozenDir(ROOT)).length >= 3, 'each content has its folder');
  });
  test('a run on a volume whose dependencies ship skills keeps their plugin once in the store, and its folder holds no copy of it', async () => {
    const t = team();
    const repo = aRepo();
    fs.mkdirSync(path.join(repo, 'deps', 'pkg', 'skills', 'dep-x'), { recursive: true });
    fs.writeFileSync(path.join(repo, 'deps', 'pkg', 'skills', 'dep-x', 'SKILL.md'), '---\nname: dep-x\ndescription: Does x.\n---\nBody.\n');
    plantFactory(
      ROOT,
      'depfac',
      JSON.stringify({
        name: 'depfac',
        volumes: [{ path: repo, readOnly: false, dependencySkills: ['deps/*/skills/*'] }],
        workflows: [],
        hires: {},
        schedules: {},
        instruction: { store: true },
      }),
    );
    attachWorkflowAt(ROOT, { factory: 'depfac', workflow: path.basename(t.dir) });
    const run = await runPlaced(startRun({ brief: 'build a thing', repo, workflowDir: t.dir, factory: 'depfac', isolate: false }));
    const kept = runRecord(ROOT, run.id).dependencyFiles ?? assert.fail('the record names the dependencies plugin');
    assert.ok(fs.existsSync(path.join(frozenDir(ROOT, kept), 'skills', 'dep-x', 'SKILL.md')), 'the plugin is kept in the store');
    assert.equal(await deleting(frozenKey(kept)), 'referenced', 'the record points to it');
    assert.equal(fs.existsSync(path.join(ROOT, 'runs', run.id, 'dependencies')), false, 'no copy under the run');
  });
  test('a refresh keeps new content under a new digest and leaves the old as it was; the pointers move with it', async () => {
    const t = team();
    const run = await started(t.dir);
    const b = stage.board();
    await runWith(b.e, advanceRun(runRecord(ROOT, run.id)));
    b.end(`${run.id}-build`, 'failed');
    const was = runRecord(ROOT, run.id).agentFiles?.build ?? assert.fail('rendered');
    const oldDir = frozenDir(ROOT, was);
    const [before, mtime] = [filesOf(oldDir), fs.statSync(oldDir).mtimeMs];
    fs.writeFileSync(t.agentFile, `---\nskills: ${t.skill}\n---\nYou build it differently.\n`);
    await runPlaced(refreshRun(run.id));
    await runWith(b.e, advanceRun(runRecord(ROOT, run.id)));
    const now = runRecord(ROOT, run.id).agentFiles?.build ?? assert.fail('rendered again');
    assert.notEqual(now, was, 'new content is a new digest');
    assert.deepEqual(filesOf(oldDir), before, 'the old folder is as it was');
    assert.equal(fs.statSync(oldDir).mtimeMs, mtime);
    assert.match(fs.readFileSync(path.join(agentDirOf(ROOT, run.id, 'build'), 'prompt.md'), 'utf8'), /You build it differently/);
    assert.equal(await deleting(frozenKey(now)), 'referenced', 'the record points to the new key');
    assert.equal(await deleting(frozenKey(was)), 'deleted', 'and no longer to the old');
  });
});
