/**
 * The Factory's writes that name a template or a folder, served as endpoints of `objects`' `Api` and calling the package's entries by
 * type: a factory filed (`nemia factory add`), a volume mounted and taken off (`nemia apply -f volume.yaml -n <factory>`,
 * `rm`), a factory made from a
 * template sent packed by `nemia template pack`'s code, named as a builtin or by its folder's whole path (`nemia factory add
 * --template`), a
 * hand-made one previewed and taken over (`nemia factory upgrade --dry-run`, `adopt`), a templated one previewed and upgraded by the
 * plan's digest
 * (`nemia factory upgrade --dry-run`, `upgrade`), and a conflict's choice sent as its text (`nemia factory resolve`). Each is a story
 * in the harness's
 * store whose answer is read back from disk, then its refusals by status, each leaving the factory's file as it was; an archive sent is
 * kept under the store where a factory is made from it, and gone after a preview or a refusal. A factory filed or applied on a
 * repository's git URL is cloned by the place under the store, and refused with nothing filed where it cannot be. Over the stand-ins
 * (`appOver`), a scratch builtin folder given to the app.
 */
import { root } from '../../test/harness.ts';
import { beforeAll, describe, test } from 'vitest';
import { teardowns } from 'test-kit/checkpoints';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { Effect, Layer, Schema } from 'effect';
import { testEngine } from 'agent-runtime/testing';
import { BuiltinTemplates, addFactory, factoryText, testPlace } from 'agent-orchestrator/testing';
import {
  RoleDoor,
  TokenDoor,
  reconcileOnce,
  sentTemplatesDir,
  StoreRoot,
  TemplateReadings,
  templateGiven,
  tokenDoorAt,
  volumeBase,
} from 'agent-orchestrator';
import { scratch } from 'test-kit/scratch';
import { story } from 'test-kit/checkpoints';
import { Status } from 'objects';
import { appOver, eachTest, engineFor } from '../../test/placed.ts';
import { appOf, liveOf } from '../app.ts';
import { Engine } from '../store.ts';
import { OBJECT_BODY_LIMIT } from '../objects/serve.ts';

type Factory = import('objects').Factory;
type FactoryCreated = import('objects').FactoryCreated;
type Volume = import('objects').Volume;
type FactoryMade = Required<import('objects').FactoryCreated>;
type FactoryAdopted = import('objects').FactoryAdopted;
type FactoryAddPlan = import('objects').FactoryAddPlan;
type FactoryPreview = import('objects').FactoryUpgradePlan | import('objects').FactoryAdoptPlan;
type FactoryUpgradePlan = import('objects').FactoryUpgradePlan;
type FactoryUpgraded = import('objects').FactoryUpgraded;
type FactoryResolved = import('objects').FactoryResolved;

const write = (file: string, text: string) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
};

/** The template `name` in `folder` at `version`: one workflow, `press`, whose step `draft` the agent `drafter` fills. */
function template(folder: string, name: string, version = '0.1.0') {
  const at = path.join(folder, name);
  write(
    path.join(at, 'nemia.yaml'),
    `apiVersion: nemia.dev/v1alpha1\nkind: FactoryTemplate\nmetadata:\n  name: ${name}\n  description: A mill that presses drafts.\nspec:\n  version: ${version}\n  hires:\n    press/draft: drafter\n`,
  );
  write(path.join(at, 'workflows', 'press', 'WORKFLOW.md'), '---\ndescription: Press a draft.\n---\nPress a draft.\n');
  write(path.join(at, 'workflows', 'press', 'draft.md'), '---\nkind: step\nplace: git\n---\nDraft the page.\n');
  write(
    path.join(at, 'agents', 'drafter', 'agent.yaml'),
    'apiVersion: nemia.dev/v1alpha1\nkind: Agent\nmetadata:\n  name: drafter\nspec:\n  role: Drafter\n  description: Drafts a page.\n  harness: claude\n',
  );
  write(path.join(at, 'agents', 'drafter', 'instructions.md'), 'You draft.\n');
  return at;
}

/** A builtin folder holding `mill`, and a template folder of the person's, `press`, sent packed. */
const builtins = scratch('nemia-api-templated-builtins-');
template(builtins, 'mill');
const press = template(scratch('nemia-api-templated-own-'), 'press');

/** A factory's places, by their whole paths: a repository of each test's place, and a plain folder. */
const repo = scratch('nemia-api-templated-repo-');
const data = scratch('nemia-api-templated-data-');
for (const name of ['plain', 'refused']) addFactory({ name, volumes: [repo].map((r) => `${r}:rw`) });

const stand = eachTest(() => {
  const place = testPlace();
  place.world.repository(repo, {});
  return place;
});
const standIn = eachTest(testEngine);
const app = eachTest(() => appOver(standIn(), stand(), Layer.succeed(BuiltinTemplates)(builtins)));

const json = { 'content-type': 'application/json' };
const send = (method: string, url: string, body: unknown = {}) => app().request(url, { method, headers: json, body: JSON.stringify(body) });

/** What the request answered, its status asserted. */
async function answered<T>(res: Response | Promise<Response>, status = 200) {
  const answer = await res;
  const body = (await answer.json()) as T;
  assert.equal(answer.status, status, JSON.stringify(body));
  return body;
}

/** The factory's file as it is on disk, or null where there is none: what a refusal must leave as it was. */
const fileOf = (name: string) => {
  return factoryText(root, name) ?? null;
};

/** That `res` was refused with `status`, and the factory `name`'s file is as it was before. */
async function refused(name: string, res: () => Response | Promise<Response>, status: number) {
  const before = fileOf(name);
  const answer = await res();
  assert.equal(answer.status, status, await answer.text());
  assert.equal(fileOf(name), before, `${name}'s file is left as it was`);
}

