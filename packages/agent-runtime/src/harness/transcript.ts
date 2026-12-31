/**
 * The one transcript reader behind every harness's `transcript`: a JSONL file read from a cursor, whole lines
 * only, and the cursor to ask again with. What a line means is the harness's — Claude Code's lines are read in
 * `harness/claude/transcript.ts`, Codex's rollout in `harness/codex/transcript.ts`.
 */
import { Option, Schema } from 'effect';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { promisify } from 'node:util';
import { ownOpened } from '../core/own-bytes.ts';
import type { Transcript, TranscriptCursor, TranscriptEvent } from './seam.ts';

/**
 * The folders a run's harness keeps its record of the session in, as its run file names them, in the order they are looked in: the
 * session's own (`SpawnRequest.sessionFolder`), the session's word throughout, then the host's (`config.harnessFolder`). Each absent where
 * the run had none.
 */
export type RecordFolders = { readonly sessionFolder?: string | undefined; readonly harnessFolder?: string | undefined };

const readAt = promisify(fs.read);

/** A line's text decoded as JSON, or none where it is not. */
const jsonOf = Schema.decodeUnknownOption(Schema.fromJsonString(Schema.Unknown));

/**
 * How much of a file, before a cursor's offset, its hash covers. Past the end of what every line of one
 * session repeats — its cwd, session id, version and branch come to a few hundred bytes — so the hash
 * covers the line's own id and time.
 */
const CURSOR_TAIL_BYTES = 4096;

/**
 * The cursor after `offset` bytes of a transcript whose last `CURSOR_TAIL_BYTES` before it, or all of them where there are fewer, are
 * `tail`: the one writer of a cursor, for `readTranscript` and for a reader that follows a file as it grows.
 * @param offset How far into the transcript the cursor is, in bytes.
 * @param tail The transcript's bytes just before `offset`, its last `CURSOR_TAIL_BYTES` or all where there are fewer.
 */
export const cursorOf = (offset: number, tail: Uint8Array) => `${offset}.${createHash('sha256').update(tail).digest('hex').slice(0, 16)}`;
const START: TranscriptCursor = cursorOf(0, new Uint8Array());

/**
 * Whether `after` is a cursor a transcript read could have given.
 * @param after The cursor a caller passed.
 */
export const isTranscriptCursor = (after: string) => /^(0|[1-9]\d*)\.[0-9a-f]{16}$/.test(after);

/** No conversation to read yet: no events, and a cursor that reads from the start. */
export const noTranscript = () => ({ events: [], cursor: START });

/**
 * No file to read a conversation from: `noTranscript`, said to be missing. Whether its session may still write one is its reader's to
 * say.
 */
const noFile = () => ({ ...noTranscript(), gone: 'missing' }) satisfies Transcript;

/**
 * A record's own time as ISO 8601, or `undefined` when it has none that parses.
 * @param t The record's time as written, of any value: only a string that parses is a time.
 */
export const isoTime = (t: unknown) => {
  const ms = typeof t === 'string' ? Date.parse(t) : NaN;
  return Number.isFinite(ms) ? new Date(ms).toISOString() : undefined;
};

/**
 * The events in a JSONL file from `after` on, and where to ask again. The one reader behind every
 * harness's `transcript`; what a line means is `eventsOf`'s, given the line parsed, the byte offset
 * it starts at (an id for a record that has none), and the file, for a refusal to name.
 *
 * Only whole lines are read: a line still being written waits for the next read, and the cursor stops
 * before it. Lines are cut at a newline byte, which never occurs inside a UTF-8 character, so a cut
 * never splits one. A cursor is taken only while the file still holds, just before its offset, the bytes it
 * was given at — so a file that shrank, or was replaced, is read again from the start, rather than from
 * the middle of something else or as nothing for ever. A line that is not JSON is passed over. No file
 * is no events, a cursor at the start and `gone: 'missing'`. What is there and is no regular file refuses the read, never read as nothing
 * said: a session may write the folder, so no link is followed and no FIFO waited on (`ownOpened`). It is opened before anything is
 * waited for, so a file its caller has just found is the one read, though the host takes it back meanwhile. A cursor no read gave is
 * refused: it is somebody's bug.
 * @param file The transcript's path, or undefined (or empty) where there is none, which reads no events.
 * @param after The cursor the last read gave, or undefined to read from the start.
 * @param eventsOf Reads one parsed line as events, given the line, the byte offset it starts at and the file.
 */
export const readTranscript = async (
  file: string | undefined,
  after: TranscriptCursor | undefined,
  eventsOf: (entry: unknown, offset: number, file: string) => TranscriptEvent[],
) => {
  if (after !== undefined && !isTranscriptCursor(after)) {
    throw new Error(
      `\`${after}\` is not a cursor a transcript read gave. Pass the \`cursor\` the last read returned, or none to read from the start.`,
    );
  }
  if (!file) return noFile() satisfies Transcript as Transcript;
  const fd = ownOpened(file);
  if (fd === undefined) {
    if (fs.lstatSync(file, { throwIfNoEntry: false }) === undefined) return noFile();
    throw new Error(`the transcript ${file} is no regular file, so it cannot be read: move aside what is there, then read again.`);
  }
  try {
    const { size } = fs.fstatSync(fd);
    const bytes = async (from: number, to: number) => {
      const buf = Buffer.alloc(Math.max(0, to - from));
      let got = 0;
      while (got < buf.length) {
        const { bytesRead } = await readAt(fd, buf, got, buf.length - got, from + got);
        if (bytesRead === 0) break;
        got += bytesRead;
      }
      return buf.subarray(0, got);
    };
    const tailBefore = (offset: number) => bytes(Math.max(0, offset - CURSOR_TAIL_BYTES), offset);
    const asked = after === undefined ? 0 : Number(after.slice(0, after.indexOf('.')));
    const from = asked > 0 && asked <= size && cursorOf(asked, await tailBefore(asked)) === after ? asked : 0;
    const chunk = await bytes(from, size);
    const events: TranscriptEvent[] = [];
    let read = 0;
    for (let end = chunk.indexOf(0x0a); end !== -1; end = chunk.indexOf(0x0a, read)) {
      const entry = jsonOf(chunk.toString('utf8', read, end));
      if (Option.isSome(entry)) events.push(...eventsOf(entry.value, from + read, file));
      read = end + 1;
    }
    const offset = from + read;
    return { events, cursor: offset === 0 ? START : cursorOf(offset, await tailBefore(offset)) };
  } finally {
    fs.closeSync(fd);
  }
};
