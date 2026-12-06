/**
 * A plugin of a marketplace catalog installed into the store's library, and updated on the person's word, as entries of the command table:
 * `PLUGINS_INSTALL` fetches the catalog again at the commit its record holds, finds the plugin's entry and where it is fetched from
 * (`pluginSourceOf`), reads the plugin's folder (`pluginFolderRead`) and copies each skill through the Skill door and records each remote
 * server the library takes, all or nothing: a name the library holds refuses the whole install before anything is written. Every other part
 * is left out and named (`pluginContentsOf`). `PLUGINS_UPDATE` reads the plugin again at the catalog's record, which the person moves with
 * `nemia catalogs update`, and judges each part on digests alone (`pluginPartUpdateOf`). The skills lock pins each skill, with the plugin
 * that brought it; the plugins lock (`plugins-lock.json`) pins the plugin and each server. The api resolves nothing here.
 */
import fs from 'node:fs';
import path from 'node:path';
import { Effect, Result, Schema } from 'effect';
import { PLUGINS_ADD_WORDS, PLUGINS_UPDATE_WORDS, type McpServerWrite, type PluginInstalled, type PluginUpdated } from 'objects';
import { PLUGIN_MARKETPLACE_FILE } from 'agent-runtime/vocabulary';
import { tried } from '../runtime-client.ts';
import { Conflict, Invalid, Missing } from '../refusal/refusal.ts';
import type { Served } from '../command/entry.verb.ts';
import { StoreRoot } from '../config/root.store.ts';
import { skillNameRefusal } from '../agents/agents.ts';
import { SkillName } from '../agents/agents.model.ts';
import { definitionsSwept } from '../definition-index/definition-index.store.ts';
import { forgetInstall, libraryServers, recordInstall, type SkillInstall } from '../library/library.store.ts';
import { libraryServerRemoved, libraryServerThere, libraryServerWritten } from '../library/library-servers.verb.ts';
import { installedPlugins, recordPlugin, serverDigest, type PluginInstall } from '../library/plugins-lock.store.ts';
import { yourSkillsDir } from '../yours/yours.ts';
import type { PluginContents } from '../../contracts/plugin-install.contract.ts';
import { heldCatalog } from './catalog.verb.ts';
import { pluginContentsOf, pluginPartUpdateOf, pluginSourceOf } from './plugin/plugin.ts';
import { SkillDoor } from './skill-door.store.ts';
import { filesOf, installDigest, stagedSkill, type StagedSkill } from './install.store.ts';
import { pluginFolderRead, isRecord, sourceReadOf } from './plugin-read.store.ts';
import { GITHUB, inWork, snapshotted, sourceTypeOf } from './snapshot.store.ts';
import type { CatalogRecord } from './catalog.store.ts';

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
  readonly servers: Readonly<Record<string, McpServerWrite>>;
};

/** The entry of the plugin `plugin` in the marketplace file under `tree`, with the marketplace's `metadata.pluginRoot`; undefined where it is none. */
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
  contents.left.length === 0 ? '' : ` Left out: ${contents.left.map((l) => `${l.kind} ${l.name} (${l.reason})`).join(', ')}.`;

/**
 * The plugin `plugin` of the catalog `record` fetched and read, in a work folder that `use` is given: the catalog's repository again at the
 * commit its record holds, the plugin's entry, where it is fetched from, its folder read, each skill staged. Refused as `Missing` where the
 * marketplace no longer lists it, as `Invalid` for a source Nemia does not fetch, a folder the repository lacks or a skill name the library
 * refuses.
 */