/** The archives the store keeps of the templates sent to it. */
const sent = () => {
  const dir = sentTemplatesDir(root);
  return fs.existsSync(dir) ? fs.readdirSync(dir).sort() : [];
};

/** The template at `at` as a request sends it: `nemia template pack`'s archive in base64, or a builtin's name. */
const given = (at: string) => Effect.runPromise(templateGiven(at));

/** One pass of the factory controller over the harness's store: each factory made from a template rendered. */
const reconciled = () =>
  Effect.runPromise(reconcileOnce().pipe(Effect.provideService(StoreRoot, root), Effect.provideService(BuiltinTemplates, builtins)));

describe('a person files a factory over the api, then mounts a volume and takes it off; each refusal leaves its file as it was', () => {
  const s = story(test);
  s.test('a POST of the name and its repositories files it, its places left untrusted with noTrust', async () => {
    const body = await answered<FactoryCreated>(send('POST', '/api/factories', { name: 'tiles', volumes: [`${repo}:rw`], noTrust: true }));
    assert.deepEqual(
      body.volumes.map((v) => v.path),
      [repo],
    );
    assert.deepEqual(body.trusts, []);
    assert.deepEqual(
      JSON.parse(fileOf('tiles') ?? '{}').volumes.map((v: { path: string }) => v.path),
      [repo],
    );
  });
  s.test('REFUSED: a repository named from where the api runs is a 422, the default factory a 409, a second filing a 409', async () => {
    await refused('stones', () => send('POST', '/api/factories', { name: 'stones', volumes: ['repo:rw'], noTrust: true }), 422);
    await refused('default', () => send('POST', '/api/factories', { name: 'default', volumes: [`${repo}:rw`], noTrust: true }), 409);
    const taken = fileOf('tiles');
    const again = await send('POST', '/api/factories', { name: 'tiles', volumes: [`${repo}:rw`], noTrust: true });
    const answer = (await again.json()) as { reason?: string; details?: unknown };
    assert.equal(again.status, 409);
    assert.deepEqual([answer.reason, answer.details], ['AlreadyExists', { kind: 'Factory', name: 'tiles' }]);
    assert.equal(fileOf('tiles'), taken, "tiles' file is left as it was");
  });
  s.test("a volume mounted read-only is written in the factory's file by a PUT of the Volume; its DELETE takes it off", async () => {
    const added = await answered<Volume>(
      send('PUT', `/api/namespaces/tiles/volumes/${volumeBase(data)}`, { spec: { path: data, readOnly: true } }),
    );
    assert.deepEqual([added.spec.path, added.spec.readOnly, added.written?.file === undefined], [data, true, false]);
    assert.equal(JSON.parse(fileOf('tiles') ?? '{}').volumes.length, 2, 'beside the repository it works on');
    const removed = await answered<Volume>(
      app().request(`/api/namespaces/tiles/volumes/${added.metadata.name}`, { method: 'DELETE', headers: json, body: '{}' }),
    );
    assert.equal(removed.spec.path, data);
    assert.deepEqual(
      JSON.parse(fileOf('tiles') ?? '{}').volumes.map((v: { path: string }) => v.path),
      [repo],
    );
  });
  s.test('REFUSED: a volume named from where the api runs is a 422, a volume the factory does not mount a 404 on its DELETE', async () => {
    await refused('tiles', () => send('PUT', '/api/namespaces/tiles/volumes/data', { spec: { path: 'data', readOnly: true } }), 422);
    await refused('tiles', () => app().request('/api/namespaces/tiles/volumes/data', { method: 'DELETE', headers: json, body: '{}' }), 404);
  });
});

/** A repository of this test's place at a folder of its own, one commit on it, its `file://` URL and where the store keeps its clone. */
function origin() {
  const dir = path.join(scratch('nemia-api-templated-origin-'), 'o', 'r');
  fs.mkdirSync(dir, { recursive: true });
  stand().world.repository(dir, { 'a.txt': 'one\n' });
  const into = path.join(root, 'clones', 'localhost', ...dir.split(path.sep).filter(Boolean));
  return { url: pathToFileURL(dir).href, head: stand().world.head(dir), into };
}

describe('a person on another machine files a factory by its git URL over the api; the api clones it, and refuses with nothing filed what it cannot clone', () => {
  let url!: string;
  let head!: string;
  let into!: string;
  beforeAll(() => {
    const t = teardowns();
    ({ url, head, into } = origin());
    return t.end;
  });
  const s = story(test);
  s.test('a POST naming the repository by its URL clones it under the store and files the factory with its origin', async () => {
    const body = await answered<FactoryCreated>(send('POST', '/api/factories', { name: 'quarry', volumes: [`${url}:rw`], noTrust: true }));
    assert.deepEqual(
      body.volumes.map((v) => v.path),
      [into],
    );
    const file = JSON.parse(fileOf('quarry') ?? '{}');
    assert.deepEqual(file.volumes, [{ path: into, readOnly: false, origin: url, name: 'r' }]);
    assert.equal(stand().world.head(into), head);
  });
  s.test('a make from a template naming the repository by its URL files the factory on the same clone, with its origin', async () => {
    const body = await answered<FactoryMade>(
      send('POST', '/api/factories', { name: 'kiln', template: { name: 'mill' }, volumes: [`${url}:rw`], noTrust: true }),
    );
    assert.deepEqual(
      body.volumes.map((v) => v.path),
      [into],
    );
    const file = JSON.parse(fileOf('kiln') ?? '{}');
    assert.deepEqual(file.volumes, [{ path: into, readOnly: false, origin: url, name: 'r' }]);
  });
  s.test('REFUSED: a URL with a password, one naming no repository, and a relative path are 422s, nothing filed or cloned', async () => {
    await refused(
      'secret',
      () => send('POST', '/api/factories', { name: 'secret', volumes: ['https://u:p@host/o/r:rw'], noTrust: true }),
      422,
    );
    const none = path.join(scratch('nemia-api-templated-none-'), 'none');
    await refused(
      'none',
      () => send('POST', '/api/factories', { name: 'none', volumes: [`${pathToFileURL(none).href}:rw`], noTrust: true }),
      422,
    );
    assert.equal(fs.existsSync(path.join(root, 'clones', 'localhost', ...none.split(path.sep).filter(Boolean))), false);
    await refused('relative', () => send('POST', '/api/factories', { name: 'relative', volumes: ['repo:rw'], noTrust: true }), 422);
    await refused(
      'relative',
      () => send('POST', '/api/factories', { name: 'relative', template: { name: 'mill' }, volumes: ['repo:rw'], noTrust: true }),
      422,
    );
  });
});

