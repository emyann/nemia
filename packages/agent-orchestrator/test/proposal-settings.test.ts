/**
 * A proposal of a factory's settings, over a factory made from a template by the client's own verbs and rendered by the controller's
 * pass: the story of a memory a step asks (proposed, approved, read by the next run started, undone), what a setting reaches as the
 * person who approves is told it, each refusal at the proposal and at the apply, a factory whose template moved, and one that holds a
 * setting that no longer fits, mended by a proposal and by a write of the whole factory alike. Kinds, fields and
 * values are asserted, never a sentence. The store is the file's own, at `ROOT`, given as `ENV`.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { parse, stringify } from 'yaml';
import { scratch } from 'test-kit/scratch';
import { settingsMerged, type ProposedObject, type StatusDetails } from 'objects';
import { advanceRun, runWith } from '../src/runner.ts';
import { approveProgram } from '../src/approval/approve.verb.ts';
import { OWNER } from '../src/caller/caller.ts';
import type { Env } from '../src/config/config.store.ts';
import { appliedDir, treeDir } from '../src/factory/applied/applied.store.ts';
import { FactoryDoor, filedFactory } from '../src/factory/door/factories.store.ts';
import { FactoryName } from '../src/factory/factory.model.ts';
import { factoryObject } from '../src/factory/object/factory.verb.ts';
import { FACTORY_PUT } from '../src/factory/put.verb.ts';
import { keySettingsOf } from '../src/factory/settings/judged.verb.ts';
import { currentOf } from '../src/propose/current.verb.ts';
import { proposeProgram, undoProgram } from '../src/propose/propose.verb.ts';
import { engineOf } from '../src/runtime-client.ts';
import { StoreRoot } from '../src/config/root.store.ts';
import { factoryText, readFactoryAt, runsNow } from '../testing.ts';
import { setKey } from './step-key.ts';
import { refusedFor } from './assessed.ts';
import { staged, story } from './story.ts';
import { teamCopy } from './team.ts';
import { templated as programsAt } from './templated.ts';
import { handled, told } from './typed.ts';

const ROOT = scratch('wf-proposal-settings-');
const ENV: Env = { ...process.env, WF_ROOT: ROOT, WF_MAX_CONCURRENT: undefined, WF_MAX_RUNS: undefined };
const PLACE = { home: ROOT };
const stage = staged({ runWith, main: told, engineOf, env: ENV });
const { exportTemplate, reconciled } = programsAt(ROOT);

/** A program run over this test's engine, place and store. */
const run = <A, E>(program: Effect.Effect<A, E, any>) => stage.runWith(stage.board().e, program) satisfies Promise<A>;

/** The kind of the refusal `program` fails with, and its first cause's reason and field. */
const refusalOf = async (program: Effect.Effect<unknown, unknown, any>) => {
  const err = (await run(Effect.flip(program))) as { _tag: string; details?: StatusDetails };
  const cause = err.details?.causes?.[0];
  return [err._tag, cause?.reason, cause?.field];
};

/** The document `file` of the template `dir`, changed by `change`. */
function edit(dir: string, file: string, change: (doc: Record<string, any>) => void) {
  const doc = parse(fs.readFileSync(path.join(dir, file), 'utf8'));
  change(doc);
  fs.writeFileSync(path.join(dir, file), stringify(doc, { lineWidth: 0 }));
}

/** The settings the page of `dev` declares, each read by its implement step. */
const PAGE = [
  '{ memory: { type: string, description: What implement asks for., default: 1Gi }',
  'denied: { type: string, description: What implement may not use., default: WebFetch }',
  'verify: { type: string, description: What judges implement., default: npm test }',
  'spend: { type: number, description: Dollars for implement. }',
  'probe: { type: string, description: What says a machine is ready., default: "true" } }',
].join(', ');

/** The settings a factory of these tests is made with, by name. */
const HELD = { denied: 'WebFetch', guard: 'node guard.ts', memory: '1Gi', probe: 'true', spend: 5, verify: 'npm test' };

/**
 * A factory `name` made from a template, the tests' team exported: `dev`'s implement step reads four settings its page declares, one of
 * them under its harness's block, the page's own need a fifth, and a program `guard` the manifest's own. Rendered once: its template's
 * folder.
 */
