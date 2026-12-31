/**
 * The headers of the person's library servers whose value an upgrade let go, since no factory added the server and a Secret belongs to a
 * factory: `$WF_ROOT/workflows/headers-dropped.json`, the server and the header of each by name and never a value. Written before the
 * library's own file is, so an upgrade cut between the two still says which it was; read by `nemia doctor` (`headersOwed`), which stops
 * saying one once a factory adds the server, or its header is changed or removed.
 */
import fs from 'node:fs';
import path from 'node:path';
import { Schema } from 'effect';
import { readJson } from '../record/record.store.ts';
import { writeWhole } from '../whole-file/whole-file.store.ts';
import { libraryDir, libraryServers, readLibraryAdds } from './library.store.ts';
import { isLocalServer } from '../factory/servers/index.ts';
import { movedName, secretRefOf } from '../secret/index.ts';

/** A library server's header whose value was let go. */
const DroppedSchema = Schema.Struct({ server: Schema.String, header: Schema.String });
export type HeaderDropped = typeof DroppedSchema.Type;

const FileSchema = Schema.Struct({ headers: Schema.Array(DroppedSchema) });

const droppedFile = (home: string) => path.join(libraryDir(home), 'headers-dropped.json');

/**
 * Each header an upgrade let go of the value of, in the order it did; none where none was.
 * @param home The store's root folder.
 */
export const headersDropped = (home: string) =>
  readJson(droppedFile(home), FileSchema, 'remove it: it only says which headers an upgrade let go')?.headers ?? [];

/**
 * Whether `factory` added the library's server `server`; one whose adds do not read may have, and is taken to.
 * @param home The store's root folder.
 * @param factory The factory's name, `default` among them.
 * @param server The server's name in the library.
 */
export const addsServer = (home: string, factory: string, server: string) => {
  try {
    return readLibraryAdds(home, factory)?.some((add) => add.kind === 'McpServer' && add.name === server) ?? false;
  } catch {
    return true;
  }
};

/**
 * Each header still owed the value an upgrade let go: the library's server names the key the upgrade gave it, and none of `factories` added
 * the server. Each comes with that key (`ref`). One a factory added is no longer said here: the factory's awaited Secrets say it.
 * @param home The store's root folder.
 * @param factories The factories' names, `default` among them.
 */
export const headersOwed = (home: string, factories: readonly string[]) => {
  const dropped = headersDropped(home);
  if (dropped.length === 0) return [];
  const servers = libraryServers(home);
  const added = (server: string) => factories.some((factory) => addsServer(home, factory, server));
  return dropped.flatMap(({ server, header }) => {
    const held = servers[server];
    if (held === undefined || isLocalServer(held)) return [];
    const ref = secretRefOf(held.headers?.[header]);
    return ref?.name === movedName(server) && !added(server) ? [{ server, header, ref }] : [];
  });
};

/**
 * Records that the values of `headers` are let go, beside those recorded before.
 * @param home The store's root folder.
 * @param headers The headers, each by its server.
 */
export const recordHeadersDropped = (home: string, headers: readonly HeaderDropped[]) => {
  const held = headersDropped(home);
  const added = headers.filter((one) => !held.some((kept) => kept.server === one.server && kept.header === one.header));
  if (added.length === 0) return;
  fs.mkdirSync(libraryDir(home), { recursive: true });
  writeWhole(droppedFile(home), `${JSON.stringify({ headers: [...held, ...added] })}\n`);
};
