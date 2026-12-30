/**
 * The templates as objects (`Template`, `TemplateList`, from `objects`), cluster-scoped, by name. The list is the builtin ones: each
 * folder of the builtin templates (`builtinTemplatesIn`, at `BuiltinTemplates`) read through the Template door and checked
 * (`templateReads`). Its `spec` is its manifest's spec as written, each key kept only where it decodes as the object's (`TemplateSpec`),
 * its `description` the manifest's `metadata.description`; its `status` where it is read from, its content's digest, the names of its
 * workflows, agents and skills, and every problem, a key left out of the spec among them. A template that does not read is listed all the
 * same, its problems saying why.
 *
 * A template a catalog lists is read alone, by `<name>@<catalog>` (`templateNamed`): its folder in the commit the catalog last read,
 * fetched the first time (`catalogPackage`, `fetchedPackage`), its status saying the pin and the catalog's trust label.
 *
 * And a template's render (`templateTree`): rendered with its settings' defaults (`renderedAt`, which writes nothing), then written once
 * per content digest under the folder of renders (`TemplateRenders`, `<tmpdir>/nemia-templates-<uid>`), laid out as a factory's tree is,
 * so the api reads its workflows, agents and skills as it reads a factory's. A write outside the store on a read: staged beside its place
 * and renamed into it (`stageFolder`). The folder of renders is this user's own (`RenderOwner`), made `0700`; a folder in it that this
 * user does not own is refused `Conflict`, never served, and a render already there is reused untouched only where its content digests as
 * the render does, and staged again where it does not.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Context, Effect, Result, Schema } from 'effect';
import { API_VERSION, type Program, type Template, TemplateSpec, type TemplateStatus } from 'objects';
import type { Program as FactoryProgram } from '../../factory/factory.ts';
import { programSpecOf } from '../../program/index.ts';
import { digestOf, entriesIn, stageFolder, treeWiringOf, type Entry } from '../../factory/applied/applied.store.ts';
import { renderedAt } from '../../factory/applied/rendered.verb.ts';
import { StoreRoot } from '../../config/root.store.ts';
import { FileReads } from '../../file-reads/file-reads.store.ts';
import { atRevisions, bornAt, objectsListed, type AtRevisions, type ObjectQuery } from '../../object/listed.verb.ts';
import { catalogPackage, fetchedPackage } from '../../factory/applied/from-catalog.verb.ts';
import { unlistedFixes } from '../../fixes/index.ts';
import { kindRevisions } from '../../list-watch/kind-revisions.verb.ts';
import { Conflict, Invalid, NotFound } from '../../refusal/refusal.ts';
import { heldCatalog } from '../../skills/catalog.verb.ts';
import { catalogNamed } from '../door/templates.ts';
import { startingProblems } from '../starting.verb.ts';
import { upgradeProblems } from '../upgrade-add-ons.verb.ts';
import { problemLine } from '../template.store.ts';
import { templateReads } from '../readings.verb.ts';
import { declaredSettings } from '../declared.ts';
import { isMap } from '../index.ts';
import { TemplateSource } from '../door/templates.model.ts';
import { BuiltinTemplates, builtinTemplatesIn, TemplateDoor } from '../door/templates.store.ts';

/** A template rendered on disk: its name, where it is read from, its digest, its render's folder, and the wiring it holds. */
export type TemplateTreeRendered = {
  name: string;
  source: string;
  digest: string;
  dir: string;
  workflows: string[];
  hires: Record<string, string>;
  programs: Readonly<Record<string, FactoryProgram>>;
};

/** The user the folder of renders belongs to, by uid: this process's; none where the platform has no uid, and nothing is checked. */
export const RenderOwner = Context.Reference<number | undefined>('agent-orchestrator/RenderOwner', {
  defaultValue: () => process.getuid?.(),
});

/**
 * The folder templates are rendered under, one folder per content digest: `<tmpdir>/nemia-templates-<uid>`, this user's own, unless given
 * another. The temporary folder is the machine's, so the name says whose it is: one shared by every user would be another's to make first.
 */
export const TemplateRenders = Context.Reference<string>('agent-orchestrator/TemplateRenders', {
  defaultValue: () => path.join(os.tmpdir(), `nemia-templates-${process.getuid?.() ?? os.userInfo().username}`),
});

