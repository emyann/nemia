/**
 * A setting only a workflow the factory offers declares, held by a factory made from a template that declares none of the name: rendered
 * by the controller, carried by an upgrade, set by a proposal and read by the workflow, a builtin's and one a person added to the tree
 * alike; a name nothing declares refused where it is given and dropped where it is carried. What becomes of one name is proved by
 * contracts/setting-render.contract.ts; here is that each verb asks it, with the declarations of the workflows it offers. Kinds, reasons,
 * fields and values are asserted, never a sentence.
 */
import { describe, test, vi } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import type { ProposedObject, StatusDetails } from 'objects';
import { parse, stringify } from 'yaml';
import { scratch } from 'test-kit/scratch';
import { setKey } from '../../../test/step-key.ts';
import { staged } from '../../../test/story.ts';
import { teamCopy } from '../../../test/team.ts';
import { templated } from '../../../test/templated.ts';
import { told } from '../../../test/typed.ts';
import { readFactoryAt } from '../../../testing.ts';
import { approveProgram } from '../../approval/approve.verb.ts';
import { OWNER } from '../../caller/caller.ts';
import type { Env } from '../../config/config.store.ts';
import { StoreRoot } from '../../config/root.store.ts';
import { workflowDirAt } from '../../folder/folder.store.ts';
import { currentOf } from '../../propose/current.verb.ts';
import { proposeProgram } from '../../propose/propose.verb.ts';
import { runWith } from '../../runner.ts';
import { engineOf } from '../../runtime-client.ts';
import type { SettingsHeld } from '../../setting/setting.ts';
import { WorkflowDoor } from '../../workflows/workflows.store.ts';
import { factoryDraftIn } from '../../workflows/workflows.verb.ts';
import { FactoryDoor, filedFactory } from '../door/factories.store.ts';
import { offeredDirs } from '../settings/declared.verb.ts';
import { treeDir } from './applied.store.ts';

const ROOT = scratch('wf-offered-settings-');
const ENV: Env = { ...process.env, WF_ROOT: ROOT };
const PLACE = { home: ROOT };
const stage = staged({ runWith, main: told, engineOf, env: ENV });
const { exportTemplate, reconciled } = templated(ROOT);

/** A program run over this test's engine, place and store. */
const run = <A, E>(program: Effect.Effect<A, E, any>) =>
  stage.runWith(stage.board().e, program.pipe(Effect.provideService(StoreRoot, ROOT))) satisfies Promise<A>;

/** The manifest of the template or the add-on `dir`, its spec changed by `change`. */
function manifest(dir: string, change: (spec: Record<string, any>) => void) {
  const file = path.join(dir, 'nemia.yaml');
  const doc = parse(fs.readFileSync(file, 'utf8'));
  change(doc.spec);
  fs.writeFileSync(file, stringify(doc, { lineWidth: 0 }));
}

/** The template `dir` moved to 0.2.0, its review step's rounds changed. */
function released(dir: string) {
  manifest(dir, (spec) => {
    spec.version = '0.2.0';
  });
  setKey(dir, 'workflows/dev/review.md', 'rounds', '5');
}

/** A repository holding the tests' team as its workflows, in one commit. */
function repository() {
  const repo = scratch('wf-offered-settings-repo-');
  fs.renameSync(teamCopy(), path.join(repo, 'workflows'));
  stage.place().world.repository(repo, {});
  stage.place().world.commit(repo, 'base');
  return repo;
}

/** A factory `name` filed with `sets` from the tests' team, its page declaring `budget`, its manifest `settings`: its template's folder. */
async function filed(name: string, settings: Record<string, unknown> = {}, sets: readonly string[] = []) {
  vi.spyOn(console, 'log');
  const repo = repository();
  const dir = path.join(scratch('wf-offered-settings-template-'), 'team');
  exportTemplate({ dir, from: repo });
  manifest(dir, (spec) => {
    spec.settings = settings;
  });
  setKey(dir, 'workflows/dev/WORKFLOW.md', 'settings', '{ budget: { type: number, description: Dollars for a review., default: 7 } }');
  await stage.main(['factory', 'add', name, '--template', dir, '--volume', `${repo}:rw`, ...sets.flatMap((set) => ['--set', set])]);
  return dir;
}

/** The settings the factory `name` holds. */
const settingsOf = (name: string) => readFactoryAt(ROOT, name).settings;

/** The factory `name` holding exactly `settings`, as a person's edit of its file leaves it. */
const holding = (name: string, settings: SettingsHeld) =>
  run(
    Effect.gen(function* () {
      const record = yield* filedFactory(name, 'upgrade');
      yield* (yield* FactoryDoor).factories.rewrite({ ...record, settings });
    }),
  );