describe('a person applies a template sent packed, and a builtin by its name; the archive is kept where the factory names it', () => {
  const s = story(test);
  s.test("an archive packed by template pack's code makes the factory, read from the store's copy of it", async () => {
    const before = sent();
    const body = await answered<FactoryMade>(
      send('POST', '/api/factories', { name: 'pressed', template: await given(press), volumes: [`${repo}:rw`], noTrust: true }),
    );
    const kept = sent().filter((f) => !before.includes(f));
    assert.equal(kept.length, 1, 'the archive sent is kept under the store');
    assert.equal(body.template.source, path.join(sentTemplatesDir(root), kept[0] ?? ''));
    assert.equal(JSON.parse(fileOf('pressed') ?? '{}').template.source, body.template.source);
  });
  s.test("a builtin's name makes the factory from the builtin template of that name, and keeps nothing", async () => {
    const before = sent();
    const body = await answered<FactoryMade>(
      send('POST', '/api/factories', { name: 'milled', template: { name: 'mill' }, volumes: [`${repo}:rw`], noTrust: true }),
    );
    assert.deepEqual([body.template.source, body.place], ['mill', path.join(builtins, 'mill')]);
    assert.deepEqual(sent(), before);
  });
  s.test("a template's folder of the api's machine, by its whole path, makes the factory read from it, and keeps nothing", async () => {
    const before = sent();
    const body = await answered<FactoryMade>(
      send('POST', '/api/factories', { name: 'foldered', template: { path: press }, volumes: [`${repo}:rw`], noTrust: true }),
    );
    assert.equal(body.template.source, press);
    assert.equal(JSON.parse(fileOf('foldered') ?? '{}').template.source, press);
    assert.deepEqual(sent(), before);
    await refused(
      'broken',
      () => send('POST', '/api/factories', { name: 'broken', template: { path: 'press' }, volumes: [`${repo}:rw`] }),
      422,
    );
  });
  s.test(
    'REFUSED: bytes that are no archive and a name that is no template are 422s, nothing kept; a body past the bound a 413',
    async () => {
      const before = sent();
      const bytes = Buffer.from('no archive').toString('base64');
      await refused(
        'broken',
        () => send('POST', '/api/factories', { name: 'broken', template: { archive: bytes }, volumes: [`${repo}:rw`] }),
        422,
      );
      await refused(
        'broken',
        () => send('POST', '/api/factories', { name: 'broken', template: { name: '../mill' }, volumes: [`${repo}:rw`] }),
        422,
      );
      const large = 'A'.repeat(Number(OBJECT_BODY_LIMIT) + 1);
      await refused(
        'broken',
        () => send('POST', '/api/factories', { name: 'broken', template: { archive: large }, volumes: [`${repo}:rw`] }),
        413,
      );
      assert.deepEqual(sent(), before, 'a refused make keeps no archive');
    },
  );
  s.test('REFUSED: a template that cannot make the factory is a 422, and the archive it sent is gone', async () => {
    const before = sent();
    const bare = template(scratch('nemia-api-templated-unchecked-'), 'bare');
    fs.rmSync(path.join(bare, 'nemia.yaml'));
    await refused(
      'bare',
      async () => send('POST', '/api/factories', { name: 'bare', template: await given(bare), volumes: [`${repo}:rw`] }),
      422,
    );
    assert.deepEqual(sent(), before);
  });
});

describe('a person previews a factory made from a template', () => {
  const s = story(test);
  s.test('a dry-run create answers the plan and its digest, files nothing and keeps no archive', async () => {
    const before = sent();
    const plan = await answered<FactoryAddPlan>(
      send('POST', '/api/factories?dryRun=All', { name: 'previewed', template: await given(press), volumes: [`${repo}:rw`] }),
    );
    assert.deepEqual([plan.kind, plan.name, plan.template.version], ['add', 'previewed', '0.1.0']);
    assert.match(plan.digest, /^sha256:/);
    assert.equal(fileOf('previewed'), null);
    assert.deepEqual(sent(), before, 'a preview keeps none of what it was sent');
  });
});

