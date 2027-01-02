/**
 * A factory made from a template, on disk, beyond the round trip of `test/template-trip.test.ts` (apply of an archive, the render, the
 * tree seeded once, a start and a schedule on the tree): what apply and a start refuse with nothing written; the controller's rest at
 * its shipped five seconds; what it says of a template or settings moved since the render; and the factory's verbs reading and
 * writing its tree, and the places apply trusts. Its store is at `ROOT`, given as `ENV`.
 */
import { harnessFolderOf } from '../harness-folder/harness-folder.ts';
import { configGiven } from '../../../test/config-given.ts';
import { beforeAll, describe, test, vi } from 'vitest';
import { teardowns } from 'test-kit/checkpoints';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { setKey } from '../../../test/step-key.ts';
import { parse, stringify } from 'yaml';
import { scratch } from 'test-kit/scratch';
import { testEngine, until, WAITED } from 'agent-runtime/testing';
import { teamCopy } from '../../../test/team.ts';
import { testPlace } from '../../../place/memory/index.ts';
import { eachTest, runOver } from '../../../test/placed.ts';
import { heldUnasked } from '../../../test/unasked.ts';
import { steeredClock } from '../../../test/steered.ts';
import { templated as programsAt } from '../../../test/templated.ts';
import { readFactoriesAt, readFactoryAt } from '../../../testing.ts';
import { main as cli } from '../../cli/main.ts';
import { told } from '../../../test/typed.ts';
import type { StatusDetails } from 'objects';
import { names, refusedAbout, refusedFor } from '../../../test/assessed.ts';
import type { PlaceTrust } from '../../trust/trust.ts';
import { factoryController } from '../../controller/factory.verb.ts';
import { appliedDir, appliedSourceDir, treeDir } from './applied.store.ts';
import { factoriesNow, factoryText, keysUnder, plantFactory, plantKey, readStatus, recordText, runRecord } from '../../../testing.ts';
import { appliedKey } from '../door/index.ts';
import { FactoryDoor } from '../door/factories.store.ts';
import { FactoryName } from '../factory.model.ts';
import { Effect, Fiber, PubSub } from 'effect';
import { StoreWrites } from '../../pace/pace.store.ts';
import { gateRolesJudged } from '../../workflows/gate-roles.verb.ts';
import { StoreRoot } from '../../config/root.store.ts';
import { BUILTIN_WORKFLOW_NAMES } from '../../folder/folder.store.ts';
import { engineOf } from '../../runtime-client.ts';
import { filedFromTemplate, reconcileOnce, startedFor } from './applied.verb.ts';
import { LOCK_FILE } from './packages.ts';
import { listing, millBuiltins } from '../../../test/starting.ts';
import { RoleDoor, type RoleDoorShape } from '../../role/role.store.ts';
import { FACTORY_UPGRADE } from '../upgrade/upgrade.verb.ts';
import { runWith as runEngine } from '../../runtime-client.ts';
import { withBuiltins } from '../../../test/templated.ts';
import { agentDraftOf, skillDraftOf, type StepDraft } from '../../workflow.ts';
import { AGENTS_WRITE, draftSteps, factoryDraftOf, SKILLS_WRITE, WORKFLOWS_WRITE } from '../../runner.ts';
import type { Env } from '../../config/config.store.ts';

const ROOT = scratch('wf-applied-');

/** The folder a factory's sessions keep their harness's files in. */
const folderOf = (factory: string) => harnessFolderOf(ROOT, factory, 'claude');
const ENV: Env = { ...process.env, WF_ROOT: ROOT };
const FACTORIES = path.join(ROOT, 'factories');

/** The record the store holds of the factory `name`, read as it is written. */
const recordOf = (name: string) => JSON.parse(factoryText(ROOT, name) ?? '{}');

/** The factory `name`'s record written again as `content`. */
const rewrite = (name: string, content: unknown) => plantFactory(ROOT, name, JSON.stringify(content));
const { exportTemplate, reconciled, reconciledAt } = programsAt(ROOT);
const stand = eachTest(testPlace);
/**
 * `nemia`, as a person types it, its commands given this test's place: a verb the client holds run onto its entry's handler as the
 * api calls it (`told`); the old CLI's own verbs through it.
 */
const main = (argv: string[], e?: Parameters<typeof cli>[1]) => told(argv, e, undefined, stand().place, ENV);

const engine = eachTest(testEngine);
heldUnasked(engine);

/** The engine of this test: the stand-in, which no command here files on, stops, says to or forgets from (`heldUnasked`). */
const noEngine = () => engineOf(engine().layer);

/** A program — a writer's handler, as the api calls it — run at this test's store, on its place. */
const runWith = runOver(runEngine, () => stand().layer, ENV);

/** A repository holding the tests' team as its `workflows/`, in one commit, so a start has a base to record. */
function repoWithTeam() {
  const repo = scratch('wf-applied-repo-');
  fs.renameSync(teamCopy(), path.join(repo, 'workflows'));
  stand().world.repository(repo, {});
  stand().world.commit(repo, 'base');
  return repo;
}

/** The tests' team exported as a template, `budget` a setting of the review step with no default, and `model` one with a default. */
function template() {
  const repo = repoWithTeam();
  const dir = path.join(scratch('wf-applied-template-'), 'team');
  exportTemplate({ dir, from: repo });
  edit(dir, 'nemia.yaml', (spec) => {
    spec.settings = {
      budget: { type: 'number', description: 'dollars for a review' },
      model: { type: 'string', description: 'the reviewer model', default: 'opus' },
    };
  });
  setKey(dir, 'workflows/dev/WORKFLOW.md', 'settings', '{ budget: { type: number, description: dollars for a review } }');
  setKey(dir, 'workflows/dev/review.md', 'budget', '${{ settings.budget }}');
  edit(dir, 'agents/reviewer/agent.yaml', (spec) => {
    spec.claude.model = '${{ settings.model }}';
    spec.description = 'Reviews within ${{ settings.budget }} dollars.';
  });
  return { dir, repo };
}

/** The document `file` of `dir`, its spec changed by `change`. */
function edit(dir: string, file: string, change: (spec: Record<string, any>) => void) {
  const doc = parse(fs.readFileSync(path.join(dir, file), 'utf8'));
  change(doc.spec);
  fs.writeFileSync(path.join(dir, file), stringify(doc, { lineWidth: 0 }));
}

/** The refusal of the factory `refused` for its settings: a cause at the field of each, by its reason, and the ways out named. */
const unset =
  (causes: Readonly<Record<string, string>>, fixes: readonly string[]) =>
  (err: Error & { _tag?: string; exitCode?: number; details?: StatusDetails }) => {
    const { details } = err;
    assert.deepEqual([err._tag, err.exitCode, details?.kind, details?.name], ['Invalid', 2, 'Factory', 'refused'], err.message);
    assert.deepEqual(Object.fromEntries((details?.causes ?? []).map((one) => [one.field, one.reason])), causes);
    assert.deepEqual(
      (details?.remedies ?? []).map((one) => one.name),
      fixes,
    );
    return true;
  };

