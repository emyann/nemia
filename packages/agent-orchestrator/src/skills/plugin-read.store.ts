/**
 * What a fetched plugin holds, read from its folder, beneath `plugin.verb.ts`: its manifest (`plugin.json` beside the marketplace
 * file's folder, optional, the marketplace entry standing for it where it is absent), the default folders of the plugin standard's
 * layout and the component keys the manifest and the entry declare. The skills and the MCP servers it names are what the library
 * can hold; every other part is only named, so that the install can say it is left out. Nothing here judges what installs:
 * `pluginContentsOf` does.
 */
import fs from 'node:fs';
import { PLUGIN_MARKETPLACE_FILE } from 'agent-runtime/vocabulary';
import path from 'node:path';
import { Result, Schema } from 'effect';
import type { PluginPartKind } from 'objects';
import type { NpmCommand } from '../../contracts/npm-command.contract.ts';
import type { PluginOtherPart, PluginRead, PluginServerRead, PluginSourceRead } from '../../contracts/plugin-install.contract.ts';
import { factoryServerRefusal, serverNameRefusal, type FactoryServer, type RemoteServer } from '../factory/servers/index.ts';
import { LOCAL_REFUSED, localServerSeen, type LocalServer } from '../factory/local-servers/index.ts';
import { npmCommandOf, NPX_REFUSED, npxCallOf, PROGRAM_REFUSED } from './plugin/npm-command.ts';

/**
 * A plugin as read from its folder: what the contract judges, and each server the library could record, by name, a local one with what the
 * plugin asks of its version in place of the version (`serversPinned`).
 */
export type PluginFolderRead = {
  readonly read: PluginRead;
  readonly servers: Readonly<Record<string, FactoryServer>>;
  readonly license: string | null;
  readonly conflict: readonly string[];
};

/**
 * Whether `value` is a record.
 * @param value The value judged.
 */
export const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** The non-empty string `value` is, or null. */
const textOf = (value: unknown) => (typeof value === 'string' && value.length > 0 ? value : null);

/** The JSON file `file` holds, or undefined where it is none or does not read. */
function jsonAt(file: string) {
  if (!fs.lstatSync(file, { throwIfNoEntry: false })?.isFile()) return undefined;
  const parsed = Schema.decodeUnknownResult(Schema.fromJsonString(Schema.Unknown))(fs.readFileSync(file, 'utf8'));
  return Result.isFailure(parsed) ? undefined : parsed.success;
}

/** A list of what `value` is: its items for an array, itself for a value, none for undefined. */
const listOf = (value: unknown) => (Array.isArray(value) ? (value as unknown[]) : value === undefined ? [] : [value]);