async function factory(name: string) {
  const repo = scratch('wf-proposal-settings-repo-');
  fs.renameSync(teamCopy(), path.join(repo, 'workflows'));
  stage.place().world.repository(repo, {});
  stage.place().world.commit(repo, 'base');
  const dir = path.join(scratch('wf-proposal-settings-template-'), 'team');
  exportTemplate({ dir, from: repo });
  edit(dir, 'nemia.yaml', ({ spec }) => {
    spec.settings = { guard: { type: 'string', description: 'What guards the runs.', default: HELD.guard } };
  });
  fs.mkdirSync(path.join(dir, 'programs', 'guard'), { recursive: true });
  fs.writeFileSync(
    path.join(dir, 'programs', 'guard', 'program.yaml'),
    "apiVersion: nemia.dev/v1alpha1\nkind: Program\nmetadata:\n  name: guard\n  description: Guards the runs.\nspec:\n  run: '${{ settings.guard }}'\n  writes: [guarded]\n",
  );
  setKey(dir, 'workflows/dev/WORKFLOW.md', 'settings', PAGE);
  setKey(dir, 'workflows/dev/WORKFLOW.md', 'needs', "[{ name: ready, message: The machine is ready., check: '${{ settings.probe }}' }]");
  for (const [key, setting] of Object.entries({ memoryRequest: 'memory', check: 'verify', budget: 'spend' }))
    setKey(dir, 'workflows/dev/implement.md', key, `\${{ settings.${setting} }}`);
  setKey(dir, 'workflows/dev/implement.md', 'claude', "{ fence: { disallowedTools: '${{ settings.denied }}' } }");
  await stage.main(['factory', 'add', name, '--template', dir, '--volume', `${repo}:rw`, '--set', 'spend=5']);
  await pass(name);
  assert.deepEqual(settingsOf(name), HELD);
  return dir;
}

/** One pass of the factory controller over the factory `name`. */
const pass = (name: string) => reconciled(readFactoryAt(ROOT, name) as Parameters<typeof reconciled>[0]);

/** The settings the factory `name` holds. */
const settingsOf = (name: string) => readFactoryAt(ROOT, name).settings;

/** The Factory `name` proposed with `spec`, at the version it is at now. */
async function changed(name: string, spec: Record<string, unknown>) {
  const now = await run(currentOf(PLACE, name, 'Factory', name));
  return { kind: 'Factory', metadata: { name, resourceVersion: now.version ?? undefined }, spec } satisfies ProposedObject;
}

/** The proposal of `spec` for the Factory `name`, waiting. */
const proposed = async (name: string, spec: Record<string, unknown>) =>
  run(proposeProgram(OWNER, name, { title: 'A setting', objects: [await changed(name, spec)] }, PLACE));

/** The kind and the first cause of the refusal `spec` meets as it is proposed for the Factory `name`. */
const refusedAs = async (name: string, spec: Record<string, unknown>) =>
  refusalOf(proposeProgram(OWNER, name, { title: 'A setting', objects: [await changed(name, spec)] }, PLACE));

/** The proposal `proposal` of `name` approved: what it is after. */
const approved = async (name: string, proposal: string) => (await run(approveProgram(OWNER, name, proposal, PLACE))).status;

/** The settings `settings` written into the factory `name` by hand, as a write of the whole Factory does. */
const byHand = (name: string, settings: Record<string, string | number | boolean>) =>
  run(
    Effect.gen(function* () {
      const record = yield* filedFactory(name, 'upgrade');
      yield* (yield* FactoryDoor).factories.rewrite({ ...record, settings: { ...record.settings, ...settings } });
    }).pipe(Effect.provideService(StoreRoot, ROOT)),
  );

/** The Factory `name` written whole as it is served, but for its `settings`. */
const writtenWhole = async (name: string, settings: Record<string, string | number | boolean>) => {
  const { spec } = await run(factoryObject(ROOT, name).pipe(Effect.provideService(StoreRoot, ROOT)));
  return handled(FACTORY_PUT, { factory: name, spec: { ...spec, settings } }, { env: ENV, e: stage.board().e });
};

/** The change `asked` of the settings of the factory `name`, proposed and approved. */
const throughProposal = async (name: string, asked: Record<string, string | number | null>) => {
  const { phase, message } = await approved(name, (await proposed(name, { settings: asked })).metadata.name);
  assert.equal(phase, 'applied', message);
};

/** The same change, by a write of the whole factory. */
const throughWrite = (name: string, asked: Record<string, string | number | null>) =>
  writtenWhole(name, settingsMerged(settingsOf(name), asked));