const fetchedIn = (record: CatalogRecord, plugin: string, work: string) =>
  Effect.gen(function* () {
    const catalogTree = path.join(work, 'catalog');
    yield* snapshotted(record.read.url, record.read.commit, catalogTree);
    const found = entryIn(catalogTree, plugin);
    if (found === undefined)
      return yield* Effect.fail(
        new Missing({ message: `${plugin} is gone from the catalog ${record.name}'s marketplace at ${record.read.commit.slice(0, 7)}: list its plugins with nemia get catalog ${record.name}.` }),
      );
    const source = pluginSourceOf(sourceReadOf(found.entry.source, found.root), { url: record.read.url, commit: record.read.commit });
    if (source.kind === 'refused') return yield* Effect.fail(new Invalid({ message: `${plugin}: ${source.message}` }));
    const fromCatalog = source.url === record.read.url && source.commit === record.read.commit;
    const tree = fromCatalog ? catalogTree : path.join(work, 'plugin');
    const fetched = fromCatalog ? { commit: record.read.commit, ref: record.read.ref } : yield* snapshotted(source.url, source.commit ?? source.ref, tree);
    const root = path.join(tree, source.path);
    if (!fs.lstatSync(root, { throwIfNoEntry: false })?.isDirectory())
      return yield* Effect.fail(new Invalid({ message: `${plugin}'s folder ${source.path || '.'} is not in ${source.url} at ${fetched.commit.slice(0, 7)}: fix its source in the marketplace file.` }));
    const read = pluginFolderRead(root, plugin, found.entry);
    const contents = pluginContentsOf(read.read);
    const staged: Record<string, StagedSkill & { readonly path: string }> = {};
    for (const skill of read.read.skills) {
      const bad = skillNameRefusal(skill.name);
      if (bad !== undefined)
        return yield* Effect.fail(new Invalid({ message: `${bad} ${plugin}'s skill in ${skill.path || '.'} is named so by its SKILL.md: ask the plugin to fix its name: line.` }));
      if (staged[skill.name] !== undefined)
        return yield* Effect.fail(new Invalid({ message: `${plugin} holds two skills named ${skill.name}: the library's names are flat, so it cannot be installed.` }));
      if (contents.kind === 'installs')
        staged[skill.name] = { ...(yield* tried(() => stagedSkill(root, skill, skill.name, path.join(work, 'stage')))), path: skill.path };
    }
    const where = source.path === '' ? '' : source.path;
    return {
      url: source.url,
      ref: fetched.ref,
      commit: fetched.commit,
      path: where,
      hash: installDigest(filesOf(root)),
      license: read.license,
      source: source.url.startsWith(GITHUB) ? source.url.slice(GITHUB.length) : source.url,
      contents,
      staged,
      servers: read.servers,
    } satisfies Fetched;
  });

/** The id of a plugin as Claude Code writes it. */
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
  Object.fromEntries((f.contents.kind === 'installs' ? f.contents.servers : []).map((name) => [name, serverDigest(f.servers[name] ?? { type: 'http', url: '' })]));

/**
 * A plugin of a marketplace catalog installed: each skill copied whole into the library and pinned with the plugin that brought it, each
 * remote server the library takes recorded, the plugin pinned in the plugins lock, and every part left out named in the answer. Refused as
 * `Missing` for a catalog or a plugin not held, as `Invalid` for a skill repository, a source Nemia does not fetch or a plugin with nothing
 * to install, and as `Conflict`, writing nothing, for a plugin installed already or a name the library holds.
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
        return yield* Effect.fail(new Invalid({ message: `${catalog} is a repository of skills, not a plugin marketplace: install a skill of it with nemia skills add <source> --skill <name>.` }));
      if (installedPlugins(root)[id] !== undefined)
        return yield* Effect.fail(new Conflict({ message: `${id} is installed already: update it with nemia plugins update ${id}.` }));
      if (!record.read.items.some((item) => item.name === plugin))
        return yield* Effect.fail(new Missing({ message: `the catalog ${catalog} lists no plugin ${plugin}: list them with nemia get catalog ${catalog}.` }));
      return yield* inWork(root, (work) =>
        Effect.gen(function* () {
          const f = yield* fetchedIn(record, plugin, work);
          if (f.contents.kind === 'refused')
            return yield* Effect.fail(new Invalid({ message: `${f.contents.message}${leftWords(f.contents)}` }));
          const door = (yield* SkillDoor).skills;
          const library = yourSkillsDir(root);
          const held: string[] = [];
          for (const name of Object.keys(f.staged))
            if ((yield* door.there(SkillName.read(name), library)).kind === 'held') held.push(`the skill ${name}`);
          for (const name of f.contents.servers) if (libraryServerThere(root, name) !== 'none') held.push(`the server ${name}`);
          if (held.length > 0)
            return yield* Effect.fail(
              new Conflict({
                message: `the library holds ${held.join(', ')}, which ${id} brings, so nothing was installed: remove or rename what the library holds, then nemia plugins add ${id} again.`,
              }),
            );
          for (const [name, skill] of Object.entries(f.staged)) {
            yield* door.copy(SkillName.read(name), path.join(work, 'stage'), library);
            yield* tried(() => recordInstall(root, name, skillPin(id, f, skill)));
          }
          for (const name of f.contents.servers) yield* tried(() => libraryServerWritten(root, name, f.servers[name] ?? { url: '' }));
          const skills = Object.fromEntries(Object.entries(f.staged).map(([name, s]) => [name, s.digest]));
          yield* tried(() => recordPlugin(root, id, pluginPin(record, plugin, f, skills, serverDigests(f))));
          yield* definitionsSwept();
          return { plugin: id, catalog, commit: f.commit, skills: Object.keys(skills), servers: [...f.contents.servers], left: [...f.contents.left] };
        }),
      );
    }),
};

/** One part of an installed plugin an update judges: its kind, its name, and what the update does to it. */
type PartJudged = PluginUpdated['parts'][number];

