/**
 * The store's library on disk, beside what a factory added from it. Five files, each read and written whole through a hidden file
 * renamed over it:
 *
 * - `$WF_ROOT/factories/<name>/library.json`, a factory's adds: a per-factory folder file, as `servers.json` is, legal for `default` too,
 *   whose record is no file. An add of a local MCP server holds the server itself, what the factory runs until it is added again.
 *   Absent, the factory is *unrecorded*: its adds are those its workflows resolve today, and nothing is migrated.
 * - `$WF_ROOT/workflows/mcpservers.json`, the person's library servers, in the shape of a factory's `servers.json`.
 * - `$WF_ROOT/workflows/skills-lock.json`, the skills installed from a source (`nemia skills add`), pinned, by name, in the shape of the
 *   `skills` CLI's lock (version 2): where each came from, at which commit, and the digest of its folder and of each file in it. Nemia
 *   adds `ref` (what an update follows), `license` and `files` (which files an update changed or a local edit touched). Beside them, each
 *   builtin skill the person copied (`sourceType: builtin`), with the builtin's version (`skillVersion`) at the copy as its digest. A
 *   skill a plugin brought carries `plugin` (`<plugin>@<catalog>`), and its plugin's pin is in `plugins-lock.json`, below.
 * - `$WF_ROOT/workflows/plugins-lock.json`, the plugins installed from a catalog (`nemia plugins add`), by `<plugin>@<catalog>`: where each
 *   was fetched from and at which commit, the digest of its folder and of each skill and server it brought, and each part it left out. A
 *   skill it brought is also pinned in the skills lock, with its `plugin`; a server has no other pin.
 *
 * The lock replaced `$WF_ROOT/workflows/copies.json`, which held the builtins' digests by `Skill/<name>`: where one is left, the first read
 * of the lock takes its entries in and removes it. An agent copied from a builtin keeps its own record (`copyRecordFile`).
 *
 * Every function takes the store's root first, as a required `home: string`, as `servers.store.ts` does.
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Schema } from 'effect';
import { LIBRARY_ADD_KINDS, PluginLeft, SKILL_SOURCE_TYPES } from 'objects';
import { factoryNameRefusal } from '../factory/factory.ts';
import { readJson } from '../record/record.store.ts';
import { Invalid } from '../refusal/refusal.ts';
import { writeWhole } from '../whole-file/whole-file.store.ts';
import { BUILTIN_SERVERS, builtinServers, LocalServerSchema, readServersAt, writeServersAt } from '../factory/servers/servers.store.ts';
import {
  factoryServerRefusal,
  isLocalServer,
  serverFacts,
  type FactoryServer,
  type FactoryServers,
  type RemoteServer,
} from '../factory/servers/index.ts';
import { localServerLine, type LocalServer } from '../factory/local-servers/index.ts';
import type { LibraryRef } from './library.ts';
import { readSkillListFile } from '../skills/skill-list.store.ts';

/** One add of a factory: the library item, and, for a local MCP server, the copy of it the factory runs. */
export type FactoryAdd = LibraryRef & { readonly server?: LocalServer };

/** The rest a newer tick may write beside the keys this one names, kept on a write. */
const REST = [Schema.Record(Schema.String, Schema.Unknown)] as const;

/** The `source` of a builtin copy's entry in the lock: Nemia's own skills. */
const BUILTIN_SOURCE = 'nemia';

/** One add as the file holds it. */
const AddSchema = Schema.StructWithRest(
  Schema.Struct({
    kind: Schema.Literals([...LIBRARY_ADD_KINDS, 'Skill']),
    name: Schema.String,
    server: Schema.optionalKey(LocalServerSchema),
  }),
  [...REST],
);

/** A factory's adds as the file holds them. */
const AddsSchema = Schema.StructWithRest(Schema.Struct({ adds: Schema.Array(AddSchema) }), [...REST]);

/** What `copies.json`, which the lock replaced, holds: each builtin's digest at its copy, by `<kind>/<name>`. */
const CopiesSchema = Schema.StructWithRest(Schema.Struct({ copies: Schema.Record(Schema.String, Schema.String) }), [...REST]);

/** One installed skill as the lock holds it, and the rest a newer writer may add. */
const InstallSchema = Schema.StructWithRest(
  Schema.Struct({
    source: Schema.String,
    sourceType: Schema.Literals(SKILL_SOURCE_TYPES),
    sourceUrl: Schema.String,
    ref: Schema.String,
    commit: Schema.String,
    skillPath: Schema.String,
    computedHash: Schema.String,
    license: Schema.Struct({ name: Schema.NullOr(Schema.String), file: Schema.NullOr(Schema.String) }),
    files: Schema.Record(Schema.String, Schema.String),
    plugin: Schema.optionalKey(Schema.String),
  }),
  [...REST],
);