/** Every file under the factories folder and every factory record with its text, so a refusal is seen to have written nothing. */
const filed = () =>
  [
    ...(fs.existsSync(FACTORIES) ? (fs.readdirSync(FACTORIES, { recursive: true }) as string[]) : []),
    ...['factories', 'servers', 'applied'].flatMap((kind) =>
      keysUnder(ROOT, `/registry/${kind}/`).map((key) => `${key}=${recordText(ROOT, key)}`),
    ),
  ].sort();

/** `nemia factory add --template` of the template `dir` as `name`, in the repository `repo`, with `rest` after. */
const apply = (name: string, dir: string, repo: string, ...rest: string[]) =>
  main(['factory', 'add', name, '--template', dir, '--volume', `${repo}:rw`, ...rest], noEngine());

/** The factory `name`, read as the controller reads it. */
const templated = (name: string) =>
  readFactoryAt(ROOT, name) as ReturnType<typeof readFactoryAt> & { template: NonNullable<ReturnType<typeof readFactoryAt>['template']> };

describe('what apply and a start of a templated factory refuse, by kind and exit 2, writing nothing', () => {
  test('apply refuses a key not declared, a value of the wrong type and a required one not given, every one at once, and writes nothing', async () => {
    vi.spyOn(console, 'log');
    const { dir, repo } = template();
    const before = filed();
    await assert.rejects(
      apply('refused', dir, repo, '--set', 'colour=red', '--set', 'model=x'),
      unset({ 'settings.colour': 'FieldValueNotFound', 'settings.budget': 'FieldValueRequired' }, ['Leave colour out', 'Set budget']),
    );
    await assert.rejects(
      apply('refused', dir, repo, '--set', 'budget=lots'),
      unset({ 'settings.budget': 'FieldValueInvalid' }, ['Set budget']),
    );
    await assert.rejects(apply('refused', dir, repo), unset({ 'settings.budget': 'FieldValueRequired' }, ['Set budget']));
    fs.writeFileSync(path.join(dir, 'nemia.yaml'), fs.readFileSync(path.join(dir, 'nemia.yaml'), 'utf8').replace('v1alpha1', 'v2'));
    await assert.rejects(
      apply('refused', dir, repo, '--set', 'budget=3'),
      refusedAbout('Invalid', { kind: 'Factory', name: 'refused' }, ['Name another template', 'Mend the template']),
    );
    assert.deepEqual(filed(), before);
  });
  test('REFUSED: add with --set and no --template is Invalid, and files nothing', async () => {
    vi.spyOn(console, 'log');
    const { repo } = template();
    const before = filed();
    await assert.rejects(
      main(['factory', 'add', 'handmade', '--set', 'budget=3', '--volume', `${repo}:rw`], noEngine()),
      refusedFor('Invalid', 'FieldValueInvalid', { kind: 'Factory', name: 'handmade', field: 'spec.settings' }),
    );
    assert.deepEqual(filed(), before);
  });
  test('REFUSED: a start of a template whose step names a skill named with its folder, on a repository that lacks it, by name', async () => {
    const from = repoWithTeam();
    fs.mkdirSync(path.join(from, 'app', '.claude', 'skills', 'y'), { recursive: true });
    fs.writeFileSync(path.join(from, 'app', '.claude', 'skills', 'y', 'SKILL.md'), '---\ndescription: Nested.\n---\nDo it.\n');
    const implement = path.join(from, 'workflows', 'dev', 'implement.md');
    fs.writeFileSync(implement, fs.readFileSync(implement, 'utf8').replace('agent: implementer\n', 'agent: implementer\nskills: app:y\n'));
    const dir = path.join(scratch('wf-applied-template-'), 'team');
    exportTemplate({ dir, from });
    const lacking = repoWithTeam();
    await apply('nested', dir, lacking);
    await reconciled(templated('nested'));
    const step = fs.readFileSync(path.join(treeDir(ROOT, 'nested'), 'workflows', 'dev', 'implement.md'), 'utf8');
    assert.match(step, /^skills: app:y$/m, 'the applied step names the skill as the template does');
    assert.equal(fs.existsSync(path.join(treeDir(ROOT, 'nested'), 'workflows', 'skills', 'y')), false, 'and the tree carries none');
    await assert.rejects(
      async () => await main(['start', 'Use the nested skill', '--factory', 'nested', '--workflows', 'dev'], noEngine()),
      refusedFor('Invalid', 'FieldValueNotFound', { field: 'steps[implement].skills' }),
    );
  });
  test('a template that comes to write a key taken out of Nemia is TemplateInvalid, the key and its removal said, and a start on its factory passes', async () => {
    const { dir, repo } = template();
    await apply('retired', dir, repo, '--set', 'budget=7');
    assert.equal((await reconciled(templated('retired'))).conditions[0].status, 'True');
    edit(dir, 'nemia.yaml', (spec) => {
      spec.version = '0.2.0';
      spec.radius = { agentFacing: '**/CLAUDE.md', checkAffecting: '', lessons: '' };
    });
    const [applied] = (await reconciled(templated('retired'))).conditions;
    assert.deepEqual([applied.status, applied.reason], ['False', 'TemplateInvalid']);
    for (const said of ['spec.radius', 'remove the radius: block', "reviewer's instructions"])
      assert.ok(applied.message.includes(said), applied.message);
    const { id } = (await main(['start', 'Cache the views', '--factory', 'retired', '--workflows', 'dev'], noEngine())) as { id: string };
    assert.equal(runRecord(ROOT, id).factory, 'retired');
  });
});

test(
  'REFUSED at shipped defaults: a factory applied after a pass is not rendered before five seconds, and is at the next pass',
  WAITED,
  async (t) => {
    vi.spyOn(console, 'log');
    const clock = steeredClock();
    const loop = Effect.runFork(factoryController().pipe(Effect.provide(clock.layer), Effect.provideService(StoreRoot, ROOT)));
    t.onTestFinished(() => Effect.runPromise(Fiber.interrupt(loop)));
    await until(t, () => clock.asked.length === 1, 'the first pass done', { bell: clock.bell });
    assert.deepEqual(clock.asked, [5_000], 'the controller rests the shipped five seconds');
    const { dir, repo } = template();
    await apply('paced', dir, repo, '--set', 'budget=7');
    await clock.adjust(4_999);
    assert.deepEqual([clock.woken, readStatus(ROOT, 'paced')], [[], undefined], 'a millisecond early, no pass');
    await clock.adjust(1);
    await until(t, () => clock.asked.length === 2, 'the second pass done', { bell: clock.bell });
    assert.equal(readStatus(ROOT, 'paced')?.version, '0.1.0', 'rendered by the pass at five seconds');
  },
);

