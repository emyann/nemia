/**
 * What a detached run's output said, read once per change of the output, across processes: `outputIn` reads the harness's
 * capture (`.log`) through the spec's `readOutput`, and once the run is over keeps what it read in a file beside it (`.said`),
 * keyed by the capture's size and mtime and the readers' `SAID_VERSION`, or a version of `SAID_EXTENDED`. A process that finds
 * the file with the key the capture has now takes it and reads no capture; one that finds no file, a file that does not parse
 * or decode, or another key, reads the capture again. The file is never trusted over the capture, and never carried from one
 * pass to the next: its key is read on each.
 *
 * One writer, the harness's own `observe` — the daemon's, the api's or a command's: each writes the same content for a key,
 * through a file of its own renamed into place, so a reader only finds a whole one. Neither name ends in `.json`, so
 * neither is ever read as a run file.
 *
 * A spec that keeps less of a capture once its session has ended (`HarnessSpec.keepOutput`) has it rewritten at that read, once its
 * run file says its worker wrote its end: the capture, and its stdout kept whole beside it, each to what `keepOutput` keeps, through a
 * file of its own renamed over it, its times kept, and only when the reader reads the kept text as it read the whole (`keepCapture`);
 * what was read is then kept under the kept capture's key. `SAID_VERSION` stays the readers': a capture kept so reads the same.
 * Its output is then kept once (`keepOnce`, `kept-once.ts`): the log and the order of its streams, whose own files go. From then on the
 * capture is never rewritten, since the order would no longer fit it.
 */
import { Option, Schema } from 'effect';
import fs from 'node:fs';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { DenialFields, UsageSchema } from '../../core/event-schema.ts';
import { readText } from '../../core/engine/tally.ts';
import { replaceFile } from '../../core/replace.ts';
import type { HarnessOutput, HarnessSpec } from './detached.ts';
import { keepOnce, outputFilesAt, type OutputFiles } from './kept-once.ts';
import type { RunFile } from './run-file.ts';

/**
 * The shipped readers' version — `claudeResultOutput`, `claudeStreamOutput` and `codexOutput`: a kept output of another
 * version is read again from its capture. Goes up with every change to what a reader reads, as `SAID_DIGEST` does.
 * Exported only for the tests that import it.
 */
export const SAID_VERSION = 15;

/**
 * The former versions whose kept output the shipped readers would read the same but for the fields they have added since:
 * taken as it is, with the capture's key, and its log not read again — the added fields absent, which is the truth of a
 * capture read before they were. A version leaves this list the moment a reader changes what one of its fields says, or
 * stops saying one: the digest pin catches a reader that reads otherwise, never a version wrongly left here. None now: every
 * former version kept no denials where the readers say `[]`, measured and none denied.
 * Exported only for the tests that import it.
 */
export const SAID_EXTENDED: readonly number[] = [];

/**
 * The digest of what the shipped readers read of the streams in `test/reader-streams.ts`: a reader that reads otherwise fails
 * `test/said.test.ts` until this is recorded again, beside a `SAID_VERSION` gone up with it.
 * Exported only for the tests that import it.
 */
export const SAID_DIGEST = '27b932b2c5a104320e8c7b7e57544bebe5d41c7e47d0c31af8f206caa429fb41';

/** What a capture is known by: its size and mtime, as `fs.statSync` gives them. */
export type SaidKey = { size: number; mtimeMs: number };

/** What a spec's reader says of one output: what it read, or why it refused it (`wrong`, its words). */
type Said = { read: HarnessOutput } | { wrong: string };

/** What this process has read of each run's capture, by the run's name, with the key it read it at, and whether it read it as ended. */
export type SaidMemo = Map<string, SaidKey & { said: Said; ended: boolean }>;

/**
 * What a session said as it ended, as a reading keeps it and a remote agent's registry entry holds it: its payload, and when it
 * was said where that is known.
 */
export const StatementRead = {
  closeout: Schema.optionalKey(Schema.Struct({ payload: Schema.Unknown, at: Schema.optionalKey(Schema.Finite) })),
};