/** Every file of the factory `name`'s tree by its path, with its text. */
const treeOf = (name: string) => {
  const dir = treeDir(ROOT, name);
  const files = (fs.readdirSync(dir, { recursive: true }) as string[]).filter((file) => fs.statSync(path.join(dir, file)).isFile());
  return Object.fromEntries(files.sort().map((file) => [file, fs.readFileSync(path.join(dir, file), 'utf8')]));
};

/** The memory the task of the implement step of a run started now in the factory `name` asks for. */
const memoryAsked = async (name: string) => {
  const runs = runsNow(ROOT);
  const before = new Set(runs.runs.list().map((r) => r.id));
  await stage.main(['start', 'Add a flag', '--factory', name, '--workflows', 'dev']);
  const id = runs.runs.list().find((r) => !before.has(r.id))?.id;
  assert.ok(id, 'a run is started');
  await run(advanceRun(runs.runs.read(id)));
  return stage.board().tasks.get(`${id}-implement`)?.spec.resources?.requests?.memory;
};

describe('the memory a step asks for, a setting: proposed, approved, read by the next run, and undone', () => {
  const s = story(test);
  let made = '';
  let tree: Record<string, string> = {};
  s.test('proposed: it waits, widens nothing, and changes nothing yet', async () => {
    await factory('memory');
    tree = treeOf('memory');
    const proposal = await proposed('memory', { settings: { memory: '3Gi' } });
    made = proposal.metadata.name;
    assert.deepEqual([proposal.status.phase, proposal.status.widens], ['waiting', false]);
    assert.deepEqual(proposal.status.changes, [{ resource: 'factories', name: 'memory', verb: 'update', access: 'same' }]);
    assert.deepEqual(settingsOf('memory'), HELD);
  });
  s.test('approved: that setting alone reads the new value, and the tree is byte for byte what it was, its expression kept', async () => {
    const record = JSON.parse(factoryText(ROOT, 'memory') ?? '{}');
    const after = await approved('memory', made);
    assert.equal(after.phase, 'applied', after.message);
    assert.deepEqual(settingsOf('memory'), { ...HELD, memory: '3Gi' });
    const { settings: _was, generation: _from, ...rest } = record;
    const { settings: _is, generation: _to, ...now } = JSON.parse(factoryText(ROOT, 'memory') ?? '{}');
    assert.deepEqual(now, rest);
    const before = after.before?.[0]?.spec as { settings?: unknown } | undefined;
    assert.deepEqual(before?.settings, { memory: '1Gi' }, 'what an undo puts back');
    await pass('memory');
    assert.deepEqual(treeOf('memory'), tree);
    assert.ok(tree['workflows/dev/implement.md']?.includes('${{ settings.memory }}'));
  });
  s.test('the next run started asks for that memory', async () => {
    assert.equal(await memoryAsked('memory'), '3Gi');
  });
  s.test('undone after another setting changed by hand: the first is put back alone', async () => {
    await byHand('memory', { spend: 9 });
    const undo = await run(undoProgram(OWNER, 'memory', made, PLACE));
    assert.equal((await approved('memory', undo.metadata.name)).phase, 'applied');
    assert.deepEqual(settingsOf('memory'), { ...HELD, spend: 9 });
  });
});

describe('what a setting reaches is read from the files it fills, and said to the person who approves', () => {
  const reaching = async (name: string, settings: Record<string, unknown>) => {
    const [change] = (await proposed(name, { settings })).status.changes;
    return [change?.access, change?.widenedBy];
  };
  test('a tool no longer denied and a check that runs another command widen, by their step; a tool denied besides and a budget do not; a need that checks another way does', async () => {
    await factory('reach');
    assert.deepEqual(await reaching('reach', { denied: 'WebSearch' }), ['widens', ['dev/implement: no longer denies WebFetch']]);
    assert.deepEqual(await reaching('reach', { verify: 'true' }), ['widens', ['dev/implement: its check command changes']]);
    assert.deepEqual(await reaching('reach', { denied: 'WebFetch, WebSearch' }), ['narrows', undefined]);
    assert.deepEqual(await reaching('reach', { probe: 'node ready.ts' }), ['widens', ['need dev/ready: its check command changes']]);
    assert.deepEqual(await reaching('reach', { spend: 6 }), ['same', undefined]);
  });
  test("a setting only the template's own files read widens as the program it fills, which the controller's next pass renders", async () => {
    await factory('program');
    const proposal = await proposed('program', { settings: { guard: 'node other.ts' } });
    assert.deepEqual(proposal.status.changes[0]?.widenedBy, ['program guard: its run command changes']);
    assert.equal((await approved('program', proposal.metadata.name)).phase, 'applied');
    await pass('program');
    for (const folder of [treeDir(ROOT, 'program'), appliedDir(ROOT, 'program')])
      assert.equal(JSON.parse(fs.readFileSync(path.join(folder, 'factory.json'), 'utf8')).programs.guard.run, 'node other.ts');
  });
});

