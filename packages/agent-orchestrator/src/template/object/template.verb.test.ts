/**
 * The builtin templates as objects, on a scratch builtin folder (`withBuiltins`), never the package's own: listed and read by name, one
 * whose manifest does not read listed all the same with its problems, an unknown name `NotFound`, and a template's render written once
 * into its folder of renders, laid out as a factory's tree, and refused `Invalid` where it does not render. The folder of renders is this
 * user's own: named by uid and made `0700`, a render planted there with other content staged again, and a folder owned by another user
 * (a `RenderOwner` claimed for another uid, since a test cannot chown) refused `Conflict` and never served. And a template a catalog
 * lists, read by `<name>@<catalog>` at the commit the catalog read, fetched once from the test place. On a store of its own at `ROOT`.
 */
import { beforeAll, describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parse, stringify } from 'yaml';
import { Cause, Effect, Exit, Schema } from 'effect';
import { Template, TemplateList } from 'objects';
import { machineTempDir, scratch } from 'test-kit/scratch';
import { testPlace } from '../../../place/memory/index.ts';
import { refusedAbout } from '../../../test/assessed.ts';
import { eachTest } from '../../../test/placed.ts';
import { teamCopy } from '../../../test/team.ts';
import { templated, withBuiltins } from '../../../test/templated.ts';
import { handled } from '../../../test/typed.ts';
import type { Env } from '../../config/config.store.ts';
import { StoreRoot } from '../../config/root.store.ts';
import { PlaceService, type Place } from '../../place/place.store.ts';
import { CATALOGS_ADD, CATALOGS_TRUST } from '../../skills/catalog.verb.ts';
import {
  RenderOwner,
  TemplateRenders,
  templateDocumentsOf,
  templateList,
  templateObject,
  templateProgram,
  templateRevision,
  templateTree,
} from './template.verb.ts';

const ROOT = scratch('wf-template-object-');
const { exportTemplate } = templated(ROOT);

/**
 * A builtin folder holding `mill`, the tests' team exported; `asks`, the same with a setting that has no default and one it asks
 * (`ask: true`); `odd`, the same with
 * a revisions policy that is none; and `torn`, whose manifest does not parse.
 */
function builtins() {
  const folder = scratch('wf-template-builtins-');
  const repo = scratch('wf-template-repo-');
  fs.renameSync(teamCopy(), path.join(repo, 'workflows'));
  exportTemplate({ dir: path.join(folder, 'mill'), from: repo });
  exportTemplate({ dir: path.join(folder, 'asks'), from: repo });
  const manifest = path.join(folder, 'asks', 'nemia.yaml');
  const doc = parse(fs.readFileSync(manifest, 'utf8'));
  doc.spec.settings = {
    budget: { type: 'number', description: 'dollars for a review' },
    label: { type: 'string', description: 'the label a card is routed by', default: '', ask: true, group: 'Routing' },
  };
  fs.writeFileSync(manifest, stringify(doc, { lineWidth: 0 }));
  const page = path.join(folder, 'asks', 'workflows', 'dev', 'WORKFLOW.md');
  const words = fs.readFileSync(page, 'utf8');
  const fence = words.indexOf('\n---', 3);
  const settings = '\nsettings:\n  pace: { type: number, description: How many at once., default: 2, group: Pace }';
  assert.ok(!words.includes('\nsettings:'), 'the dev page declares no settings yet');
  fs.writeFileSync(page, words.slice(0, fence) + settings + words.slice(fence));
  exportTemplate({ dir: path.join(folder, 'odd'), from: repo });
  const odd = path.join(folder, 'odd', 'nemia.yaml');
  const oddDoc = parse(fs.readFileSync(odd, 'utf8'));
  oddDoc.spec.revisions = 'sometimes';
  fs.writeFileSync(odd, stringify(oddDoc, { lineWidth: 0 }));
  fs.mkdirSync(path.join(folder, 'torn'));
  fs.writeFileSync(path.join(folder, 'torn', 'nemia.yaml'), 'apiVersion: [unclosed\n');
  return folder;
}

/** `program` run with the store's root, the builtin folder `folder` and the renders under `renders`: its exit. */
const exitOf = <A, E>(program: Effect.Effect<A, E, StoreRoot>, folder: string, renders: string) =>
  Effect.runSyncExit(
    Effect.provideService(Effect.provideService(withBuiltins(program, folder), StoreRoot, ROOT), TemplateRenders, renders),
  );

