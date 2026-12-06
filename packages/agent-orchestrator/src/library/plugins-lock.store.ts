/**
 * The plugins installed into the store's library, kept in `$WF_ROOT/workflows/plugins-lock.json`, read and written whole through a hidden
 * file renamed over it: each by its Claude Code id (`<plugin>@<catalog>`) with where it was fetched from, at which commit, the digest of its
 * folder, the digest of each skill and server it brought, and each part it left out. The skills lock (`skills-lock.json`) pins each skill
 * and says which plugin brought it; this file also holds the servers, which no other file pins, and every part an update must know the
 * plugin once brought, a part the person later removed among them. Every function takes the store's root first, as `library.store.ts` does.
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Option, Result, Schema } from 'effect';
import { PLUGIN_LEFT_REASONS, PLUGIN_PART_KINDS, SKILL_SOURCE_TYPES } from 'objects';
import { Invalid } from '../refusal/refusal.ts';
import { writeWhole } from '../whole-file/whole-file.store.ts';
import { libraryDir } from './library.store.ts';

/** One part left out, as the file holds it. */
const LeftSchema = Schema.Struct({
  kind: Schema.Literals(PLUGIN_PART_KINDS),
  name: Schema.String,
  reason: Schema.Literals(PLUGIN_LEFT_REASONS),
  message: Schema.NullOr(Schema.String),
});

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
  left: Schema.Array(LeftSchema),
});

/** What the lock pins of one installed plugin. */
export type PluginInstall = typeof PluginSchema.Type;

/** The file as it is held. */
const FileSchema = Schema.Struct({ version: Schema.Number, plugins: Schema.Record(Schema.String, PluginSchema) });

/** The lock's file under the store `home`. */
const lockFile = (home: string) => path.join(libraryDir(home), 'plugins-lock.json');

/**
 * The plugins installed, by their id, each as the lock pins it; `{}` where none was installed. Refused (`Invalid`), naming the file and the
 * fix, where the file does not read.
 * @param home The store's root.
 */
export function installedPlugins(home: string) {
  const file = lockFile(home);
  let text: string;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return {} as Record<string, PluginInstall>;
    throw err;
  }
  const json = Schema.decodeUnknownOption(Schema.fromJsonString(Schema.Unknown))(text);
  const read = Option.isNone(json) ? undefined : Schema.decodeUnknownResult(FileSchema)(json.value);
  if (read === undefined || Result.isFailure(read))
    throw new Invalid({ message: `${file} does not read as the plugins lock: remove it to forget every installed plugin, then install them again with nemia plugins add <plugin>@<catalog>.` });
  return { ...read.success.plugins } satisfies Record<string, PluginInstall>;
}

/** The lock written whole. */
function writeLock(home: string, plugins: Readonly<Record<string, PluginInstall>>) {
  const file = lockFile(home);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const sorted = Object.fromEntries(Object.entries(plugins).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
  writeWhole(file, `${JSON.stringify({ version: 1, plugins: sorted }, null, 2)}\n`);
}

/**
 * Pins the plugin `id` as installed now, keeping every other.
 * @param home The store's root.
 * @param id The plugin's id, `<plugin>@<catalog>`.
 * @param entry What the install pins.
 */
export const recordPlugin = (home: string, id: string, entry: PluginInstall) => writeLock(home, { ...installedPlugins(home), [id]: entry });

/**
 * The digest of a library server as it is held: of its type, url and headers, whatever order its keys were written in.
 * @param server The server as the library records it.
 */
export function serverDigest(server: { readonly type?: string; readonly url: string; readonly headers?: Readonly<Record<string, string>> }) {
  const headers = Object.entries(server.headers ?? {}).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return createHash('sha256').update(JSON.stringify({ type: server.type ?? 'http', url: server.url, headers })).digest('hex');
}