describe('a person writes whole a factory made from a template: the keys the template writes change by their setting, never by the write', () => {
  const s = story(test);
  const read = () => answered<Factory>(app().request('/api/factories/keyed'));
  const put = (served: Factory, change: Partial<Factory['spec']>, query = '') =>
    send('PUT', `/api/factories/keyed${query}`, {
      metadata: { resourceVersion: served.metadata.resourceVersion },
      spec: { ...served.spec, ...change },
    });
  const refusalOf = async (change: Partial<Factory['spec']>, query = '') => {
    const served = await read();
    const before = fileOf('keyed');
    const { reason, details } = await answered<Status>(put(served, change, query), 422);
    assert.equal(fileOf('keyed'), before);
    assert.deepEqual((await read()).spec, served.spec);
    return [reason, details?.kind, details?.name, details?.causes?.map((cause) => [cause.reason, cause.field])];
  };
  const refusedAt = (...fields: string[]) => ['Invalid', 'Factory', 'keyed', fields.map((field) => ['FieldValueInvalid', field])];

  s.test('the factory is made, and serves the three keys as its template renders them', async () => {
    const folder = template(scratch('nemia-api-templated-keyed-'), 'keyed');
    write(path.join(folder, 'workflows', 'trim', 'WORKFLOW.md'), '---\ndescription: Trim a draft.\n---\nTrim a draft.\n');
    write(path.join(folder, 'workflows', 'trim', 'cut.md'), '---\nkind: step\nplace: git\n---\nCut the page.\n');
    fs.appendFileSync(
      path.join(folder, 'nemia.yaml'),
      [
        '    trim/cut: drafter',
        '  settings:',
        '    labels: { type: string, description: The values of each label., default: work=fix }',
        '    first: { type: string, description: Where a first card runs., default: press }',
        "  labelValues: '${{ settings.labels }}'",
        '  requiredLabels: work',
        "  firstWorkflow: '${{ settings.first }}'",
        '',
      ].join('\n'),
    );
    await answered<FactoryMade>(
      send('POST', '/api/factories', { name: 'keyed', template: { path: folder }, volumes: [`${repo}:rw`], noTrust: true }),
    );
    await reconciled();
    const { labelValues, requiredLabels, firstWorkflow } = (await read()).spec;
    assert.deepEqual([labelValues, requiredLabels, firstWorkflow], [{ work: ['fix'] }, ['work'], 'press']);
  });
  s.test('the factory read back and written again unchanged is taken', async () => {
    const served = await read();
    assert.deepEqual((await answered<Factory>(put(served, {}))).spec, served.spec);
  });
  for (const [what, change, field] of [
    ['label values changed', { labelValues: { work: ['fix', 'feature'] } }, 'spec.labelValues'],
    ['required labels changed', { requiredLabels: ['work', 'area'] }, 'spec.requiredLabels'],
    ['a first workflow changed', { firstWorkflow: 'trim' }, 'spec.firstWorkflow'],
    ['a first workflow left out', { firstWorkflow: undefined }, 'spec.firstWorkflow'],
  ] as const)
    s.test(`REFUSED: ${what} is a 422 naming the field, on a dry run too, and nothing is written`, async () => {
      assert.deepEqual(await refusalOf(change), refusedAt(field));
      assert.deepEqual(await refusalOf(change, '?dryRun=All'), refusedAt(field));
    });
  s.test('REFUSED: the three changed at once are named together', async () => {
    assert.deepEqual(
      await refusalOf({ labelValues: {}, requiredLabels: [], firstWorkflow: 'trim' }),
      refusedAt('spec.labelValues', 'spec.requiredLabels', 'spec.firstWorkflow'),
    );
  });
  s.test('REFUSED: a setting that names no workflow of the template as the first is a 422 at that setting', async () => {
    assert.deepEqual(await refusalOf({ settings: { ...(await read()).spec.settings, first: 'nope' } }), refusedAt('spec.settings.first'));
  });
  s.test('the setting changed by a write changes the first workflow, once the controller has rendered it', async () => {
    const served = await read();
    await answered<Factory>(put(served, { settings: { ...served.spec.settings, first: 'trim' } }));
    await reconciled();
    assert.equal((await read()).spec.firstWorkflow, 'trim');
  });
});

describe('a person previews the takeover of a hand-made factory, then takes it over by its digest', () => {
  const s = story(test);
  let digest = '';
  s.test('a dry-run adopt with the template sent answers the takeover and its digest, and keeps no archive', async () => {
    const before = sent();
    const plan = await answered<FactoryPreview>(send('POST', '/api/factories/plain/adopt?dryRun=All', { template: await given(press) }));
    assert.equal(plan.kind, 'adopt');
    if (plan.kind !== 'adopt') return;
    assert.deepEqual(plan.plan.workflows.added, ['instructions-review', 'press', 'stats-review']);
    digest = plan.digest;
    assert.deepEqual(sent(), before, 'a preview keeps none of what it was sent');
  });
  s.test('REFUSED: an adopt by another digest is a 409, and one with no plan a 422', async () => {
    await refused(
      'plain',
      async () => send('POST', '/api/factories/plain/adopt', { template: await given(press), plan: 'sha256:00' }),
      409,
    );
    await refused('plain', async () => send('POST', '/api/factories/plain/adopt', { template: await given(press) }), 422);
  });
  s.test('an adopt by the digest takes it over: its file names the template kept under the store', async () => {
    const body = await answered<FactoryAdopted>(send('POST', '/api/factories/plain/adopt', { template: await given(press), plan: digest }));
    assert.equal(body.template.version, '0.1.0');
    assert.equal(JSON.parse(fileOf('plain') ?? '{}').template.source, body.template.source);
    assert.ok(fs.existsSync(body.template.source), 'the archive the factory names is kept');
  });
});

