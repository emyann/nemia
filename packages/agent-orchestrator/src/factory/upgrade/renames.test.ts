/**
 * An upgrade across names an add-on's version declares it renamed (`spec.upgrade.renames`), over a scratch store and scratch builtins:
 * `lantern`, an add-on with the programs `watch` and `land`, a binding that names both and a setting, becomes `beacon`, whose one program
 * takes over both. Told whole by the template moved, then the add-on moved alone, skipped versions, a catalog and a template's own
 * declaration; what is refused, nothing written; and the pass cut before each of its writes. The decisions are proved
 * (`contracts/add-on-renames.contract.ts`), and how a file is rewritten is `renamed.test.ts`'s.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { testEngine } from 'agent-runtime/testing';
import { scratch } from 'test-kit/scratch';
import { describe, test, vi } from 'vitest';
import type { StatusDetails } from 'objects';
import { parse, stringify } from 'yaml';
import { factoryText, readFactoryAt } from '../../../testing.ts';
import { testPlace } from '../../../place/memory/index.ts';
import { factoryTyped } from '../../../test/factory-typed.ts';
import { eachTest } from '../../../test/placed.ts';
import { respecified } from '../../../test/starting.ts';
import { teamCopy } from '../../../test/team.ts';
import { templated as programsAt, withBuiltins } from '../../../test/templated.ts';
import { handled } from '../../../test/typed.ts';
import type { Env } from '../../config/config.store.ts';
import { StoreRoot } from '../../config/root.store.ts';
import { FactoryDoor } from '../door/factories.store.ts';
import { FactoryName } from '../factory.model.ts';
import { RoleDoor } from '../../role/role.store.ts';
import { parseArgv } from '../../runner.ts';
import { engineOf } from '../../runtime-client.ts';
import { CATALOGS_ADD, CATALOGS_UPDATE } from '../../skills/catalog.verb.ts';
import { appliedDir, appliedSourceDir, digestOf, entriesIn, replaceBase, replaceSource, treeDir } from '../applied/applied.store.ts';
import { FACTORY_RESOLVE, FACTORY_UPGRADE } from './upgrade.verb.ts';

const ROOT = scratch('wf-renames-');
const ENV: Env = { ...process.env, WF_ROOT: ROOT };
const { exportTemplate } = programsAt(ROOT);
const stand = eachTest(testPlace);
const stood = eachTest(testEngine);

/** The files `files` written under `dir`, in place of what it held. */
function put(dir: string, files: Readonly<Record<string, string>>) {
  fs.rmSync(dir, { recursive: true, force: true });
  for (const [file, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.writeFileSync(path.join(dir, file), text);
  }
}

const head = (kind: string, name: string) => ({ apiVersion: 'nemia.dev/v1alpha1', kind, metadata: { name, description: `The ${name}.` } });

/** A binding file that names `programs`, a comment at its head. */
const binding = (name: string, programs: readonly string[]) =>
  [
    'apiVersion: nemia.dev/v1alpha1',
    'kind: RoleBinding',
    'metadata:',
    `  name: ${name}`,
    'spec:',
    '  roleRef:',
    '    kind: ClusterRole',
    '    name: view',
    '  subjects:',
    ...programs.flatMap((program) => ['    - kind: Program', `      name: ${program}`]),
    '',
  ].join('\n');

/** The add-on `name` at `version`, which ships `programs`, a binding `lights` that names them all, and the setting `oil` they run with. */
const addOn = (name: string, version: string, programs: readonly string[], renames?: readonly Record<string, unknown>[], oil = 'oil') => ({
  'nemia.yaml': stringify({
    ...head('AddOn', name),
    spec: {
      version,
      settings: { [oil]: { type: 'string', description: 'What it burns.', default: 'whale' } },
      ...(renames && { upgrade: { renames } }),
    },
  }),
  ...Object.fromEntries(
    programs.map((program) => [
      `programs/${program}/program.yaml`,
      stringify({ ...head('Program', program), spec: { run: `light --oil \${{ settings.${oil} }}`, writes: [`lit-${program}`] } }),
    ]),
  ),
  'rolebindings/lights/rolebinding.yaml': binding('lights', programs),
});

/** What `beacon` declares it renamed at its second major. */
const RENAMED = { version: '2.0.0', addOn: 'lantern', programs: { watch: 'beacon', land: 'beacon' } };
const LANTERN = addOn('lantern', '1.0.0', ['watch', 'land']);
const BEACON = addOn('beacon', '2.0.0', ['beacon'], [RENAMED]);

type Plan = {
  next: { digest: string };
  addOns?: unknown;
  rewrites?: readonly string[];
  breaks?: readonly string[];
  merge: { conflicts: { at: string }[] };
};
type Refused = Error & { _tag?: string; details?: StatusDetails };

/** The lines of the ways out a refusal says, each under its name: a call made again's own, or its words. */
const fixesOf = (err: Refused) =>
  (err.details?.remedies ?? []).map((one) => [
    one.name,
    'hint' in one ? one.hint : (one.again?.line ?? one.acts.map((act) => act.line).join()),
  ]);

const LIGHTS = 'rolebindings/lights/rolebinding.yaml';

/**
 * The factory `name` made from the tests' team and holding the builtin add-ons `held`, `lantern` alone unless they are given, each by its
 * files, the setting `oil` given a value; with its builtin folder, its template's, and its verbs.
 */
async function lit(name: string, held: Readonly<Record<string, Readonly<Record<string, string>>>> = { lantern: LANTERN }) {
  vi.spyOn(console, 'log');
  const repo = scratch('wf-renames-repo-');
  fs.renameSync(teamCopy(), path.join(repo, 'workflows'));
  stand().world.repository(repo, {});
  stand().world.commit(repo, 'base');
  const template = path.join(scratch('wf-renames-template-'), 'team');
  exportTemplate({ dir: template, from: repo });
  const builtins = scratch('wf-renames-builtins-');
  const ships = (addOns: Readonly<Record<string, Readonly<Record<string, string>>>>) => {
    fs.rmSync(path.join(builtins, 'add-ons'), { recursive: true, force: true });
    for (const [one, files] of Object.entries(addOns)) put(path.join(builtins, 'add-ons', one), files);
  };
  ships(held);
  await factoryTyped(
    ['factory', 'add', name, '--template', template, '--volume', `${repo}:rw`],
    engineOf(stood().layer),
    undefined,
    stand().place,
    ENV,
  );
  type Asked = Parameters<typeof FACTORY_UPGRADE.handler>[0];
  const place = () => ({ e: engineOf(stood().layer), place: stand().place, env: ENV });
  const upgrade = (...words: string[]) =>
    handled(
      { handler: (input: Asked) => withBuiltins(FACTORY_UPGRADE.handler(input), builtins) },
      parseArgv(FACTORY_UPGRADE.spec, [name, ...words]) as Asked,
      place(),
    );
  const resolve = (...words: string[]) =>
    handled(
      { handler: (input: Asked) => withBuiltins(FACTORY_RESOLVE.handler(input), builtins) },
      parseArgv(FACTORY_RESOLVE.spec, [name, ...words]) as Asked,
      place(),
    );
  const record = () => readFactoryAt(ROOT, name) as Parameters<ReturnType<typeof programsAt>['reconciled']>[0] & { settings: unknown };
  const pass = () => programsAt(ROOT, builtins).reconciled(record(), stand().place);
  const preview = async (...words: string[]) => (await upgrade(...words, '--dry-run')) as Plan;
  const filed = async (...words: string[]) => {
    const plan = await preview(...words);
    await upgrade(...words, '--plan', plan.next.digest);
    return plan;
  };
  const refusal = (...words: string[]) =>
    upgrade(...words, '--dry-run').then(
      () => assert.fail('it was not refused'),
      (err: Refused) => err,
    );
  const inTree = (file: string) => path.join(treeDir(ROOT, name), file);
  const subjects = (file: string) =>
    (parse(fs.readFileSync(inTree(file), 'utf8')) as { spec: { subjects: { name: string }[] } }).spec.subjects.map((one) => one.name);
  await pass();
  const names = Object.keys(held);
  if (names.length) {
    await filed(...names.flatMap((one) => ['--add-on', one]), '--set', 'oil=olive');
    await pass();
  }
  return { template, ships, upgrade, resolve, record, pass, preview, filed, refusal, inTree, subjects };
}

/** The add-ons a factory's record names, each with its version. */
const holds = (record: ReturnType<Awaited<ReturnType<typeof lit>>['record']>) =>
  record.template.addOns?.map((one) => `${one.name} ${one.version}`);

/** A RoleBinding a person writes in the store of the factory `namespace`, naming `programs`. */
const written = (namespace: string, programs: readonly string[]) =>
  Effect.runPromise(
    Effect.provideService(
      Effect.flatMap(RoleDoor, (door) =>
        door.bindings.write({
          namespace,
          name: 'mine',
          since: '2026-01-01T00:00:00.000Z',
          spec: {
            roleRef: { kind: 'ClusterRole', name: 'view' },
            subjects: programs.map((name) => ({ kind: 'Program' as const, name })),
          },
          origin: 'user',
        }),
      ),
      StoreRoot,
      ROOT,
    ),
  );

const MOVE = {
  name: 'beacon',
  was: 'lantern',
  from: '1.0.0',
  to: '2.0.0',
  programs: [
    { from: 'watch', to: 'beacon' },
    { from: 'land', to: 'beacon' },
  ],
};

describe('an upgrade across a rename an add-on declares', () => {
  test('the template moved: refused with one fix, whose preview says the rename, and the add-on keeps its place, its setting and its bindings', async () => {
    const other = addOn('other', '1.0.0', [], undefined, 'wax');
    const { 'rolebindings/lights/rolebinding.yaml': _none, ...plain } = other;
    const at = await lit('moved', { lantern: LANTERN, other: plain });
    at.ships({ beacon: BEACON, other: plain });
    respecified(at.template, (spec) => (spec.version = '1.0.0'));
    const err = await at.refusal('--to', '1.0.0');
    assert.deepEqual(
      err.details?.causes?.map((one) => `${one.reason} ${one.field}`),
      ['AddOnMoved addOns[lantern]'],
    );
    const [[, command = ''] = [], ...others] = fixesOf(err);
    assert.deepEqual(command.split(' ').slice(3), ['moved', '--to', '1.0.0', '--add-on', 'beacon', '--dry-run']);
    assert.deepEqual(others, []);
    const plan = await at.filed('--to', '1.0.0', '--add-on', 'beacon');
    assert.deepEqual([plan.addOns, plan.rewrites, plan.merge.conflicts, plan.breaks], [[MOVE], [LIGHTS], [], undefined]);
    assert.equal((await at.pass()).conditions[0]?.reason, 'Upgraded');
    assert.deepEqual(holds(at.record()), ['beacon 2.0.0', 'other 1.0.0']);
    assert.equal((at.record().settings as { oil: string }).oil, 'olive');
    assert.deepEqual(at.subjects(LIGHTS), ['beacon']);
    const wiring = JSON.parse(fs.readFileSync(at.inTree('factory.json'), 'utf8')) as { programs: Record<string, unknown> };
    assert.deepEqual(Object.keys(wiring.programs), ['beacon']);
  });

  test("the add-on moved alone: its condition's one line previews it, and the person's own bindings and subjects follow", async () => {
    const at = await lit('alone');
    const own = 'rolebindings/own/rolebinding.yaml';
    fs.mkdirSync(path.dirname(at.inTree(own)), { recursive: true });
    fs.writeFileSync(at.inTree(own), binding('own', ['land']).replace('name: land', 'name: land # the one that lands'));
    fs.appendFileSync(at.inTree(LIGHTS), '    # mine\n    - kind: Agent\n      name: writer\n');
    at.ships({ beacon: BEACON });
    const [drift] = (await at.pass()).conditions;
    assert.equal(drift?.reason, 'AddOnDrift');
    const [, line] = /nemia factory upgrade alone (.*) --dry-run/.exec(drift?.message ?? '') ?? [];
    const plan = await at.filed(...(line ?? '').split(' '));
    assert.deepEqual([plan.addOns, plan.rewrites, plan.merge.conflicts], [[MOVE], [LIGHTS, own], []]);
    assert.equal((await at.pass()).conditions[0]?.reason, 'Upgraded');
    assert.deepEqual([at.subjects(LIGHTS), at.subjects(own)], [['beacon', 'writer'], ['beacon']]);
    assert.match(fs.readFileSync(at.inTree(LIGHTS), 'utf8'), /# mine/);
    assert.match(fs.readFileSync(at.inTree(own), 'utf8'), /name: beacon # the one that lands/);
  });

  test('versions skipped: followed from before the rename, and a later name that is a former one left alone from after it', async () => {
    const later = addOn('beacon', '3.1.0', ['beacon'], [RENAMED]);
    const before = await lit('skipped');
    before.ships({ beacon: later });
    assert.deepEqual((await before.filed('--add-on', 'beacon')).addOns, [{ ...MOVE, to: '3.1.0' }]);
    await before.pass();
    assert.deepEqual(before.subjects(LIGHTS), ['beacon']);

    const port = addOn('port', '1.0.0', ['land'], undefined, 'tar');
    const { 'rolebindings/lights/rolebinding.yaml': docks, 'nemia.yaml': manifest, ...programs } = port;
    const docked = { 'nemia.yaml': manifest, ...programs, 'rolebindings/docks/rolebinding.yaml': (docks ?? '').replace('lights', 'docks') };
    const after = await lit('after', { beacon: BEACON, port: docked });
    const own = 'rolebindings/own/rolebinding.yaml';
    fs.mkdirSync(path.dirname(after.inTree(own)), { recursive: true });
    fs.writeFileSync(after.inTree(own), binding('own', ['land']));
    after.ships({ beacon: later, port: docked });
    const plan = await after.filed('--add-on', 'beacon');
    assert.deepEqual([plan.addOns, plan.rewrites], [[{ name: 'beacon', from: '2.0.0', to: '3.1.0' }], undefined]);
    await after.pass();
    assert.deepEqual(after.subjects(own), ['land']);
  });

  test('REFUSED, nothing written: held under both names, the old name typed, and a binding of the store left behind', async () => {
    const both = addOn('beacon', '1.0.0', ['glow'], undefined, 'gas');
    const { 'rolebindings/lights/rolebinding.yaml': _none, ...plain } = both;
    const twice = await lit('twice', { lantern: LANTERN, beacon: plain });
    twice.ships({ beacon: BEACON });
    const kept = factoryText(ROOT, 'twice');
    const held = await twice.refusal('--add-on', 'beacon');
    assert.deepEqual(
      [held._tag, fixesOf(held)],
      ['Conflict', [['Go without lantern', 'nemia factory upgrade twice --detach lantern --dry-run']]],
    );
    assert.match(held.message, /lantern and beacon/);
    assert.equal(factoryText(ROOT, 'twice'), kept);

    const at = await lit('behind');
    at.ships({ beacon: BEACON });
    const file = factoryText(ROOT, 'behind');
    const typed = await at.refusal('--add-on', 'lantern');
    assert.equal(typed._tag, 'NotFound');
    assert.deepEqual(fixesOf(typed)[0]?.[0], 'Name beacon');
    await written('behind', ['land']);
    const behind = await at.refusal('--add-on', 'beacon');
    assert.deepEqual([behind._tag, behind.details?.causes?.map((one) => one.field)], ['Conflict', ['RoleBinding/mine']]);
    assert.match(behind.message, /- \{ kind: Program, name: beacon \}/);
    assert.equal(factoryText(ROOT, 'behind'), file);
    await written('behind', ['land', 'beacon']);
    assert.deepEqual((await at.preview('--add-on', 'beacon')).addOns, [MOVE], 'a binding that names both follows');
  });

  test('HELD: a binding of the tree that names a program dropped with no word of it is said to break, and the tree is left as it is', async () => {
    const at = await lit('dropped');
    const own = 'rolebindings/own/rolebinding.yaml';
    fs.mkdirSync(path.dirname(at.inTree(own)), { recursive: true });
    fs.writeFileSync(at.inTree(own), binding('own', ['land']));
    at.ships({ lantern: addOn('lantern', '1.1.0', ['watch']) });
    const plan = await at.filed('--add-on', 'lantern');
    assert.equal(plan.breaks?.length, 1);
    assert.match(plan.breaks?.[0] ?? '', /^rolebindings\/own\/rolebinding\.yaml .*land/);
    assert.equal((await at.pass()).conditions[0]?.reason, 'MergeBreaks');
    assert.deepEqual(at.subjects(LIGHTS), ['watch', 'land']);
  });

  test('a binding that named no program of the factory before the upgrade does not hold it', async () => {
    const at = await lit('dangling');
    const own = 'rolebindings/own/rolebinding.yaml';
    fs.mkdirSync(path.dirname(at.inTree(own)), { recursive: true });
    fs.writeFileSync(at.inTree(own), binding('own', ['ghost']));
    at.ships({ beacon: BEACON });
    assert.equal((await at.filed('--add-on', 'beacon')).breaks, undefined);
    assert.equal((await at.pass()).conditions[0]?.reason, 'Upgraded');
  });

  test('a setting that gave way is carried to the one that replaces it, said by the plan and written once; one typed wins over it', async () => {
    const says = 'It burns gas now.';
    const entry = { version: '2.0.0', settings: [{ from: 'oil', to: 'gas', says }] };
    const before = addOn('lantern', '1.0.0', ['watch']);
    const after = addOn('lantern', '2.0.0', ['watch'], [entry], 'gas');
    const moved = async (name: string, ...typed: string[]) => {
      const at = await lit(name, {});
      at.ships({ lantern: before });
      await at.filed('--add-on', 'lantern', '--set', 'oil=seal');
      await at.pass();
      at.ships({ lantern: after });
      const plan = await at.filed('--add-on', 'lantern', ...typed);
      await at.pass();
      return { at, plan };
    };
    const { at, plan } = await moved('gave');
    const move = { name: 'lantern', from: '1.0.0', to: '2.0.0', settings: [{ from: 'oil', to: 'gas', value: 'seal', says }] };
    assert.deepEqual([plan.addOns, at.record().settings], [[move], { gas: 'seal' }]);
    at.ships({ lantern: { ...after, 'nemia.yaml': (after['nemia.yaml'] ?? '').replace('version: 2.0.0', 'version: 2.0.1') } });
    const next = await at.filed('--add-on', 'lantern');
    await at.pass();
    assert.deepEqual([next.addOns, at.record().settings], [[{ name: 'lantern', from: '2.0.0', to: '2.0.1' }], { gas: 'seal' }]);
    const typed = await moved('typed', '--set', 'gas=town');
    assert.deepEqual(typed.at.record().settings, { gas: 'town' });
  });

  test('every rename a binding of the store is behind on is said at once', async () => {
    const at = await lit('apart');
    const programs = { watch: 'lamp', land: 'beacon' };
    at.ships({ beacon: addOn('beacon', '2.0.0', ['lamp', 'beacon'], [{ ...RENAMED, programs }]) });
    await written('apart', ['watch', 'land']);
    const behind = await at.refusal('--add-on', 'beacon');
    assert.match(behind.message, /name: lamp \}.*name: beacon \}/);
    assert.match(fixesOf(behind)[0]?.[1] ?? '', /name: lamp \}.*name: beacon \}/);
    await written('apart', ['watch', 'land', 'lamp', 'beacon']);
    assert.equal((await at.preview('--add-on', 'beacon')).merge.conflicts.length, 0);
  });

  test("a line both sides changed is resolved at the preview's address, so every merge reads the same sides", async () => {
    const at = await lit('asked');
    const role = (name: string) => fs.readFileSync(at.inTree(LIGHTS), 'utf8').replace('name: view', `name: ${name}`);
    fs.writeFileSync(at.inTree(LIGHTS), role('edit'));
    const theirs = (BEACON[LIGHTS] ?? '').replace('name: view', 'name: admin');
    at.ships({ beacon: { ...BEACON, [LIGHTS]: theirs } });
    const { merge } = await at.filed('--add-on', 'beacon');
    assert.equal(merge.conflicts.length, 1);
    assert.equal((await at.pass()).conditions.find((one) => one.type === 'ConflictsPending')?.status, 'True');
    await at.resolve(merge.conflicts[0]?.at ?? '', '--ours');
    assert.equal((await at.pass()).conditions[0]?.reason, 'Upgraded');
    assert.match(fs.readFileSync(at.inTree(LIGHTS), 'utf8'), /name: edit/);
    assert.deepEqual(at.subjects(LIGHTS), ['beacon']);
  });

  test('a pass cut after the tree, the source or the base was written ends, at the next, at the same tree and base', async () => {
    const at = await lit('cut');
    fs.appendFileSync(at.inTree(LIGHTS), '    - kind: Program\n      name: watch\n      namespace: elsewhere\n');
    at.ships({ beacon: BEACON });
    await at.filed('--add-on', 'beacon');
    const name = FactoryName.read('cut');
    const status = <A>(use: (door: typeof FactoryDoor.Service.status) => Effect.Effect<A, unknown, StoreRoot>) =>
      Effect.runPromise(
        Effect.provideService(
          Effect.flatMap(FactoryDoor, (door) => use(door.status)),
          StoreRoot,
          ROOT,
        ),
      );
    const before = {
      base: entriesIn(appliedDir(ROOT, 'cut')),
      source: entriesIn(appliedSourceDir(ROOT, 'cut')),
      status: await status((door) => door.read(name)),
    };
    const digests = () => [treeDir, appliedDir, appliedSourceDir].map((dir) => digestOf(entriesIn(dir(ROOT, 'cut'))));
    assert.equal((await at.pass()).conditions[0]?.reason, 'Upgraded');
    const whole = digests();
    assert.deepEqual(at.subjects(LIGHTS), ['beacon', 'watch'], 'a program of another factory keeps its name');
    for (const written of [['tree'], ['tree', 'source'], ['tree', 'source', 'base']]) {
      if (!written.includes('source')) replaceSource(ROOT, 'cut', before.source);
      if (!written.includes('base')) replaceBase(ROOT, 'cut', before.base);
      const { status: last } = before;
      assert.ok(last);
      await status((door) => door.write(name, last));
      const { version, conditions } = await at.pass();
      assert.deepEqual([digests(), version, conditions[0]?.status], [whole, '0.1.0', 'True'], `cut after ${written.join(', ')}`);
    }
  });

  test('a declaration of the template that names the new add-on attaches no second one beside the old', async () => {
    const at = await lit('declared');
    at.ships({ lantern: LANTERN, beacon: BEACON });
    respecified(at.template, (spec) => Object.assign(spec, { version: '1.0.0', upgrade: { addOns: [{ name: 'beacon' }] } }));
    const plan = await at.preview('--to', '1.0.0');
    assert.equal(plan.addOns, undefined);
  });

  test('a declaration that names the add-on by its former name: one the factory has, or left out by the one way offered', async () => {
    const names = (template: string) =>
      respecified(template, (spec) => Object.assign(spec, { version: '1.0.0', upgrade: { addOns: [{ name: 'lantern' }] } }));
    const has = await lit('formerly', { beacon: BEACON });
    names(has.template);
    assert.equal((await has.preview('--to', '1.0.0')).addOns, undefined);

    const none = await lit('neither', {});
    none.ships({ beacon: BEACON });
    names(none.template);
    const err = await none.refusal('--to', '1.0.0');
    assert.equal(err._tag, 'NotFound');
    const [[, command = ''] = [], ...others] = fixesOf(err);
    assert.deepEqual(command.split(' ').slice(3), ['neither', '--to', '1.0.0', '--detach', 'lantern', '--dry-run']);
    assert.deepEqual(others, []);
    assert.equal((await none.preview('--to', '1.0.0', '--detach', 'lantern')).addOns, undefined);
  });

  test('a catalog that lists the new name alone refuses the old with it, and the new one takes its place at the commit', async () => {
    const at = await lit('listed', {});
    const kit = scratch('wf-renames-kit-');
    const lists = (name: string, files: Readonly<Record<string, string>>) => {
      put(path.join(kit, 'add-ons', name), files);
      stand().world.commit(kit, name);
    };
    stand().world.repository(kit, {});
    lists('lantern', LANTERN);
    const place = { place: stand().place, env: ENV };
    await handled(CATALOGS_ADD, { source: kit, name: 'kit' }, place);
    await at.filed('--add-on', 'lantern@kit');
    await at.pass();
    fs.rmSync(path.join(kit, 'add-ons/lantern'), { recursive: true });
    lists('beacon', BEACON);
    await handled(CATALOGS_UPDATE, { name: 'kit' }, place);
    const err = await at.refusal('--add-on', 'lantern@kit');
    assert.deepEqual([err._tag, fixesOf(err)[0]?.[0]], ['NotFound', 'Name beacon@kit']);
    await at.filed('--add-on', 'beacon@kit');
    assert.equal((await at.pass()).conditions[0]?.reason, 'Upgraded');
    assert.deepEqual(holds(at.record()), ['beacon 2.0.0']);
    assert.ok(at.record().template.addOns?.[0]?.from?.commit);
  });
});
