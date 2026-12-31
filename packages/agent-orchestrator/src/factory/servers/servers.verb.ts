/**
 * `nemia get mcpservers -n <factory>`, `server add` and `server rm`, each an entry of the command table, served on the CLI: a factory's
 * record listed with each server's state, a server recorded, and one taken off. The api's McpServer writes (`objects`' Api) call
 * `server add` and `server rm` by their `input`.
 *
 * A factory's list is what its sessions are handed: its own record, and the library servers it added that the record does not name,
 * each of those marked `origin`.
 *
 * The states are the runtime's own words, carried whole and never worded again here: `connected`, `needs-auth`, `failed`, `pending`,
 * `disabled`. A factory's whole record is read in one ask of the engine, never one ask per server; a read that failed says the state is
 * unread rather than absent, and never `needs-auth`. A local server is in no ask: a harness reads a server's state by starting it, and a
 * local one is a program that runs in a step's wall alone. It has no state, and says where its package stands (`serverInstall`).
 *
 * The default factory is given a record here, in the verb, while `factories/default.json` stays refused in the store — as
 * `levels.verb.ts` has the default factory's special case.
 */
import { Effect, Schema } from 'effect';
import { EngineService, signsInMcp, tried, type McpServerState, type McpServersRead } from '../../runtime-client.ts';
import type { Args } from '../../command/command.ts';
import { StoreRoot } from '../../config/root.store.ts';
import { FactoryName, isDefaultFactory } from '../factory.model.ts';
import { harnessFolderFor } from '../harness-folder/harness-folder.ts';
import { DEFAULT_HARNESS } from '../../harness/harness.ts';
import { doorAt, FactoryDoor } from '../door/factories.store.ts';
import { type Handled } from '../../command/entry.verb.ts';
import { noFactoryLine } from '../factory.ts';
import { libraryServerFixes } from '../../fixes/index.ts';
import { Invalid, NotFound } from '../../refusal/refusal.ts';
import { serversKey } from '../door/index.ts';
import { addedServersReadable } from '../../library/library.verb.ts';
import { secretStepsJudged } from '../../workflows/named-servers.verb.ts';
import { serverUnnamed } from '../../workflows/named-steps.verb.ts';
import { HEADER_MASK, McpServerWrite, type McpServerInstall } from 'objects';
import {
  headerWritten,
  isLocalServer,
  serverFacts,
  serverNameRefusal,
  serverRead,
  type FactoryServer,
  type FactoryServers,
  type RemoteServer,
} from './servers.ts';
import { serverInstall } from '../local-servers/phase.verb.ts';

/** The text under `key`, as the spec read it. */
const textOf = (args: Args, key: string) => (typeof args[key] === 'string' ? args[key] : '');

/**
 * The harness folder a factory's servers are read and signed in under (`harnessFolderFor`, on the harness that signs in to them).
 * @param home The store's root.
 * @param factory The factory the servers are recorded in.
 */
export const mcpFolderOf = (home: string, factory: string) => harnessFolderFor(home, factory, DEFAULT_HARNESS);

/** One server of a factory's record as a listing gives it: its facts, and the harness's word for its state, or `null` where unread. */
export type ServerListed = ReturnType<typeof serverFacts> & {
  readonly name: string;
  /** The harness's own word, carried; `null` where the state could not be read, which is not an absence. */
  readonly state: McpServerState['status'] | null;
  readonly tools?: number;
  readonly error?: string;
  /** Where a local server's package stands on this machine; absent for a remote one, and where nothing was read. */
  readonly install?: McpServerInstall;
  /** Where the library keeps the server, for one the factory added from the library; absent for a server its own record holds. */
  readonly origin?: 'user' | 'builtin';
};

/** A factory's servers with their states: the record, and why the states are unread where the look failed. */
export type ServersListing = {
  readonly factory: string;
  readonly servers: readonly ServerListed[];
  /** Why no state was read, in the runtime's words; `null` where they were read, and for a factory that records none. */
  readonly unread: string | null;
};

/**
 * The state of each server of `record`, read in one ask of the engine (`mcpState`), as a map by name — and `undefined`, with why, where
 * the look failed. A local server is left out of the ask, which would start it; with no remote one nothing is asked, since there is nothing
 * to read, and an empty ask is refused.
 */