describe("a person previews a templated factory's upgrade, files it by its digest, and resolves its conflict with a file's text", () => {
  let folder!: string;
  let tree!: string;
  let draft!: string;
  beforeAll(async () => {
    const t = teardowns();
    folder = template(scratch('nemia-api-templated-next-'), 'press');
    await answered<FactoryMade>(
      send('POST', '/api/factories', { name: 'next', template: await given(folder), volumes: [`${repo}:rw`], noTrust: true }),
    );
    await reconciled();
    tree = path.join(root, 'factories', 'next', 'tree');
    draft = path.join('workflows', 'press', 'draft.md');
    fs.writeFileSync(path.join(tree, draft), 'Draft it our way.\n');
    write(path.join(folder, draft), 'Draft it their way.\n');
    write(path.join(folder, 'nemia.yaml'), fs.readFileSync(path.join(folder, 'nemia.yaml'), 'utf8').replace('0.1.0', '0.2.0'));
    return t.end;
  });
  const s = story(test);
  let digest = '';
  s.test('a dry-run upgrade to 0.2.0 with the template sent answers the merge, its conflict and the digest', async () => {
    const plan = await answered<FactoryPreview>(
      send('POST', '/api/factories/next/upgrade?dryRun=All', { to: '0.2.0', template: await given(folder) }),
    );
    assert.equal(plan.kind, 'upgrade');
    if (plan.kind !== 'upgrade') return;
    assert.deepEqual([plan.from, plan.to], ['0.1.0', '0.2.0']);
    assert.ok(
      plan.merge.conflicts.some((c) => c.at.startsWith(draft)),
      JSON.stringify(plan.merge.conflicts),
    );
    digest = plan.next.digest;
  });
  s.test('REFUSED: an upgrade to no version is a 422, and one by another digest a 409', async () => {
    await refused('next', () => send('POST', '/api/factories/next/upgrade', { to: '2' }), 422);
    await refused(
      'next',
      async () => send('POST', '/api/factories/next/upgrade', { to: '0.2.0', template: await given(folder), plan: 'sha256:00' }),
      409,
    );
  });
  s.test('an upgrade by the digest is filed: the file wants 0.2.0, and one conflict waits', async () => {
    const body = await answered<FactoryUpgraded>(
      send('POST', '/api/factories/next/upgrade', { to: '0.2.0', template: await given(folder), plan: digest }),
    );
    assert.deepEqual([body.from, body.to, body.conflicts], ['0.1.0', '0.2.0', 1]);
    assert.equal(JSON.parse(fileOf('next') ?? '{}').template.version, '0.2.0');
  });
  s.test('REFUSED: a choice for no conflict is a 404, and one that gives no choice a 422', async () => {
    await refused('next', () => send('POST', '/api/factories/next/resolve', { conflict: 'nowhere.md', text: 'x' }), 404);
    const plan = await answered<FactoryPreview>(send('POST', '/api/factories/next/upgrade?dryRun=All', { to: '0.2.0' }));
    const at = plan.kind === 'upgrade' ? (plan.merge.conflicts[0]?.at ?? '') : '';
    await refused('next', () => send('POST', '/api/factories/next/resolve', { conflict: at }), 422);
  });
  s.test("the conflict resolved with a file's text sent: its choice kept, none left", async () => {
    const plan = await answered<FactoryPreview>(send('POST', '/api/factories/next/upgrade?dryRun=All', { to: '0.2.0' }));
    const at = plan.kind === 'upgrade' ? (plan.merge.conflicts[0]?.at ?? '') : '';
    const body = await answered<FactoryResolved>(
      send('POST', '/api/factories/next/resolve', { conflict: at, text: 'Draft it together.\n' }),
    );
    assert.deepEqual([body.at, body.to, body.left], [at, '0.2.0', []]);
    assert.ok(fs.readFileSync(body.file, 'utf8').includes('Draft it together.'), 'the text sent is the choice kept');
  });
});

test('a conflict the preview says may take both sides is resolved with both: the answer holds the text they compose, kept as the choice', async () => {
  const folder = template(scratch('nemia-api-templated-both-'), 'press');
  const made = { name: 'sided', template: await given(folder), volumes: [`${repo}:rw`], noTrust: true };
  await answered<FactoryMade>(send('POST', '/api/factories', made));
  await reconciled();
  const draft = path.join('workflows', 'press', 'draft.md');
  fs.appendFileSync(path.join(root, 'factories', 'sided', 'tree', draft), 'Name its author.\n');
  write(path.join(folder, draft), fs.readFileSync(path.join(folder, draft), 'utf8').replace('Draft the page.', 'Draft the whole page.'));
  write(path.join(folder, 'nemia.yaml'), fs.readFileSync(path.join(folder, 'nemia.yaml'), 'utf8').replace('0.1.0', '0.2.0'));
  const wanted = { to: '0.2.0', template: await given(folder) };
  const plan = await answered<FactoryPreview>(send('POST', '/api/factories/sided/upgrade?dryRun=All', wanted));
  assert.ok(plan.kind === 'upgrade');
  const [conflict] = plan.merge.conflicts;
  assert.deepEqual([plan.merge.conflicts.length, conflict?.both], [1, { reworded: 'theirs' }]);
  await answered<FactoryUpgraded>(send('POST', '/api/factories/sided/upgrade', wanted));
  const body = await answered<FactoryResolved>(send('POST', '/api/factories/sided/resolve', { conflict: conflict?.at, both: true }));
  const text = 'Draft the whole page.\nName its author.\n';
  assert.deepEqual([body.text, body.left, body.leftBoth], [text, [], []]);
  assert.deepEqual(JSON.parse(fs.readFileSync(body.file, 'utf8')).choices, { [conflict?.at ?? '']: { text } });
});

