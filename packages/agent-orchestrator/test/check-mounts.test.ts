/**
 * The mounts of what a run files beside its sessions, on a person's stories: a step's check, a script condition and a command node are each
 * filed the files their environment names, read-only, their artifacts folder, written, a volume of the factory and what the run's place
 * says the workspace needs besides itself; and each waits for the next pass while the place has not said.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { scratch } from 'test-kit/scratch';
import { rewriteRun, runRecord } from '../testing.ts';
import type { Env } from '../src/config/config.store.ts';
import { PlaceService } from '../src/place/place.store.ts';
import { advanceRun, retryRun, runWith, startRun } from '../src/runner.ts';
import { engineOf } from '../src/runtime-client.ts';
import { placeOver, unreadBy } from './place-over.ts';
import { staged, story } from './story.ts';
import { teamCopy } from './team.ts';
import { told } from './typed.ts';

const ROOT = scratch('wf-check-mounts-');
fs.mkdirSync(path.join(ROOT, 'runs'), { recursive: true });
const ENV: Env = { ...process.env, WF_ROOT: ROOT, WF_MAX_CONCURRENT: undefined, WF_MAX_RUNS: undefined, WF_DEFAULT_FACTORY_STARTS: '1' };
const stage = staged({ runWith, main: told, engineOf, env: ENV });

const SIGNED = { outcome: 'done', summary: 'did it', artifacts: [], needs: null };
const SHARED = '/code/app/.git';
/** Where the machine has what a session finds at `SHARED`. */
const LAID = '/code/app/.git/laid';
const VOLUME = '/shared/cache';

type Filed = { env: Record<string, string>; mounts: { path: string; readOnly: boolean; backendOnly?: true; from?: string }[] };

/** plan, which a check judges, then the script condition `pick` over web and docs, then the command node `note` after web. */
const folder = () => {
  const dir = path.join(teamCopy(), 'mounted');
  fs.mkdirSync(dir);
  const files = {
    'WORKFLOW.md': '---\ndescription: A test workflow.\n---\n',
    'plan.md': '---\nkind: step\nplace: git\ncheck: npm test\n---\nPlan.\n',
    'pick.md': '---\nkind: condition\nplace: git\nafter: plan\nroutes: { web: web, docs: docs }\nroute: { script: pick.ts }\n---\nPick.\n',
    'web.md': '---\nkind: step\nplace: git\n---\nWeb.\n',
    'docs.md': '---\nkind: step\nplace: git\n---\nDocs.\n',
    'note.md': '---\nkind: command\nafter: web\nplace: git\nagent: reviewer\nrun: node note.ts\n---\n',
    'pick.ts': '',
  };
  for (const [name, text] of Object.entries(files)) fs.writeFileSync(path.join(dir, name), text);
  return dir;
};

/** A pass over the run `id` whose place answers `beside` as `answer`. */
const pass = (id: string, answer: NonNullable<Parameters<typeof placeOver>[1]['beside']>) =>
  stage.runWith(
    stage.board().e,
    advanceRun(runRecord(ROOT, id)).pipe(Effect.provide(PlaceService.layer(placeOver(stage.place().place, { beside: answer })))),
  );
const heard = (id: string) => pass(id, () => ({ answer: { beside: [{ path: SHARED, access: 'write', from: LAID }] } }));

/** The task `taskId` is filed only on the pass that hears the place: what it was filed with. */
const filedOnceHeard = async (id: string, taskId: string) => {
  const step = taskId.slice(id.length + 1).split('-')[0] ?? '';
  for (const outcome of [{ refused: 'no such folder' }, unreadBy('beside', 'fatal: broke')]) {
    const { notes } = await pass(id, () => outcome);
    assert.equal(stage.board().tasks.has(taskId), false, `${taskId} waits for the place`);
    assert.ok(
      notes.some((n) => n.startsWith(`${step}: `)),
      notes.join('\n'),
    );
  }
  await heard(id);
  const spec = stage.board().tasks.get(taskId)?.spec;
  assert.ok(spec, `${taskId} is filed: ${[...stage.board().tasks.keys()].join(', ')}`);
  return spec.config as Filed;
};

/** What every one of the three is mounted: the variables of `reads` read-only, its artifacts, the volume and the shared folder written. */
const holds = ({ env, mounts }: Filed, reads: readonly string[]) => {
  const at = (readOnly: boolean) => mounts.filter((m) => m.readOnly === readOnly).map((m) => m.path);
  assert.deepEqual(
    at(true),
    reads.map((name) => env[name]),
  );
  assert.deepEqual(at(false), [env.WF_ARTIFACTS, VOLUME, SHARED]);
  assert.ok(mounts.every((m) => m.backendOnly && path.isAbsolute(m.path)));
  assert.deepEqual(
    mounts.flatMap((m) => (m.from === undefined ? [] : [[m.path, m.from]])),
    [[SHARED, LAID]],
  );
};

describe('a check, a script condition and a command node are filed once the place has said what the workspace needs, and mounted it', () => {
  const s = story(test);
  let id = '';
  s.test("a step's check", async () => {
    const repo = fs.mkdtempSync(path.join(ROOT, 'repo-'));
    stage.place().world.repository(repo, {});
    id = (await stage.runPlaced(startRun({ brief: 'route it', repo, workflowDir: folder() }))).id;
    rewriteRun(ROOT, { ...runRecord(ROOT, id), volumes: [{ path: VOLUME, readOnly: false }] });
    await heard(id);
    stage.board().settle(`${id}-plan`, 'succeeded', SIGNED);
    holds(await filedOnceHeard(id, `${id}-plan-check`), ['WF_CLOSEOUT', 'WF_WORKFLOW_FILES']);
  });
  s.test('a script condition, which is filed no session while it waits', async () => {
    stage.board().end(`${id}-plan-check`, 'succeeded', { exitCode: 0 });
    holds(await filedOnceHeard(id, `${id}-pick`), ['WF_WORKFLOW_FILES']);
  });
  s.test('a command node, which reads the files of the step before it too', async () => {
    stage.board().end(`${id}-pick`, 'succeeded', { exitCode: 0, terminationMessage: '{"route":"web"}' });
    await heard(id);
    stage.board().settle(`${id}-web`, 'succeeded', SIGNED);
    holds(await filedOnceHeard(id, `${id}-note`), ['WF_CLOSEOUT', 'WF_WORKFLOW_FILES', 'WF_PARENT_ARTIFACTS']);
  });
  s.test('a command node tried again', async () => {
    stage.board().end(`${id}-note`, 'failed', { exitCode: 1 });
    await heard(id);
    await stage.runWith(stage.board().e, retryRun(id, 'note', { mode: 'fresh' }));
    holds(await filedOnceHeard(id, `${id}-note-try2`), ['WF_CLOSEOUT', 'WF_WORKFLOW_FILES', 'WF_PARENT_ARTIFACTS']);
  });
});