const statesOf = Effect.fn('statesOf')(function* (all: FactoryServers, folder: string | undefined) {
  const record = Object.fromEntries(Object.entries(all).filter((entry): entry is [string, RemoteServer] => !isLocalServer(entry[1])));
  if (!Object.keys(record).length) return { by: new Map<string, McpServerState>(), unread: null };
  const e = yield* EngineService;
  const read: McpServersRead | { readonly refused: string } = yield* e
    .mcpState(record, folder)
    .pipe(Effect.catch((err) => Effect.succeed({ refused: err.message })));
  if ('refused' in read) return { by: new Map<string, McpServerState>(), unread: read.refused };
  if (!read.read) return { by: new Map<string, McpServerState>(), unread: read.why };
  return { by: new Map(read.servers.map((s) => [s.name, s])), unread: null };
});

/**
 * One recorded server with what was read of it: `state: null` where no state was, never a word invented for it; its headers masked
 * (`serverFacts`), so a read carries no header's value out of the store.
 * @param name The server's name in the record.
 * @param server The server as the record holds it.
 * @param read The state the harness reported of it and where its install stands, each undefined where none was read.
 * @param origin Where the library keeps the server, for one the factory added from the library; undefined for one its record holds.
 */
export const listedOf = (
  name: string,
  server: FactoryServer,
  read: { readonly state?: McpServerState | undefined; readonly install?: McpServerInstall | undefined },
  origin?: 'user' | 'builtin',
) => ({
  name,
  ...serverFacts(server, true),
  state: read.state?.status ?? null,
  ...(read.install === undefined ? {} : { install: read.install }),
  ...(read.state?.tools === undefined ? {} : { tools: read.state.tools }),
  ...(read.state?.error === undefined ? {} : { error: read.state.error }),
  ...(origin === undefined ? {} : { origin }),
});

/**
 * A factory's record of servers, read now through the Factory door, and no state read: the engine is never asked. Refused (`NotFound`)
 * for a name the store has no factory under — a listing of nothing would read as a factory that records none — and never for the
 * default factory, which is no file.
 * @param factory The factory's name.
 * @param home The store's root.
 */
export const serversRecorded = Effect.fn('serversRecorded')(function* (factory: string, home: string) {
  return yield* doorAt(home, (door) => Effect.andThen(factoryThere(factory, 'listed'), door.servers.read(FactoryName.read(factory))));
});

/** The servers `factory` added from the library that its record names not, none where the adds cannot be read, as sessions get none. */
const addedNotRecorded = (home: string, factory: string, record: FactoryServers) =>
  addedServersReadable(home, factory).filter((a) => !Object.hasOwn(record, a.name));

/** The record a factory's sessions are handed: the library servers it added, under its own record, which wins a name they share. */
const withAdded = (record: FactoryServers, added: ReturnType<typeof addedNotRecorded>) =>
  ({
    ...Object.fromEntries(added.map((a) => [a.name, a.server])),
    ...record,
  }) satisfies FactoryServers;

/**
 * What a factory's sessions are handed, with every server's state, read now: its record and the library servers it added that the record
 * does not name (each marked `origin`), in one ask of the engine (`serversRecorded`'s refusals).
 */
const serversListed = Effect.fn('serversListed')(function* (factory: string, home: string) {
  const record = yield* serversRecorded(factory, home);
  const added = addedNotRecorded(home, factory, record);
  const all = withAdded(record, added);
  const { by, unread } = yield* statesOf(all, mcpFolderOf(home, factory));
  const installs = new Map<string, McpServerInstall>();
  for (const [name, server] of Object.entries(all)) if (isLocalServer(server)) installs.set(name, yield* serverInstall(home, server));
  const readOf = (name: string) => ({ state: by.get(name), install: installs.get(name) });
  return {
    factory,
    servers: [
      ...Object.entries(record).map(([name, server]) => listedOf(name, server, readOf(name))),
      ...added.map((a) => listedOf(a.name, a.server, readOf(a.name), a.origin)),
    ],
    unread,
  } satisfies ServersListing;
});

/** A factory's recorded MCP servers, each with its state as its harness reports it now: what the general `get` of mcpservers answers. */
export const FACTORY_SERVERS: Handled<ServersListing> = {
  handler: (args) => Effect.flatMap(StoreRoot, (home) => serversListed(textOf(args, 'factory'), home)),
};

/**
 * What `nemia apply -f server.yaml -n <factory>` takes: the factory, the server's name, and the McpServer's write (`objects`'
 * `McpServerWrite`).
 */
export const ServerAddInput = Schema.Struct({ ...McpServerWrite.fields, factory: Schema.String, server: Schema.String });
export type ServerAddInput = typeof ServerAddInput.Type;