describe('a change of the settings refused, nothing written', () => {
  test('as it is proposed, Invalid at the setting: one nothing declares, another type, no default to go back to, and a value a step does not load with', async () => {
    await factory('refuse');
    const at = 'spec.objects[Factory/refuse].spec.settings';
    for (const [settings, reason, key] of [
      [{ colour: 'red' }, 'FieldValueNotFound', 'colour'],
      [{ memory: 3 }, 'FieldValueInvalid', 'memory'],
      [{ spend: null }, 'FieldValueRequired', 'spend'],
      [{ memory: 'lots' }, 'FieldValueInvalid', 'memory'],
      [{ guard: ' ' }, 'FieldValueInvalid', 'guard'],
    ] as const)
      assert.deepEqual(await refusedAs('refuse', { settings }), ['Invalid', reason, `${at}.${key}`], key);
  });
  test('a value its setting does not list, proposed or written whole, is Invalid at the setting; one it lists is taken', async () => {
    const dir = await factory('listed');
    edit(dir, 'nemia.yaml', ({ spec }) => {
      spec.settings.guard.oneOf = [HELD.guard, 'node other.ts'].map((word) => ({ const: word, description: `Guards by ${word}.` }));
    });
    const asked = { guard: 'node third.ts' };
    const at = 'spec.settings.guard';
    assert.deepEqual(await refusedAs('listed', { settings: asked }), [
      'Invalid',
      'FieldValueNotSupported',
      `spec.objects[Factory/listed].${at}`,
    ]);
    await assert.rejects(throughWrite('listed', asked), refusedFor('Invalid', 'FieldValueNotSupported', { field: at }));
    assert.deepEqual(settingsOf('listed'), HELD);
    await throughWrite('listed', { guard: 'node other.ts' });
    assert.equal(settingsOf('listed')?.guard, 'node other.ts');
  });
  test('a key of a Factory no proposal changes is Invalid, never dropped', async () => {
    await factory('unread');
    const field = 'spec.objects[Factory/unread]';
    assert.deepEqual(await refusedAs('unread', { rules: 'Ours.', labelValues: {} }), ['Invalid', 'FieldValueInvalid', field]);
    assert.deepEqual(await refusedAs('unread', { settings: { memory: ['3Gi'] } }), ['Invalid', 'FieldValueInvalid', field]);
  });
  test('stale: a setting changed by hand after the proposal read the factory stands, and nothing of the proposal is written', async () => {
    await factory('stale');
    const proposal = await proposed('stale', { settings: { memory: '3Gi' } });
    await byHand('stale', { memory: '2Gi' });
    assert.equal((await approved('stale', proposal.metadata.name)).phase, 'stale');
    assert.deepEqual(settingsOf('stale'), { ...HELD, memory: '2Gi' });
  });
  test('a setting the template no longer declares as it applies leaves the rules proposed beside it unwritten', async () => {
    const dir = await factory('mixed');
    const proposal = await proposed('mixed', { rules: 'Ours.', settings: { guard: 'node other.ts' } });
    edit(dir, 'nemia.yaml', ({ spec }) => {
      spec.settings.guard.type = 'number';
      spec.settings.guard.default = 1;
    });
    assert.equal((await approved('mixed', proposal.metadata.name)).phase, 'failed');
    const { words } = await run(
      Effect.flatMap(FactoryDoor, (d) => d.rules.read(FactoryName.read('mixed'))).pipe(Effect.provideService(StoreRoot, ROOT)),
    );
    assert.notEqual(words, 'Ours.');
    assert.deepEqual(settingsOf('mixed'), HELD);
  });
});

