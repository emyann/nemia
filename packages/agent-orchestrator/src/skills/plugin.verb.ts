/**
 * A plugin of a marketplace catalog installed into the store's library, and updated on the person's word, as entries of the command table:
 * `PLUGINS_INSTALL` fetches the catalog again at the commit its record holds, finds the plugin's entry and where it is fetched from
 * (`pluginSourceOf`), reads the plugin's folder (`pluginFolderRead`) and copies each skill through the Skill door and records each
 * server the library takes, a local one at one exact version (`serversPinned`), all or nothing: a name the library holds refuses the whole
 * install before anything is written. Every other part is left out and named (`pluginContentsOf`). `PLUGINS_UPDATE` reads the plugin again
 * at the catalog's record, which the person moves with `nemia catalogs update`, and judges each part on digests alone
 * (`pluginPartUpdateOf`). The skills lock pins each skill, with the plugin that brought it; the plugins lock (`plugins-lock.json`) pins
 * the plugin and each server. The api resolves nothing here.
 */
import fs from 'node:fs';
import path from 'node:path';
import { Effect, Result, Schema } from 'effect';
import {
  PLUGIN_LEFT_SAID,
  PLUGINS_ADD_WORDS,
  PLUGINS_UPDATE_WORDS,
  serverTarget,
  type PluginInstalled,
  type PluginUpdated,
  type StatusCause,
  type StatusDetails,
} from 'objects';
import { PLUGIN_MARKETPLACE_FILE } from 'agent-runtime/vocabulary';
import { tried } from '../runtime-client.ts';
import { isExactVersion } from '../factory/local-servers/index.ts';
import { factoryServerRefusal, serverFacts, type FactoryServer } from '../factory/servers/index.ts';
import { AlreadyExists, Conflict, Invalid, NotFound } from '../refusal/refusal.ts';
import type { Served } from '../command/entry.verb.ts';
import { StoreRoot } from '../config/root.store.ts';
import { skillNameRefusal } from '../agents/agents.ts';
import { SkillName } from '../agents/agents.model.ts';
import { definitionsSwept } from '../definition-index/definition-index.store.ts';
import {
  forgetInstall,
  installedPlugins,
  libraryServers,
  libraryServerTaken,
  libraryServerThere,
  recordInstall,
  recordPlugin,
  serverDigest,
  writeLibraryServers,
  type PluginInstall,
  type SkillInstall,
} from '../library/library.store.ts';
import { usedServerFixes } from '../fixes/index.ts';
import { libraryUsers } from '../library/library.verb.ts';
import { yourSkillsDir } from '../yours/yours.ts';
import type { PluginContents, PluginServerRead } from '../../contracts/plugin-install.contract.ts';
import { heldCatalog } from './catalog.verb.ts';
import { pluginContentsOf, pluginPartUpdateOf, pluginSourceOf } from './plugin/plugin.ts';
import { SkillDoor } from './skill-door.store.ts';
import { filesOf, installDigest, keyOf, stagedSkill, type StagedSkill } from './install.store.ts';
import { pluginFolderRead, isRecord, sourceReadOf, type PluginFolderRead } from './plugin-read.store.ts';
import { currentVersion } from './plugin-registry.store.ts';
import { GITHUB, inWork, snapshotted, sourceTypeOf } from './snapshot.store.ts';
import type { CatalogRecord } from './catalog.store.ts';

/** A server with its version settled: as the contract reads it, and as the library would record it. */
type Pinned = { readonly read: PluginServerRead; readonly write: FactoryServer };

/** What a server is refused for where npm has no version of its package that matches. */
const noVersion = (identifier: string, wanted: string) =>
  `npm has no ${identifier}${wanted === '' ? '' : `@${wanted}`}. Record the server yourself, by a package npm has and its exact version.`;