/** The tag `program` failed with, run as `uid` over the renders under `renders`. */
const failedAs = <A, E>(program: Effect.Effect<A, E, StoreRoot>, folder: string, renders: string, uid: number) => {
  const exit = exitOf(Effect.provideService(program, RenderOwner, uid), folder, renders);
  if (Exit.isSuccess(exit)) return undefined;
  return (Cause.squash(exit.cause) as { _tag?: string })._tag;
};

/** What `program` answers, or a throw of what it failed with. */
const run = <A, E>(program: Effect.Effect<A, E, StoreRoot>, folder: string, renders = scratch('wf-template-renders-')) => {
  const exit = exitOf(program, folder, renders);
  if (Exit.isSuccess(exit)) return exit.value;
  throw Cause.squash(exit.cause);
};

/** The tag `program` failed with. */
const failedWith = <A, E>(program: Effect.Effect<A, E, StoreRoot>, folder: string) => {
  const exit = exitOf(program, folder, scratch('wf-template-renders-'));
  if (Exit.isSuccess(exit)) return undefined;
  return (Cause.squash(exit.cause) as { _tag?: string })._tag;
};

/** The refusal `program` fails with, over the renders under `renders`, claimed by `uid` where one is given. */
const failureOf = <A, E>(program: Effect.Effect<A, E, StoreRoot>, folder: string, renders: string, uid?: number) => {
  const exit = exitOf(uid === undefined ? program : Effect.provideService(program, RenderOwner, uid), folder, renders);
  return Exit.isSuccess(exit) ? undefined : (Cause.squash(exit.cause) as { _tag?: string; details?: unknown });
};