/** A builtin skill the person copied into the library, as the lock holds it: its folder among the builtins, and its version at the copy. */
const BuiltinCopySchema = Schema.StructWithRest(
  Schema.Struct({
    source: Schema.Literal(BUILTIN_SOURCE),
    sourceType: Schema.Literal('builtin'),
    skillPath: Schema.String,
    computedHash: Schema.String,
  }),
  [...REST],
);

/** The lock as the file holds it. */
const LockSchema = Schema.StructWithRest(
  Schema.Struct({ version: Schema.Number, skills: Schema.Record(Schema.String, Schema.Union([InstallSchema, BuiltinCopySchema])) }),
  [...REST],
);

/** One installed plugin as the file holds it. */
const PluginSchema = Schema.Struct({
  catalog: Schema.String,
  plugin: Schema.String,
  source: Schema.String,
  sourceType: Schema.Literals(SKILL_SOURCE_TYPES),
  sourceUrl: Schema.String,
  ref: Schema.String,
  commit: Schema.String,
  path: Schema.String,
  computedHash: Schema.String,
  license: Schema.NullOr(Schema.String),
  skills: Schema.Record(Schema.String, Schema.String),
  servers: Schema.Record(Schema.String, Schema.String),
  left: Schema.Array(PluginLeft),
});

/** What the lock pins of one installed plugin. */
export type PluginInstall = typeof PluginSchema.Type;

/** The plugins lock as the file holds it. */
const PluginsFileSchema = Schema.Struct({ version: Schema.Number, plugins: Schema.Record(Schema.String, PluginSchema) });

/** One entry of the lock: a skill installed from a source, or a builtin copied. */
type LockEntry = typeof InstallSchema.Type | typeof BuiltinCopySchema.Type;

/** What the lock holds of one installed skill. */
export type SkillInstall = typeof InstallSchema.Type;

/**
 * The file the factory `name`'s adds are kept in, under the store `home`. Refused (`Invalid`): a name that is no factory's.
 * @param home The store's root.
 * @param name The factory's name, `default` among them.
 */
export function libraryAddsFile(home: string, name: string) {
  const bad = factoryNameRefusal(name);
  if (bad) throw new Invalid({ message: bad, details: { kind: 'Factory', name } });
  return path.join(home, 'factories', name, 'library.json');
}

/** The add of `kind` named `name` as a factory holds it, its server's own fields alone. */
const addHeld = (kind: LibraryRef['kind'], name: string, server: FactoryServer | undefined) => {
  const copy = server === undefined ? undefined : serverFacts(server, false);
  return { kind, name, ...(copy !== undefined && isLocalServer(copy) && { server: copy }) } satisfies FactoryAdd;
};

/**
 * The factory `name`'s recorded adds, each local server with the copy the factory runs, or undefined where it is unrecorded. Refused
 * (`Invalid`), naming the file and the fix, where the file does not read or holds a server no record holds.
 * @param home The store's root.
 * @param name The factory's name.
 */
export function readLibraryAdds(home: string, name: string) {
  const file = libraryAddsFile(home, name);
  const read = readJson(
    file,
    AddsSchema,
    `remove it to read the factory's adds from its workflows again, or write it with nemia library add`,
  );
  return read?.adds.flatMap(({ kind, name: item, server }) => {
    const refused = server === undefined ? undefined : factoryServerRefusal(server);
    if (refused !== undefined)
      throw new Invalid({
        message: `${file}: its server ${item} is not one a factory runs. ${refused} Add it again with nemia library add McpServer ${item} --factory ${name}, after taking it out of the file.`,
        details: { kind: 'LibraryAdd', name: `${kind}.${item}` },
      });
    return kind === 'Skill' ? [] : [addHeld(kind, item, server)];
  });
}

/**
 * The skills an earlier release recorded among the factory `name`'s adds, which a factory's list of skills holds now: none where the file
 * holds none or is not there. Read by the daemon's pass (`skillListsWritten`), which takes them into the list and writes the file again
 * without them (`writeLibraryAdds`).
 * @param home The store's root.
 * @param name The factory's name.
 */
export function skillAddsLeft(home: string, name: string) {
  const read = readJson(
    libraryAddsFile(home, name),
    AddsSchema,
    `remove it to read the factory's adds from its workflows again, or write it with nemia library add`,
  );
  return read?.adds.flatMap(({ kind, name: item }) => (kind === 'Skill' ? [item] : [])) ?? [];
}

/**
 * Writes the factory `name`'s adds whole, keeping every other key the file held. An empty list is written, not removed: a recorded
 * factory with no adds is not an unrecorded one.
 * @param home The store's root.
 * @param name The factory's name.
 * @param adds Every add of the factory, a local server with its copy.
 */