/** The server `read`, written as `write`, with its version settled: npm is asked only where it names no exact one. */
const versionPinned = Effect.fnUntraced(function* (read: PluginServerRead, write: FactoryServer, work: string, details: StatusDetails) {
  if (!('package' in write) || read.program !== null || read.variables || read.refusal !== null) return { read, write } satisfies Pinned;
  const { identifier, version: wanted } = write.package;
  const answer = isExactVersion(wanted) ? ({ kind: 'version', version: wanted } as const) : yield* currentVersion(work, identifier, wanted);
  if (answer.kind === 'unanswered')
    return yield* Effect.fail(
      new Invalid({
        message: `npm did not say the current version of ${identifier}, which the server ${read.name} runs (${answer.why}), so nothing was written: check the machine reaches its npm registry, then ask again.`,
        details,
      }),
    );
  if (answer.kind === 'none') return { read: { ...read, refusal: noVersion(identifier, wanted) }, write } satisfies Pinned;
  const pinned = { ...write, package: { ...write.package, version: answer.version } } satisfies FactoryServer;
  return { read: { ...read, refusal: factoryServerRefusal(pinned) ?? null }, write: pinned } satisfies Pinned;
});

/**
 * The plugin `folder` with each local server at one exact version, or left out with why: one that names an exact version keeps it, with no
 * question to npm; any other is recorded at the version npm gives now, so what a gate shows later is what runs. Refused (`Invalid`) where
 * npm does not answer.
 * @param folder The plugin as read from its folder.
 * @param work The work folder of the install, beneath which npm is asked.
 * @param details What a refusal is about, as the api serves it.
 */
const serversPinned = Effect.fn('serversPinned')(function* (folder: PluginFolderRead, work: string, details: StatusDetails) {
  const reads: PluginServerRead[] = [];
  const servers: Record<string, FactoryServer> = {};
  for (const read of folder.read.servers) {
    const write = folder.servers[read.name];
    const pinned = write === undefined ? { read } : yield* versionPinned(read, write, work, details);
    reads.push(pinned.read);
    if ('write' in pinned) servers[read.name] = pinned.write;
  }
  return { ...folder, read: { ...folder.read, servers: reads }, servers } satisfies PluginFolderRead;
});

/** What `plugins add`'s handler takes: the catalog's name and the plugin's, as the catalog lists it. */
export const PluginAddInput = Schema.Struct({ catalog: Schema.String, plugin: Schema.String });
export type PluginAddInput = typeof PluginAddInput.Type;

/** What `plugins update`'s handler takes: the plugin and its catalog, whether an edit may be written over and whether to judge alone. */
export const PluginUpdateInput = Schema.Struct({
  catalog: Schema.String,
  plugin: Schema.String,
  discardEdits: Schema.optionalKey(Schema.Boolean),
  dryRun: Schema.optionalKey(Schema.Boolean),
});
export type PluginUpdateInput = typeof PluginUpdateInput.Type;

/** A plugin fetched and read now: where it came from, what it holds, and each skill staged and each server digested. */
type Fetched = {
  readonly url: string;
  readonly ref: string;
  readonly commit: string;
  readonly path: string;
  readonly hash: string;
  readonly license: string | null;
  readonly source: string;
  readonly contents: PluginContents;
  readonly staged: Readonly<Record<string, StagedSkill & { readonly path: string }>>;
  readonly servers: Readonly<Record<string, FactoryServer>>;
};

/**
 * The entry of the plugin `plugin` in the marketplace file under `tree`, with the marketplace's `metadata.pluginRoot`; undefined
 * where it is none.
 */
function entryIn(tree: string, plugin: string) {
  const file = path.join(tree, ...PLUGIN_MARKETPLACE_FILE);
  const parsed = Schema.decodeUnknownResult(Schema.fromJsonString(Schema.Unknown))(fs.readFileSync(file, 'utf8'));
  if (Result.isFailure(parsed) || !isRecord(parsed.success) || !Array.isArray(parsed.success.plugins)) return undefined;
  const entry = parsed.success.plugins.find((p: unknown) => isRecord(p) && p.name === plugin);
  const meta = parsed.success.metadata;
  const root = isRecord(meta) && typeof meta.pluginRoot === 'string' && meta.pluginRoot.length > 0 ? meta.pluginRoot : null;
  return isRecord(entry) ? { entry, root } : undefined;
}

/** The sentence that names what a plugin leaves out, for a refusal. */
const leftWords = (contents: PluginContents) =>
  contents.left.length === 0
    ? ''
    : ` Left out: ${contents.left.map((l) => `${l.kind} ${l.name} (${l.message ?? PLUGIN_LEFT_SAID[l.reason]})`).join('; ')}.`;

