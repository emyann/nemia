/**
 * An add-on detached under a run in flight, told as one story over a scratch store: a factory that follows revisions, made from the
 * tests' team with the add-on `notary`, which inserts a command node running a script it carries; a run started on it, whose step before
 * the node signs off; the add-on detached by `nemia factory upgrade --detach` and the controller's pass; and the node, filed after, still
 * told a folder its script is in, though the run's own carried folder has moved to one without it.
 *
 * What a kept step reads after any move is `contracts/step-folders.contract.ts`'s; the same of an edited workflow is `revisions.test.ts`.
 */
import { beforeAll, describe, test, vi } from 'vitest';
import { teardowns } from 'test-kit/checkpoints';
import { scratch } from 'test-kit/scratch';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { stringify } from 'yaml';
import { Effect } from 'effect';
import { readFactoryAt, runRecord } from '../testing.ts';
import type { Env } from '../src/config/config.store.ts';
import { frozenDir } from '../src/store-files/paths.store.ts';
import { treeDir } from '../src/factory/applied/applied.store.ts';
import { advanceRun, stepBringerLayer } from '../src/runner.ts';
import { engineOf, runWith } from '../src/runtime-client.ts';
import { factoryTyped } from './factory-typed.ts';
import { followed } from './factory-planted.ts';
import { staged, story } from './story.ts';
import { teamCopy } from './team.ts';
import { templated as programsAt } from './templated.ts';
import type { StartedAnswer } from './typed.ts';

const ROOT = scratch('wf-add-on-detached-');
const ENV: Env = { ...process.env, WF_ROOT: ROOT };
const { exportTemplate, reconciled } = programsAt(ROOT);
const stage = staged({ runWith, main: factoryTyped, engineOf, env: ENV });

/** The script the add-on carries, and the node's line that runs it. */
const SCRIPT = 'sign.ts';
const LINE = `node "$WF_CARRIED_FILES/${SCRIPT}"`;