export function writeLibraryAdds(home: string, name: string, adds: readonly FactoryAdd[]) {
  const file = libraryAddsFile(home, name);
  let kept: Record<string, unknown> = {};
  try {
    const { adds: _gone, ...rest } = readJson(file, AddsSchema, '') ?? { adds: [] };
    kept = rest;
  } catch {
    kept = {};
  }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  writeWhole(file, `${JSON.stringify({ ...kept, adds: adds.map((add) => addHeld(add.kind, add.name, add.server)) })}\n`);
}

/**
 * The store's library folder, `<home>/workflows`, which holds the person's `agents/`, `skills/`, workflows and library servers.
 * @param home The store's root.
 */
export const libraryDir = (home: string) => path.join(home, 'workflows');

/**
 * The person's library servers, by name, `{}` where none was recorded.
 * @param home The store's root.
 */
export const libraryServers = (home: string) =>
  readServersAt(
    path.join(libraryDir(home), 'mcpservers.json'),
    'write the server again at the library (PUT /api/mcpservers/<server> with its url, or its package at an exact version), or remove the file to start over',
  )?.servers ?? {};

/**
 * Writes the person's library servers whole; none removes the record.
 * @param home The store's root.
 * @param servers Every library server, by name.
 */
export const writeLibraryServers = (home: string, servers: FactoryServers) =>
  writeServersAt(path.join(libraryDir(home), 'mcpservers.json'), servers);

/**
 * The names the factory `name`'s lookup reads the library for, by kind: its skills are the rows of its skill list and its agents those of
 * its record of adds, each absent where the factory has none, and undefined where it has neither, so its lookup reads the library whole,
 * which resolves what its derived adds hold (`LibraryAdded`). A file that does not read gives no names: the lookup fails closed,
 * resolving nothing of the library, while the factory's adds (`factoryAdds`) refuse the file naming its fix.
 * @param home The store's root.
 * @param name The factory's name, `default` among them; undefined for a read in no factory.
 */
export function addedOf(home: string, name: string | undefined) {
  if (name === undefined) return undefined;
  let recorded: readonly LibraryRef[] | undefined;
  try {
    recorded = readLibraryAdds(home, name);
  } catch {
    recorded = [];
  }
  let skills: ReadonlySet<string> | undefined;
  try {
    const list = readSkillListFile(home, name);
    skills = list === undefined ? undefined : new Set(Object.keys(list));
  } catch {
    skills = new Set();
  }
  const agents = recorded === undefined ? undefined : new Set(recorded.filter((a) => a.kind === 'Agent').map((a) => a.name));
  if (skills === undefined && agents === undefined) return undefined;
  return { ...(skills !== undefined && { skills }), ...(agents !== undefined && { agents }) };
}

/** The plugins lock's file under the store `home`. */
const pluginsFile = (home: string) => path.join(libraryDir(home), 'plugins-lock.json');

/**
 * The plugins installed, by their id, each as the plugins lock pins it; `{}` where none was installed. Refused (`Invalid`), naming the file
 * and the fix, where the file does not read.
 * @param home The store's root.
 */
export const installedPlugins = (home: string) =>
  ({
    ...readJson(
      pluginsFile(home),
      PluginsFileSchema,
      'remove it to forget every installed plugin, then install them again with nemia plugins add <plugin>@<catalog>',
    )?.plugins,
  }) satisfies Record<string, PluginInstall>;

/**
 * Pins the plugin `id` as installed now, keeping every other.
 * @param home The store's root.
 * @param id The plugin's id, `<plugin>@<catalog>`.
 * @param entry What the install pins.
 */
export function recordPlugin(home: string, id: string, entry: PluginInstall) {
  const file = pluginsFile(home);
  const plugins = Object.fromEntries(
    Object.entries({ ...installedPlugins(home), [id]: entry }).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
  );
  fs.mkdirSync(path.dirname(file), { recursive: true });
  writeWhole(file, `${JSON.stringify({ version: 1, plugins }, null, 2)}\n`);
}

/**
 * The digest of a library server as it is held, whatever order its keys were written in: of a remote one's type, url, headers and oauth
 * client, and of a local one's package, command, arguments and environment.
 * @param server The server as the library records it.
 */
export function serverDigest(server: LocalServer | (Omit<RemoteServer, 'type'> & { readonly type?: RemoteServer['type'] })) {
  if ('package' in server) return createHash('sha256').update(localServerLine('', server)).digest('hex');
  const headers = Object.entries(server.headers ?? {}).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return createHash('sha256')
    .update(JSON.stringify({ type: server.type ?? 'http', url: server.url, headers, oauth: server.oauth ?? null }))
    .digest('hex');
}

