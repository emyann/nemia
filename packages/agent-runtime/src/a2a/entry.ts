/**
 * A remote agent's registry, `remote/` under the store: one entry a session, `<name>.json` with the name URI-encoded, moved to
 * `remote/done/` once let go of. What an entry holds, how an older one is read, and how a session's entry is forgotten.
 */
import path from 'node:path';
import fs from 'node:fs';
import { Result, Schema } from 'effect';
import { replaceFile } from '../core/replace.ts';
import { MemoryUseSchema, UsageSchema, firstRefusal } from '../core/event-schema.ts';
import { StatementRead } from '../harness/detached/said.ts';
import { formerStateOf, isSessionState, type Sighting } from '../core/index.ts';
import { forgetFiles, keptOf, type RunnerOps } from '../harness/index.ts';
import type { Monotonic } from '../core/clock.ts';

/** One session's entry in the registry. */
export type Entry = {
  name: string;
  /** The harness it was sent through: the engine's name for the agent, never its address. */
  agent: string;
  messageId: string;
  contextId?: string;
  sentAt: string;
  /** The Task the agent made of the message, once its answer is back. */
  taskId?: string;
  /** How it was last seen: read when the agent cannot be asked. */
  seen?: Sighting;
  /** The Task has ended, and `seen` is how: read from here, with no call to the agent. */
  ended?: true;
  /** The agent answered with a Message, not a Task: the whole of the session, in its words. */
  reply?: string;
  /**
   * The send is under way in the process `pid`, which gives it up at `until`, `mono` its start on the monotonic clock: while that
   * process lives and the send holds its lease (`sendHeld`), the entry is a Task `submitted`. Gone once the answer, or its
   * failure, is written.
   */
  sending?: { pid: number; until: string; mono?: Monotonic };
  /** The agent refused the message after the spawn had returned: its words, the session ended `rejected`. */
  refused?: string;
  /** The send failed on the way, or was not answered in time: its words, the Task in doubt. */
  doubt?: string;
  /** How many of the Task's artifacts were whole when it was last seen with its turn over: a later turn's are not, until it ends. */
  whole?: number;
};

/** The keys a newer runtime wrote, kept when the entry is written back. */
const Rest = [Schema.Record(Schema.String, Schema.Unknown)] as const;

/** How a session was last seen, as an entry holds it: its state in any runtime's words, which `upgraded` reads in A2A's. */
const SightingOnDisk: Schema.Decoder<Omit<Sighting, 'state'> & { state: string }> = Schema.StructWithRest(
  Schema.Struct({
    sessionId: Schema.String,
    state: Schema.String,
    busy: Schema.optionalKey(Schema.Boolean),
    nativeId: Schema.optionalKey(Schema.String),
    usage: Schema.optionalKey(UsageSchema),
    spent: Schema.optionalKey(Schema.Struct({ usd: Schema.Finite, capUsd: Schema.Finite, at: Schema.String })),
    exitCode: Schema.optionalKey(Schema.Finite),
    terminationMessage: Schema.optionalKey(Schema.String),
    memory: Schema.optionalKey(MemoryUseSchema),
    ...StatementRead,
    quietMs: Schema.optionalKey(Schema.Finite),
    waitingFor: Schema.optionalKey(Schema.String),
    limit: Schema.optionalKey(Schema.String),
    denials: Schema.optionalKey(
      Schema.mutable(
        Schema.Array(
          Schema.Struct({ tool: Schema.String, what: Schema.optionalKey(Schema.String), command: Schema.optionalKey(Schema.String) }),
        ),
      ),
    ),
    skills: Schema.optionalKey(Schema.mutable(Schema.Array(Schema.String))),
    files: Schema.optionalKey(Schema.mutable(Schema.Array(Schema.String))),
    ranOn: Schema.optionalKey(Schema.String),
    ranIn: Schema.optionalKey(Schema.String),
  }),
  Rest,
);

/** An entry as a runtime wrote it to `remote/<name>.json`: an `Entry`, but how it was last seen in any runtime's words. */
const EntrySchema: Schema.Decoder<Omit<Entry, 'seen'> & { seen?: Schema.Schema.Type<typeof SightingOnDisk> }> = Schema.StructWithRest(
  Schema.Struct({
    name: Schema.String,
    agent: Schema.String,
    messageId: Schema.String,
    contextId: Schema.optionalKey(Schema.String),
    sentAt: Schema.String,
    taskId: Schema.optionalKey(Schema.String),
    seen: Schema.optionalKey(SightingOnDisk),
    ended: Schema.optionalKey(Schema.Literal(true)),
    reply: Schema.optionalKey(Schema.String),
    sending: Schema.optionalKey(
      Schema.Struct({
        pid: Schema.Finite,
        until: Schema.String,
        mono: Schema.optionalKey(Schema.Struct({ boot: Schema.String, ms: Schema.Finite })),
      }),
    ),
    refused: Schema.optionalKey(Schema.String),
    doubt: Schema.optionalKey(Schema.String),
    whole: Schema.optionalKey(Schema.Finite),
  }),
  Rest,
);

/** An entry as a runtime wrote it, read. */
type EntryOnDisk = typeof EntrySchema.Type;

/**
 * An entry as this code reads it. An entry an older runtime wrote may say how it was last seen in the runtime's former
 * words — `done`, `blocked`, `stopped` — and is read in A2A's, as the Task it was seen in said them (`blocked` waiting for
 * `authentication` is `AUTH_REQUIRED`, `WAITS`). The file keeps its words until it is next written. A word neither
 * vocabulary has is `failed`, as the other drivers read one: no session the runtime can wait on.
 */