/** The add-on `proof` at `version`, in the folder `at`: a step of `mill`'s workflow that reads the draft again. */
const proof = (at = path.join(scratch('nemia-api-templated-add-on-'), 'proof'), version = '1.0.0') => {
  write(
    path.join(at, 'nemia.yaml'),
    `apiVersion: nemia.dev/v1alpha1\nkind: AddOn\nmetadata:\n  name: proof\n  description: Reads a draft again.\nspec:\n  version: ${version}\n  needs: { template: { name: mill } }\n  hires:\n    press/proof: drafter\n  insert:\n    - { workflow: [press], node: proof, after: draft }\n`,
  );
  write(path.join(at, 'steps', 'proof.md'), '---\nkind: step\nplace: git\n---\nRead the draft again.\n');
  return at;
};

test('an upgrade whose add-on is behind is a 422 whose fix is the move; asked again with it, it is planned and filed with the version', async () => {
  const mine = template(scratch('nemia-api-templated-mine-'), 'mill');
  const at = proof();
  const url = '/api/factories/lagging/upgrade';
  await answered(send('POST', '/api/factories', { name: 'lagging', template: { path: mine }, volumes: [`${repo}:rw`], noTrust: true }));
  await reconciled();
  const attach = { addOns: [{ path: at }] };
  const first = await answered<FactoryUpgradePlan>(send('POST', `${url}?dryRun=All`, attach));
  await answered<FactoryUpgraded>(send('POST', url, { ...attach, plan: first.next.digest }));
  await reconciled();
  template(path.dirname(mine), 'mill', '0.2.0');
  proof(at, '1.1.0');
  const before = fileOf('lagging');
  const status = Schema.decodeUnknownSync(Status)(await answered(send('POST', `${url}?dryRun=All`, { to: '0.2.0' }), 422));
  assert.equal(status.reason, 'Invalid');
  assert.deepEqual(
    status.details?.causes?.map(({ reason, field }) => [reason, field]),
    [['AddOnMoved', 'addOns[proof]']],
  );
  const [fix] = status.details?.remedies ?? [];
  const again = fix !== undefined && 'again' in fix ? fix.again : undefined;
  assert.deepEqual(again?.args.addOns, { value: [at] });
  assert.equal(fileOf('lagging'), before);
  const ask = { to: '0.2.0', addOns: [{ path: at }] };
  const plan = await answered<FactoryUpgradePlan>(send('POST', `${url}?dryRun=All`, ask));
  assert.deepEqual(plan.addOns, [{ name: 'proof', from: '1.0.0', to: '1.1.0' }]);
  await answered<FactoryUpgraded>(send('POST', url, { ...ask, plan: plan.next.digest }));
  const held = JSON.parse(fileOf('lagging') ?? '{}').template;
  assert.deepEqual([held.version, held.addOns[0].version], ['0.2.0', '1.1.0']);
});

describe('a person attaches an add-on sent packed and detaches it by its name; its archive is kept where the factory names it', () => {
  const s = story(test);
  const step = () => path.join(root, 'factories', 'proofed', 'tree', 'workflows', 'press', 'proof.md');
  s.test('its preview names it and writes nothing; filed by that plan, the next pass puts its step in the tree', async () => {
    await answered(send('POST', '/api/factories', { name: 'proofed', template: { name: 'mill' }, volumes: [`${repo}:rw`], noTrust: true }));
    await reconciled();
    const before = [fileOf('proofed'), sent()];
    const addOns = [await given(proof())];
    const plan = await answered<FactoryUpgradePlan>(send('POST', '/api/factories/proofed/upgrade?dryRun=All', { addOns }));
    assert.deepEqual(plan.addOns, [{ name: 'proof', to: '1.0.0' }]);
    assert.deepEqual([fileOf('proofed'), sent()], before, 'a preview files nothing and keeps no archive');
    await refused('proofed', () => send('POST', '/api/factories/proofed/upgrade', { addOns }), 422);
    await answered<FactoryUpgraded>(send('POST', '/api/factories/proofed/upgrade', { addOns, plan: plan.next.digest }));
    const [held] = JSON.parse(fileOf('proofed') ?? '{}').template.addOns;
    assert.equal(path.dirname(held.source), sentTemplatesDir(root));
    await reconciled();
    assert.ok(fs.existsSync(step()));
  });
  s.test('detached by its name, the next pass takes its step out of the tree', async () => {
    const plan = await answered<FactoryUpgradePlan>(send('POST', '/api/factories/proofed/upgrade?dryRun=All', { detach: ['proof'] }));
    await answered<FactoryUpgraded>(send('POST', '/api/factories/proofed/upgrade', { detach: ['proof'], plan: plan.next.digest }));
    assert.equal(JSON.parse(fileOf('proofed') ?? '{}').template.addOns, undefined);
    await reconciled();
    assert.equal(fs.existsSync(step()), false);
  });
  s.test('REFUSED: a rename of a block the filing does not attach and a start no workflow suggests are 422s, nothing filed', async () => {
    const before = fileOf('proofed');
    const renames = [{ block: 'workflow/notes@bench', name: 'weekly' }];
    await refused('proofed', () => send('POST', '/api/factories/proofed/upgrade?dryRun=All', { to: '0.1.0', renames }), 422);
    await refused('proofed', () => send('POST', '/api/factories/proofed/upgrade?dryRun=All', { to: '0.1.0', accept: ['nothing'] }), 422);
    assert.equal(fileOf('proofed'), before);
  });
});