test('a setting the factory holds no value of is set, and its undo takes the value off again', async () => {
  await factory('unheld');
  const off = await proposed('unheld', { settings: { memory: null } });
  assert.equal((await approved('unheld', off.metadata.name)).phase, 'applied');
  const { memory: _held, ...without } = HELD;
  assert.deepEqual(settingsOf('unheld'), without);
  const set = await proposed('unheld', { settings: { memory: '3Gi' } });
  assert.equal((await approved('unheld', set.metadata.name)).phase, 'applied');
  const undo = await run(undoProgram(OWNER, 'unheld', set.metadata.name, PLACE));
  assert.equal((await approved('unheld', undo.metadata.name)).phase, 'applied');
  assert.deepEqual(settingsOf('unheld'), without);
});

test("a template at another version than the factory: a setting the tree's pages declare is taken, one of the manifest's is Invalid", async () => {
  const dir = await factory('ahead');
  edit(dir, 'nemia.yaml', ({ spec }) => {
    spec.version = '0.2.0';
  });
  assert.equal((await proposed('ahead', { settings: { memory: '3Gi' } })).status.phase, 'waiting');
  const refused = await refusedAs('ahead', { settings: { guard: 'node other.ts' } });
  assert.deepEqual(refused, ['Invalid', 'FieldValueNotFound', 'spec.objects[Factory/ahead].spec.settings.guard']);
  const beside = proposeProgram(
    OWNER,
    'ahead',
    { title: 'Two', objects: [await changed('ahead', { settings: { memory: '3Gi', guard: 'node other.ts' } })] },
    PLACE,
  );
  assert.match((await run(Effect.flip(beside))).message, /--set guard=/, 'the command names the setting refused');
});

test('the setting that writes a key of the factory is read off its template, one that does not render included; none at another version', async () => {
  const dir = await factory('keys');
  const keys = () => run(keySettingsOf(ROOT, readFactoryAt(ROOT, 'keys')).pipe(Effect.provideService(StoreRoot, ROOT)));
  assert.deepEqual(await keys(), {});
  edit(dir, 'nemia.yaml', ({ spec }) => (spec.labelValues = '${{ settings.guard }}'));
  assert.deepEqual(await keys(), { labelValues: ['guard'] });
  edit(dir, 'nemia.yaml', ({ spec }) => (spec.version = '9.0.0'));
  assert.deepEqual(await keys(), {});
});

test('a factory made from no template: a setting a workflow it offers declares is taken, and one none does is Invalid', async () => {
  const repo = scratch('wf-proposal-settings-plain-');
  fs.renameSync(teamCopy(), path.join(repo, 'workflows'));
  setKey(repo, 'workflows/dev/WORKFLOW.md', 'settings', PAGE);
  stage.place().world.repository(repo, {});
  await stage.main(['factory', 'add', 'plain', '--volume', `${repo}:rw`]);
  await stage.main(['factory', 'attach', 'plain', 'dev']);
  const proposal = await proposed('plain', { settings: { spend: 4, keptSkills: '' } });
  assert.equal((await approved('plain', proposal.metadata.name)).phase, 'applied');
  assert.deepEqual(settingsOf('plain'), { spend: 4, keptSkills: '' });
  assert.equal((await refusedAs('plain', { settings: { colour: 'red' } }))[1], 'FieldValueNotFound');
});

describe('a factory made from a template that holds a setting that no longer fits is mended', () => {
  for (const [how, name, change] of [
    ['a proposal', 'mended-by-proposal', throughProposal],
    ['a write of the whole factory', 'mended-by-write', throughWrite],
  ] as const)
    test(`by ${how}: another setting changes beside a stray one, the stray one is taken off, and a value of another type is put right`, async () => {
      await factory(name);
      await byHand(name, { stray: 'x' });
      await change(name, { guard: 'node other.ts' });
      assert.deepEqual(settingsOf(name), { ...HELD, guard: 'node other.ts', stray: 'x' });
      await change(name, { stray: null });
      assert.deepEqual(settingsOf(name), { ...HELD, guard: 'node other.ts' });
      await byHand(name, { spend: 'lots' });
      await change(name, { spend: 6 });
      assert.deepEqual(settingsOf(name), { ...HELD, guard: 'node other.ts', spend: 6 });
    });
  test('a program changed beside the setting put right widens, by its name, though the template did not render before', async () => {
    await factory('unrendered');
    await byHand('unrendered', { spend: 'lots' });
    const [change] = (await proposed('unrendered', { settings: { spend: 6, guard: 'node other.ts' } })).status.changes;
    assert.equal(change?.access, 'widens');
    assert.ok(
      change.widenedBy?.some((line) => line.startsWith('program guard: ')),
      JSON.stringify(change.widenedBy),
    );
  });
});