test('a write of a factory wakes the controller at the floor: a factory applied is rendered before five seconds', WAITED, async (t) => {
  vi.spyOn(console, 'log');
  const hub = Effect.runSync(PubSub.sliding<string>(16));
  const clock = steeredClock();
  const loop = Effect.runFork(
    factoryController().pipe(Effect.provide(clock.layer), Effect.provideService(StoreRoot, ROOT), Effect.provideService(StoreWrites, hub)),
  );
  t.onTestFinished(() => Effect.runPromise(Fiber.interrupt(loop)));
  await until(t, () => clock.asked.length === 1, 'the first pass done', { bell: clock.bell });
  const { dir, repo } = template();
  await apply('woken', dir, repo, '--set', 'budget=7');
  assert.equal(readStatus(ROOT, 'woken'), undefined, 'not rendered before a pass');
  Effect.runSync(PubSub.publish(hub, '/registry/factories/woken'));
  await until(t, () => clock.asked.includes(1_000), 'the floor asked', { bell: clock.bell });
  await clock.adjust(1_000);
  const status = Effect.provideService(
    Effect.flatMap(FactoryDoor, (door) => door.status.read(FactoryName.read('woken'))),
    StoreRoot,
    ROOT,
  );
  const rendered = async () => (await Effect.runPromise(status))?.version === '0.1.0';
  await until(t, rendered, 'rendered at one second', { bell: clock.bell });
});

describe('what the controller says of a template or settings moved since the render, its base and tree kept', () => {
  test('a template moved to another version is drift: the base and tree are left as they are, and Applied says so', async () => {
    vi.spyOn(console, 'log');
    const { dir, repo } = template();
    await apply('drifted', dir, repo, '--set', 'budget=7');
    const first = await reconciled(templated('drifted'));
    edit(dir, 'nemia.yaml', (spec) => {
      spec.version = '0.2.0';
    });
    setKey(dir, 'workflows/dev/review.md', 'rounds', '5');
    const listed = () => readFactoriesAt(ROOT).find((f) => f.name === 'drifted') as { status?: unknown };
    assert.deepEqual(listed().status, { applied: '0.1.0', conditions: first.conditions }, 'the listing reads what the controller wrote');
    const status = await reconciled(templated('drifted'));
    assert.deepEqual(listed().status, { applied: '0.1.0', conditions: status.conditions });
    const { message: drift, lastTransitionTime: _driftedAt, ...drifted } = status.conditions[0];
    assert.deepEqual(drifted, { type: 'Applied', status: 'False', reason: 'VersionDrift' });
    assert.ok(drift.includes('nemia factory upgrade drifted --to 0.2.0 --dry-run'), drift);
    assert.ok(drift.includes('nemia factory upgrade drifted --to 0.2.0'), drift);
    assert.equal(status.digest, first.digest);
    assert.doesNotMatch(fs.readFileSync(path.join(treeDir(ROOT, 'drifted'), 'workflows/dev/review.md'), 'utf8'), /^rounds: 5$/m);
    fs.writeFileSync(path.join(dir, 'nemia.yaml'), 'not: [yaml');
    assert.equal((await reconciled(templated('drifted'))).conditions[0].reason, 'TemplateInvalid');
  });
  test("settings changed in the factory's file alone are merged at its version; changed with the template's files under it, said by Applied, base and tree kept", async () => {
    vi.spyOn(console, 'log');
    const { dir, repo } = template();
    await apply('moved', dir, repo, '--set', 'budget=7');
    const first = await reconciled(templated('moved'));
    const params = (budget: number) => {
      const content = recordOf('moved');
      content.settings.budget = budget;
      rewrite('moved', content);
    };
    const review = (folder: string) => fs.readFileSync(path.join(folder, 'workflows/agents/reviewer.md'), 'utf8');
    params(9);
    const merged = await reconciled(templated('moved'));
    assert.deepEqual([merged.version, merged.conditions[0].reason, merged.params.budget], ['0.1.0', 'Upgraded', 9]);
    assert.match(review(appliedDir(ROOT, 'moved')), /within 9 dollars/);
    assert.match(review(treeDir(ROOT, 'moved')), /within 9 dollars/);
    const workflow = path.join(dir, 'workflows/dev/review.md');
    const released = fs.readFileSync(workflow, 'utf8');
    setKey(dir, 'workflows/dev/review.md', 'rounds', '5');
    params(11);
    const both = await reconciled(templated('moved'));
    const { message: moved, lastTransitionTime: _movedAt, ...together } = both.conditions[0];
    assert.deepEqual(together, { type: 'Applied', status: 'False', reason: 'ParamsChanged' });
    assert.ok(moved.includes('nemia factory upgrade moved --to <version> --dry-run --set'), moved);
    assert.ok(moved.includes('put the template'), moved);
    assert.deepEqual([both.digest, both.params], [merged.digest, merged.params]);
    assert.match(review(appliedDir(ROOT, 'moved')), /within 9 dollars/);
    assert.match(review(treeDir(ROOT, 'moved')), /within 9 dollars/);
    fs.writeFileSync(workflow, released);
    const restored = await reconciled(templated('moved'));
    assert.deepEqual(
      [restored.conditions[0].reason, restored.params.budget],
      ['Upgraded', 11],
      "the template's files put back, the settings merge",
    );
    assert.match(review(treeDir(ROOT, 'moved')), /within 11 dollars/);
    setKey(dir, 'workflows/dev/review.md', 'rounds', '5');
    const edited = await reconciled(templated('moved'));
    const { message: changedWords, lastTransitionTime: _editedAt, ...contentChanged } = edited.conditions[0];
    assert.deepEqual(contentChanged, { type: 'Applied', status: 'False', reason: 'ContentChanged' });
    assert.ok(changedWords.includes('0.1.0'), changedWords);
    assert.ok(changedWords.includes('a new version'), changedWords);
    assert.equal(edited.digest, restored.digest);
    assert.notEqual(edited.digest, first.digest);
    assert.doesNotMatch(review(appliedDir(ROOT, 'moved')), /^rounds: 5$/m);
    assert.doesNotMatch(review(treeDir(ROOT, 'moved')), /^rounds: 5$/m);
  });
});

/** The base of `name` as an older Nemia rendered it, one builtin workflow fewer in its list. */
function renderedByAnOlderNemia(name: string) {
  const file = path.join(appliedDir(ROOT, name), 'factory.json');
  const wiring = JSON.parse(fs.readFileSync(file, 'utf8')) as { workflows: string[] };
  const workflows = wiring.workflows.filter((w) => w !== BUILTIN_WORKFLOW_NAMES[0]);
  assert.equal(workflows.length, wiring.workflows.length - 1, 'the render lists the builtin');
  const { mode } = fs.statSync(file);
  fs.chmodSync(file, 0o644);
  fs.writeFileSync(file, `${JSON.stringify({ ...wiring, workflows }, null, 2)}\n`);
  fs.chmodSync(file, mode);
}