/** Each file of `files` written under `dir`, its folders made. */
function put(dir: string, files: Readonly<Record<string, string>>) {
  for (const [file, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.writeFileSync(path.join(dir, file), text);
  }
}

/** A template of two steps, `implement` then `ship`, that carries a script of its own. */
function template() {
  const repo = scratch('wf-add-on-detached-repo-');
  fs.renameSync(teamCopy(), path.join(repo, 'workflows'));
  fs.rmSync(path.join(repo, 'workflows/dev/review.md'));
  put(path.join(repo, 'workflows/dev'), {
    'implement.md': '---\nkind: step\nplace: git\nagent: implementer\n---\nBuild it.\n',
    'ship.md': '---\nkind: step\nafter: implement\nplace: git\nagent: shipper\n---\nShip it.\n',
  });
  stage.place().world.repository(repo, {});
  stage.place().world.commit(repo, 'base');
  const dir = path.join(scratch('wf-add-on-detached-template-'), 'team');
  exportTemplate({ dir, from: repo });
  put(dir, { 'carried/shared.ts': 'export {};\n' });
  return { dir, repo };
}

/** The add-on `notary`: the command node `sign` before the team's ship, and the script it runs, or the `files` it carries instead. */
function notary(files: Readonly<Record<string, string>> = { [`carried/${SCRIPT}`]: 'console.log("signed");\n' }) {
  const dir = path.join(scratch('wf-add-on-detached-own-'), 'notary');
  put(dir, {
    'nemia.yaml': stringify({
      apiVersion: 'nemia.dev/v1alpha1',
      kind: 'AddOn',
      metadata: { name: 'notary', description: 'Signs a change before it ships.' },
      spec: {
        version: '1.0.0',
        needs: { template: { name: 'team', version: '>=0.1' } },
        insert: [{ workflow: ['dev'], node: 'sign', before: 'ship' }],
        hires: { 'dev/sign': 'shipper' },
      },
    }),
    'steps/sign.md': `---\nkind: command\nplace: git\nrun: ${LINE}\n---\n`,
    ...files,
  });
  return dir;
}

/** The upgrade `words` of the factory `factory`, previewed, filed with the plan it printed, and applied by a pass of the controller. */
async function upgraded(factory: string, ...words: string[]) {
  const upgrade = ['factory', 'upgrade', factory, ...words];
  const plan = (await stage.main([...upgrade, '--dry-run'])) as { next: { digest: string } };
  await stage.main([...upgrade, '--plan', plan.next.digest]);
  await applied(factory);
}

/** One pass of the factory controller over the factory `name`. */
const applied = (name: string) => reconciled(readFactoryAt(ROOT, name) as Parameters<typeof reconciled>[0]);

/** The factory `name` made from the tests' team with the add-on at `addOn`, and a run started on it whose first step has signed off. */
async function signedOff(name: string, addOn: string) {
  const { dir, repo } = template();
  await stage.main(['factory', 'add', name, '--template', dir, '--volume', `${repo}:rw`]);
  await applied(name);
  await upgraded(name, '--add-on', addOn);
  followed(ROOT, name, 'follow');
  const { id } = (await stage.main(['start', 'Cache the views', '--factory', name, '--workflows', 'dev'])) as StartedAnswer;
  await advance(id);
  stage.board().settle(`${id}-implement`, 'succeeded', { outcome: 'done', summary: 'did it', artifacts: [], needs: null });
  return id;
}

/** One pass of the tick over the run `id`, given what names a step's add-on, as the api's app gives it. */
const advance = (id: string) => stage.runWith(stage.board().e, advanceRun(runRecord(ROOT, id)).pipe(Effect.provide(stepBringerLayer)));

describe('an add-on detached under a run in flight: the step it brought still finds its script', () => {
  const s = story(test);
  let run = '';
  const record = () => runRecord(ROOT, run);
  const inCarried = (hex: string | undefined) => fs.existsSync(path.join(frozenDir(ROOT, String(hex)), SCRIPT));
  beforeAll(() => {
    vi.spyOn(console, 'log');
    return teardowns().end;
  });
  s.test('a run starts on a factory that has the add-on, and the step before its node signs off', async () => {
    run = await signedOff('crew', notary());
    assert.deepEqual(Object.keys(record().steps), ['implement', 'sign', 'ship']);
    assert.ok(inCarried(record().carriedFiles), 'the run froze the script with the add-on in');
  });
  s.test('the add-on is detached: its step and its script leave the factory', async () => {
    await upgraded('crew', '--detach', 'notary');
    assert.equal(fs.existsSync(path.join(treeDir(ROOT, 'crew'), 'workflows/dev/sign.md')), false);
    assert.equal(fs.existsSync(path.join(treeDir(ROOT, 'crew'), 'workflows/carried', SCRIPT)), false);
  });
  s.test('the run takes the files as they are now, and its node is filed on the folder its script is in', async () => {
    for (let passes = 0; passes < 3 && !record().steps.sign?.taskId; passes += 1) await advance(run);
    assert.equal(inCarried(record().carriedFiles), false, "the run's own carried folder has moved to one without the script");
    const filed = stage.board().tasks.get(`${run}-sign`)?.spec ?? assert.fail('the node is filed');
    assert.equal(filed.brief, LINE);
    const told = String(filed.config?.env?.WF_CARRIED_FILES);
    assert.ok(fs.existsSync(path.join(told, SCRIPT)), 'the folder it is told holds its script');
    assert.ok(
      filed.config?.mounts?.some((m) => m.path === told),
      'and is mounted',
    );
  });
});

test('a node whose add-on ships no script for it is filed with a line that names the script and the add-on', async () => {
  vi.spyOn(console, 'log');
  const run = await signedOff('lacking', notary({}));
  await advance(run);
  const command = stage.board().tasks.get(`${run}-sign`)?.spec.config?.command?.at(-1) ?? assert.fail('the node is filed');
  assert.ok(command.endsWith(LINE), 'its own line runs');
  assert.ok(command.includes(SCRIPT) && command.includes('add-on notary'), command);
});