describe("an agent's session is refused what only a person files, whatever its roles grant", () => {
  const session = (task = 't-person-only') => {
    Effect.runSync(engineFor(standIn()).file({ id: task, brief: 'Do it.', cwd: '/code/app', harness: 'claude' }));
    Effect.runSync(
      Effect.gen(function* () {
        yield* (yield* RoleDoor).clusterBindings.write({
          namespace: null,
          name: 'worker-edits',
          since: '2026-10-02T09:00:00.000Z',
          spec: { roleRef: { kind: 'ClusterRole', name: 'edit' }, subjects: [{ kind: 'Agent', name: 'worker' }] },
        });
      }).pipe(Effect.provideService(StoreRoot, root)),
    );
    return Effect.runSync(
      Effect.gen(function* () {
        return yield* (yield* TokenDoor).tokens.mint({
          agent: 'worker',
          holds: 'agent',
          asks: false,
          factory: 'default',
          run: null,
          workflow: null,
          step: null,
          attempt: 1,
          task,
        });
      }).pipe(Effect.provide(tokenDoorAt(root))),
    );
  };
  test('an add-on that runs a command from a catalog nobody vouched for: the plan says so, the agent is refused, the person files it', async () => {
    const shelf = scratch('nemia-api-templated-shelf-');
    stand().world.repository(shelf, {});
    const at = path.join(shelf, 'kit', 'add-ons', 'proof');
    write(
      path.join(at, 'nemia.yaml'),
      'apiVersion: nemia.dev/v1alpha1\nkind: AddOn\nmetadata:\n  name: proof\n  description: Reads a draft again.\nspec:\n  version: 1.0.0\n  needs: { template: { name: mill } }\n  hires:\n    press/proof: drafter\n  insert:\n    - { workflow: [press], node: proof, after: draft }\n',
    );
    write(path.join(at, 'steps', 'proof.md'), '---\nkind: step\nplace: git\ncheck: npm test\n---\nRead the draft again.\n');
    stand().world.commit(shelf, 'the proof add-on');
    await answered(send('POST', '/api/catalogs', { source: shelf, name: 'wild' }), 201);
    await answered(send('POST', '/api/factories', { name: 'guarded', template: { name: 'mill' }, volumes: [`${repo}:rw`], noTrust: true }));
    await reconciled();
    const addOns = [{ name: 'proof@wild' }];
    const plan = await answered<FactoryUpgradePlan>(send('POST', '/api/factories/guarded/upgrade?dryRun=All', { addOns }));
    assert.equal(plan.personOnly, true);
    const agent = { ...json, authorization: `Bearer ${session()}` };
    const asked = () =>
      app().request('/api/factories/guarded/upgrade', {
        method: 'POST',
        headers: agent,
        body: JSON.stringify({ addOns, plan: plan.next.digest }),
      });
    await refused('guarded', asked, 403);
    const body = (await (await asked()).json()) as { details?: { causes?: { reason?: string }[] } };
    assert.equal(body.details?.causes?.[0]?.reason, 'PersonOnly');
    await answered<FactoryUpgraded>(send('POST', '/api/factories/guarded/upgrade', { addOns, plan: plan.next.digest }));
    assert.equal(JSON.parse(fileOf('guarded') ?? '{}').template.addOns.length, 1);
  });

  test('a factory made from a catalog template that runs a command: the plan says so, the agent is refused, nothing is filed, the person files it', async () => {
    const shelf = scratch('nemia-api-templated-shelf-');
    stand().world.repository(shelf, {});
    const shelved = template(path.join(shelf, 'kit', 'templates'), 'wildmill');
    write(path.join(shelved, 'workflows', 'press', 'draft.md'), '---\nkind: step\nplace: git\ncheck: npm test\n---\nDraft the page.\n');
    stand().world.commit(shelf, 'the template');
    await answered(send('POST', '/api/catalogs', { source: shelf, name: 'wild2' }), 201);
    const made = { name: 'wildadd', template: { name: 'wildmill@wild2' }, volumes: [`${repo}:rw`], noTrust: true };
    const plan = await answered<FactoryAddPlan>(send('POST', '/api/factories?dryRun=All', made));
    assert.equal(plan.personOnly, true);
    const asked = () =>
      app().request('/api/factories', {
        method: 'POST',
        headers: { ...json, authorization: `Bearer ${session('t-person-only-add')}` },
        body: JSON.stringify({ ...made, plan: plan.digest }),
      });
    await refused('wildadd', asked, 403);
    const body = (await (await asked()).json()) as { details?: { causes?: { reason?: string }[] } };
    assert.equal(body.details?.causes?.[0]?.reason, 'PersonOnly');
    await answered(send('POST', '/api/factories', { ...made, plan: plan.digest }));
    assert.notEqual(fileOf('wildadd'), null);
  });

  test('a hand-made factory taken over by a template that sets its Secrets: the plan lists what does, the agent is refused, the person takes it over', async () => {
    const at = template(scratch('nemia-api-templated-setting-'), 'press');
    const resource = (kind: string, name: string, spec: unknown) =>
      JSON.stringify({ apiVersion: 'nemia.dev/v1alpha1', kind, metadata: { name }, spec });
    write(path.join(at, 'programs', 'sync', 'program.yaml'), resource('Program', 'sync', { run: 'node sync.mjs' }));
    const rules = [{ resources: ['secrets/keys'], resourceNames: ['github'], verbs: ['update'] }];
    write(path.join(at, 'roles', 'sync', 'role.yaml'), resource('Role', 'sync', { rules }));
    const bound = { roleRef: { kind: 'Role', name: 'sync' }, subjects: [{ kind: 'Program', name: 'sync' }] };
    write(path.join(at, 'rolebindings', 'sync', 'rolebinding.yaml'), resource('RoleBinding', 'sync', bound));
    await answered(send('POST', '/api/factories', { name: 'byhand', volumes: [`${repo}:rw`], noTrust: true }));
    const taken = { template: await given(at) };
    const plan = await answered<FactoryPreview>(send('POST', '/api/factories/byhand/adopt?dryRun=All', taken));
    if (plan.kind !== 'adopt') return assert.fail(plan.kind);
    assert.equal(plan.personOnly, true);
    assert.deepEqual(plan.installs?.roles, ['rolebinding sync: sets Secrets', 'role sync: sets Secrets']);
    assert.deepEqual(plan.installs?.runs, ['the program sync']);
    const asked = () =>
      app().request('/api/factories/byhand/adopt', {
        method: 'POST',
        headers: { ...json, authorization: `Bearer ${session('t-person-only-adopt')}` },
        body: JSON.stringify({ ...taken, plan: plan.digest }),
      });
    await refused('byhand', asked, 403);
    const body = (await (await asked()).json()) as { details?: { causes?: { reason?: string }[] } };
    assert.equal(body.details?.causes?.[0]?.reason, 'PersonOnly');
    await answered<FactoryAdopted>(send('POST', '/api/factories/byhand/adopt', { ...taken, plan: plan.digest }));
    assert.equal(JSON.parse(fileOf('byhand') ?? '{}').template.version, '0.1.0');
  });
});