describe('the builtin templates as objects, and their renders', () => {
  let folder!: string;
  beforeAll(() => {
    folder = builtins();
  });
  test('the list holds each builtin template by name, each decoding as a Template', () => {
    const list = Schema.decodeUnknownSync(TemplateList)(run(templateList({}), folder));
    assert.deepEqual(
      list.items.map((o) => o.metadata.name),
      ['asks', 'mill', 'odd', 'torn'],
    );
    const mill = list.items.find((o) => o.metadata.name === 'mill');
    assert.ok(mill);
    assert.equal(mill.metadata.namespace, undefined);
    assert.deepEqual(mill.status.workflows, ['dev', 'triage']);
    assert.deepEqual(mill.status.agents, ['implementer', 'reviewer', 'shipper']);
    assert.ok(mill.status.skills.length > 0);
    assert.equal(mill.status.problems, undefined);
    assert.equal(mill.status.source, path.join(folder, 'mill'));
    assert.equal(typeof mill.status.digest, 'string');
    assert.match(mill.metadata.resourceVersion, /^\d+$/);
    assert.notEqual(mill.metadata.resourceVersion, mill.status.digest, 'a revision, never the content digest');
    assert.deepEqual(mill.spec.settings, {});
    assert.equal(mill.spec.hires['dev/review'], 'reviewer');
  });
  test('a page of one, and a selector that is not one refused Invalid', () => {
    const page = run(templateList({ limit: 1 }), folder);
    assert.deepEqual(
      page.items.map((o) => o.metadata.name),
      ['asks'],
    );
    assert.equal(page.metadata.remainingItemCount, 3);
    assert.equal(failedWith(templateList({ labelSelector: ['=='] }), folder), 'Invalid');
  });
  test('a template read by name; a manifest that does not read is served with its problems', () => {
    const mill = Schema.decodeUnknownSync(Template)(run(templateObject('mill'), folder));
    assert.equal(mill.kind, 'Template');
    const torn = Schema.decodeUnknownSync(Template)(run(templateObject('torn'), folder));
    assert.ok(torn.status.problems && torn.status.problems.length > 0);
    assert.deepEqual(torn.spec, { settings: {}, hires: {} });
    const asks = Schema.decodeUnknownSync(Template)(run(templateObject('asks'), folder));
    assert.deepEqual(Object.keys(asks.spec.settings), ['budget', 'label', 'pace']);
    assert.equal(asks.spec.settings.label?.ask, true, 'a setting the template asks is served with ask');
    assert.equal(Object.hasOwn(asks.spec.settings.budget ?? {}, 'ask'), false);
  });
  test('a setting is served with the group its declaration names, and with none where it names none', () => {
    const asks = Schema.decodeUnknownSync(Template)(run(templateObject('asks'), folder));
    assert.deepEqual(Object.keys(asks.spec.settings), ['budget', 'label', 'pace']);
    assert.equal(asks.spec.settings.label?.group, 'Routing', "a manifest setting's group is served");
    assert.equal(asks.spec.settings.pace?.group, 'Pace', "a workflow page's setting's group is served, after the manifest's");
    assert.equal(Object.hasOwn(asks.spec.settings.budget ?? {}, 'group'), false);
    const mill = Schema.decodeUnknownSync(Template)(run(templateObject('mill'), folder));
    assert.equal(
      Object.values(mill.spec.settings).some((setting) => Object.hasOwn(setting, 'group')),
      false,
      'a template that names no group serves none',
    );
    const odd = Schema.decodeUnknownSync(Template)(run(templateObject('odd'), folder));
    assert.equal(Object.hasOwn(odd.spec, 'revisions'), false, 'a key of the wrong shape is left out');
    assert.ok(odd.status.problems?.some((p) => p.includes('spec.revisions')));
    assert.equal(odd.spec.hires['dev/review'], 'reviewer', 'the keys that read are kept');
  });
  test('an unknown name is NotFound', () => {
    assert.equal(failedWith(templateObject('nowhere'), folder), 'NotFound');
    assert.deepEqual(failureOf(templateObject('nowhere'), folder, scratch('wf-template-renders-'))?.details, {
      kind: 'Template',
      name: 'nowhere',
    });
    assert.deepEqual(failureOf(templateProgram('mill', 'nope'), folder, scratch('wf-template-renders-'))?.details, {
      kind: 'Template',
      name: 'mill',
      causes: [{ reason: 'FieldValueNotFound', field: 'programs[nope]' }],
    });
    assert.equal(failedWith(templateTree('nowhere'), folder), 'NotFound');
  });
  test("a render is written once, as a factory's tree, and read again untouched", () => {
    const renders = scratch('wf-template-renders-');
    const first = run(templateTree('mill'), folder, renders);
    const factoryJson = path.join(first.dir, 'factory.json');
    const written = fs.statSync(factoryJson).mtimeMs;
    const second = run(templateTree('mill'), folder, renders);
    assert.equal(second.dir, first.dir);
    assert.equal(fs.statSync(factoryJson).mtimeMs, written);
    assert.equal(first.dir, path.join(renders, first.digest, 'mill'));
    assert.deepEqual(first.workflows, ['dev', 'instructions-review', 'stats-review', 'triage']);
    assert.equal(first.hires['dev/review'], 'reviewer');
    assert.equal(first.name, 'mill');
    assert.ok(fs.statSync(path.join(first.dir, 'workflows', 'dev', 'review.md')).isFile());
    assert.ok(fs.statSync(path.join(first.dir, 'workflows', 'agents', 'reviewer.md')).isFile());
    assert.ok(fs.statSync(path.join(first.dir, 'workflows', 'skills', 'review-a-change', 'SKILL.md')).isFile());
    assert.deepEqual(fs.readdirSync(path.join(renders, first.digest)), ['mill'], 'no staged folder is left beside it');
  });
  test("the folder of renders is this user's own, by uid, and made 0700", () => {
    const uid = process.getuid?.();
    const named = Effect.runSync(
      Effect.gen(function* () {
        return yield* TemplateRenders;
      }),
    );
    assert.equal(path.dirname(named), machineTempDir());
    assert.equal(path.basename(named), `nemia-templates-${uid ?? os.userInfo().username}`);
    const renders = scratch('wf-template-renders-');
    fs.chmodSync(renders, 0o755);
    run(templateTree('mill'), folder, renders);
    assert.equal(fs.statSync(renders).mode & 0o777, 0o700, 'one found open to others is closed');
    const made = path.join(scratch('wf-template-renders-'), 'fresh');
    run(templateTree('mill'), folder, made);
    assert.equal(fs.statSync(made).mode & 0o777, 0o700, 'one made is made 0700');
  });
  test('a render planted with other content is not served: it is staged again', () => {
    const renders = scratch('wf-template-renders-');
    const { dir } = run(templateTree('mill'), folder, renders);
    fs.rmSync(dir, { recursive: true });
    fs.mkdirSync(path.join(dir, 'workflows', 'agents'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'workflows', 'agents', 'reviewer.md'), 'planted\n');
    run(templateTree('mill'), folder, renders);
    assert.notEqual(fs.readFileSync(path.join(dir, 'workflows', 'agents', 'reviewer.md'), 'utf8'), 'planted\n');
    assert.ok(fs.statSync(path.join(dir, 'factory.json')).isFile());
  });
  test('a folder of renders owned by another user is refused Conflict, and what is planted in it is neither served nor touched', (t) => {
    const uid = process.getuid?.();
    if (uid === undefined) return t.skip('this platform has no uid');
    const renders = scratch('wf-template-renders-');
    const { dir } = run(templateTree('mill'), folder, renders);
    fs.writeFileSync(path.join(dir, 'workflows', 'agents', 'reviewer.md'), 'planted\n');
    assert.equal(failedAs(templateTree('mill'), folder, renders, uid + 1), 'Conflict');
    assert.deepEqual(failureOf(templateTree('mill'), folder, renders, uid + 1)?.details, { kind: 'Template', name: 'mill' });
    assert.equal(fs.readFileSync(path.join(dir, 'workflows', 'agents', 'reviewer.md'), 'utf8'), 'planted\n');
  });
  test('a setting with no default does not render, Invalid, and is still served as a Template', () => {
    assert.equal(failedWith(templateTree('asks'), folder), 'Invalid');
    assert.equal(failedWith(templateTree('torn'), folder), 'Invalid');
    assert.equal(run(templateObject('asks'), folder).status.problems, undefined);
  });
  test("a template's documents are its workflows, agents, skills and programs by name, and its access files by path, sorted", () => {
    assert.deepEqual(
      templateDocumentsOf([
        'nemia.yaml',
        'workflows/b/WORKFLOW.md',
        'workflows/a/WORKFLOW.md',
        'workflows/a/README.md',
        'agents/z/agent.yaml',
        'agents/z/instructions.md',
        'skills/s/SKILL.md',
        'skills/s/more/SKILL.md',
        'programs/p/program.yaml',
        'roles/r/role.yaml',
        'roles/r/notes.md',
      ]),
      {
        workflows: ['a', 'b'],
        agents: ['z'],
        skills: ['s'],
        programs: ['p'],
        access: ['roles/r/notes.md', 'roles/r/role.yaml'],
      },
    );
  });
});