/**
 * An installed plugin updated, part by part, to what its catalog holds now, or, with `dryRun`, judged and nothing written. A part edited in
 * the library, or a name the plugin now brings that the library holds, is refused as `Conflict`, naming the part and the fix; a plugin not
 * installed is `Missing`.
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
        return yield* Effect.fail(new Missing({ message: `${id} is not installed: install it with nemia plugins add ${id}, and update only a plugin installed that way.` }));
      const record = yield* heldCatalog(catalog);
      return yield* inWork(root, (work) =>
        Effect.gen(function* () {
          const f = yield* fetchedIn(record, plugin, work);
          const door = (yield* SkillDoor).skills;
          const library = yourSkillsDir(root);
          const mine = libraryServers(root);
          const takenServers = f.contents.kind === 'installs' ? f.contents.servers : [];
          const parts: PartJudged[] = [];
          const heldVersion = new Map<string, string | undefined>();
          for (const name of [...new Set([...Object.keys(pin.skills), ...Object.keys(f.staged)])]) {
            const there = yield* door.there(SkillName.read(name), library);
            const dir = path.join(library, name);
            heldVersion.set(name, there.kind === 'held' ? there.version : undefined);
            const local = there.kind === 'held' ? installDigest(filesOf(dir)) : null;
            const change = pluginPartUpdateOf({ pinned: pin.skills[name] ?? null, local, fetched: f.staged[name]?.digest ?? null, discard: discardEdits });
            parts.push({ kind: 'skill', name, change });
          }
          for (const name of [...new Set([...Object.keys(pin.servers), ...takenServers])]) {
            const own = mine[name];
            const local = own !== undefined ? serverDigest(own) : libraryServerThere(root, name) === 'builtin' ? `builtin:${name}` : null;
            const fetched = takenServers.includes(name) ? serverDigest(f.servers[name] ?? { type: 'http', url: '' }) : null;
            parts.push({ kind: 'mcp-server', name, change: pluginPartUpdateOf({ pinned: pin.servers[name] ?? null, local, fetched, discard: discardEdits }) });
          }
          const moved = parts.some((p) => p.change !== 'same') || f.commit !== pin.commit;
          const answer = { plugin: id, kind: moved ? 'updated' : 'current', from: pin.commit, to: f.commit, parts, left: [...f.contents.left] } satisfies PluginUpdated;
          if (dryRun) return answer;
          const edited = parts.filter((p) => p.change === 'edited');
          if (edited.length > 0)
            return yield* Effect.fail(
              new Conflict({
                message: `${edited.map((p) => `${p.kind} ${p.name}`).join(', ')} of ${id} was edited in your library, and an update would write over it. Keep your edit, or update all the same with nemia plugins update ${id} --discard-edits.`,
              }),
            );
          const held = parts.filter((p) => p.change === 'held');
          if (held.length > 0)
            return yield* Effect.fail(
              new Conflict({
                message: `the library holds ${held.map((p) => `${p.kind} ${p.name}`).join(', ')}, which ${id} now brings: remove or rename what the library holds, then nemia plugins update ${id} again.`,
              }),
            );
          if (!moved) return answer;
          const skills: Record<string, string> = {};
          const servers: Record<string, string> = {};
          for (const part of parts) {
            const staged = part.kind === 'skill' ? f.staged[part.name] : undefined;
            const digest = part.kind === 'skill' ? staged?.digest : serverDigests(f)[part.name];
            const keep = part.change === 'same' || part.change === 'added' || part.change === 'changed';
            if (keep && digest !== undefined) (part.kind === 'skill' ? skills : servers)[part.name] = digest;
            if (part.kind === 'skill') {
              if (part.change === 'added' || part.change === 'changed')
                yield* door.copy(SkillName.read(part.name), path.join(work, 'stage'), library, { over: heldVersion.get(part.name) });
              if (part.change === 'removed') {
                yield* door.remove(part.name, library, heldVersion.get(part.name));
                yield* tried(() => forgetInstall(root, part.name));
              }
              if (keep && staged !== undefined) yield* tried(() => recordInstall(root, part.name, skillPin(id, f, staged)));
              if (part.change === 'dropped') yield* tried(() => forgetInstall(root, part.name));
            } else {
              if (part.change === 'added' || part.change === 'changed')
                yield* tried(() => libraryServerWritten(root, part.name, f.servers[part.name] ?? { url: '' }));
              if (part.change === 'removed') yield* tried(() => libraryServerRemoved(root, part.name));
            }
          }
          yield* tried(() => recordPlugin(root, id, pluginPin(record, plugin, f, skills, servers)));
          yield* definitionsSwept();
          return answer;
        }),
      );
    }),
};