/** What `nemia delete mcpservers/<name> -n <factory>` takes: the factory, and the server taken off its record. */
export const ServerRmInput = Schema.Struct({ factory: Schema.String, server: Schema.String });
export type ServerRmInput = typeof ServerRmInput.Type;

/**
 * A server's write as the record would hold it (`serverRead`), its headers as sent; refused (`Invalid`) for a name that is no server's
 * and for a server no record holds. Every write goes through here: a factory's, the library's and a proposal's.
 * @param name The server's name.
 * @param write The server as the write sends it, of any shape.
 */
export const serverGiven = (name: string, write: unknown) => {
  const bad = serverNameRefusal(name);
  const read = bad === undefined ? serverRead(write) : { refused: bad };
  if (read.refused === undefined) return read.server;
  const field = bad === undefined ? 'spec' : 'metadata.name';
  throw new Invalid({
    message: `${read.refused} Nothing was recorded.`,
    details: { kind: 'McpServer', name, causes: [{ reason: 'FieldValueInvalid', field }] },
  });
};

/**
 * Refused (`NotFound`), through the Factory door: a factory the store has no file for, and one whose file does not read. The default
 * factory passes — the door answers it as its record, and gives it servers of its own, since every run and card that names no factory
 * runs in it.
 * @param name The factory's name.
 * @param verb What the refused verb would have done, as a past participle (`listed`, `recorded`, `removed`), said in the refusal.
 */
export const factoryThere = (name: string, verb: string) =>
  Effect.gen(function* () {
    const door = yield* FactoryDoor;
    const all = yield* door.factories.listed();
    const found = all.find((f) => f.name === name);
    if (found === undefined) {
      const read = yield* Effect.result(door.factories.read(FactoryName.read(name)));
      if (read._tag === 'Success' && isDefaultFactory(read.success)) return;
      return yield* Effect.fail(
        new NotFound({
          message: `${noFactoryLine(
            name,
            all.map((f) => f.name),
          )} Nothing was ${verb}.`,
          details: { kind: 'Factory', name },
        }),
      );
    }
    if ('error' in found)
      return yield* Effect.fail(
        new NotFound({
          message: `${found.file} ${found.error}, so no server is ${verb} for ${name}: fix or remove the file (nemia delete factories/${name}). Nothing was ${verb}.`,
          details: { kind: 'Factory', name },
        }),
      );
  });

/**
 * `server`'s headers as a write keeps them against `stored`, the server of its name the record holds (`headerWritten`): each sent with a
 * value of its own as sent, each sent as the mask a read served as the value stored. Refused (`Invalid`) for a mask sent for a header the
 * record holds no value of, naming it and asking for its value: nothing is written.
 * @param server The server as the write sends it.
 * @param stored The server of its name the record holds, or undefined for none.
 * @param name The server's name, said in a refusal; none where the caller does not name it.
 */
export function headersKept(server: FactoryServer, stored: FactoryServer | undefined, name?: string) {
  if (isLocalServer(server) || server.headers === undefined) return server;
  const held = stored === undefined || isLocalServer(stored) ? undefined : stored.headers;
  const headers: Record<string, string> = {};
  for (const [header, sent] of Object.entries(server.headers)) {
    const written = headerWritten(sent, held?.[header] ?? null);
    if ('refused' in written)
      throw new Invalid({
        message: `the header ${header} is sent as ${HEADER_MASK}, the mask a read serves, and the server records no value of it to keep: give its value, --header ${header}=<value>. Nothing was recorded.`,
        details: {
          kind: 'McpServer',
          ...(name === undefined ? {} : { name }),
          causes: [{ reason: 'FieldValueInvalid', field: `spec.headers.${header}` }],
        },
      });
    headers[header] = written.value;
  }
  return { ...server, headers };
}

/** `server` as an answer gives it, its headers masked as a read serves them, or null for none. */
const maskedOrNull = (server: FactoryServer | undefined) => (server === undefined ? null : serverFacts(server, true));

/** What an add answers: the file written, the server as it was recorded, and the one it replaced, or null, each with its headers masked. */
type Added = { file: string; name: string; server: FactoryServer; replaced: FactoryServer | null };

/**
 * `nemia apply -f server.yaml -n <factory>`: one MCP server recorded for a factory, remote or local, a second of one name replacing the
 * first. Refused before anything is written as `serverGiven` refuses, and where it takes a Secret a step that names it could not give it
 * (`secretStepsJudged`). A local one's package is installed after, by the keeper.
 */