/**
 * The plugin `plugin` of the catalog `record` fetched and read, in a work folder that `use` is given: the catalog's repository again at the
 * commit its record holds, the plugin's entry, where it is fetched from, its folder read, each local server's version
 * pinned, each skill staged. Refused as `NotFound` where the marketplace no longer lists it, as `Invalid` for a source Nemia does not
 * fetch, a folder the repository lacks, a version npm does not answer or a skill name the library refuses.
 */
const fetchedIn = (record: CatalogRecord, plugin: string, work: string) =>
  Effect.gen(function* () {
    const catalogTree = path.join(work, 'catalog');
    yield* snapshotted(record.read.url, record.read.commit, catalogTree, { kind: 'Catalog', name: record.name });
    const found = entryIn(catalogTree, plugin);
    if (found === undefined)
      return yield* Effect.fail(
        new NotFound({
          message: `${plugin} is gone from the catalog ${record.name}'s marketplace at ${record.read.commit.slice(0, 7)}: list its plugins with nemia get catalog ${record.name}.`,
          details: pluginAbout(record.name, plugin, 'FieldValueNotFound'),
        }),
      );
    const source = pluginSourceOf(sourceReadOf(found.entry.source, found.root), { url: record.read.url, commit: record.read.commit });
    if (source.kind === 'refused')
      return yield* Effect.fail(
        new Invalid({
          message: `${plugin}: ${source.message}`,
          details: pluginAbout(record.name, plugin, 'FieldValueInvalid'),
        }),
      );
    const fromCatalog = source.url === record.read.url && source.commit === record.read.commit;
    const tree = fromCatalog ? catalogTree : path.join(work, 'plugin');
    const fetched = fromCatalog
      ? { commit: record.read.commit, ref: record.read.ref }
      : yield* snapshotted(source.url, source.commit ?? source.ref, tree, { kind: 'Catalog', name: record.name });
    const root = path.join(tree, source.path);
    if (!fs.lstatSync(root, { throwIfNoEntry: false })?.isDirectory())
      return yield* Effect.fail(
        new Invalid({
          message: `${plugin}'s folder ${source.path || '.'} is not in ${source.url} at ${fetched.commit.slice(0, 7)}: fix its source in the marketplace file.`,
          details: pluginAbout(record.name, plugin, 'FieldValueNotFound'),
        }),
      );
    const folder = pluginFolderRead(root, plugin, found.entry, (file) => keyOf(file, 'name'));
    if (folder.conflict.length > 0)
      return yield* Effect.fail(
        new Invalid({
          message: `${plugin} has a plugin.json and its marketplace entry says strict: false yet declares ${folder.conflict.join(', ')}, so the plugin standard refuses to load it: ask the marketplace to remove those keys from the entry or set strict to true.`,
          details: pluginAbout(record.name, plugin, 'FieldValueInvalid'),
        }),
      );
    const read = yield* serversPinned(folder, work, pluginAbout(record.name, plugin, 'FieldValueInvalid'));
    const contents = pluginContentsOf(read.read);
    const staged: Record<string, StagedSkill & { readonly path: string }> = {};
    for (const skill of read.read.skills) {
      const bad = skillNameRefusal(skill.name);
      if (bad !== undefined)
        return yield* Effect.fail(
          new Invalid({
            message: `${bad} ${plugin}'s skill in ${skill.path || '.'} is named so by its SKILL.md: ask the plugin to fix its name: line.`,
            details: pluginAbout(record.name, plugin, 'FieldValueInvalid'),
          }),
        );
      if (staged[skill.name] !== undefined)
        return yield* Effect.fail(
          new Invalid({
            message: `${plugin} holds two skills named ${skill.name}, and the library's names are flat: ask the plugin to rename one in its SKILL.md name: line.`,
            details: pluginAbout(record.name, plugin, 'FieldValueDuplicate'),
          }),
        );
      if (contents.kind === 'installs')
        staged[skill.name] = { ...(yield* tried(() => stagedSkill(root, skill, skill.name, path.join(work, 'stage')))), path: skill.path };
    }
    return {
      url: source.url,
      ref: fetched.ref,
      commit: fetched.commit,
      path: source.path,
      hash: installDigest(filesOf(root)),
      license: read.license,
      source: source.url.startsWith(GITHUB) ? source.url.slice(GITHUB.length) : source.url,
      contents,
      staged,
      servers: read.servers,
    } satisfies Fetched;
  });

