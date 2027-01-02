/**
 * A template a catalog lists, taken as one person's story, over a scratch store and a scratch repository serving as the catalog: a factory
 * made from `sdlc-like@scratch` only by the plan its preview printed, pinned to the commit the catalog read, and read again with the
 * catalog gone and its commit fetched again by its name; an upgrade that follows the repository to a newer version and asks a person
 * while nobody vouched for the catalog; one that does not ask once the person trusts it; and a template changed under its version refused.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { testEngine } from 'agent-runtime/testing';
import { scratch } from 'test-kit/scratch';
import { describe, test, vi } from 'vitest';
import { parse, stringify } from 'yaml';
import { readFactoryAt } from '../../../testing.ts';
import { testPlace } from '../../../place/memory/index.ts';
import { refusedAbout } from '../../../test/assessed.ts';
import { factoryTyped } from '../../../test/factory-typed.ts';
import { eachTest } from '../../../test/placed.ts';
import { setKey } from '../../../test/step-key.ts';
import { teamCopy } from '../../../test/team.ts';
import { templated as programsAt } from '../../../test/templated.ts';
import { handled } from '../../../test/typed.ts';
import type { Args } from '../../command/command.ts';
import type { ProposalCaller } from '../../caller/index.ts';
import type { Served } from '../../command/entry.verb.ts';
import { FACTORY_ADD } from '../factory.verb.ts';
import { FACTORY_UPGRADE } from './upgrade.verb.ts';
import { withRequestCaller } from '../../token/request-caller.verb.ts';
import type { Env } from '../../config/config.store.ts';
import { engineOf } from '../../runtime-client.ts';
import { treeDir } from '../applied/applied.store.ts';
import { Effect } from 'effect';
import { DRY_RUN_ALL } from 'objects';
import { configGiven } from '../../../test/config-given.ts';
import { listing, millBuiltins } from '../../../test/starting.ts';
import { withBuiltins } from '../../../test/templated.ts';
import { runWith as runEngine } from '../../runtime-client.ts';
import { filedFromTemplate } from '../applied/applied.verb.ts';
import { CATALOGS_ADD, CATALOGS_TRUST, CATALOGS_UPDATE, catalogRemove } from '../../skills/catalog.verb.ts';

const ROOT = scratch('wf-template-catalog-');
const ENV: Env = { ...process.env, WF_ROOT: ROOT };
const { exportTemplate, reconciled } = programsAt(ROOT);
const stand = eachTest(testPlace);
const stood = eachTest(testEngine);

/** `nemia factory <argv>` typed, over a fresh engine and place. */
const factory = (...argv: string[]) => factoryTyped(['factory', ...argv], engineOf(stood().layer), undefined, stand().place, ENV);

/** The catalogs' verbs, run over the place. */
const catalogs = {
  add: (source: string) => handled(CATALOGS_ADD, { source, name: 'scratch' }, { place: stand().place, env: ENV }),
  update: () => handled(CATALOGS_UPDATE, { name: 'scratch' }, { place: stand().place, env: ENV }),
  trust: () => handled(CATALOGS_TRUST, { name: 'scratch', trust: 'trusted' }, { place: stand().place, env: ENV }),
  remove: () => handled({ handler: () => catalogRemove('scratch') }, undefined, { place: stand().place, env: ENV }),
};

/** The factory `name`, as the controller reads it. */
const templated = (name: string) =>
  readFactoryAt(ROOT, name) as ReturnType<typeof readFactoryAt> & { template: NonNullable<ReturnType<typeof readFactoryAt>['template']> };

/** One pass of the controller over the factory `name`. */
const pass = (name: string) => reconciled(templated(name), stand().place);

/** The text of `file` in the factory `name`'s tree, or undefined where it holds none. */
const inTree = (name: string, file: string) => {
  const at = path.join(treeDir(ROOT, name), file);
  return fs.existsSync(at) ? fs.readFileSync(at, 'utf8') : undefined;
};

/** The template folder `dir`, named `sdlc-like` at `version`. */
function released(dir: string, version: string) {
  const file = path.join(dir, 'nemia.yaml');
  const doc = parse(fs.readFileSync(file, 'utf8')) as { metadata: Record<string, unknown>; spec: Record<string, unknown> };
  fs.writeFileSync(
    file,
    stringify({ ...doc, metadata: { ...doc.metadata, name: 'sdlc-like' }, spec: { ...doc.spec, version } }, { lineWidth: 0 }),
  );
}