/** A kept output: the key it was read at, and what the reader read (`HarnessOutput`, field for field). */
const KeptSchema = Schema.Struct({
  version: Schema.Finite,
  size: Schema.Finite,
  mtimeMs: Schema.Finite,
  read: Schema.Struct({
    ...StatementRead,
    usage: Schema.optionalKey(UsageSchema),
    ownTokens: Schema.optionalKey(UsageSchema),
    limit: Schema.optionalKey(Schema.String),
    denials: Schema.optionalKey(Schema.mutable(Schema.Array(Schema.Struct(DenialFields)))),
    skills: Schema.optionalKey(Schema.mutable(Schema.Array(Schema.String))),
    files: Schema.optionalKey(Schema.mutable(Schema.Array(Schema.String))),
    ranOn: Schema.optionalKey(Schema.String),
    harnessVersion: Schema.optionalKey(Schema.String),
    ranIn: Schema.optionalKey(Schema.String),
  }),
});

const keptIn = Schema.decodeUnknownOption(Schema.fromJsonString(KeptSchema));

/** Whether a kept output of `version` is taken: the shipped readers' own, or one of `SAID_EXTENDED`. */
const isTaken = (version: number) => version === SAID_VERSION || SAID_EXTENDED.includes(version);

/**
 * What `file` keeps of a capture known by `key` — or nothing, when it is not there, not whole, not decoded, or of another key.
 * Exported only for the tests that import it.
 * @param file The file a capture's reading is kept in (`.said`).
 * @param key The capture's size and modification time now, which the kept reading must have been read at.
 */
export const keptSaid = (file: string, key: SaidKey) => {
  let text: string;
  try {
    text = readText(file);
  } catch {
    return undefined;
  }
  const kept = Option.getOrUndefined(keptIn(text));
  if (!kept || !isTaken(kept.version) || kept.size !== key.size || kept.mtimeMs !== key.mtimeMs) return undefined;
  const read: HarnessOutput = kept.read;
  return read;
};

/**
 * Keeps `read` in `file`, known by `key`: written beside it under this process's name, then renamed over it. A failure is none.
 * @param file The file a capture's reading is kept in (`.said`).
 * @param key The capture's size and modification time the reading was read at.
 * @param read What the spec's reader read of the capture.
 */
export const keepSaid = (file: string, key: SaidKey, read: HarnessOutput) => {
  try {
    replaceFile(file, JSON.stringify({ version: SAID_VERSION, ...key, read }));
  } catch {}
};

/** What `reader` says of `text`: what it read, or why it refused it, in its words. */
const saidOf = (reader: NonNullable<HarnessSpec['readOutput']>, text: string) => {
  try {
    return { read: reader(text) } satisfies Said as Said;
  } catch (e) {
    return { wrong: e instanceof Error ? e.message : String(e) } satisfies Said as Said;
  }
};

/**
 * What `keep` keeps of a capture's `text`, which `reader` reads as `read` (read here when not given): `{ kept, read }`, all of it
 * for a capture already kept, and what both read; or why it is left whole (`why`): the reader refuses the whole text, `keep`
 * throws, or the reader reads the kept text otherwise.
 * @param reader The spec's reader of a capture (`readOutput`).
 * @param keep What the spec keeps of an ended capture (`keepOutput`).
 * @param text The capture's whole text.
 * @param read What the reader read of `text`, or undefined to read it here.
 */
export const keptText = (
  reader: NonNullable<HarnessSpec['readOutput']>,
  keep: (output: string) => string,
  text: string,
  read?: HarnessOutput,
) => {
  const whole = read ? { read } : saidOf(reader, text);
  if ('wrong' in whole)
    return { why: `its reader refuses it: ${whole.wrong}` } satisfies { kept: string; read: HarnessOutput } | { why: string } as
      | { kept: string; read: HarnessOutput }
      | { why: string };
  let kept: string;
  try {
    kept = keep(text);
  } catch (e) {
    return { why: `what it keeps could not be told: ${e instanceof Error ? e.message : String(e)}` } satisfies
      | { kept: string; read: HarnessOutput }
      | { why: string } as { kept: string; read: HarnessOutput } | { why: string };
  }
  if (kept !== text && !isDeepStrictEqual(saidOf(reader, kept), whole))
    return { why: 'its reader reads it otherwise once kept' } satisfies { kept: string; read: HarnessOutput } | { why: string } as
      | { kept: string; read: HarnessOutput }
      | { why: string };
  return { kept, read: whole.read } satisfies { kept: string; read: HarnessOutput } | { why: string } as
    | { kept: string; read: HarnessOutput }
    | { why: string };
};