/** The server `name` recorded in the user library as the plugin declared it, which the read found the library's rule takes. */
const serverRecorded = (root: string, name: string, server: FactoryServer | undefined) => {
  if (server !== undefined) writeLibraryServers(root, { ...libraryServers(root), [name]: serverFacts(server, false) });
};

/** The server `name` as an install answers it: what it runs, and the environment recorded as written, by name. */
const serverInstalled = (name: string, server: FactoryServer | undefined) => {
  const env = server !== undefined && 'package' in server ? Object.keys(server.env ?? {}) : [];
  return {
    name,
    runs: server === undefined ? '' : serverTarget(server),
    ...(env.length === 0 ? {} : { env }),
  } satisfies PluginInstalled['servers'][number];
};

/** The id of a plugin as a marketplace writes it. */
const idOf = (plugin: string, catalog: string) => `${plugin}@${catalog}`;

/** The skills lock's pin of a skill of a plugin fetched now. */
const skillPin = (id: string, f: Fetched, skill: StagedSkill & { readonly path: string }) =>
  ({
    source: f.source,
    sourceType: sourceTypeOf(f.url),
    sourceUrl: f.url,
    ref: f.ref,
    commit: f.commit,
    skillPath: [f.path, skill.path, 'SKILL.md'].filter((part) => part !== '').join('/'),
    computedHash: skill.digest,
    license: skill.license,
    files: skill.files,
    plugin: id,
  }) satisfies SkillInstall;

/** What the plugins lock pins of a plugin fetched now, bringing the parts `skills` and `servers` (each by name, with its digest). */
const pluginPin = (record: CatalogRecord, plugin: string, f: Fetched, skills: Record<string, string>, servers: Record<string, string>) =>
  ({
    catalog: record.name,
    plugin,
    source: f.source,
    sourceType: sourceTypeOf(f.url),
    sourceUrl: f.url,
    ref: f.ref,
    commit: f.commit,
    path: f.path,
    computedHash: f.hash,
    license: f.license,
    skills,
    servers,
    left: f.contents.left,
  }) satisfies PluginInstall;

/** The digests of the servers fetched now, by name. */
const serverDigests = (f: Fetched) =>
  Object.fromEntries(
    (f.contents.kind === 'installs' ? f.contents.servers : []).flatMap((name) => {
      const server = f.servers[name];
      return server === undefined ? [] : [[name, serverDigest(server)] as const];
    }),
  );

/**
 * A plugin of a marketplace catalog installed: each skill copied whole into the library and pinned with the plugin that brought it, each
 * server the library takes recorded, the plugin pinned in the plugins lock, and every part left out named in the answer. Refused as
 * `NotFound` for a catalog or a plugin not held, as `Invalid` for a skill repository, a source Nemia does not fetch or a plugin
 * with nothing
 * to install, and as `AlreadyExists`, writing nothing, for a plugin installed already or a name the library holds.
 */