type Add = { kind: 'add'; personOnly?: true; digest: string; line: string; trust?: string; installs: { runs: readonly string[] } };
type Upgrade = { personOnly?: true; next: { line: string; digest: string } };

/** What a refusal of a filing only a person makes says: the class and its cause, never its sentence. */
const personOnly = (err: Error & { _tag?: string; details?: { causes?: { reason?: string }[] } }) => {
  assert.equal(err._tag, 'Forbidden', err.message);
  assert.equal(err.details?.causes?.[0]?.reason, 'PersonOnly', err.message);
  return true;
};

/** What a refusal to a user who does not hold the role of an act says: the class, its cause and the field, never its sentence. */
const ungranted = (field: string) => (err: Error & { _tag?: string; details?: { causes?: { reason?: string; field?: string }[] } }) => {
  const [cause] = err.details?.causes ?? [];
  assert.deepEqual([err._tag, cause?.reason, cause?.field], ['Forbidden', 'Ungranted', field], err.message);
  return true;
};

/** The program `args` give `entry`, run as the api runs it for `caller`, over the stage's engine and place. */
const runAs = <D extends object>(caller: ProposalCaller, entry: Pick<Served<D>, 'handler'>, args: Args) =>
  handled({ handler: (given: Args) => withRequestCaller(caller)(entry.handler(given)) }, args, {
    e: engineOf(stood().layer),
    place: stand().place,
    env: ENV,
  });

/** `runAs` a store-wide agent's session. */
const asAgent = <D extends object>(entry: Pick<Served<D>, 'handler'>, args: Args) =>
  runAs({ kind: 'agent', agent: 'worker', factory: null }, entry, args);

/** `runAs` a user other than the owner, who holds none of the roles admin does not give. */
const asUser = <D extends object>(entry: Pick<Served<D>, 'handler'>, args: Args) =>
  runAs({ kind: 'user', name: 'kim', token: null }, entry, args);

const REVIEW = 'workflows/dev/review.md';