/** One pass of the factory controller over the factory `name`: its `Applied` condition's status and reason. */
async function applied(name: string) {
  const { conditions } = await reconciled(readFactoryAt(ROOT, name) as Parameters<typeof reconciled>[0]);
  const found = conditions.find((one) => one.type === 'Applied');
  return [found?.status, found?.reason];
}

/** The kind of the refusal `failed` is rejected with, and its first cause's reason and field. */
async function refusalOf(failed: Promise<unknown>) {
  const err = (await failed.then(
    () => assert.fail('nothing was refused'),
    (thrown: unknown) => thrown,
  )) as { _tag: string; details?: StatusDetails };
  const cause = err.details?.causes?.[0];
  return [err._tag, cause?.reason, cause?.field];
}

/** The upgrade `words` of the factory `name` previewed, then filed by the plan it printed: the settings the preview says it drops. */
async function upgraded(name: string, ...words: string[]) {
  const { next } = (await stage.main(['factory', 'upgrade', name, ...words, '--dry-run'])) as {
    next: { digest: string; dropped: readonly string[] };
  };
  await stage.main(['factory', 'upgrade', name, ...words, '--plan', next.digest]);
  return next.dropped;
}

/** The proposal of `settings` for the factory `name`, at the version it is at now. */
async function proposed(name: string, settings: Record<string, unknown>) {
  const now = await run(currentOf(PLACE, name, 'Factory', name));
  const object = {
    kind: 'Factory',
    metadata: { name, resourceVersion: now.version ?? undefined },
    spec: { settings },
  } satisfies ProposedObject;
  return run(proposeProgram(OWNER, name, { title: 'A setting', objects: [object] }, PLACE));
}

/** Where a refusal of the setting `key` of the factory `name` points. */
const fieldOf = (name: string, key: string) => `spec.objects[Factory/${name}].spec.settings.${key}`;

describe("a builtin workflow's setting, held by a factory whose template does not declare it", () => {
  test('the first pass renders it, with no tree yet, and so does the next', async () => {
    await filed('held');
    await holding('held', { budget: 7, keptSkills: 'grilling' });
    assert.deepEqual(await applied('held'), ['True', 'Rendered']);
    assert.deepEqual(await applied('held'), ['True', 'Rendered']);
    assert.deepEqual(settingsOf('held'), { budget: 7, keptSkills: 'grilling' });
  });

  test('an upgrade keeps it, drops it from no preview, and writes no default of one nobody gave', async () => {
    const dir = await filed('moved');
    await applied('moved');
    await holding('moved', { budget: 7, keptSkills: 'grilling' });
    assert.deepEqual(await applied('moved'), ['True', 'Rendered']);
    released(dir);
    assert.deepEqual(await upgraded('moved', '--to', '0.2.0'), []);
    assert.deepEqual(settingsOf('moved'), { budget: 7, keptSkills: 'grilling' });
    assert.deepEqual(await applied('moved'), ['True', 'Upgraded']);
  });

  test('a --set at the add and at an upgrade gives it, typed as the workflow declares it', async () => {
    await filed('given', {}, ['keptSkills=tidying']);
    assert.deepEqual(settingsOf('given'), { budget: 7, keptSkills: 'tidying' });
    await applied('given');
    await upgraded('given', '--set', 'keptSkills=grilling');
    assert.deepEqual(settingsOf('given'), { budget: 7, keptSkills: 'grilling' });
    assert.equal((await applied('given'))[0], 'True');
  });

  test('a proposal sets it, and a value of another type is Invalid at it', async () => {
    await filed('asked');
    await applied('asked');
    assert.deepEqual(await refusalOf(proposed('asked', { keptSkills: 3 })), [
      'Invalid',
      'FieldValueInvalid',
      fieldOf('asked', 'keptSkills'),
    ]);
    const proposal = await proposed('asked', { keptSkills: 'grilling' });
    assert.equal((await run(approveProgram(OWNER, 'asked', proposal.metadata.name, PLACE))).status.phase, 'applied');
    assert.deepEqual(settingsOf('asked'), { budget: 7, keptSkills: 'grilling' });
    assert.deepEqual(await applied('asked'), ['True', 'Rendered']);
  });

  test("the workflow reads it: the review's check is told the skill kept", async () => {
    await filed('told');
    await applied('told');
    await holding('told', { budget: 7, keptSkills: 'grilling' });
    const steps = await run(
      Effect.gen(function* () {
        const factory = yield* filedFactory('told', 'upgrade');
        const dir = (yield* offeredDirs(factory, ROOT)).get('stats-review') ?? assert.fail('the factory offers stats-review');
        const { places, fills } = factoryDraftIn(ROOT, factory, 'stats-review');
        return yield* (yield* WorkflowDoor).workflows.read(workflowDirAt(dir), places, { ...fills, settings: factory.settings });
      }),
    );
    assert.ok(JSON.stringify(steps).includes(`--kept ${JSON.stringify('"grilling"').slice(1, -1)}`));
  });

  test('a factory made from no template keeps it as it takes its first add-on', async () => {
    vi.spyOn(console, 'log');
    await stage.main(['factory', 'add', 'plain', '--volume', `${repository()}:rw`]);
    await holding('plain', { keptSkills: 'grilling' });
    const dir = path.join(scratch('wf-offered-settings-add-on-'), 'notes');
    fs.mkdirSync(path.join(dir, 'workflows', 'notes'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'workflows', 'notes', 'WORKFLOW.md'), '---\ndescription: Writes the notes.\n---\nNotes.\n');
    fs.writeFileSync(path.join(dir, 'workflows', 'notes', 'write.md'), '---\nkind: step\nplace: folder\n---\nWrite the notes.\n');
    const metadata = { name: 'notes', description: 'Writes the notes.' };
    fs.writeFileSync(
      path.join(dir, 'nemia.yaml'),
      stringify({ apiVersion: 'nemia.dev/v1alpha1', kind: 'AddOn', metadata, spec: { version: '1.0.0' } }),
    );
    assert.deepEqual(await upgraded('plain', '--add-on', dir), []);
    assert.deepEqual(settingsOf('plain'), { keptSkills: 'grilling' });
    assert.equal((await applied('plain'))[0], 'True');
  });
});