describe("the workflows a release of Nemia adds to every factory's list are no change of its template", () => {
  test('the base still reads as the template, and a change of the settings merges', async () => {
    vi.spyOn(console, 'log');
    const { dir, repo } = template();
    await apply('released', dir, repo, '--set', 'budget=7');
    await reconciled(templated('released'));
    renderedByAnOlderNemia('released');
    const after = await reconciled(templated('released'));
    assert.deepEqual([after.conditions[0]?.status, after.conditions[0]?.reason], ['True', 'Rendered']);
    rewrite('released', { ...recordOf('released'), settings: { ...recordOf('released').settings, budget: 9 } });
    const moved = await reconciled(templated('released'));
    assert.deepEqual([moved.conditions[0]?.reason, moved.params.budget], ['Upgraded', 9]);
  });
  test('REFUSED: a file the template itself changed under its version is a change of it still', async () => {
    vi.spyOn(console, 'log');
    const { dir, repo } = template();
    await apply('dropped', dir, repo, '--set', 'budget=7');
    await reconciled(templated('dropped'));
    renderedByAnOlderNemia('dropped');
    setKey(dir, 'workflows/dev/review.md', 'rounds', '5');
    assert.equal((await reconciled(templated('dropped'))).conditions[0]?.reason, 'ContentChanged');
  });
});

test('HomeOwned says whether each file of the home has an owner, and is not said of a factory with no home', async () => {
  vi.spyOn(console, 'log');
  const { repo, dir } = template();
  await apply('owned', dir, repo, '--set', 'budget=7');
  const now = async () => {
    const { conditions } = (await reconciled(templated('owned'))) as {
      conditions: readonly { type: string; status: string; reason: string }[];
    };
    const said = conditions.find((c) => c.type === 'HomeOwned');
    return said === undefined ? undefined : [said.status, said.reason];
  };
  assert.equal(await now(), undefined);
  const home = path.join(treeDir(ROOT, 'owned'), 'home');
  fs.mkdirSync(path.join(home, '.claude', 'skills', 'board'), { recursive: true });
  fs.writeFileSync(path.join(home, 'CLAUDE.md'), '# Here\n');
  fs.writeFileSync(path.join(home, '.claude', 'skills', 'board', 'SKILL.md'), '---\nname: board\ndescription: Draw.\n---\nDraw.\n');
  assert.deepEqual(await now(), ['True', 'AllOwned']);
  fs.writeFileSync(path.join(home, '.mcp.json'), '{}\n');
  assert.deepEqual(await now(), ['False', 'UnownedFiles']);
});

describe("the controller stamps each condition with when its status last moved, and the factory's generation it read", () => {
  let repo!: string;
  let dir!: string;
  beforeAll(async () => {
    const t = teardowns();
    vi.spyOn(console, 'log');
    ({ repo, dir } = template());
    await apply('stamped', dir, repo, '--set', 'budget=7');
    return t.end;
  });
  const times = (status: { conditions: readonly { type: string; status: string; lastTransitionTime?: string }[] }) =>
    status.conditions.map((c) => [c.type, c.status, c.lastTransitionTime]);
  const at = ['2026-11-01T09:00:00.000Z', '2026-11-01T09:00:05.000Z', '2026-11-01T09:00:10.000Z', '2026-11-01T09:00:15.000Z'];
  test('a condition the factory did not have is stamped with the time of the pass', async () => {
    assert.deepEqual(times(await reconciledAt(templated('stamped'), at[0])), [
      ['Applied', 'True', at[0]],
      ['ConflictsPending', 'False', at[0]],
    ]);
  });
  test('a pass that observes the same status keeps the time each condition moved, and writes nothing', async () => {
    const before = recordText(ROOT, appliedKey('stamped'));
    assert.deepEqual(times(await reconciledAt(templated('stamped'), at[1])), [
      ['Applied', 'True', at[0]],
      ['ConflictsPending', 'False', at[0]],
    ]);
    assert.equal(recordText(ROOT, appliedKey('stamped')), before);
  });
  test("a condition whose status flips is stamped with the pass's time, the other keeps its own", async () => {
    setKey(dir, 'workflows/dev/review.md', 'rounds', '5');
    assert.deepEqual(times(await reconciledAt(templated('stamped'), at[2])), [
      ['Applied', 'False', at[2]],
      ['ConflictsPending', 'False', at[0]],
    ]);
  });
  test('a status written before the field is stamped with the time of the pass that reads it', async () => {
    const status = JSON.parse(recordText(ROOT, appliedKey('stamped')) ?? '{}');
    for (const c of status.conditions) delete c.lastTransitionTime;
    plantKey(ROOT, appliedKey('stamped'), JSON.stringify(status));
    assert.deepEqual(times(await reconciledAt(templated('stamped'), at[3])), [
      ['Applied', 'False', at[3]],
      ['ConflictsPending', 'False', at[3]],
    ]);
  });
  test("observedGeneration is the factory's generation the pass read: 1 for a file without one, else its own", async () => {
    const content = recordOf('stamped');
    delete content.generation;
    rewrite('stamped', content);
    assert.equal((await reconciledAt(templated('stamped'), at[3])).observedGeneration, 1);
    rewrite('stamped', { ...content, generation: 5 });
    assert.equal((await reconciledAt(templated('stamped'), at[3])).observedGeneration, 5);
    assert.equal(readStatus(ROOT, 'stamped')?.observedGeneration, 5, 'and it is written');
  });
});

/** The status of `name` rewritten as the controller wrote it before it named templates: with no `template`, changed by `change`. */
function unnamed(name: string, change: (status: Record<string, unknown>) => void = () => {}) {
  const { template: _named, ...status } = JSON.parse(recordText(ROOT, appliedKey(name)) ?? '{}');
  change(status);
  plantKey(ROOT, appliedKey(name), JSON.stringify(status));
}

describe('the controller names the template a base holds, even where the base is no longer the render, so a switch from it can be told', () => {
  test('a base that is the render is named after its template', async () => {
    vi.spyOn(console, 'log');
    const { dir, repo } = template();
    await apply('as-rendered', dir, repo, '--set', 'budget=7');
    assert.equal((await reconciled(templated('as-rendered'))).template, 'team');
  });
  test("the template's files changed under its version (ContentChanged): the base is named after the template the file names", async () => {
    vi.spyOn(console, 'log');
    const { dir, repo } = template();
    await apply('content', dir, repo, '--set', 'budget=7');
    await reconciled(templated('content'));
    setKey(dir, 'workflows/dev/review.md', 'rounds', '5');
    unnamed('content');
    const status = await reconciled(templated('content'));
    assert.deepEqual([status.conditions[0].reason, status.template], ['ContentChanged', 'team']);
    assert.equal(readStatus(ROOT, 'content')?.template, 'team', 'and written');
  });
  test('the template moved to another version (VersionDrift): named', async () => {
    vi.spyOn(console, 'log');
    const { dir, repo } = template();
    await apply('drift', dir, repo, '--set', 'budget=7');
    await reconciled(templated('drift'));
    edit(dir, 'nemia.yaml', (spec) => {
      spec.version = '0.2.0';
    });
    unnamed('drift');
    const status = await reconciled(templated('drift'));
    assert.deepEqual([status.conditions[0].reason, status.template], ['VersionDrift', 'team']);
  });
  test('the template moved to a version without a setting the factory holds (VersionDrift): an upgrade, not a template to mend', async () => {
    vi.spyOn(console, 'log');
    const { dir, repo } = template();
    await apply('setting-gone', dir, repo, '--set', 'budget=7', '--set', 'model=sonnet');
    await reconciled(templated('setting-gone'));
    edit(dir, 'nemia.yaml', (spec) => {
      spec.version = '0.2.0';
      delete spec.settings.model;
    });
    edit(dir, 'agents/reviewer/agent.yaml', (spec) => {
      delete spec.claude.model;
    });
    const { conditions } = await reconciled(templated('setting-gone'));
    assert.deepEqual([conditions[0].status, conditions[0].reason], ['False', 'VersionDrift']);
  });
  test("the settings in the factory's file changed with the template's files under its version (ParamsChanged): named", async () => {
    vi.spyOn(console, 'log');
    const { dir, repo } = template();
    await apply('params', dir, repo, '--set', 'budget=7');
    await reconciled(templated('params'));
    setKey(dir, 'workflows/dev/review.md', 'rounds', '5');
    const content = recordOf('params');
    content.settings.budget = 9;
    rewrite('params', content);
    unnamed('params');
    const status = await reconciled(templated('params'));
    assert.deepEqual([status.conditions[0].reason, status.template], ['ParamsChanged', 'team']);
  });
  test("an upgrade under way: the factory's file names the template wanted, not the base's, so no name is written", async () => {
    vi.spyOn(console, 'log');
    const { dir, repo } = template();
    await apply('under-way', dir, repo, '--set', 'budget=7');
    await reconciled(templated('under-way'));
    setKey(dir, 'workflows/dev/review.md', 'rounds', '5');
    unnamed('under-way', (status) => {
      status.upgrade = { from: '0.1.0', to: '0.2.0', conflicts: [] };
    });
    assert.equal((await reconciled(templated('under-way'))).template, undefined);
  });
});