/**
 * The server `name` as a factory that adds it is handed it: the user library's, else Nemia's builtin, or undefined for none.
 * @param home The store's root.
 * @param name The server's name.
 */
export const libraryServerHeld = (home: string, name: string) =>
  libraryServers(home)[name] ?? builtinServers(BUILTIN_SERVERS).find((s) => s.name === name);

/**
 * Where the library holds the server `name`: the user library, Nemia's builtins, or none.
 * @param home The store's root.
 * @param name The server's name.
 */
export const libraryServerThere = (home: string, name: string) => {
  if (libraryServers(home)[name] !== undefined) return 'user';
  return builtinServers(BUILTIN_SERVERS).some((s) => s.name === name) ? 'builtin' : 'none';
};

/**
 * The user library's server `name` taken off its record; nothing where it holds none.
 * @param home The store's root.
 * @param name The server's name.
 */
export const libraryServerTaken = (home: string, name: string) =>
  writeLibraryServers(home, Object.fromEntries(Object.entries(libraryServers(home)).filter(([held]) => held !== name)));

/** The lock's file under the store `home`. */
const lockFile = (home: string) => path.join(libraryDir(home), 'skills-lock.json');

/** The file the lock replaced, under the store `home`. */
const copiesFile = (home: string) => path.join(libraryDir(home), 'copies.json');

/** The lock's entry of the builtin skill `name` copied at `digest`. */
const builtinEntry = (name: string, digest: string) =>
  ({ source: BUILTIN_SOURCE, sourceType: 'builtin', skillPath: `${name}/SKILL.md`, computedHash: digest }) satisfies LockEntry;

/** Every entry of the lock, by name, after `copies.json`'s were taken in. */
function lockEntries(home: string) {
  const fix = 'remove it to forget every install and builtin copy, or install the skills again with nemia skills add';
  const file = copiesFile(home);
  const copies = readJson(file, CopiesSchema, 'remove it: a copy is then no longer compared with its builtin')?.copies;
  const skills: Record<string, LockEntry> = { ...readJson(lockFile(home), LockSchema, fix)?.skills };
  if (copies === undefined) return skills;
  for (const [key, digest] of Object.entries(copies)) {
    const name = key.startsWith('Skill/') ? key.slice('Skill/'.length) : undefined;
    if (name !== undefined && skills[name] === undefined) skills[name] = builtinEntry(name, digest);
  }
  writeLock(home, skills);
  fs.rmSync(file, { force: true });
  return skills;
}

/**
 * The skills installed from a source, by name, each as the lock pins it; `{}` where none was installed.
 * @param home The store's root.
 */
export const installedSkills = (home: string) =>
  Object.fromEntries(
    Object.entries(lockEntries(home)).flatMap(([name, entry]) => (entry.sourceType === 'builtin' ? [] : [[name, entry] as const])),
  ) satisfies Record<string, SkillInstall>;

/**
 * The version of each builtin skill the person copied, at the copy, by name; `{}` where none was recorded.
 * @param home The store's root.
 */
export const builtinCopies = (home: string) =>
  Object.fromEntries(
    Object.entries(lockEntries(home)).flatMap(([name, entry]) =>
      entry.sourceType === 'builtin' ? [[name, entry.computedHash] as const] : [],
    ),
  ) satisfies Record<string, string>;

/**
 * Records in the lock the builtin skill `name` copied now at `digest`, keeping every other entry.
 * @param home The store's root.
 * @param name The skill's name.
 * @param digest The builtin's version at the copy.
 */
export const recordBuiltinCopy = (home: string, name: string, digest: string) =>
  writeLock(home, { ...lockEntries(home), [name]: builtinEntry(name, digest) });

/** The lock written whole, keeping every key but `skills` the file held. */
function writeLock(home: string, skills: Readonly<Record<string, LockEntry>>) {
  const file = lockFile(home);
  const { skills: _gone, ...rest } = readJson(file, LockSchema, '') ?? { version: 2, skills: {} };
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const sorted = Object.fromEntries(Object.entries(skills).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
  writeWhole(file, `${JSON.stringify({ ...rest, version: 2, skills: sorted }, null, 2)}\n`);
}

/**
 * Pins the skill `name` as installed now, keeping every other install.
 * @param home The store's root.
 * @param name The skill's name.
 * @param entry What the install pins.
 */
export const recordInstall = (home: string, name: string, entry: SkillInstall) => writeLock(home, { ...lockEntries(home), [name]: entry });

/**
 * Forgets the lock's entry of the skill `name`, installed or a builtin copied, where it has one, and keeps every other.
 * @param home The store's root.
 * @param name The skill's name.
 */
export function forgetInstall(home: string, name: string) {
  const { [name]: gone, ...kept } = lockEntries(home);
  if (gone !== undefined) writeLock(home, kept);
}