describe('a template a catalog lists', () => {
  test('is made from, read again with no catalog, and upgraded along its repository', async () => {
    vi.spyOn(console, 'log');
    const volume = scratch('wf-template-catalog-volume-');
    fs.renameSync(teamCopy(), path.join(volume, 'workflows'));
    stand().world.repository(volume, {});
    stand().world.commit(volume, 'base');
    const made = path.join(scratch('wf-template-catalog-made-'), 'team');
    exportTemplate({ dir: made, from: volume });
    const shelf = scratch('wf-template-catalog-shelf-');
    stand().world.repository(shelf, {});
    const inShelf = path.join(shelf, 'kit/templates/sdlc-like');
    fs.cpSync(made, inShelf, { recursive: true });
    released(inShelf, '0.1.0');
    setKey(inShelf, REVIEW, 'check', 'npm run one');
    const first = stand().world.commit(shelf, 'the template');
    await catalogs.add(shelf);
    const add = ['add', 'made', '--template', 'sdlc-like@scratch', '--volume', `${volume}:rw`];

    const unplanned = { kind: 'Factory', name: 'made' };
    await assert.rejects(factory(...add), refusedAbout('Invalid', unplanned, ['Preview it']));
    await assert.rejects(factory(...add, '--plan', 'sha256:0'), refusedAbout('Conflict', unplanned, ['Preview it']));
    const preview = (await factory(...add, '--dry-run')) as Add;
    assert.deepEqual([preview.kind, preview.trust, preview.installs.runs.length > 0], ['add', 'unreviewed', true]);
    assert.match(preview.line, /--plan/);
    assert.throws(
      () => readFactoryAt(ROOT, 'made'),
      (err: Error & { _tag?: string }) => err._tag === 'NotFound',
      'a preview files nothing',
    );
    await factory(...add, '--plan', preview.digest);
    const pin = { repository: shelf, path: 'kit/templates/sdlc-like', commit: first };
    assert.deepEqual(templated('made').template, { source: 'sdlc-like@scratch', version: '0.1.0', from: pin });
    assert.equal((await pass('made')).conditions[0]?.status, 'True');
    const lock = parse(inTree('made', 'nemia.lock.yaml') ?? '') as { template: { from: unknown; digest: string } };
    assert.deepEqual(lock.template.from, pin);
    assert.match(lock.template.digest, /^sha256:/);

    await catalogs.remove();
    fs.appendFileSync(path.join(inShelf, REVIEW), 'A line the commit does not hold.\n');
    fs.rmSync(path.join(ROOT, 'sources'), { recursive: true, force: true });
    const again = await pass('made');
    assert.equal(again.conditions[0]?.status, 'True', JSON.stringify(again.conditions[0]));
    assert.doesNotMatch(inTree('made', REVIEW) ?? '', /A line the commit does not hold/);
    await assert.rejects(
      factory('upgrade', 'made', '--to', '0.2.0', '--dry-run'),
      refusedAbout('NotFound', { kind: 'Catalog', name: 'sdlc-like' }, ['Add its catalog']),
    );

    fs.writeFileSync(
      path.join(inShelf, REVIEW),
      fs.readFileSync(path.join(inShelf, REVIEW), 'utf8').replace('A line the commit does not hold.\n', ''),
    );
    await catalogs.add(shelf);
    released(inShelf, '0.2.0');
    setKey(inShelf, REVIEW, 'check', 'npm run two');
    const second = stand().world.commit(shelf, 'version 0.2.0');
    await catalogs.update();
    await assert.rejects(
      factory('upgrade', 'made', '--to', '0.2.0'),
      refusedAbout('Invalid', { kind: 'Factory', name: 'made' }, ['Preview it']),
    );
    const plan = (await factory('upgrade', 'made', '--to', '0.2.0', '--dry-run')) as Upgrade;
    await factory('upgrade', 'made', '--to', '0.2.0', '--plan', plan.next.digest);
    assert.equal(templated('made').template.from?.commit, second);
    assert.equal((await pass('made')).version, '0.2.0');
    const locked = parse(inTree('made', 'nemia.lock.yaml') ?? '') as { template: { from: { commit: string } } };
    assert.equal(locked.template.from.commit, second);

    setKey(inShelf, REVIEW, 'check', 'npm run two-again');
    stand().world.commit(shelf, 'other files, same version');
    await catalogs.update();
    await assert.rejects(
      factory('upgrade', 'made', '--to', '0.2.0', '--dry-run'),
      refusedAbout('Conflict', { kind: 'Factory', name: 'made' }, ['Give the template a new version']),
    );

    await catalogs.trust();
    released(inShelf, '0.3.0');
    setKey(inShelf, REVIEW, 'check', 'npm run three');
    const third = stand().world.commit(shelf, 'version 0.3.0');
    await catalogs.update();
    await factory('upgrade', 'made', '--to', '0.3.0');
    assert.equal(templated('made').template.from?.commit, third, 'a trusted catalog files with no plan');
  });
});