describe("what a templated factory's verbs read and write: its tree's wiring, instruction and parts, and the places apply trusts", () => {
  test("the writers' place factory writes a templated factory's tree through each writer's handler; refused without a factory, for an untemplated one, and before its render", async () => {
    vi.spyOn(console, 'log');
    const { dir, repo } = template();
    await apply('written', dir, repo, '--set', 'budget=7');
    await main(['factory', 'add', 'plain', '--volume', `${repo}:rw`], noEngine());
    const drafts = scratch('wf-applied-drafts-');
    const beside = path.join(drafts, 'workflows', 'lean');
    fs.cpSync(path.join(repo, 'workflows', 'dev'), beside, { recursive: true });
    for (const part of ['agents', 'skills'])
      fs.cpSync(path.join(repo, 'workflows', part), path.join(drafts, 'workflows', part), { recursive: true });
    const bare = path.join(scratch('wf-applied-bare-'), 'lean');
    fs.cpSync(path.join(repo, 'workflows', 'dev'), bare, { recursive: true });
    const agent = agentDraftOf('scout', fs.readFileSync(path.join(repo, 'workflows', 'agents', 'implementer.md'), 'utf8'));
    const skill = skillDraftOf('tidy/SKILL.md', 'tidy', '---\nname: tidy\ndescription: Tidy a folder.\n---\nTidy it.\n');
    const handled = <A, E>(program: Parameters<typeof runWith<A, E>>[1]) => runWith(noEngine(), program);
    const besideDraft = await handled(draftSteps(beside, { home: ROOT }));
    const writes = (draft: StepDraft[], factory?: string, from = 'factory') => {
      const at = { from, ...(factory !== undefined && { factory }) };
      return [
        WORKFLOWS_WRITE.handler({ ...at, name: 'lean', draft, page: '---\ndescription: A test workflow.\n---\n' }),
        AGENTS_WRITE.handler({ ...at, draft: agent }),
        SKILLS_WRITE.handler({ ...at, change: skill }),
      ] as Parameters<typeof runWith<unknown, unknown>>[1][];
    };
    for (const write of writes(besideDraft))
      await assert.rejects(handled(write), refusedFor('Invalid', 'FieldValueNotSupported', { field: 'factory' }));
    for (const write of writes(besideDraft, 'written'))
      await assert.rejects(handled(write), refusedAbout('Conflict', { kind: 'Factory', name: 'written' }));
    for (const write of writes(besideDraft, 'plain'))
      await assert.rejects(handled(write), refusedAbout('Invalid', { kind: 'Factory', name: 'plain' }));
    for (const write of writes(besideDraft, 'written', 'user'))
      await assert.rejects(handled(write), refusedFor('Invalid', 'FieldValueNotSupported', { field: 'factory' }));
    assert.equal(fs.existsSync(path.join(ROOT, 'workflows', 'lean')), false, 'a refused write writes nothing of yours');
    await reconciled(templated('written'));
    const { places, fills } = factoriesNow(ROOT, factoryDraftOf(ROOT, 'written', 'lean'));
    for (const write of writes(await handled(draftSteps(bare, places, fills)), 'written')) await handled(write);
    const tree = path.join(treeDir(ROOT, 'written'), 'workflows');
    assert.ok(fs.existsSync(path.join(tree, 'lean', 'review.md')), "the workflow is written into the tree's, its agents read in the tree");
    assert.ok(fs.existsSync(path.join(tree, 'agents', 'scout.md')), "the agent is written into the tree's agents");
    assert.ok(fs.existsSync(path.join(tree, 'skills', 'tidy', 'SKILL.md')), "the skill is written into the tree's skills");
    assert.equal(fs.existsSync(path.join(ROOT, 'workflows', 'lean')), false, 'nothing of yours is written');
  });
  test('apply trusts the places it files, a workspace on the repository it was cut from, and says the place and the way back; --no-trust writes nothing', async (t) => {
    const before = process.env.CLAUDE_CONFIG_DIR;
    const config = scratch('wf-applied-harness-');
    process.env.CLAUDE_CONFIG_DIR = config;
    t.onTestFinished(() => {
      process.env.CLAUDE_CONFIG_DIR = before;
    });
    const { dir, repo } = template();
    const workspace = path.join(scratch('wf-applied-ws-'), 'one');
    assert.ok('answer' in stand().place.askNow('make', { repo, at: workspace, run: 'r', leaf: 'one', from: 'main', also: [] }));
    const plain = scratch('wf-applied-plain-');
    stand().world.repository(plain, {});

    const quiet = (await apply('quiet', dir, repo, '--set', 'budget=3', '--no-trust')) as { trusts: readonly PlaceTrust[] };
    assert.deepEqual(trustedIn(folderOf('quiet')), []);
    assert.deepEqual(quiet.trusts, [], 'nothing asked, so nothing said');

    const trusting = (await apply('trusting', dir, workspace, '--volume', `${plain}:rw`, '--set', 'budget=3')) as {
      trusts: readonly PlaceTrust[];
    };
    assert.deepEqual(trustedIn(folderOf('trusting')).sort(), [plain, repo].sort());
    const wrote = trusting.trusts.flatMap((one) => ('wrote' in one && one.wrote ? [one] : []));
    assert.deepEqual(
      wrote.map((one) => [one.place, one.folder]),
      [
        [workspace, repo],
        [plain, plain],
      ],
    );
    names(wrote[1]?.back ?? '', `projects["${plain}"].hasTrustDialogAccepted`, path.join(folderOf('trusting'), '.claude.json'));
  });
});