/** The path `at` of a manifest relative to `root`, `./` and a trailing `/` taken off; null where it climbs out of `root` or is empty. */
function relative(root: string, at: string) {
  const inner = at.replace(/^\.\//, '').replace(/\/$/, '');
  const full = path.resolve(root, inner);
  return full === root || full.startsWith(root + path.sep) ? path.relative(root, full).split(path.sep).join('/') : null;
}

/** A file's path without its extension. */
const bare = (file: string) => file.replace(/\.[^.]*$/, '');

/** The files under `rel` of `root`, by their path from it without the extension: one for a file, each file below for a folder. */
function filesNamed(root: string, rel: string) {
  const full = path.join(root, rel);
  const stat = fs.lstatSync(full, { throwIfNoEntry: false });
  if (stat?.isFile()) return [bare(path.basename(rel))];
  if (!stat?.isDirectory()) return [];
  return (fs.readdirSync(full, { recursive: true }) as string[])
    .filter((file) => fs.lstatSync(path.join(full, file)).isFile())
    .map((file) => bare(file.split(path.sep).join('/')));
}

/** The declared paths among `declared`, inside `root`, as `root`-relative paths. */
const pathsOf = (root: string, declared: readonly unknown[]) =>
  declared
    .flatMap(listOf)
    .flatMap((value) => (typeof value === 'string' ? [relative(root, value)] : []))
    .filter((rel) => rel !== null);

/** The names of the components of one kind: those of the default paths, and of each declared value (a path, or inline names by key). */
function namesOf(root: string, defaults: readonly string[], declared: readonly unknown[]) {
  const inline = declared.flatMap(listOf).flatMap((value) => (isRecord(value) ? Object.keys(value) : []));
  const files = [...defaults, ...pathsOf(root, declared)].flatMap((rel) => filesNamed(root, rel));
  return [...new Set([...files, ...inline])];
}

/** The names a parsed component map holds: an array's items by their `name`, a record's keys, nested under `inner` where it is. */
function keysIn(map: unknown, inner: string | null) {
  const held = isRecord(map) && inner !== null && isRecord(map[inner]) ? map[inner] : map;
  if (Array.isArray(held)) return held.flatMap((item) => (isRecord(item) && textOf(item.name) !== null ? [String(item.name)] : []));
  return isRecord(held) ? Object.keys(held) : [];
}

/** The keys a JSON component file or an inline map holds, under `inner` where the file nests them there. */
function keysOf(root: string, defaultFile: string, declared: readonly unknown[], inner: string | null) {
  const inline = declared.flatMap(listOf).filter((value) => typeof value !== 'string');
  const files = [defaultFile, ...pathsOf(root, declared)].map((rel) => jsonAt(path.join(root, rel)));
  return [...new Set([...files, ...inline].flatMap((map) => keysIn(map, inner)))];
}

/** A server as the contract reads it, and as the library would record it where it can. */
type ServerFound = { readonly read: PluginServerRead; readonly write: FactoryServer | undefined };

/** Whether a text `config` is reached or started by holds a `${…}`, which the plugin's own harness alone fills in. */
const holdsVariable = (config: Readonly<Record<string, unknown>>) =>
  JSON.stringify([config.url, config.headers, config.command, config.args, config.env, config.cwd]).includes('${');

/** An MCP bundle's file, a program packed in one file. */
const BUNDLE = /\.(?:mcpb|dxt)$/;

/**
 * Why a local server's parts are refused before its package is read, or null: a remote part beside them, or values that are not texts,
 * which are all a plugin's file holds.
 */
const partsRefused = (config: Readonly<Record<string, unknown>>) => {
  const seen = localServerSeen(config);
  if (seen.remote) return LOCAL_REFUSED.RemotePart;
  const plain = !isRecord(config.env) || Object.values(config.env).every((value) => typeof value === 'string');
  return seen.values && plain ? null : LOCAL_REFUSED.BadValues;
};

/** Why the program `config` starts is no npm package Nemia takes, or null: its call read as `ran`, unless what it runs is not known. */
const programRefused = (config: Readonly<Record<string, unknown>>, command: string, ran: NpmCommand, known: boolean) => {
  if (BUNDLE.test(command)) return PROGRAM_REFUSED.bundle;
  if (config.cwd !== undefined) return PROGRAM_REFUSED.folder;
  return ran.kind === 'refused' && known ? NPX_REFUSED[ran.reason] : null;
};

/**
 * The server `name` that starts a program: the npm package its call of npx runs, or why it is none. A call whose command holds a `${…}`,
 * or one of npx that does, is left to that reason, since what it runs is not known.
 */
function localServerOf(name: string, config: Readonly<Record<string, unknown>>) {
  const command = typeof config.command === 'string' ? config.command : '';
  const words = Array.isArray(config.args) ? config.args.filter((arg): arg is string => typeof arg === 'string') : [];
  const variables = holdsVariable(config);
  const call = npxCallOf(command, words);
  const ran = npmCommandOf(call);
  const program = programRefused(config, command, ran, !variables || !(call.npx || command.includes('${')));
  const env = isRecord(config.env) ? (config.env as Readonly<Record<string, string>>) : {};
  const write =
    ran.kind === 'refused'
      ? undefined
      : ({
          type: 'stdio',
          package: { registryType: 'npm', identifier: ran.identifier, version: ran.wanted },
          ...(ran.command === null ? {} : { command: ran.command }),
          ...(ran.args.length === 0 ? {} : { args: ran.args }),
          ...(Object.keys(env).length === 0 ? {} : { env }),
        } satisfies LocalServer);
  return { read: { name, program, variables, refusal: serverNameRefusal(name) ?? partsRefused(config) }, write } satisfies ServerFound;
}

/** The server config `cfg` as the contract reads it, and as the library would record it where it can. */
function serverOf(name: string, cfg: unknown) {
  const config = isRecord(cfg) ? cfg : {};
  if ('command' in config || config.type === 'stdio') return localServerOf(name, config);
  const program = 'headersHelper' in config ? PROGRAM_REFUSED.headers : null;
  const type = config.type === undefined ? 'http' : config.type;
  const write = {
    type: type === 'sse' ? 'sse' : 'http',
    url: typeof config.url === 'string' ? config.url : '',
    ...(isRecord(config.headers) ? { headers: Object.fromEntries(Object.entries(config.headers).map(([k, v]) => [k, String(v)])) } : {}),
    ...(isRecord(config.oauth) && typeof config.oauth.clientId === 'string'
      ? {
          oauth: {
            clientId: config.oauth.clientId,
            ...(typeof config.oauth.callbackPort === 'number' ? { callbackPort: config.oauth.callbackPort } : {}),
          },
        }
      : {}),
  } satisfies RemoteServer as RemoteServer;
  const refusal = serverNameRefusal(name) ?? factoryServerRefusal({ ...write, type }) ?? null;
  return { read: { name, program, variables: holdsVariable(config), refusal }, write } satisfies ServerFound;
}

/** The server configs a parsed `.mcp.json` or inline map holds, by name: under `mcpServers` where it nests them there. */
function configsIn(map: unknown) {
  const held = isRecord(map) && isRecord(map.mcpServers) ? map.mcpServers : map;
  return isRecord(held) ? Object.entries(held).filter(([, cfg]) => isRecord(cfg)) : [];
}

/** The configs one declared value brings: an inline map, a bundle (a program to start), or a JSON file of servers. */
function declaredConfigs(root: string, value: unknown) {
  if (typeof value !== 'string') return configsIn(value);
  if (/\.(mcpb|dxt)$/.test(value)) return [[bare(path.basename(value)), { command: value }]] satisfies [string, unknown][];
  const rel = relative(root, value);
  return rel === null ? [] : configsIn(jsonAt(path.join(root, rel)));
}

/** The servers a plugin declares: `.mcp.json` first, then each declared shape in order, a name declared later replacing an earlier one. */
function serversIn(root: string, declared: readonly unknown[]) {
  const found = new Map<string, unknown>([
    ...configsIn(jsonAt(path.join(root, '.mcp.json'))),
    ...declared.flatMap(listOf).flatMap((value) => declaredConfigs(root, value)),
  ]);
  return [...found].map(([name, cfg]) => serverOf(name, cfg));
}

/** The folders under `rel` of `root` that hold a SKILL.md, or `rel` itself where it does. */
function skillFoldersAt(root: string, rel: string) {
  const full = path.join(root, rel);
  if (fs.lstatSync(path.join(full, 'SKILL.md'), { throwIfNoEntry: false })?.isFile()) return [rel];
  if (!fs.lstatSync(full, { throwIfNoEntry: false })?.isDirectory()) return [];
  return fs
    .readdirSync(full, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && fs.lstatSync(path.join(full, entry.name, 'SKILL.md'), { throwIfNoEntry: false })?.isFile())
    .map((entry) => (rel === '' ? entry.name : `${rel}/${entry.name}`))
    .sort();
}

/** The part kinds beside the skills and servers, each with where its default is, the key that declares it, and how its names are read. */
const OTHERS = [
  { kind: 'hook', key: 'hooks', read: (root: string, d: readonly unknown[]) => keysOf(root, 'hooks/hooks.json', d, 'hooks') },
  { kind: 'command', key: 'commands', read: (root: string, d: readonly unknown[]) => namesOf(root, ['commands'], d) },
  { kind: 'agent', key: 'agents', read: (root: string, d: readonly unknown[]) => namesOf(root, ['agents'], d) },
  { kind: 'lsp-server', key: 'lspServers', read: (root: string, d: readonly unknown[]) => keysOf(root, '.lsp.json', d, null) },
  { kind: 'output-style', key: 'outputStyles', read: (root: string, d: readonly unknown[]) => namesOf(root, ['output-styles'], d) },
  { kind: 'monitor', key: 'monitors', read: (root: string, d: readonly unknown[]) => keysOf(root, 'monitors/monitors.json', d, null) },
  { kind: 'theme', key: 'themes', read: (root: string, d: readonly unknown[]) => namesOf(root, ['themes'], d) },
  { kind: 'workflow', key: 'workflows', read: (root: string, d: readonly unknown[]) => namesOf(root, ['workflows'], d) },
  { kind: 'executable', key: 'bin', read: (root: string, d: readonly unknown[]) => namesOf(root, ['bin'], d) },
] as const satisfies readonly { kind: PluginPartKind; key: string; read: (root: string, d: readonly unknown[]) => string[] }[];

/** The folders of a plugin that hold a skill: the default folder's, those the declared values name, the root where nothing else does. */
function skillFoldersOf(root: string, named: readonly unknown[]) {
  const folders = new Set<string>();
  const defaultFolders = skillFoldersAt(root, 'skills');
  for (const rel of defaultFolders) folders.add(rel);
  for (const value of named.flatMap(listOf))
    if (typeof value === 'string') {
      const rel = relative(root, value);
      if (rel !== null) for (const folder of skillFoldersAt(root, rel)) folders.add(folder);
    }
  if (defaultFolders.length === 0 && named.length === 0 && skillFoldersAt(root, '').includes('')) folders.add('');
  return [...folders];
}

/** The keys an entry may not declare where the plugin has a manifest and says `strict: false`: the plugin standard refuses both. */
const CONFLICT_KEYS: readonly string[] = ['commands', 'agents', 'skills', 'hooks', 'outputStyles', 'themes'];

/** The keys an entry adds to a manifest that is the authority (`strict` not false); the others are the manifest's alone. */
const APPENDED_KEYS: readonly string[] = ['commands', 'agents', 'skills', 'hooks', 'outputStyles', 'themes'];

/**
 * What the plugin whose folder is `root` holds, read as the plugin standard combines an entry with `plugin.json`: with no manifest
 * the entry is the manifest, every key of it; with a manifest and `strict` not false, the entry adds only `APPENDED_KEYS` to it; with a
 * manifest and `strict` false, the entry's other keys are read beside it and `conflict` names the `CONFLICT_KEYS` the entry declares,
 * which the plugin standard refuses to load.
 * @param root The plugin's folder in the fetched tree.
 * @param plugin The plugin's name in its catalog.
 * @param entry The plugin's entry of the marketplace file, as written.
 * @param skillName The name a SKILL.md gives its skill, null where it gives none, which `install.store.ts` reads.
 */
export function pluginFolderRead(
  root: string,
  plugin: string,
  entry: Readonly<Record<string, unknown>>,
  skillName: (skillFile: string) => string | null,
) {
  const found = jsonAt(path.join(root, PLUGIN_MARKETPLACE_FILE[0], 'plugin.json'));
  const manifest = isRecord(found) ? found : undefined;
  const strict = entry.strict !== false;
  const entryReads = (key: string) => manifest === undefined || !strict || APPENDED_KEYS.includes(key);
  const declared = (key: string) => [manifest?.[key], entryReads(key) ? entry[key] : undefined].filter((value) => value !== undefined);
  const conflict = manifest !== undefined && !strict ? CONFLICT_KEYS.filter((key) => entry[key] !== undefined) : [];
  const skills = skillFoldersOf(root, declared('skills')).map((folder) => ({
    name: skillName(path.join(root, folder, 'SKILL.md')) ?? (folder === '' ? plugin : path.basename(folder)),
    path: folder,
  }));
  const servers = serversIn(root, declared('mcpServers'));
  const others = OTHERS.flatMap(({ kind, key, read }) =>
    read(root, declared(key)).map((name) => ({ kind, name }) satisfies PluginOtherPart),
  );
  const license = textOf(isRecord(found) ? found.license : undefined) ?? textOf(entry.license);
  return {
    read: { plugin, skills, servers: servers.map((s) => s.read), others },
    servers: Object.fromEntries(servers.flatMap((s) => (s.write === undefined ? [] : [[s.read.name, s.write] as const]))),
    license,
    conflict,
  } satisfies PluginFolderRead;
}

/**
 * A marketplace entry's `source` as the contract reads it. A bare name is joined to `metadata.pluginRoot` where the marketplace gives one.
 * @param source The entry's `source`, as written.
 * @param pluginRoot The marketplace's `metadata.pluginRoot`, null where it gives none.
 */
export function sourceReadOf(source: unknown, pluginRoot: string | null) {
  if (typeof source === 'string') {
    const bare = pluginRoot !== null && !source.startsWith('.') && !source.startsWith('/');
    return {
      kind: 'path',
      path: bare ? `./${pluginRoot.replace(/^\.\//, '').replace(/\/$/, '')}/${source}` : source,
    } satisfies PluginSourceRead;
  }
  const s = isRecord(source) ? source : {};
  const field = (key: string) => textOf(s[key]);
  const kind = field('source');
  if (kind === 'github') return { kind, repo: field('repo'), ref: field('ref'), sha: field('sha') } satisfies PluginSourceRead;
  if (kind === 'url') return { kind, url: field('url'), ref: field('ref'), sha: field('sha') } satisfies PluginSourceRead;
  if (kind === 'git-subdir')
    return { kind, url: field('url'), path: field('path'), ref: field('ref'), sha: field('sha') } satisfies PluginSourceRead;
  return { kind: 'other', type: kind ?? 'unknown' } satisfies PluginSourceRead;
}