const upgraded = (e: EntryOnDisk) => {
  const { seen, ...rest } = e;
  if (!seen) return rest;
  const state = isSessionState(seen.state)
    ? seen.state
    : seen.state === 'blocked' && seen.waitingFor === 'authentication'
      ? 'auth-required'
      : (formerStateOf(seen.state) ?? 'failed');
  return { ...rest, seen: { ...seen, state } };
};

/** The entry `text`, read from `file`, decoded; refused, naming the file, its first wrong field and the fix, where it does not read. */
const entryIn = (file: string, text: string) => {
  const json = Schema.decodeUnknownResult(Schema.fromJsonString(Schema.Unknown))(text);
  const read = Result.isSuccess(json) ? Schema.decodeUnknownResult(EntrySchema)(json.success) : json;
  if (Result.isSuccess(read)) return read.success;
  const where = Result.isSuccess(json) ? firstRefusal(EntrySchema, json.success) : { path: [], words: 'is not JSON' };
  throw new Error(
    `${file}${where.path.length ? `: its ${where.path.map(String).join('.')}` : ''} ${where.words}: it is no entry of the remote agents' registry. Remove the file; its Task stays the remote agent's.`,
  );
};

/** The file of the session `name`'s entry in the registry folder `under`. */
const entryFileOf = (under: string, name: string) => path.join(under, `${encodeURIComponent(name)}.json`);

/**
 * The entry in `file`, read as this code reads it (`upgraded`); `undefined` when there is none.
 * @param file The path of the entry's JSON file.
 */
export const readEntry = (file: string) => {
  try {
    return upgraded(entryIn(file, fs.readFileSync(file, 'utf8')));
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
    throw e;
  }
};

/** Where the registry in `dir` keeps the entry of the session `name`: open, and let go of. */
const entryFilesOf = (dir: string, name: string) =>
  [entryFileOf(dir, name), entryFileOf(path.join(dir, 'done'), name)] satisfies [open: string, done: string];

/**
 * The remote harness `harness`'s `forget`, its registry in `dir`: the session's entry, open or let go of, removed or with `dry`
 * listed, and the Task the agent made of it named as left, since the remote party keeps it.
 */
const forgetEntryOf = (harness: string, dir: string) =>
  ((session, options) => {
    const files = entryFilesOf(dir, session.name);
    const left = () => {
      const e = readEntry(files[0]) ?? readEntry(files[1]);
      return e?.taskId ? [`the Task ${e.taskId}, the \`${harness}\` agent's to keep`] : [];
    };
    return forgetFiles(harness, files, left, options.dry);
  }) satisfies NonNullable<RunnerOps['forget']>;

/**
 * The remote harness `harness`'s `kept`, its registry in `dir`: each session's entry, open or let go of. It names no record: the
 * Task the agent made of a session is the remote party's, and on no disk of ours.
 */
const keptEntryOf = (harness: string, dir: string) =>
  ((sessions) => keptOf(harness, sessions, ({ name }) => ({ files: entryFilesOf(dir, name), records: [] }))) satisfies NonNullable<
    RunnerOps['kept']
  >;

/**
 * The remote harness `harness`'s verbs over its registry in `dir` alone: `forget` (`forgetEntryOf`) and `kept` (`keptEntryOf`).
 * @param harness The name of the remote harness, said in what `forget` leaves and in what `kept` names.
 * @param dir The registry's folder, whose `done/` holds the entries let go of.
 */
export const entryVerbsOf = (harness: string, dir: string) => ({
  forget: forgetEntryOf(harness, dir),
  kept: keptEntryOf(harness, dir),
});

/** The names of the entries in `under`; none for a folder not made yet. */
const entryNames = (under: string) => {
  try {
    return fs.readdirSync(under).filter((f) => f.endsWith('.json'));
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw e;
  }
};

/**
 * The registry of the remote harness `harness` beneath the store `root`: `remote/` (`dir`) and `remote/done/` (`done`). `fileOf` is
 * a session's entry file, open or under `done`; `write` writes an entry whole, to a temporary file renamed; `open` reads the open
 * entries sent through this harness; `bySession` an entry open or let go of, by the Task's id, the id it was seen under, the
 * message's id, or its context — the latest Task sent in it.
 * @param harness The name of the remote harness: the open entries read are those sent through it.
 * @param root The store's folder, beneath which `remote/` is kept.
 */
export const registryOf = (harness: string, root: string) => {
  const dir = path.join(root, 'remote');
  const done = path.join(dir, 'done');
  const fileOf = (name: string, under = dir) => entryFileOf(under, name);
  const write = (e: Entry, under = dir) => {
    fs.mkdirSync(under, { recursive: true });
    replaceFile(fileOf(e.name, under), `${JSON.stringify(e)}\n`);
  };
  const entriesIn = (under: string) =>
    entryNames(under).flatMap((f) => {
      const e = readEntry(path.join(under, f));
      return e?.agent === harness ? [e] : [];
    }) satisfies Entry[] as Entry[];
  const open = () => entriesIn(dir);
  const bySession = (sessionId: string) => {
    const all = [...entriesIn(dir), ...entriesIn(done)];
    return (
      all.find((e) => e.taskId === sessionId || e.seen?.sessionId === sessionId || e.messageId === sessionId) ??
      all
        .filter((e) => e.contextId === sessionId && e.taskId)
        .sort((a, b) => a.sentAt.localeCompare(b.sentAt))
        .at(-1)
    );
  };
  return { dir, done, fileOf, write, open, bySession };
};