/** The folders the harness's file in `dir` says are trusted, in order. */
const trustedIn = (dir: string) => {
  const file = path.join(dir, '.claude.json');
  if (!fs.existsSync(file)) return [];
  const { projects } = JSON.parse(fs.readFileSync(file, 'utf8')) as { projects: Record<string, { hasTrustDialogAccepted?: boolean }> };
  return Object.keys(projects).filter((key) => projects[key].hasTrustDialogAccepted === true);
};

/** `nemia factory add --template`'s handler, its template the word `given`, with `builtins` as the folder of the builtin templates. */
const applyNamed = (builtins: string, name: string, given: string, repo: string, ...sets: string[]) =>
  runEngine(
    noEngine(),
    withBuiltins(filedFromTemplate({ name, volumes: [`${repo}:rw`], sets, noTrust: true }, given), builtins).pipe(
      Effect.provide(stand().layer),
      Effect.provide(configGiven(ROOT, ENV)),
    ),
  );

describe('a builtin template, named: applied, recorded by its name, read wherever Nemia keeps it, and upgraded when it moves', () => {
  const s = { builtins: '', repo: '' };
  test('applied by its name: the factory records the name and the version, and a pass renders it', async () => {
    const { dir, repo } = template();
    Object.assign(s, { builtins: path.dirname(dir), repo });
    const done = await applyNamed(s.builtins, 'named', 'team', repo, 'budget=3');
    assert.ok('place' in done);
    assert.deepEqual([done.template.source, done.template.version, done.place], ['team', '0.1.0', dir]);
    assert.deepEqual(recordOf('named').template, { source: 'team', version: '0.1.0' });
    assert.equal(recordOf('named').settings?.budget, 3);
    const status = await programsAt(ROOT, s.builtins).reconciled(templated('named'));
    assert.deepEqual([status.conditions[0].reason, status.version], ['Rendered', '0.1.0']);
    const kept = path.join(appliedSourceDir(ROOT, 'named'), 'team', 'nemia.yaml');
    assert.match(fs.readFileSync(kept, 'utf8'), /version: 0\.1\.0/, "the template's own files are kept beside the base");
    assert.equal(fs.statSync(kept).mode & 0o222, 0, 'read-only');
    assert.ok(fs.existsSync(path.join(treeDir(ROOT, 'named'), 'workflows/dev/review.md')), 'the tree is seeded');
  });
  test('the name, not the folder: the templates moved elsewhere, the old folder gone, read the same, and the file is unchanged', async () => {
    const moved = scratch('wf-applied-moved-');
    fs.cpSync(s.builtins, moved, { recursive: true });
    fs.rmSync(s.builtins, { recursive: true });
    const before = factoryText(ROOT, 'named');
    assert.equal((await programsAt(ROOT, moved).reconciled(templated('named'))).conditions[0].reason, 'Rendered');
    assert.equal(factoryText(ROOT, 'named'), before);
    s.builtins = moved;
  });
  test('the builtin template moved to 0.2.0 is drift, and upgrade --to with no --template takes it by its name', async () => {
    const dir = path.join(s.builtins, 'team');
    edit(dir, 'nemia.yaml', (spec) => {
      spec.version = '0.2.0';
    });
    setKey(dir, 'workflows/dev/review.md', 'rounds', '5');
    const drift = await programsAt(ROOT, s.builtins).reconciled(templated('named'));
    assert.equal(drift.conditions[0].reason, 'VersionDrift');
    const volumes = [{ path: scratch('wf-applied-kept-'), readOnly: false }];
    const harnessSettings = { claude: { attribution: { commit: '', pr: '' } } };
    rewrite('named', { ...recordOf('named'), volumes, harnessSettings });
    await runEngine(
      noEngine(),
      withBuiltins(FACTORY_UPGRADE.handler({ factory: 'named', to: '0.2.0' }), s.builtins).pipe(
        Effect.provide(stand().layer),
        Effect.provide(configGiven(ROOT, ENV)),
      ),
    );
    const { source, version } = recordOf('named').template;
    assert.deepEqual([source, version], ['team', '0.2.0']);
    assert.deepEqual(recordOf('named').volumes, volumes, 'an upgrade keeps the volumes');
    assert.deepEqual(recordOf('named').harnessSettings, harnessSettings, 'and the harness settings');
    assert.equal((await programsAt(ROOT, s.builtins).reconciled(templated('named'))).conditions[0].reason, 'Upgraded');
    assert.match(
      fs.readFileSync(path.join(appliedSourceDir(ROOT, 'named'), 'team', 'nemia.yaml'), 'utf8'),
      /version: 0\.2\.0/,
      'an upgrade keeps the source it applied',
    );
  });
  test('a template that moved is drift: no source is kept for a base that is not its render', async () => {
    const dir = path.join(s.builtins, 'team');
    fs.rmSync(appliedSourceDir(ROOT, 'named'), { recursive: true, force: true });
    edit(dir, 'nemia.yaml', (spec) => {
      spec.version = '0.3.0';
    });
    await programsAt(ROOT, s.builtins).reconciled(templated('named'));
    assert.equal(fs.existsSync(appliedSourceDir(ROOT, 'named')), false, 'no source is kept while the template is at another version');
  });
  test('REFUSED by the controller: a recorded name no builtin template has any longer is TemplateInvalid, its base and tree kept', async () => {
    const digest = readStatus(ROOT, 'named')?.digest;
    const { template: _named, ...unnamed } = JSON.parse(recordText(ROOT, appliedKey('named')) ?? '{}');
    plantKey(ROOT, appliedKey('named'), JSON.stringify(unnamed));
    const gone = await programsAt(ROOT, scratch('wf-applied-none-')).reconciled(templated('named'));
    assert.equal(gone.template, 'team', 'a builtin is named by the name it is recorded by, even where none has it any longer');
    const { message, lastTransitionTime: _goneAt, ...applied } = gone.conditions[0];
    assert.deepEqual(applied, { type: 'Applied', status: 'False', reason: 'TemplateInvalid' });
    assert.ok(message.includes('./team'), message);
    assert.equal(gone.digest, digest);
    assert.ok(fs.existsSync(path.join(treeDir(ROOT, 'named'), 'workflows/dev/review.md')));
  });
  test('REFUSED NotFound, nothing filed: a name no builtin template has, and any name where there is none', async () => {
    const before = filed();
    await assert.rejects(
      applyNamed(s.builtins, 'nope', 'nope', s.repo, 'budget=3'),
      refusedAbout('NotFound', { kind: 'Template', name: 'nope' }),
    );
    const none = path.join(scratch('wf-applied-none-'), 'templates');
    await assert.rejects(
      applyNamed(none, 'nope', 'team', s.repo, 'budget=3'),
      refusedAbout('NotFound', { kind: 'Template', name: 'team' }),
    );
    assert.deepEqual(filed(), before);
  });
});