export const PLUGINS_INSTALL: Served<PluginInstalled, PluginAddInput> = {
  ...PLUGINS_ADD_WORDS,
  input: PluginAddInput,
  handler: ({ catalog, plugin }) =>
    Effect.gen(function* () {
      const root = yield* StoreRoot;
      const record = yield* heldCatalog(catalog);
      const id = idOf(plugin, catalog);
      if (record.read.shape !== 'marketplace')
        return yield* Effect.fail(
          new Invalid({
            message: `${catalog} is a repository of skills, not a plugin marketplace: install a skill of it with nemia skills add <source> --skill <name>.`,
            details: { kind: 'Catalog', name: catalog, causes: [{ reason: 'FieldValueNotSupported', field: 'catalog' }] },
          }),
        );
      if (installedPlugins(root)[id] !== undefined)
        return yield* Effect.fail(
          new AlreadyExists({
            message: `${id} is installed already: update it with nemia plugins update ${id}.`,
            details: pluginAbout(catalog, plugin, 'FieldValueDuplicate'),
          }),
        );
      if (!record.read.items.some((item) => item.name === plugin))
        return yield* Effect.fail(
          new NotFound({
            message: `the catalog ${catalog} lists no plugin ${plugin}: list them with nemia get catalog ${catalog}.`,
            details: pluginAbout(catalog, plugin, 'FieldValueNotFound'),
          }),
        );
      return yield* inWork(root, (work) =>
        Effect.gen(function* () {
          const f = yield* fetchedIn(record, plugin, work);
          if (f.contents.kind === 'refused')
            return yield* Effect.fail(
              new Invalid({
                message: `${f.contents.message}${leftWords(f.contents)}`,
                details: pluginAbout(catalog, plugin, 'FieldValueNotSupported'),
              }),
            );
          const door = (yield* SkillDoor).skills;
          const library = yourSkillsDir(root);
          const held = yield* heldParts(root, f, f.contents.servers);
          if (held.skills.length + held.servers.length > 0) return yield* Effect.fail(heldRefusal(id, held));
          for (const [name, skill] of Object.entries(f.staged)) {
            yield* door.copy(SkillName.read(name), path.join(work, 'stage'), library);
            yield* tried(() => recordInstall(root, name, skillPin(id, f, skill)));
          }
          for (const name of f.contents.servers) yield* tried(() => serverRecorded(root, name, f.servers[name]));
          const skills = Object.fromEntries(Object.entries(f.staged).map(([name, s]) => [name, s.digest]));
          yield* tried(() => recordPlugin(root, id, pluginPin(record, plugin, f, skills, serverDigests(f))));
          yield* definitionsSwept();
          return {
            plugin: id,
            catalog,
            commit: f.commit,
            skills: Object.keys(skills),
            servers: f.contents.servers.map((name) => serverInstalled(name, f.servers[name])),
            left: [...f.contents.left],
          };
        }),
      );
    }),
};

/** The details of a refusal about the plugin `plugin` of the catalog `catalog`: the catalog, and the plugin's field with its code. */
const pluginAbout = (catalog: string, plugin: string, reason: StatusCause['reason']) =>
  ({ kind: 'Catalog', name: catalog, causes: [{ reason, field: `plugins[${plugin}]` }] }) satisfies StatusDetails;

/**
 * The skills and the servers of a plugin fetched `f` that the library holds already.
 * @param root The store's root.
 * @param f The plugin as fetched.
 * @param installs The names of the servers it brings.
 */
const heldParts = (root: string, f: Fetched, installs: readonly string[]) =>
  Effect.gen(function* () {
    const door = (yield* SkillDoor).skills;
    const library = yourSkillsDir(root);
    const skills: string[] = [];
    for (const name of Object.keys(f.staged)) if ((yield* door.there(SkillName.read(name), library)).kind === 'held') skills.push(name);
    const servers = installs.filter((name) => libraryServerThere(root, name) !== 'none');
    return { skills, servers };
  });

/** The refusal of an install of `id` over what the library holds: its first skill, else its first server, the parts each a duplicate. */
const heldRefusal = (id: string, held: { readonly skills: readonly string[]; readonly servers: readonly string[] }) => {
  const words = [...held.skills.map((name) => `the skill ${name}`), ...held.servers.map((name) => `the server ${name}`)].join(', ');
  const message = `the library holds ${words}, which ${id} brings, so nothing was installed: remove or rename what the library holds, then nemia plugins add ${id} again.`;
  const duplicate = (field: string, names: readonly string[]) =>
    names.map((name) => ({ reason: 'FieldValueDuplicate' as const, field: `${field}[${name}]` }));
  return held.skills.length > 0
    ? new AlreadyExists({ message, details: { kind: 'Skill', name: held.skills[0], causes: duplicate('skills', held.skills) } })
    : new AlreadyExists({ message, details: { kind: 'McpServer', name: held.servers[0], causes: duplicate('servers', held.servers) } });
};

/** One part of an installed plugin an update judges: its kind, its name, and what the update does to it. */
type PartJudged = PluginUpdated['parts'][number];

/** What an update does to the server `name` of the installed plugin `pin`, the library's being `own` and the plugin's now `brought`. */
const serverJudged = (
  root: string,
  pin: PluginInstall,
  name: string,
  own: FactoryServer | undefined,
  brought: FactoryServer | undefined,
  discard: boolean,
) => {
  const local = own !== undefined ? serverDigest(own) : libraryServerThere(root, name) === 'builtin' ? `builtin:${name}` : null;
  const fetched = brought === undefined ? null : serverDigest(brought);
  return {
    kind: 'mcp-server',
    name,
    change: pluginPartUpdateOf({ pinned: pin.servers[name] ?? null, local, fetched, discard }),
    ...(own === undefined ? {} : { was: serverTarget(own) }),
    ...(brought === undefined ? {} : { runs: serverTarget(brought) }),
  } satisfies PartJudged;
};