export const FACTORY_SERVER_ADD: Handled<Added, ServerAddInput> = {
  input: ServerAddInput,
  handler: ({ factory, server: name, ...write }) =>
    Effect.gen(function* () {
      const server = yield* tried(() => serverGiven(name, write));
      yield* factoryThere(factory, 'recorded');
      const door = yield* FactoryDoor;
      const record = yield* door.servers.read(FactoryName.read(factory));
      const kept = yield* tried(() => headersKept(server, record[name], name));
      yield* secretStepsJudged(factory, { kind: 'McpServer', metadata: { name }, spec: kept });
      yield* door.servers.write(FactoryName.read(factory), { ...record, [name]: kept });
      return { file: serversKey(factory), name, server: serverFacts(kept, true), replaced: maskedOrNull(record[name]) };
    }),
};

/**
 * `nemia delete mcpservers/<name> -n <factory>`: one server taken off a factory's record. The sign-in filed for it is left: it
 * is held in the
 * runtime's or the harness's own store, and nothing here writes it. Refused (`Conflict`, naming each step) while a step names it and no
 * library server the factory added stands behind the name (`serverUnnamed`).
 */
export const FACTORY_SERVER_RM: Handled<{ file: string; removed: string }, ServerRmInput> = {
  input: ServerRmInput,
  handler: ({ factory, server: name }) =>
    Effect.gen(function* () {
      yield* factoryThere(factory, 'removed');
      const door = yield* FactoryDoor;
      const record = yield* door.servers.read(FactoryName.read(factory));
      const home = yield* StoreRoot;
      if (!Object.hasOwn(record, name)) {
        if (addedNotRecorded(home, factory, record).some((a) => a.name === name))
          return yield* Effect.fail(
            new NotFound({
              message: `${factory} added \`${name}\` from the library and records none of its own. Nothing was removed.`,
              details: { kind: 'McpServer', name, remedies: libraryServerFixes(factory, name) },
            }),
          );
        const names = Object.keys(record);
        return yield* Effect.fail(
          new NotFound({
            message: `${factory} records no server \`${name}\`: ${names.length ? `its servers are ${names.join(', ')}` : 'it records none'}. Nothing was removed.`,
            details: { kind: 'McpServer', name },
          }),
        );
      }
      if (!addedServersReadable(home, factory).some((a) => a.name === name)) yield* serverUnnamed(factory, name);
      const { [name]: _gone, ...left } = record;
      yield* door.servers.write(FactoryName.read(factory), left);
      return { file: serversKey(factory), removed: name };
    }),
};

/**
 * Whether a server read at `status` holds back the steps that name it until it is signed in: at `needs-auth`, and, for a server that
 * signs in through Nemia, at `pending` and `failed` as well, the states a server with no sign-in settles on. `connected` reaches its
 * tools, and `disabled` is the harness's own choice, which no sign-in changes.
 * @param status The harness's word for the server's state.
 * @param oauth Whether the server's record signs it in through Nemia (`oauth`).
 */
const awaitsSignIn = (status: McpServerState['status'], oauth: boolean) =>
  status === 'needs-auth' || (oauth && (status === 'pending' || status === 'failed'));

/** Whether a recorded server signs in through Nemia: a remote one with an OAuth client. */
const signsIn = (server: FactoryServer | undefined) => server !== undefined && !isLocalServer(server) && server.oauth !== undefined;

/** What a pass read of a run's factory record before it files: the servers, their states, and why a step of it may not start. */
export type ServersBefore = {
  /** Why no step with a factory server may start now, naming the file and the command: `null` where every one may. */
  readonly refusal: string | null;
  /** The notes the pass says of this read, whatever it decided: the states it could not read, said once for the pass. */
  readonly notes: readonly string[];
  /** Why the step `step` of agent `agent`'s named servers may not start now, or `null`. */
  readonly refuses: (harness: string | undefined, named: readonly string[] | undefined) => string | null;
};

/** A pass that read nothing, because the factory has no server, its own or added: no step is refused, and nothing is noted. */
const NOTHING: ServersBefore = { refusal: null, notes: [], refuses: () => null };