describe("the controller keeps the access a template ships equal to the factory's tree", () => {
  const RULE = { resources: ['runs'], resourceNames: [], verbs: ['get'] };
  const planted = (dir: string, file: string, kind: string, name: string, spec: object) => {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.writeFileSync(path.join(dir, file), stringify({ apiVersion: 'nemia.dev/v1alpha1', kind, metadata: { name }, spec }));
  };
  const door = <A>(use: (door: RoleDoorShape) => Effect.Effect<A, unknown>) =>
    Effect.runPromise(
      Effect.provideService(
        Effect.gen(function* () {
          return yield* use(yield* RoleDoor);
        }),
        StoreRoot,
        ROOT,
      ) as Effect.Effect<A>,
    );
  const roleOf = (factory: string, name: string) => door((d) => d.roles.read(factory, name));
  const accessOf = (status: { conditions: readonly { type: string; status?: string; reason?: string; message?: string }[] }) =>
    status.conditions.find((c) => c.type === 'AccessApplied');

  test("the tree's objects are written as the template's, a pass over them writes nothing, and the tree's file changed is applied", async () => {
    vi.spyOn(console, 'log');
    const { dir, repo } = template();
    planted(dir, 'roles/reader/role.yaml', 'Role', 'reader', { rules: [RULE] });
    planted(dir, 'rolebindings/readers/rolebinding.yaml', 'RoleBinding', 'readers', {
      roleRef: { kind: 'Role', name: 'reader' },
      subjects: [{ kind: 'Agent', name: 'reviewer' }],
    });
    planted(dir, 'clusterrolebindings/viewers/clusterrolebinding.yaml', 'ClusterRoleBinding', 'viewers', {
      roleRef: { kind: 'ClusterRole', name: 'view' },
      subjects: [{ kind: 'Program', name: 'land' }],
    });
    await apply('keeper', dir, repo, '--set', 'budget=7');
    const first = await reconciled(templated('keeper'));
    assert.equal(accessOf(first)?.status, 'True');
    const role = await roleOf('keeper', 'reader');
    assert.equal(role?.origin, 'template');
    const cluster = await door((d) => d.clusterBindings.read(null, 'keeper-viewers'));
    assert.equal(cluster?.factory, 'keeper');
    assert.deepEqual(cluster?.spec.subjects, [{ kind: 'Program', name: 'land', namespace: 'keeper' }]);
    await reconciled(templated('keeper'));
    assert.equal((await roleOf('keeper', 'reader'))?.since, role?.since, 'a pass over what the tree ships writes nothing');
    const file = path.join(treeDir(ROOT, 'keeper'), 'roles/reader/role.yaml');
    fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace('get', 'list'));
    await reconciled(templated('keeper'));
    assert.deepEqual((await roleOf('keeper', 'reader'))?.spec.rules[0]?.verbs, ['list']);
    fs.rmSync(path.dirname(file), { recursive: true });
    await reconciled(templated('keeper'));
    assert.equal(await roleOf('keeper', 'reader'), undefined, 'a file the tree ships no more removes its record');
  });

  test('the tree hands no gate to anyone: a binding to a role that answers one is left out, and so is a bound role that comes to', async () => {
    vi.spyOn(console, 'log');
    const signs = { resources: ['gates/answer'], resourceNames: ['signer'], verbs: ['create'] };
    const { dir, repo } = template();
    planted(dir, 'roles/reader/role.yaml', 'Role', 'reader', { rules: [RULE] });
    planted(dir, 'rolebindings/readers/rolebinding.yaml', 'RoleBinding', 'readers', {
      roleRef: { kind: 'Role', name: 'reader' },
      subjects: [{ kind: 'Agent', name: 'reviewer' }],
    });
    await apply('signed', dir, repo, '--set', 'budget=7');
    assert.equal(accessOf(await reconciled(templated('signed')))?.status, 'True');
    const tree = treeDir(ROOT, 'signed');
    planted(tree, 'roles/signer/role.yaml', 'Role', 'signer', { rules: [signs] });
    planted(tree, 'rolebindings/signers/rolebinding.yaml', 'RoleBinding', 'signers', {
      roleRef: { kind: 'Role', name: 'signer' },
      subjects: [{ kind: 'Agent', name: 'reviewer' }],
    });
    planted(tree, 'roles/reader/role.yaml', 'Role', 'reader', { rules: [RULE, signs] });
    const gated = (role: string) =>
      Effect.runPromise(
        Effect.result(Effect.provideService(gateRolesJudged('signed', 'dev', [{ name: 'plan', gate: { role } }]), StoreRoot, ROOT)),
      );
    assert.deepEqual(
      [(await gated('signer'))._tag, (await gated('nobody'))._tag],
      ['Success', 'Failure'],
      'a role of the tree not applied yet counts',
    );
    const access = accessOf(await reconciled(templated('signed')));
    assert.deepEqual([access?.status, access?.reason], ['False', 'AccessHandsAGate']);
    for (const named of ['signers', 'reader']) assert.ok(access?.message?.includes(named), named);
    assert.deepEqual((await roleOf('signed', 'signer'))?.spec.rules, [signs], 'a role nobody is bound to is written');
    assert.equal(await door((d) => d.bindings.read('signed', 'signers')), undefined);
    assert.deepEqual((await roleOf('signed', 'reader'))?.spec.rules, [RULE], 'the bound role is not rewritten');
  });

  test("a person's write over a record the template keeps is refused, and a person's record of a shipped name stands, said taken", async () => {
    vi.spyOn(console, 'log');
    const { dir, repo } = template();
    planted(dir, 'roles/reader/role.yaml', 'Role', 'reader', { rules: [RULE] });
    planted(dir, 'roles/own/role.yaml', 'Role', 'own', { rules: [RULE] });
    await apply('owner', dir, repo, '--set', 'budget=7');
    await door((d) => d.roles.write({ namespace: 'owner', name: 'own', since: 'then', spec: { rules: [] }, origin: 'user' }));
    const status = await reconciled(templated('owner'));
    const access = accessOf(status);
    assert.deepEqual([access?.status, access?.reason], ['False', 'AccessTaken']);
    assert.deepEqual((await roleOf('owner', 'own'))?.spec, { rules: [] }, "the person's record stands");
    assert.equal((await roleOf('owner', 'reader'))?.origin, 'template');
    const refused = await door((d) =>
      Effect.result(d.roles.write({ namespace: 'owner', name: 'reader', since: 'then', spec: { rules: [] } })),
    );
    assert.equal(refused._tag, 'Failure');
  });

  test("a factory removed leaves none of its template's records, a second pass changes nothing, and a record that does not read keeps its factory's", async () => {
    vi.spyOn(console, 'log');
    const { dir, repo } = template();
    planted(dir, 'roles/reader/role.yaml', 'Role', 'reader', { rules: [RULE] });
    planted(dir, 'clusterrolebindings/viewers/clusterrolebinding.yaml', 'ClusterRoleBinding', 'viewers', {
      roleRef: { kind: 'ClusterRole', name: 'view' },
      subjects: [{ kind: 'Program', name: 'land' }],
    });
    await apply('gone', dir, repo, '--set', 'budget=7');
    await apply('stays', dir, repo, '--set', 'budget=7');
    await reconciled(templated('gone'));
    await reconciled(templated('stays'));
    await main(['factory', 'rm', 'gone'], noEngine());
    await Effect.runPromise(Effect.provideService(reconcileOnce(), StoreRoot, ROOT));
    assert.equal(await roleOf('gone', 'reader'), undefined, 'the removed factory keeps no role');
    assert.equal(await door((d) => d.clusterBindings.read(null, 'gone-viewers')), undefined, 'nor its store-wide binding');
    assert.equal((await roleOf('stays', 'reader'))?.origin, 'template', "another factory's records stand");
    assert.equal((await door((d) => d.clusterBindings.read(null, 'stays-viewers')))?.origin, 'template');
    const since = (await roleOf('stays', 'reader'))?.since;
    await Effect.runPromise(Effect.provideService(reconcileOnce(), StoreRoot, ROOT));
    assert.equal((await roleOf('stays', 'reader'))?.since, since, 'a second pass writes nothing');
    assert.equal(await roleOf('gone', 'reader'), undefined);
    plantFactory(ROOT, 'stays', '{ not json');
    await Effect.runPromise(Effect.provideService(reconcileOnce(), StoreRoot, ROOT));
    assert.equal(
      (await roleOf('stays', 'reader'))?.since,
      since,
      'a factory whose record does not read is unknown, not gone: its records stay',
    );
    assert.equal((await door((d) => d.clusterBindings.read(null, 'stays-viewers')))?.origin, 'template');
  });

  test('a folder the Role door refuses is said AccessUnread, naming the object, and the rest of the status is still written', async () => {
    vi.spyOn(console, 'log');
    const { dir, repo } = template();
    planted(dir, 'roles/reader/role.yaml', 'Role', 'reader', { rules: [RULE] });
    await apply('dotted', dir, repo, '--set', 'budget=7');
    await reconciled(templated('dotted'));
    planted(treeDir(ROOT, 'dotted'), 'roles/.draft/role.yaml', 'Role', '.draft', { rules: [RULE] });
    const status = await reconciled(templated('dotted'));
    const access = accessOf(status);
    assert.deepEqual([access?.status, access?.reason], ['False', 'AccessUnread']);
    assert.match(String(access?.message), /Role \.draft/);
    assert.equal(
      status.conditions.some((c) => c.type === 'Applied'),
      true,
      'the factory status is written whole',
    );
    assert.equal((await roleOf('dotted', 'reader'))?.origin, 'template', 'the objects the door takes are written');
  });

  test('a file of the tree that does not read leaves every record as it is, said AccessUnread', async () => {
    vi.spyOn(console, 'log');
    const { dir, repo } = template();
    planted(dir, 'roles/reader/role.yaml', 'Role', 'reader', { rules: [RULE] });
    await apply('unread', dir, repo, '--set', 'budget=7');
    await reconciled(templated('unread'));
    fs.writeFileSync(path.join(treeDir(ROOT, 'unread'), 'roles/reader/role.yaml'), 'spec: [unclosed');
    const status = await reconciled(templated('unread'));
    assert.equal(accessOf(status)?.reason, 'AccessUnread');
    assert.equal((await roleOf('unread', 'reader'))?.origin, 'template');
  });
});