/**
 * Writes `kept` over the capture `file`, known by `key`, and answers its key now; or answers nothing and leaves it whole, when the file has
 * changed since `key`, its run's output is kept once (an order beside it, which it would no longer fit), or the write fails. Written beside
 * it under this process's name, given the file's own access and modification times, then renamed over it, so a reader finds the whole
 * capture or the kept one, never a part.
 * @param file The capture: the run's `.log`, or the stdout file it keeps.
 * @param key The capture's size and modification time when `kept` was worked out from it.
 * @param kept The text to write over it.
 */
export const replaceCapture = (file: string, key: SaidKey, kept: string) => {
  const { order } = outputFilesAt(file.slice(0, -path.extname(file).length));
  const isStill = () => {
    const { size, mtimeMs } = fs.statSync(file);
    return size === key.size && mtimeMs === key.mtimeMs && !fs.existsSync(order);
  };
  try {
    const { atimeMs, mtimeMs } = fs.statSync(file);
    if (!isStill() || !replaceFile(file, kept, { times: { atimeMs, mtimeMs }, still: isStill }))
      return undefined satisfies SaidKey | undefined as SaidKey | undefined;
    const now = fs.statSync(file);
    return { size: now.size, mtimeMs: now.mtimeMs } satisfies SaidKey | undefined as SaidKey | undefined;
  } catch {
    return undefined satisfies SaidKey | undefined as SaidKey | undefined;
  }
};

/**
 * Rewrites the capture `file`, known by `key`, to what `keep` keeps of its `text` (`keptText`, `replaceCapture`), and answers its key
 * now, the same where it is left whole, and whether the cut is still owed (`isOwed`): due, and not written.
 */
const keepCapture = (
  reader: NonNullable<HarnessSpec['readOutput']>,
  keep: (output: string) => string,
  file: string,
  capture: { key: SaidKey; text: string },
  read?: HarnessOutput,
) => {
  const told = keptText(reader, keep, capture.text, read);
  const isDue = 'kept' in told && told.kept !== capture.text;
  const now = isDue ? replaceCapture(file, capture.key, told.kept) : capture.key;
  return { key: now ?? capture.key, isOwed: now === undefined };
};

/**
 * A capture `file`'s key and text, or nothing when it cannot be read.
 * @param file The capture: the run's `.log`, or the stdout file it keeps.
 */
export const captureAt = (file: string) => {
  try {
    const { size, mtimeMs } = fs.statSync(file);
    return { key: { size, mtimeMs }, text: readText(file) };
  } catch {
    return undefined;
  }
};

/**
 * Where a run's capture is (`log`), what was read of it is kept (`kept`), and, for a spec that keeps its streams, all its output
 * (`output`).
 */
type SaidFiles = { log: string; kept: string; output?: OutputFiles };

/**
 * The files of the run whose files begin `base`: `.log`, `.said`, and those of its output for a spec that keeps its `streams`.
 * @param base The path of the run's files less their end.
 * @param streams Whether the spec keeps its streams, which adds the files of its output; undefined for none.
 */
export const saidFilesAt = (base: string, streams?: true) => ({
  log: `${base}.log`,
  kept: `${base}.said`,
  ...(streams ? { output: outputFilesAt(base) } : {}),
});

/**
 * What to do with a run's capture once read: `over`, the run no longer works, so what was read is kept on disk; `ended`, its run
 * file says its worker wrote its end, so nothing writes the capture again, and `keep`, a spec's `keepOutput`, rewrites it.
 */
type SaidWhen = { over: boolean; ended?: boolean; keep?: (output: string) => string };