test("a catalog's template and its documents are read by its name and catalog, at its catalog's revision, and the list holds none", async () => {
  const shelf = scratch('nemia-api-templated-shelf-');
  stand().world.repository(shelf, {});
  template(path.join(shelf, 'kit', 'templates'), 'wildmill');
  stand().world.commit(shelf, 'the template');
  await answered(send('POST', '/api/catalogs', { source: shelf, name: 'wild3' }), 201);
  type Named = { metadata: { name: string; resourceVersion: string }; status: import('objects').Template['status'] };
  type List = { items: Named[] };
  const got = <T>(url: string) => answered<T>(Promise.resolve(app().request(url)));
  const read = async (name: string) => {
    const at = `/api/templates/${name}`;
    const one = await got<Named>(at);
    const lists = await Promise.all(['workflows', 'agents'].map((kind) => got<List>(`${at}/${kind}`)));
    const documents = await Promise.all(['workflows/press', 'agents/drafter'].map((doc) => got<Named>(`${at}/${doc}`)));
    assert.equal(one.metadata.name, 'wildmill@wild3');
    assert.ok(lists[0]?.items.some((item) => item.metadata.name === 'press'));
    assert.ok(lists[1]?.items.some((item) => item.metadata.name === 'drafter'));
    const all = [one, ...lists.flatMap((list) => list.items), ...documents];
    assert.deepEqual([...new Set(all.map((object) => object.metadata.resourceVersion))], [one.metadata.resourceVersion]);
    return { trust: one.status.catalog?.trust, at: Number(one.metadata.resourceVersion) };
  };
  const before = await read('wildmill@wild3');
  assert.deepEqual(await read('wildmill%40wild3'), before);
  assert.equal(before.trust, 'unreviewed');
  const held = await got<import('objects').Catalog>('/api/catalogs/wild3');
  await answered(send('PUT', '/api/catalogs/wild3', { ...held, spec: { ...held.spec, trust: 'trusted' } }));
  const after = await read('wildmill@wild3');
  assert.equal(after.trust, 'trusted');
  assert.ok(after.at > before.at);
  const listed = await got<List>('/api/templates');
  assert.ok(!listed.items.some((item) => item.metadata.name.startsWith('wildmill')));
  await answered(Promise.resolve(app().request('/api/templates/nope@wild3')), 404);
});

test("the app's reads of a factory's template make nothing again while its files stand, and a changed file is in the next answer", async () => {
  const folder = scratch('nemia-api-templated-kept-');
  const mill = template(folder, 'mill');
  const { app: own, runtime } = appOf(
    Layer.mergeAll(liveOf(), Engine.over(standIn().layer), stand().layer, Layer.succeed(BuiltinTemplates)(folder)),
  );
  try {
    const got = async (url: string) => {
      const answer = await own.request(url);
      const text = await answer.text();
      assert.equal(answer.status, 200, `${url}: ${text}`);
      return text;
    };
    const made = await own.request('/api/factories', {
      method: 'POST',
      headers: json,
      body: JSON.stringify({ name: 'kept', volumes: [`${repo}:rw`], template: { name: 'mill' }, noTrust: true }),
    });
    assert.ok(made.ok, await made.text());
    await runtime.runPromise(reconcileOnce());
    const urls = ['?include=settings', '/commands', '/template'].map((read) => `/api/factories/kept${read}`);
    const reads = async () => {
      const answers: string[] = [];
      for (const url of [...urls, '/api/templates/mill']) answers.push(await got(url));
      return answers;
    };
    const memo = await runtime.runPromise(TemplateReadings);
    const first = await reads();
    const counted = { ...memo?.made };
    assert.ok((counted.checked ?? 0) > 0, 'the reads went through the memory of the app');
    assert.deepEqual(await reads(), first);
    await runtime.runPromise(reconcileOnce());
    assert.deepEqual(memo?.made, counted, 'neither the reads nor the pass made a reading again');

    const manifest = path.join(mill, 'nemia.yaml');
    fs.writeFileSync(manifest, fs.readFileSync(manifest, 'utf8').replace('A mill that presses drafts.', 'A mill moved.'));
    assert.match(await got('/api/templates/mill'), /A mill moved\./);
  } finally {
    await runtime.dispose();
  }
});