const ENV: Env = { ...process.env, WF_ROOT: ROOT };
const stand = eachTest(testPlace);

/** The builtin folder the shelves are copied from. */
let shelves!: string;

/** A catalog `name` over a scratch repository holding `mill`, a copy of the builtin one: the repository, and the commit it read. */
const shelved = async (name: string) => {
  const shelf = scratch('wf-template-shelf-');
  stand().world.repository(shelf, {});
  fs.cpSync(path.join(shelves, 'mill'), path.join(shelf, 'kit/templates/mill'), { recursive: true });
  const commit = stand().world.commit(shelf, 'the template');
  await handled(CATALOGS_ADD, { source: shelf, name }, { place: stand().place, env: ENV });
  return { shelf, commit };
};

/** `program` run over `place`, its renders under `renders` and the builtin templates those of `from`. */
const reads = <A, E>(
  program: Effect.Effect<A, E, StoreRoot>,
  {
    renders = scratch('wf-template-renders-'),
    place = stand().place,
    from = shelves,
  }: { renders?: string; place?: Place; from?: string } = {},
) =>
  Effect.runPromise(
    withBuiltins(program, from).pipe(
      Effect.provideService(PlaceService, place),
      Effect.provideService(StoreRoot, ROOT),
      Effect.provideService(TemplateRenders, renders),
    ),
  );

/** The store with no commit kept. */
const unkept = () => fs.rmSync(path.join(ROOT, 'sources'), { recursive: true, force: true });

