/**
 * The store's two drains, the runtime's own record: the holder's (`runs/attached/drain.json`), which names the process whose attached
 * sessions' new calls wait, and the sessions' (`sessions-drain/drain.json`), which says every session that holds its calls is to stop at
 * its call's end. Two facts, two files: a restart drains and lifts its holder, and must neither hold nor release the jobs. The sessions'
 * has a folder that holds it alone, which a walled job is given to read: a bound folder shows a file renamed into it or removed, where a
 * bound file stays the one that was there at the start. It is still put and lifted at its former path too, beside the attached sessions'
 * files (`FORMER_SESSION_DRAIN_FILE`), which a job at work since before the move was told and reads alone. Each is written whole
 * (`replaceFile`) and decoded by its schema on read, a file that does not decode read as no drain. Which harness a drain holds is
 * judged where it is read: a harness that declares `drain` (`SessionsDrained`).
 */
import fs from 'node:fs';
import path from 'node:path';
import { Option, Schema } from 'effect';
import { ownBytesOf } from '../own-bytes.ts';
import { replaceFile } from '../replace.ts';
import { instantNow } from './now.ts';

/** A drain's file name, in its own folder: the holder's in `drainFolder`, the sessions' in `sessionDrainFolder`. */
export const DRAIN_FILE = 'drain.json';

/** The sessions' drain's former file name, in `drainFolder`: written for the jobs at work that were told it. */
export const FORMER_SESSION_DRAIN_FILE = 'sessions-drain.json';

/**
 * The folder of the store at `root` the holder's drain is kept in: the attached sessions' folder, beside their run files.
 * @param root The store's folder.
 */
export const drainFolder = (root: string) => path.join(root, 'runs', 'attached');

/**
 * The holder's drain file of the store at `root`.
 * Exported only for the tests that import it.
 * @param root The store's folder.
 */
export const holderDrainFile = (root: string) => path.join(drainFolder(root), DRAIN_FILE);

/**
 * The folder of the store at `root` that holds the sessions' drain and nothing else, so a walled job may be given it to read.
 * @param root The store's folder.
 */
export const sessionDrainFolder = (root: string) => path.join(root, 'sessions-drain');

/**
 * The sessions' drain file of the store at `root`, apart from the holder's.
 * @param root The store's folder.
 */
export const sessionDrainFile = (root: string) => path.join(sessionDrainFolder(root), DRAIN_FILE);

/** The sessions' drain's former path in the store at `root`. */
const formerSessionDrainFile = (root: string) => path.join(drainFolder(root), FORMER_SESSION_DRAIN_FILE);

const SessionDrainSchema = Schema.Struct({
  /** When the drain was put (ISO), what its grace and a job's hold bound are counted from. */
  at: Schema.String,
  /** How long a call in flight is given to finish once the drain is put, in milliseconds, before the job cuts it. */
  graceMs: Schema.Finite,
});

/** The sessions' drain, as its file holds it. */
type SessionDrain = typeof SessionDrainSchema.Type;

/** A process, as a drain names it: its pid, and when it started where that could be read, so a pid taken since is not it. */
const ProcessSchema = Schema.Struct({ pid: Schema.Finite, start: Schema.optionalKey(Schema.String) });

/** The holder's drain: the process held, and who put the drain (`by`), absent on a drain written before it was named. */
const HolderDrainSchema = Schema.Struct({ ...ProcessSchema.fields, by: Schema.optionalKey(ProcessSchema) });

/** The holder's drain, as its file holds it. */
export type HolderDrain = typeof HolderDrainSchema.Type;

/**
 * What `file` holds as JSON, through `decode`; `null` where it is absent, no JSON, or does not decode. Read as a file a session can write
 * (`ownBytesOf`), since a job's hold and what it heard of the plan are: a link, a FIFO or a folder there reads as absent.
 * @param file The path of the file to read.
 * @param decode The schema's decoder of the parsed JSON, answering none for a value it refuses.
 */
export const decodedFile = <A>(file: string, decode: (u: unknown) => Option.Option<A>) => {
  let text: string | undefined;
  try {
    text = ownBytesOf(file)?.toString('utf8');
  } catch {
    return null;
  }
  return Option.getOrNull(Option.flatMap(jsonOf(text), decode));
};

/** A file's text decoded as JSON, or none where it is not. */
const jsonOf = Schema.decodeUnknownOption(Schema.fromJsonString(Schema.Unknown));

/**
 * Writes `value` whole on `file` as JSON (`replaceFile`), its folder made first, so a reader never reads half of it.
 * @param file The path of the file to write.
 * @param value What the file is to hold, written as JSON.
 */
export const writeWhole = (file: string, value: unknown) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  replaceFile(file, JSON.stringify(value));
};

const decodeSessionDrain = Schema.decodeUnknownOption(SessionDrainSchema);
const decodeHolderDrain = Schema.decodeUnknownOption(HolderDrainSchema);

/**
 * The sessions' drain put on the store at `root`: every session's next call waits, and a call in flight has `graceMs`. A drain standing
 * with the same grace is kept as it is, so a pass that puts it again on every tick never moves the `at` its grace counts from; one with
 * another grace is stamped now, which is how a grace of 0 cuts a standing drain's calls at once. The former path is written first, so a
 * drain that stands at the new one stands at both.
 * @param root The store's folder.
 */
export const putSessionDrain = (root: string, { graceMs }: { graceMs: number }) => {
  if (sessionDrainOf(sessionDrainFile(root))?.graceMs === graceMs) return;
  const drain: SessionDrain = { at: new Date(instantNow().at).toISOString(), graceMs };
  writeWhole(formerSessionDrainFile(root), drain);
  writeWhole(sessionDrainFile(root), drain);
};

/**
 * The sessions' drain lifted, at its path and its former one: no session waits.
 * @param root The store's folder.
 */
export const liftSessionDrain = (root: string) => {
  fs.rmSync(sessionDrainFile(root), { force: true });
  fs.rmSync(formerSessionDrainFile(root), { force: true });
};

/**
 * The sessions' drain `file` says stands; `null` where none does, or the file does not decode.
 * @param file The path of the sessions' drain file (`sessionDrainFile`).
 */
export const sessionDrainOf = (file: string) => decodedFile(file, decodeSessionDrain);

/**
 * The holder's drain `drain` put on the store at `root`, written whole.
 * @param root The store's folder.
 * @param drain The process whose attached sessions' new calls wait, and who put the drain.
 */
export const putHolderDrain = (root: string, drain: HolderDrain) => writeWhole(holderDrainFile(root), drain);

/**
 * The holder's drain lifted: none waits.
 * @param root The store's folder.
 */
export const liftHolderDrain = (root: string) => fs.rmSync(holderDrainFile(root), { force: true });

/**
 * The holder's drain the store at `root` holds; `null` where none does, or its file does not decode.
 * @param root The store's folder.
 */
export const holderDrainOf = (root: string) => decodedFile(holderDrainFile(root), decodeHolderDrain);