describe('a template a catalog lists, from a catalog nobody vouched for', () => {
  test('is made and upgraded by a person alone who holds unvouched-code, where it runs code, until they trust the catalog', async () => {
    vi.spyOn(console, 'log');
    const volume = scratch('wf-template-catalog-volume-');
    fs.renameSync(teamCopy(), path.join(volume, 'workflows'));
    stand().world.repository(volume, {});
    stand().world.commit(volume, 'base');
    const made = path.join(scratch('wf-template-catalog-made-'), 'team');
    exportTemplate({ dir: made, from: volume });
    const shelf = scratch('wf-template-catalog-shelf-');
    stand().world.repository(shelf, {});
    const inShelf = path.join(shelf, 'kit/templates/sdlc-like');
    fs.cpSync(made, inShelf, { recursive: true });
    released(inShelf, '0.1.0');
    setKey(inShelf, REVIEW, 'check', 'npm run one');
    stand().world.commit(shelf, 'the template');
    const over = { place: stand().place, env: ENV };
    await handled(CATALOGS_ADD, { source: shelf, name: 'unvouched' }, over);
    const add = ['add', 'person', '--template', 'sdlc-like@unvouched', '--volume', `${volume}:rw`];
    const asked = { name: 'person', template: 'sdlc-like@unvouched', volumes: [`${volume}:rw`] };

    const preview = (await factory(...add, '--dry-run')) as Add;
    assert.equal(preview.personOnly, true);
    await assert.rejects(asAgent(FACTORY_ADD, { ...asked, plan: preview.digest }), personOnly);
    await assert.rejects(asUser(FACTORY_ADD, { ...asked, plan: preview.digest }), ungranted('spec.template'));
    assert.throws(
      () => readFactoryAt(ROOT, 'person'),
      (err: Error & { _tag?: string }) => err._tag === 'NotFound',
      'neither files anything',
    );
    await factory(...add, '--plan', preview.digest);
    assert.equal((await pass('person')).conditions[0]?.status, 'True');
    assert.equal(templated('person').template.version, '0.1.0');

    released(inShelf, '0.2.0');
    setKey(inShelf, REVIEW, 'check', 'npm run two');
    stand().world.commit(shelf, 'version 0.2.0');
    await handled(CATALOGS_UPDATE, { name: 'unvouched' }, over);
    const plan = (await factory('upgrade', 'person', '--to', '0.2.0', '--dry-run')) as Upgrade;
    assert.equal(plan.personOnly, true);
    await assert.rejects(asAgent(FACTORY_UPGRADE, { factory: 'person', to: '0.2.0', plan: plan.next.digest }), personOnly);
    await assert.rejects(asUser(FACTORY_UPGRADE, { factory: 'person', to: '0.2.0', plan: plan.next.digest }), ungranted('spec.template'));
    assert.equal(templated('person').template.version, '0.1.0', 'neither upgrades anything');
    await factory('upgrade', 'person', '--to', '0.2.0', '--plan', plan.next.digest);
    assert.equal((await pass('person')).version, '0.2.0');

    for (const trust of ['trusted', 'official'])
      await assert.rejects(asUser(CATALOGS_TRUST, { name: 'unvouched', trust }), ungranted('spec.trust'));
    await asUser(CATALOGS_TRUST, { name: 'unvouched', trust: 'unreviewed' });
    await handled(CATALOGS_TRUST, { name: 'unvouched', trust: 'trusted' }, over);
    released(inShelf, '0.3.0');
    setKey(inShelf, REVIEW, 'check', 'npm run three');
    stand().world.commit(shelf, 'version 0.3.0');
    await handled(CATALOGS_UPDATE, { name: 'unvouched' }, over);
    assert.equal(((await factory('upgrade', 'person', '--to', '0.3.0', '--dry-run')) as Upgrade).personOnly, undefined);
    await asAgent(FACTORY_UPGRADE, { factory: 'person', to: '0.3.0' });
    assert.equal(templated('person').template.version, '0.3.0', 'a vouched catalog is held to the roles alone');
  });
});

describe('a template a catalog lists, with starting add-ons', () => {
  test('a factory made from it, by its plan, starts with the add-ons it lists, pinned and in its plan', async () => {
    const volume = scratch('wf-template-catalog-start-volume-');
    stand().world.repository(volume, {});
    stand().world.commit(volume, 'base');
    const builtins = millBuiltins((dir, from) => exportTemplate({ dir, from }));
    const shelf = scratch('wf-template-catalog-start-shelf-');
    stand().world.repository(shelf, {});
    fs.cpSync(listing(builtins, [{ name: 'proof' }]), path.join(shelf, 'kit/templates/mill'), { recursive: true });
    stand().world.commit(shelf, 'the template');
    await catalogs.remove().catch(() => undefined);
    await catalogs.add(shelf);
    const made = (extra: object) =>
      runEngine(
        engineOf(stood().layer),
        withBuiltins(
          filedFromTemplate({ name: 'started', volumes: [`${volume}:rw`], sets: [], noTrust: true, ...extra }, 'mill@scratch'),
          builtins,
        ).pipe(Effect.provide(stand().layer), Effect.provide(configGiven(ROOT, ENV))),
      );
    const preview = (await made({ dryRun: DRY_RUN_ALL })) as unknown as { digest: string; template: { addOns?: { name: string }[] } };
    assert.deepEqual(
      preview.template.addOns?.map((one) => one.name),
      ['proof'],
    );
    await made({ plan: preview.digest });
    assert.deepEqual(
      templated('started').template.addOns?.map((one) => one.name),
      ['proof'],
    );
  });
});