/**
 * When `run`'s capture is read (`SaidWhen`): `over`, as the runner's look reads the run now (its lease gone with its worker included);
 * ended once its worker wrote its end.
 * @param run The run's file, whose state says whether its worker wrote its end.
 * @param over Whether the runner's look reads the run as over now.
 * @param keep What the spec keeps of an ended capture (`keepOutput`), or undefined for a spec that keeps every capture whole.
 */
export const saidWhen = (run: RunFile, over: boolean, keep?: (output: string) => string) => ({
  over,
  ended: run.state !== 'working',
  ...(keep ? { keep } : {}),
});

/** The output `files` of an ended run kept once (`keepOnce`); a failure is none, its streams' files left for the pass that compacts. */
const onceEnded = (files: OutputFiles) => {
  try {
    keepOnce(files, { writer: 'Ended', inParts: false });
  } catch {}
};

/**
 * The log of an ended run, known by `capture.key`, and its stdout rewritten to what `keep` keeps (`keepCapture`), then its output kept once
 * (`onceEnded`), unless a cut is still owed: that run is left for the pass that compacts. Answers the log's key now.
 */
const reducedEnded = (
  reader: NonNullable<HarnessSpec['readOutput']>,
  keep: (output: string) => string,
  { log, output }: SaidFiles,
  capture: { key: SaidKey; text: string },
  read: HarnessOutput,
) => {
  const cut = keepCapture(reader, keep, log, capture, read);
  const stdout = output && captureAt(output.stdout);
  const isStdoutOwed = output && stdout ? keepCapture(reader, keep, output.stdout, stdout).isOwed : false;
  if (output && !cut.isOwed && !isStdoutOwed) onceEnded(output);
  return cut.key;
};

/**
 * What the capture `log`, known by `key`, says, and the key it is known by now: kept in `kept`, else read; once the run is `over`,
 * what was read is kept there, after its output is reduced, once `ended` (`reducedEnded`).
 */
const saidAt = (reader: NonNullable<HarnessSpec['readOutput']>, files: SaidFiles, key: SaidKey, when: SaidWhen) => {
  const kept = keptSaid(files.kept, key);
  if (kept) return { said: { read: kept }, key };
  let text: string;
  try {
    text = readText(files.log);
  } catch {
    return undefined;
  }
  const said = saidOf(reader, text);
  if (!when.over || !('read' in said)) return { said, key };
  const now = when.ended && when.keep ? reducedEnded(reader, when.keep, files, { key, text }, said.read) : key;
  keepSaid(files.kept, now, said.read);
  return { said, key: now };
};

/**
 * What the run `name`'s capture says, as `reader` reads it — or why the reader refused it, or nothing where there is no capture yet. Read
 * again only when the capture has changed since `memo` read it, and then from the file it is kept in when that has its key; and once more
 * when the run has ended since `memo` read it at work, though the capture is the same, so that what an ended run's capture is owed is done.
 * A refusal is kept in `memo` alone: it leaves that run unread, or failed once ended, and is read again by the next process.
 *
 * @param reader The spec's reader of a capture (`readOutput`).
 * @param memo What this process has read of each run's capture, by the run's name.
 * @param name The run's name.
 * @param files The run's capture, the file its reading is kept in, and the files of its output where the spec keeps streams.
 * @param when whether the run is over, so its capture no longer grows: only then is what was read kept on disk; and whether its
 * worker wrote its end, so its capture is rewritten to what `keep` keeps of it (`SaidWhen`).
 */
export const outputIn = (
  reader: NonNullable<HarnessSpec['readOutput']>,
  memo: SaidMemo,
  name: string,
  files: SaidFiles,
  when: SaidWhen,
) => {
  let key: SaidKey;
  try {
    const { size, mtimeMs } = fs.statSync(files.log);
    key = { size, mtimeMs };
  } catch {
    return undefined;
  }
  let known = memo.get(name);
  const ended = when.ended === true;
  if (!known || known.size !== key.size || known.mtimeMs !== key.mtimeMs || (ended && !known.ended)) {
    const at = saidAt(reader, files, key, when);
    if (!at) return undefined;
    known = { ...at.key, said: at.said, ended };
    memo.set(name, known);
  }
  return 'wrong' in known.said ? known.said : { read: known.said.read };
};