test('a misspelt setting nothing declares is refused where it is given, by the controller, a --set and a proposal, and dropped by an upgrade', async () => {
  const dir = await filed('misspelt');
  await applied('misspelt');
  assert.deepEqual(await refusalOf(proposed('misspelt', { keptSkill: 'grilling' })), [
    'Invalid',
    'FieldValueNotFound',
    fieldOf('misspelt', 'keptSkill'),
  ]);
  const set = stage.main(['factory', 'upgrade', 'misspelt', '--set', 'keptSkill=grilling', '--dry-run']);
  assert.equal((await refusalOf(set))[0], 'Invalid');
  await holding('misspelt', { budget: 7, keptSkill: 'grilling' });
  assert.deepEqual(await applied('misspelt'), ['False', 'TemplateInvalid']);
  released(dir);
  assert.deepEqual(await upgraded('misspelt', '--to', '0.2.0'), ['keptSkill']);
  assert.deepEqual(settingsOf('misspelt'), { budget: 7 });
  assert.equal((await applied('misspelt'))[0], 'True');
});

test("the setting of a workflow a person added to the tree is kept by an upgrade that drops the one the template's page declared", async () => {
  const dir = await filed('added');
  await applied('added');
  const own = path.join(treeDir(ROOT, 'added'), 'workflows', 'tidy');
  fs.mkdirSync(own);
  fs.writeFileSync(
    path.join(own, 'WORKFLOW.md'),
    '---\ndescription: Tidies.\nsettings: { broom: { type: string, description: What sweeps., default: wide } }\n---\nTidies.\n',
  );
  fs.writeFileSync(path.join(own, 'sweep.md'), '---\nkind: step\nplace: folder\n---\nSweep with the $' + '{{ settings.broom }} broom.\n');
  await stage.main(['factory', 'attach', 'added', 'tidy']);
  await holding('added', { budget: 9, broom: 'narrow' });
  assert.deepEqual(await applied('added'), ['True', 'Rendered']);
  released(dir);
  setKey(dir, 'workflows/dev/WORKFLOW.md', 'settings', '{ cap: { type: number, description: Dollars for a review., default: 5 } }');
  assert.deepEqual(await upgraded('added', '--to', '0.2.0'), ['budget']);
  assert.deepEqual(settingsOf('added'), { broom: 'narrow', cap: 5 });
  assert.deepEqual(await applied('added'), ['True', 'Upgraded']);
});

test("a name the template declares as a number and the workflow as a string is read by the template's, and a proposal that stops the workflow is Invalid at it", async () => {
  await filed('both', { keptSkills: { type: 'number', description: 'How many are kept.', default: 1 } });
  await holding('both', { budget: 7 });
  assert.equal((await applied('both'))[0], 'True');
  assert.deepEqual(await refusalOf(proposed('both', { keptSkills: 2 })), ['Invalid', 'FieldValueInvalid', fieldOf('both', 'keptSkills')]);
  await holding('both', { budget: 7, keptSkills: 2 });
  assert.equal((await applied('both'))[0], 'True');
});