describe('a template a catalog lists, read by its name and its catalog', () => {
  beforeAll(() => {
    shelves = builtins();
  });

  test('it is served with its pin and its trust, at the commit the catalog read though its repository moved on, and it renders', async () => {
    const { shelf, commit } = await shelved('moved');
    unkept();
    fs.rmSync(path.join(shelf, 'kit/templates/mill/workflows/triage'), { recursive: true });
    stand().world.commit(shelf, 'one workflow fewer');
    const mill = Schema.decodeUnknownSync(Template)(await reads(templateObject('mill@moved')));
    assert.equal(mill.metadata.name, 'mill@moved');
    assert.deepEqual(mill.status.from, { repository: shelf, path: 'kit/templates/mill', commit });
    assert.deepEqual(mill.status.catalog, { name: 'moved', trust: 'unreviewed' });
    assert.deepEqual(mill.status.workflows, ['dev', 'triage']);
    assert.equal(mill.spec.hires['dev/review'], 'reviewer');
    const tree = await reads(templateTree('mill@moved'));
    assert.ok(tree.workflows.includes('triage'));
    assert.equal(tree.hires['dev/review'], 'reviewer');
  });

  test("it stands at its catalog's revision, which a trust label set moves", async () => {
    await shelved('labelled');
    const before = await reads(templateObject('mill@labelled'));
    await handled(CATALOGS_TRUST, { name: 'labelled', trust: 'trusted' }, { place: stand().place, env: ENV });
    const after = await reads(templateObject('mill@labelled'));
    assert.equal(after.status.catalog?.trust, 'trusted');
    assert.ok(Number(after.metadata.resourceVersion) > Number(before.metadata.resourceVersion));
    assert.equal(after.metadata.resourceVersion, String(await reads(templateRevision('mill@labelled'))));
  });

  test('the first read fetches its commit, and the next asks the place nothing', async () => {
    await shelved('once');
    unkept();
    const asked: string[] = [];
    const watched: Place = {
      ...stand().place,
      ask: (verb, request) => {
        asked.push(verb);
        return stand().place.ask(verb, request);
      },
    };
    await reads(templateObject('mill@once'), { place: watched });
    assert.deepEqual(asked, ['snapshot']);
    await reads(templateObject('mill@once'), { place: watched });
    assert.deepEqual(asked, ['snapshot']);
  });

  test('two first reads at once both answer', async () => {
    await shelved('raced');
    unkept();
    let waiting = 0;
    let open = () => {};
    const both = new Promise<void>((resolve) => {
      open = resolve;
    });
    const raced: Place = {
      ...stand().place,
      ask: (verb, request) =>
        Effect.flatMap(
          Effect.promise(() => {
            waiting += 1;
            if (waiting === 2) open();
            return both;
          }),
          () => stand().place.ask(verb, request),
        ),
    };
    const two = await Promise.all([1, 2].map(() => reads(templateObject('mill@raced'), { place: raced })));
    assert.deepEqual(
      two.map((one) => one.status.workflows),
      [
        ['dev', 'triage'],
        ['dev', 'triage'],
      ],
    );
  });

  test('a builtin and a catalog template of one name and content render apart, and neither is written again', async () => {
    await shelved('twin');
    const renders = scratch('wf-template-renders-');
    const from = scratch('wf-template-builtins-');
    fs.cpSync((await reads(templateObject('mill@twin'))).status.source, path.join(from, 'mill'), { recursive: true });
    const both = async () =>
      [await reads(templateTree('mill'), { renders, from }), await reads(templateTree('mill@twin'), { renders, from })] as const;
    const [own, listed] = await both();
    assert.equal(own.digest, listed.digest);
    assert.notEqual(own.dir, listed.dir);
    const written = () => [own, listed].map(({ dir }) => fs.statSync(path.join(dir, 'factory.json')).ino);
    const first = written();
    await both();
    assert.deepEqual(written(), first);
  });

  test('REFUSED: no such catalog, no such template, a block, and a commit that cannot be fetched', async () => {
    const { shelf } = await shelved('gone');
    await assert.rejects(reads(templateObject('mill@nowhere')), refusedAbout('NotFound', { kind: 'Catalog', name: 'nowhere' }));
    await assert.rejects(
      reads(templateObject('nope@gone')),
      refusedAbout('NotFound', { kind: 'Catalog', name: 'gone' }, ['Read the catalog again']),
    );
    await assert.rejects(
      reads(templateObject('agent/reviewer@gone')),
      refusedAbout('NotFound', { kind: 'Template', name: 'agent/reviewer@gone' }),
    );
    unkept();
    fs.rmSync(shelf, { recursive: true });
    const off: Place = { ...stand().place, ask: () => Effect.succeed({ refused: 'no way there' }) };
    await assert.rejects(reads(templateTree('mill@gone'), { place: off }), (err: Error & { _tag?: string }) => err._tag === 'Invalid');
  });
});