/**
 * What the run's factory is handed (its own record and the library servers it added, its own winning a shared name), read once for
 * the pass, with the state of every server of it read in one ask of the engine: the
 * judgement a pass makes before it files a step whose agent names one.
 *
 * - A factory with no server, its own or added, reads nothing and asks nothing: no engine ask, no spawn, no cost.
 * - A record that does not read refuses every step that names a server, naming the file and the command that writes it again — the
 *   filing itself was handed no server for it (`recordedServers`), so the step would otherwise be held for a server the factory does
 *   not hold, which names the wrong fix.
 * - A server that reports `needs-auth` refuses the steps that name it, on a harness that files a sign-in (`signsInMcp`); the note says
 *   the server, the factory and the sign-in to make. On any other harness nothing is refused: the servers reach the session unsigned,
 *   and a state of one there is unread rather than false.
 * - A server that signs in through Nemia (its record has `oauth`) refuses them at `pending` and `failed` too (`awaitsSignIn`): its
 *   session reaches GitHub, or whichever provider, only once it reads `connected`. The state stays the harness's word, settled
 *   (`mcpServersRead` reads until no server is `pending`), never `needs-auth` decided here off a token Nemia does not hold: a sign-in
 *   made by the browser is held by the harness, not by Nemia, so no held token is not no sign-in.
 * - A local server signs in to nothing and is never started to be asked, so it refuses no step here: what holds a step until its package is
 *   installed is `tick/servers-ready.verb.ts`.
 * - A look that failed refuses nothing at all and says the states are unread, once for the pass: an absence read off a failed look is
 *   not an absence, and a step refused on a harness that was merely busy would be refused for ever.
 */
export const serversBefore = Effect.fn('serversBefore')(function* (factory: string, home: string) {
  const read: { readonly record: FactoryServers } | { readonly refused: string } = yield* doorAt(home, (door) =>
    door.servers.read(FactoryName.read(factory)),
  ).pipe(
    Effect.map((record) => ({ record })),
    Effect.catch((err) => Effect.succeed({ refused: err.message })),
  );
  if ('refused' in read) {
    const refusal = `the servers ${factory} records cannot be read: ${read.refused}`;
    return { refusal, notes: [], refuses: (_h, named) => (named?.length ? refusal : null) } satisfies ServersBefore;
  }
  const record = withAdded(read.record, addedNotRecorded(home, factory, read.record));
  if (!Object.keys(record).length) return NOTHING;
  const { by, unread } = yield* statesOf(record, mcpFolderOf(home, factory));
  const notes = unread === null ? [] : [`the state of ${factory}'s MCP servers is unread: ${unread}`];
  return {
    refusal: null,
    notes,
    refuses: (harness, named) => {
      if (!named?.length || !signsInMcp(harness)) return null;
      const waiting = named.flatMap((name) => {
        const status = by.get(name)?.status;
        return status !== undefined && awaitsSignIn(status, signsIn(record[name])) ? [{ name, status }] : [];
      });
      if (!waiting.length) return null;
      return `its \`mcp: ${named.join(', ')}\` names ${waiting.map((w) => `\`${w.name}\` (${w.status})`).join(', ')}, which ${waiting.length > 1 ? 'are' : 'is'} not signed in for ${factory}: a session of it would reach no tool of ${waiting.length > 1 ? 'those servers' : 'that server'}. Sign ${waiting.length > 1 ? 'them' : 'it'} in on the factory's MCP page, then the next pass files the step`;
    },
  } satisfies ServersBefore;
});

/**
 * The servers of `factory` as a pass about to file `ready` steps needs them: one look for the whole pass, since a look is a session
 * spawned, and no look at all for a pass with no step to file. What the look left unread is noted on `notes`, once for the pass.
 */
export const serversFiling = Effect.fn('serversFiling')(function* (
  factory: string,
  home: string,
  ready: readonly string[],
  notes: string[],
) {
  if (!ready.length) return undefined;
  const servers = yield* serversBefore(factory, home);
  notes.push(...servers.notes);
  return servers;
});

/**
 * Whether `step` is held back for want of a sign-in, read off that one look, noting on `notes` which server and what to do where it
 * is: its session would start, reach no tool of that server, and spend a try finding out. A step whose harness files no sign-in of its
 * own, a step naming no server, and a look that failed each hold back nothing.
 * @param servers The pass's one look at the factory's servers (`ServersBefore`), or undefined where none was taken.
 * @param step The step: its name, its harness and the servers its agent names.
 * @param notes The pass's notes, onto which the server and what to do are pushed where the step is held back.
 */
export const unsignedStep = (
  servers: ServersBefore | undefined,
  step: { readonly name: string; readonly harness?: string; readonly agent?: { readonly mcp?: readonly string[] } },
  notes: string[],
) => {
  const why = servers?.refuses(step.harness, step.agent?.mcp) ?? null;
  if (why !== null) notes.push(`${step.name}: not filed — ${why}`);
  return why !== null;
};