/**
 * The parts of the installed plugin `pin` judged against the library and the plugin `f` fetched now, and the version each skill is
 * held at.
 */
const judgedParts = (root: string, pin: PluginInstall, f: Fetched, discard: boolean) =>
  Effect.gen(function* () {
    const door = (yield* SkillDoor).skills;
    const library = yourSkillsDir(root);
    const mine = libraryServers(root);
    const takenServers = f.contents.kind === 'installs' ? f.contents.servers : [];
    const parts: PartJudged[] = [];
    const versions = new Map<string, string | undefined>();
    for (const name of new Set([...Object.keys(pin.skills), ...Object.keys(f.staged)])) {
      const there = yield* door.there(SkillName.read(name), library);
      versions.set(name, there.kind === 'held' ? there.version : undefined);
      const local = there.kind === 'held' ? installDigest(filesOf(path.join(library, name))) : null;
      const change = pluginPartUpdateOf({ pinned: pin.skills[name] ?? null, local, fetched: f.staged[name]?.digest ?? null, discard });
      parts.push({ kind: 'skill', name, change });
    }
    for (const name of new Set([...Object.keys(pin.servers), ...takenServers])) {
      const brought = takenServers.includes(name) ? f.servers[name] : undefined;
      parts.push(serverJudged(root, pin, name, mine[name], brought, discard));
    }
    return { parts, versions };
  });

/** The refusal of an update that cannot go on: a part edited in the library, or a name the plugin now brings that the library holds. */
const refusalOf = (id: string, catalog: string, parts: readonly PartJudged[]) => {
  const named = (change: PartJudged['change']) => parts.filter((p) => p.change === change).map((p) => `${p.kind} ${p.name}`);
  const edited = named('edited');
  const held = named('held');
  if (edited.length > 0)
    return new Conflict({
      message: `${edited.join(', ')} of ${id} was edited in your library, and an update would write over it. Keep your edit, or update all the same with nemia plugins update ${id} --discard-edits.`,
      details: { kind: 'Catalog', name: catalog },
    });
  const first = parts.find((p) => p.change === 'held');
  if (held.length > 0 && first !== undefined)
    return new AlreadyExists({
      message: `the library holds ${held.join(', ')}, which ${id} now brings: remove or rename what the library holds, then nemia plugins update ${id} again.`,
      details: {
        kind: first.kind === 'skill' ? 'Skill' : 'McpServer',
        name: first.name,
        causes: parts
          .filter((p) => p.change === 'held')
          .map((p) => ({ reason: 'FieldValueDuplicate' as const, field: `${p.kind === 'skill' ? 'skills' : 'servers'}[${p.name}]` })),
      },
    });
  return undefined;
};

/** The refusal of an update of `id` that takes off a server a factory still adds, whose steps would be left without it. */
const usedServerRefusal = Effect.fnUntraced(function* (root: string, id: string, catalog: string, parts: readonly PartJudged[]) {
  const used: { name: string; factories: readonly string[] }[] = [];
  for (const { kind, name, change } of parts)
    if (kind === 'mcp-server' && change === 'removed')
      used.push({ name, factories: yield* libraryUsers(root, { kind: 'McpServer', name }) });
  const held = used.filter(({ factories }) => factories.length > 0);
  if (held.length === 0) return undefined;
  const said = held.map(({ name, factories }) => `the MCP server ${name}, which ${factories.join(', ')} added`).join('; ');
  return new Conflict({
    message: `${id} no longer brings ${said}. Nothing was updated.`,
    details: {
      kind: 'Catalog',
      name: catalog,
      causes: held.map(({ name }) => ({ reason: 'InUse' as const, field: `servers[${name}]` })),
      users: [...new Set(held.flatMap(({ factories }) => factories))],
      remedies: usedServerFixes(
        id,
        held.flatMap(({ name, factories }) => factories.map((factory) => ({ server: name, factory }))),
      ),
    },
  });
});