describe('a factory made from a template starts with the add-ons it lists, those whose origin condition holds, attached as an upgrade attaches them', () => {
  const s = { builtins: '', repo: '' };
  const made = (name: string, entries: Parameters<typeof listing>[1], ...sets: string[]) => {
    listing(s.builtins, entries);
    return applyNamed(s.builtins, name, 'mill', s.repo, ...sets);
  };
  test('a listed add-on is pinned by version and digest with its starting setting, and a pass renders it into the tree and the lock file', async () => {
    s.repo = repoWithTeam();
    s.builtins = millBuiltins((dir, from) => exportTemplate({ dir, from }));
    await made('started', [{ name: 'proof', settings: { proofCommand: 'x' } }]);
    const { addOns } = recordOf('started').template;
    assert.deepEqual(
      addOns.map((one: { name: string; version: string; digest: string }) => [one.name, one.version, typeof one.digest]),
      [['proof', '1.0.0', 'string']],
    );
    assert.equal(recordOf('started').settings.proofCommand, 'x');
    const status = await programsAt(ROOT, s.builtins).reconciled(templated('started'));
    assert.equal(status.conditions[0].reason, 'Rendered');
    assert.ok(fs.existsSync(path.join(treeDir(ROOT, 'started'), 'workflows/dev/proof.md')), 'the inserted step is in the tree');
    assert.match(fs.readFileSync(path.join(treeDir(ROOT, 'started'), LOCK_FILE), 'utf8'), /proof/);
  });
  test("a person's own --set wins over a starting add-on's setting", async () => {
    await made('chosen', [{ name: 'proof', settings: { proofCommand: 'x' } }], 'proofCommand=y');
    assert.equal(recordOf('chosen').settings.proofCommand, 'y');
  });
  test('a template that lists none files no add-ons', async () => {
    await made('unlisted', undefined);
    assert.equal(recordOf('unlisted').template.addOns, undefined);
  });
  test('REFUSED Invalid, nothing filed: a listed add-on Nemia does not ship, and two that clash', async () => {
    const OTHER = ['Name another template', 'Mend the template'];
    const before = filed();
    await assert.rejects(made('nope', [{ name: 'gone' }]), refusedAbout('Invalid', { kind: 'Factory', name: 'nope' }, OTHER));
    await assert.rejects(
      made('nope', [{ name: 'proof' }, { name: 'rival' }]),
      refusedAbout('Invalid', { kind: 'Factory', name: 'nope' }, OTHER),
    );
    assert.deepEqual(filed(), before);
  });
  test('by origin: a factory whose first writable volume was cloned from github.com gets one add-on, and one on a folder the other', async () => {
    listing(s.builtins, [
      { name: 'proof', whenOrigin: 'github.com' },
      { name: 'rival', unlessOrigin: 'github.com' },
    ]);
    const startedOn = (volume: { path: string; readOnly: boolean; origin?: string }) =>
      runEngine(
        noEngine(),
        withBuiltins(startedFor({ source: 'mill' }, 'by-origin', [volume]), s.builtins).pipe(
          Effect.provide(stand().layer),
          Effect.provide(configGiven(ROOT, ENV)),
        ),
      ).then((started) => started.addOns.map((one) => one.name));
    assert.deepEqual(await startedOn({ path: '/clones/github.com/acme/mill', readOnly: false, origin: 'git@github.com:acme/mill.git' }), [
      'proof',
    ]);
    assert.deepEqual(await startedOn({ path: s.repo, readOnly: false }), ['rival']);
    assert.deepEqual(
      await startedOn({ path: '/clones/github.com/acme/mill', readOnly: true, origin: 'https://github.com/acme/mill.git' }),
      ['rival'],
    );
    await made('on-folder', [
      { name: 'proof', whenOrigin: 'github.com' },
      { name: 'rival', unlessOrigin: 'github.com' },
    ]);
    assert.deepEqual(
      recordOf('on-folder').template.addOns.map((one: { name: string }) => one.name),
      ['rival'],
    );
  });
});