/** Why `dir` is not this user's own (`uid`) — a link, no folder, or owned by another — or undefined where it is, or is not there. */
function notOwned(dir: string, uid: number | undefined) {
  const stat = fs.lstatSync(dir, { throwIfNoEntry: false });
  if (stat === undefined) return undefined;
  if (!stat.isDirectory()) return `${dir} is no folder`;
  if (uid !== undefined && stat.uid !== uid) return `${dir} is owned by uid ${stat.uid}, not by this user (uid ${uid})`;
  return undefined;
}

/**
 * `Conflict` saying why the folder of renders `root` is not this user's, and what works: this user cannot remove another's folder from
 * the machine's temporary folder, which is sticky, so its owner or root removes it, or the api is started where `os.tmpdir()` is this
 * user's own (`TMPDIR`).
 */
const rootRefusal = (why: string, root: string, name: string) =>
  new Conflict({
    message: `${why}, so no template is rendered or served from it: have its owner, or root, remove it (rm -rf ${root}) and ask again, or restart the api with TMPDIR set to a folder of this user's own, under which it renders.`,
    details: { kind: 'Template', name },
  });

/** `Conflict` saying why `dir`, inside this user's own folder of renders, is not this user's, and that removing it lets it be staged. */
const insideRefusal = (why: string, dir: string, name: string) =>
  new Conflict({
    message: `${why}, so it is not served: remove it (rm -rf ${dir}), and the next ask stages the render again.`,
    details: { kind: 'Template', name },
  });

/**
 * The template render of `entries` at `dir`, under the folder of renders `root`: `root` made this user's own, `0700`; `dir` staged where
 * it is not there, reused where it is this user's and its content digests as `entries` do, and staged again where it is this user's and
 * does not. What is there is read off the disk itself, never through the look of the request (`FileReads`), which would go on to answer
 * the documents from the folder replaced. `Conflict` where `root` or a folder on the way to `dir` is not this user's: nothing of it is served.
 */
const renderStaged = Effect.fn('renderStaged')(function* (root: string, dir: string, entries: readonly Entry[], name: string) {
  const uid = yield* RenderOwner;
  fs.mkdirSync(root, { recursive: true, mode: 0o700 });
  const rootWhy = notOwned(root, uid);
  if (rootWhy !== undefined) return yield* Effect.fail(rootRefusal(rootWhy, root, name));
  if ((fs.statSync(root).mode & 0o077) !== 0) fs.chmodSync(root, 0o700);
  for (const on of [path.dirname(dir), dir]) {
    const why = notOwned(on, uid);
    if (why !== undefined) return yield* Effect.fail(insideRefusal(why, on, name));
  }
  const there = yield* Effect.provideService(
    Effect.sync(() => entriesIn(dir)),
    FileReads,
    undefined,
  );
  if (fs.existsSync(dir) && digestOf(there) !== digestOf(entries)) fs.rmSync(dir, { recursive: true, force: true });
  stageFolder(dir, entries, false);
});

/**
 * The names of a template's documents among its `files`: each workflow, agent and skill whose document is there, each sorted.
 * @param files The paths of the template's files.
 */
export function templateDocumentsOf(files: readonly string[]) {
  const named = (holder: string, leaf: string) =>
    files
      .map((file) => file.split('/'))
      .filter((parts) => parts.length === 3 && parts[0] === holder && parts[2] === leaf)
      .map((parts) => parts[1] ?? '')
      .sort();
  const access = files.filter((file) => ACCESS_HOLDERS.some((holder) => file.startsWith(`${holder}/`))).sort();
  return {
    workflows: named('workflows', 'WORKFLOW.md'),
    agents: named('agents', 'agent.yaml'),
    skills: named('skills', 'SKILL.md'),
    programs: named('programs', 'program.yaml'),
    access,
  };
}

/** The folders of a template that hold access: its roles, role bindings and cluster role bindings. */
const ACCESS_HOLDERS = ['roles', 'rolebindings', 'clusterrolebindings'];