/** One skill of an update done: written, removed or forgotten as its change says, and pinned where it stays. */
const skillDone = (root: string, work: string, id: string, f: Fetched, part: PartJudged, version: string | undefined) =>
  Effect.gen(function* () {
    const door = (yield* SkillDoor).skills;
    const library = yourSkillsDir(root);
    const staged = f.staged[part.name];
    if (part.change === 'added' || part.change === 'changed')
      yield* door.copy(SkillName.read(part.name), path.join(work, 'stage'), library, { over: version });
    if (part.change === 'removed') yield* door.remove(part.name, library, version);
    if (part.change === 'removed' || part.change === 'dropped') yield* tried(() => forgetInstall(root, part.name));
    else if (staged !== undefined && part.change !== 'edited' && part.change !== 'held')
      yield* tried(() => recordInstall(root, part.name, skillPin(id, f, staged)));
  });

/** One server of an update done: recorded or taken off as its change says. */
const serverDone = (root: string, f: Fetched, part: PartJudged) =>
  tried(() => {
    if (part.change === 'added' || part.change === 'changed') serverRecorded(root, part.name, f.servers[part.name]);
    if (part.change === 'removed') libraryServerTaken(root, part.name);
  });

/** What the update leaves the plugin holding: each part it keeps, by name, with its digest. */
const keptDigests = (f: Fetched, pin: PluginInstall, parts: readonly PartJudged[], kind: PartJudged['kind']) => {
  const fetched: Record<string, string> =
    kind === 'skill' ? Object.fromEntries(Object.entries(f.staged).map(([name, s]) => [name, s.digest])) : serverDigests(f);
  const pinned = kind === 'skill' ? pin.skills : pin.servers;
  const kept = (change: PartJudged['change']) => (change === 'dropped' || change === 'edited' ? pinned : fetched);
  return Object.fromEntries(
    parts.flatMap((p) => {
      const digest = p.kind === kind && !['removed', 'held'].includes(p.change) ? kept(p.change)[p.name] : undefined;
      return digest === undefined ? [] : [[p.name, digest] as const];
    }),
  );
};

/**
 * An installed plugin updated, part by part, to what its catalog holds now, or, with `dryRun`, judged and nothing written. A part edited in
 * the library, or a name the plugin now brings that the library holds, is refused as `Conflict`, naming the part and the fix; a plugin not
 * installed is `NotFound`.
 */
export const PLUGINS_UPDATE: Served<PluginUpdated, PluginUpdateInput> = {
  ...PLUGINS_UPDATE_WORDS,
  input: PluginUpdateInput,
  handler: ({ catalog, plugin, discardEdits = false, dryRun = false }) =>
    Effect.gen(function* () {
      const root = yield* StoreRoot;
      const id = idOf(plugin, catalog);
      const pin = installedPlugins(root)[id];
      if (pin === undefined)
        return yield* Effect.fail(
          new NotFound({
            message: `${id} is not installed: install it with nemia plugins add ${id}, and update only a plugin installed that way.`,
            details: pluginAbout(catalog, plugin, 'FieldValueNotFound'),
          }),
        );
      const record = yield* heldCatalog(catalog);
      return yield* inWork(root, (work) =>
        Effect.gen(function* () {
          const f = yield* fetchedIn(record, plugin, work);
          const { parts, versions } = yield* judgedParts(root, pin, f, discardEdits);
          const moved = parts.some((p) => p.change !== 'same' && p.change !== 'dropped') || f.commit !== pin.commit;
          const answer = {
            plugin: id,
            kind: moved ? 'updated' : 'current',
            from: pin.commit,
            to: f.commit,
            parts,
            left: [...f.contents.left],
          } satisfies PluginUpdated;
          if (dryRun || !moved) return answer;
          const refusal = refusalOf(id, catalog, parts) ?? (yield* usedServerRefusal(root, id, catalog, parts));
          if (refusal !== undefined) return yield* Effect.fail(refusal);
          for (const part of parts)
            yield* part.kind === 'skill' ? skillDone(root, work, id, f, part, versions.get(part.name)) : serverDone(root, f, part);
          yield* tried(() =>
            recordPlugin(
              root,
              id,
              pluginPin(record, plugin, f, keptDigests(f, pin, parts, 'skill'), keptDigests(f, pin, parts, 'mcp-server')),
            ),
          );
          yield* definitionsSwept();
          return answer;
        }),
      );
    }),
};