/** The card triggers the manifest `doc` gives, each by its name, selector and the workflow it sends to, sorted by name; as written. */
function triggersOf(doc: unknown) {
  const spec = isMap(doc) && isMap(doc.spec) ? doc.spec : {};
  const written = isMap(spec.triggers) ? spec.triggers : {};
  return Object.entries(written)
    .flatMap(([name, trigger]) => {
      if (!isMap(trigger) || typeof trigger.selector !== 'string' || !isMap(trigger.target) || typeof trigger.target.name !== 'string')
        return [];
      return [{ name, labelSelector: trigger.selector, workflow: trigger.target.name }];
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** The MCP servers the template's agents name under `spec.mcp`, sorted, each once. */
function mcpServersOf(folder: { documents: ReadonlyMap<string, unknown> }) {
  const names = new Set<string>();
  for (const [file, doc] of folder.documents) {
    if (!/^agents\/[^/]+\/agent\.yaml$/.test(file) || !isMap(doc) || !isMap(doc.spec) || !Array.isArray(doc.spec.mcp)) continue;
    for (const name of doc.spec.mcp) if (typeof name === 'string') names.add(name);
  }
  return [...names].sort();
}

/** The keys a manifest gives the spec in, in the order they are read: `description` from its `metadata`, the rest from its `spec`. */
const SPEC_KEYS = ['version', 'description', 'instruction', 'rules', 'settings', 'hires', 'revisions', 'addOns', 'upgrade'] as const;

/** The spec of a template whose manifest gives none: no settings, no hires. */
const NO_SPEC: TemplateSpec = { settings: {}, hires: {} };

/** What the manifest gives the spec's `key`: `metadata` for the description, the settings `declared` for `settings`, else `spec`. */
const specKeyValue = (key: (typeof SPEC_KEYS)[number], manifest: Record<string, unknown>, declared: Readonly<Record<string, unknown>>) => {
  const written = isMap(manifest.spec) ? manifest.spec : {};
  const metadata = isMap(manifest.metadata) ? manifest.metadata : {};
  if (key === 'description') return metadata.description;
  return key === 'settings' ? declared : written[key];
};

/** The spec the manifest `doc` writes, each key kept where it decodes as `TemplateSpec`'s; each other a problem of `place`'s manifest. */
function servedSpec(doc: unknown, place: string, declared: Readonly<Record<string, unknown>>) {
  const manifest = isMap(doc) ? doc : {};
  let spec = NO_SPEC;
  const problems: string[] = [];
  for (const key of SPEC_KEYS) {
    const value = specKeyValue(key, manifest, declared);
    if (value === undefined) continue;
    const decoded = Schema.decodeUnknownResult(TemplateSpec)({ ...spec, [key]: value });
    if (Result.isSuccess(decoded)) spec = decoded.success;
    else
      problems.push(
        `nemia.yaml: ${key === 'description' ? 'metadata' : 'spec'}.${key} does not read as a template's ${key}, so it is left out of the spec served: fix it, then check it with nemia template lint ${place}.`,
      );
  }
  return { spec, problems };
}

/**
 * The template `name`, at `place`, as an object: read through the door and checked, or listed with why it does not read.
 * @param name The template's name.
 * @param place The folder or archive the template is read from.
 * @param at The revisions its `resourceVersion` is counted from.
 */
export const templateAt = Effect.fn('templateAt')(function* (name: string, place: string, at: AtRevisions) {
  const door = yield* TemplateDoor;
  const read = yield* Effect.result(door.templates.read(TemplateSource.read(place)));
  const meta = { name, creationTimestamp: bornAt(place) };
  if (Result.isFailure(read)) {
    const status: TemplateStatus = {
      source: place,
      workflows: [],
      agents: [],
      skills: [],
      programs: [],
      access: [],
      triggers: [],
      mcpServers: [],
      problems: [read.failure.message],
    };
    return object(at, meta, NO_SPEC, status);
  }
  const checked = (yield* templateReads()).checked(read.success);
  const bytesOf = new Map(checked.files.map((file) => [file.path, Buffer.from(file.bytes).toString('utf8')]));
  const declared = declaredSettings(checked.folder, (file) => bytesOf.get(file) ?? '');
  const { spec, problems } = servedSpec(checked.folder.documents.get('nemia.yaml'), place, declared);
  const every = [
    ...checked.problems.map(problemLine),
    ...problems,
    ...(yield* startingProblems(read.success)),
    ...(yield* upgradeProblems(read.success)),
  ];
  const status: TemplateStatus = {
    source: place,
    ...(checked.digest === undefined ? {} : { digest: checked.digest }),
    ...templateDocumentsOf(checked.files.map((file) => file.path)),
    triggers: triggersOf(checked.folder.documents.get('nemia.yaml')),
    mcpServers: mcpServersOf(checked.folder),
    ...(every.length ? { problems: every } : {}),
  };
  return object(at, meta, spec, status);
});

/**
 * A Template of `meta`, `spec` and `status`, its `resourceVersion` the revision of its index record (`atRevisions`); its content's
 * digest is `status.digest`.
 */
const object = (at: AtRevisions, meta: { name: string; creationTimestamp: string }, spec: TemplateSpec, status: TemplateStatus) =>
  ({
    apiVersion: API_VERSION,
    kind: 'Template',
    metadata: { ...meta, resourceVersion: at.stamp(undefined, meta.name) },
    spec,
    status,
  }) satisfies Template;

/** The folder of the template `name`, or `NotFound` naming the list and the builtin templates there are. */
const builtinNamed = Effect.fn('builtinNamed')(function* (name: string) {
  const folder = yield* BuiltinTemplates;
  const builtins = builtinTemplatesIn(folder);
  if (builtins.includes(name)) return path.join(folder, name);
  const has = builtins.length ? `the builtin templates are ${builtins.join(', ')}` : 'Nemia has no builtin template';
  return yield* Effect.fail(
    new NotFound({
      message: `Nemia has no builtin template named ${name}: ${has}. Name one of them, or <name>@<catalog> for one a catalog lists; GET /api/templates lists them.`,
      details: { kind: 'Template', name },
    }),
  );
});

/** A page of the builtin templates, as a `TemplateList`, sorted by name; one that does not read listed with its problems. */
export const templateList = Effect.fn('templateList')(function* (query: ObjectQuery) {
  const folder = yield* BuiltinTemplates;
  const at = yield* atRevisions('Template', yield* StoreRoot);
  const items = yield* Effect.forEach(builtinTemplatesIn(folder), (name) => templateAt(name, path.join(folder, name), at));
  return yield* objectsListed('Template', items, query, 'template', at.head);
});

/** The template and catalog `name` says (`<name>@<catalog>`); undefined for a builtin's name, or a block's, which is no template. */
const catalogOf = (name: string) => {
  const named = catalogNamed(name);
  return named?.block === undefined ? named : undefined;
};

/**
 * Where the template `name` is read from: a builtin's folder, or for one a catalog lists its folder in the commit the catalog read, fetched
 * where the store keeps none, with its pin and its catalog. `NotFound` where nothing has that name, `Invalid` where the commit cannot be
 * fetched.
 */
const templateNamed = Effect.fn('templateNamed')(function* (name: string) {
  const named = catalogOf(name);
  const from = named === undefined ? undefined : yield* catalogPackage(name, 'template', undefined);
  if (named === undefined || from === undefined) return { place: yield* builtinNamed(name) };
  const { spec } = yield* heldCatalog(named.catalog);
  return { place: yield* fetchedPackage(from), listed: { from, catalog: { name: named.catalog, trust: spec.trust } } };
});

/**
 * The revision the template `name` and its documents stand at: a builtin's own, or for one a catalog lists its catalog's, whose record
 * holds both the commit it is read at and its trust label. It writes nothing.
 * @param name The template's name, a catalog's as `<name>@<catalog>`.
 */
export const templateRevision = Effect.fn('templateRevision')(function* (name: string) {
  const named = catalogOf(name);
  return named === undefined
    ? (yield* kindRevisions('Template')).of(undefined, name)
    : (yield* kindRevisions('Catalog')).of(undefined, named.catalog);
});

/**
 * The template `name`, as a `Template`: a builtin's, or one a catalog lists; refused as `templateNamed` refuses.
 * @param name The template's name, a catalog's as `<name>@<catalog>`.
 */
export const templateObject = Effect.fn('templateObject')(function* (name: string) {
  const revision = String(yield* templateRevision(name));
  const { place, listed } = yield* templateNamed(name);
  const template = yield* templateAt(name, place, { stamp: () => revision, head: revision });
  return { ...template, status: { ...template.status, ...listed } } satisfies Template;
});

/**
 * The template `name`, a builtin or one a catalog lists, rendered with its settings' defaults, written once into
 * `<TemplateRenders>/<digest>/<name>` as a factory's tree is laid out (`workflows/<workflow>/`, `workflows/agents/`, `workflows/skills/`,
 * `factory.json`, `NEMIA.md`, `RULES.md`), reused untouched where it is there as this user's with the render's content (`renderStaged`);
 * its workflows and hires. Refused as `templateNamed` refuses, `Invalid` where it does not render, its problems named, `Conflict` where
 * the folder of renders, or one in it on the way, is not this user's.
 */
export const templateTree = Effect.fn('templateTree')(function* (name: string) {
  const { place, listed } = yield* templateNamed(name);
  const tree = yield* (yield* TemplateDoor).templates.read(TemplateSource.read(place));
  const read = yield* renderedAt(listed === undefined ? { source: place } : { source: name, from: listed.from }, { sets: [], offered: {} });
  const wiring = 'problems' in read ? undefined : treeWiringOf(read.entries);
  if ('problems' in read || wiring === undefined || !('wiring' in wiring) || tree.digest === undefined) {
    const problems = 'problems' in read ? read.problems : wiring !== undefined && 'error' in wiring ? [wiring.error] : [];
    const where = listed === undefined ? `the nemia.yaml of ${place}` : `its nemia.yaml, in ${listed.from.repository}`;
    return yield* Effect.fail(
      new Invalid({
        message: `the template ${name} does not render with its settings' defaults${problems.length ? `:\n${problems.join('\n')}\n` : '. '}Give each setting a default in ${where}, and fix each problem.`,
        details: { kind: 'Template', name, ...(listed && { remedies: unlistedFixes(undefined, listed.catalog.name) }) },
      }),
    );
  }
  const root = yield* TemplateRenders;
  const dir = path.join(root, tree.digest, name);
  yield* renderStaged(root, dir, read.entries, name);
  return {
    name,
    source: place,
    digest: tree.digest,
    dir,
    workflows: [...wiring.wiring.workflows],
    hires: { ...wiring.wiring.hires },
    programs: { ...wiring.wiring.programs },
  } satisfies TemplateTreeRendered;
});

/**
 * The programs of a render, as objects: its digest the version of each.
 * @param tree The render: where it is read from, its digest and its programs.
 */
export const programObjectsOf = (tree: Pick<TemplateTreeRendered, 'source' | 'digest' | 'programs'>) =>
  Object.entries(tree.programs)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(
      ([name, spec]) =>
        ({
          apiVersion: API_VERSION,
          kind: 'Program',
          metadata: { name, creationTimestamp: bornAt(tree.source), resourceVersion: tree.digest },
          spec: programSpecOf(spec),
        }) satisfies Program,
    );

/**
 * A page of the programs the template `name` declares (`programs/<name>/program.yaml`), as a `ProgramList`, sorted by name; what
 * `templateTree` refuses, it refuses.
 * @param name The template's name, a catalog's as `<name>@<catalog>`.
 * @param query The list's query: its limit, its continue token and its label selectors.
 */
export const templatePrograms = Effect.fn('templatePrograms')(function* (name: string, query: ObjectQuery) {
  return yield* objectsListed('Program', programObjectsOf(yield* templateTree(name)), query, 'program');
});

/**
 * The program `program` of the template `name`, as a `Program`; `NotFound` where the template declares none of that name, naming
 * the list.
 * @param name The template's name, a catalog's as `<name>@<catalog>`.
 * @param program The program's name.
 */
export const templateProgram = Effect.fn('templateProgram')(function* (name: string, program: string) {
  const found = programObjectsOf(yield* templateTree(name)).find((one) => one.metadata.name === program);
  if (found === undefined)
    return yield* Effect.fail(
      new NotFound({
        message: `The template ${name} declares no program named ${program}: GET /api/templates/${name}/programs lists them.`,
        details: { kind: 'Template', name, causes: [{ reason: 'FieldValueNotFound', field: `programs[${program}]` }] },
      }),
    );
  return found;
});
