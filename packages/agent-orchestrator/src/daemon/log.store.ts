/**
 * What the machine says of the daemon's log: what this process sees of its own output (`outputSeen`), which `daemonLogPlace` (log.ts)
 * judges, and a page of systemd's journal read by `journalctl` (`journalRead`), stopped as soon as it is full, since the journal has no
 * end. `log.verb.ts` calls both through its host, so a test hands fakes.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { Effect, Option, Schema } from 'effect';
import { TaggedError } from 'effect/Data';
import type { LogFile } from '../../contracts/daemon-log-place.contract.ts';
import { DAEMON_LOG } from '../demand/demand.ts';
import { unitOf, type DaemonOutput } from './log.ts';

/** How long `journalctl` may take over one page before it is stopped. */
const JOURNAL_MS = 10_000;

/** The most of what `journalctl` says of a failure that is kept. */
const SAID_MOST = 2000;

/** The identity of a file, `<device>:<inode>`, as `JOURNAL_STREAM` spells one. */
const identityOf = (stat: fs.BigIntStats) => `${stat.dev}:${stat.ino}`;

/** The identity of this process's stream `fd`, or an empty text, which is no file's, where it is closed. */
const streamSeen = (fd: number) => {
  try {
    return identityOf(fs.fstatSync(fd, { bigint: true }));
  } catch {
    return '';
  }
};

/** The regular file at `at` with its identity, or nothing where there is none. */
const fileSeen = (at: string) => {
  try {
    const stat = fs.statSync(at, { bigint: true });
    return (stat.isFile() ? [{ path: at, id: identityOf(stat) }] : []) satisfies LogFile[];
  } catch {
    return [] satisfies LogFile[];
  }
};

/** What `read` answers, or null where the machine does not say: it keeps no `/proc`. */
const saidOr = (read: () => string) => {
  try {
    return read();
  } catch {
    return null;
  }
};

/**
 * What this process sees of its output: its two streams, the journal's as `JOURNAL_STREAM` names it, the unit it runs in, and the files
 * that may be its log: the one its stdout is, as Linux says it, the store's `daemon.log`, and those of `others` that are there.
 * @param home The store's directory (`WF_ROOT`).
 * @param journal The process's `JOURNAL_STREAM`, undefined where it is not set.
 * @param others The other files a daemon's output may be sent to: those launchd writes.
 */
export const outputSeen = (home: string, journal: string | undefined, others: readonly string[]) => {
  const own = saidOr(() => fs.readlinkSync('/proc/self/fd/1'));
  const cgroup = saidOr(() => fs.readFileSync('/proc/self/cgroup', 'utf8'));
  return {
    stdout: streamSeen(1),
    stderr: streamSeen(2),
    journal: journal ?? null,
    unit: cgroup === null ? null : unitOf(cgroup),
    files: [...(own === null ? [] : [own]), path.join(home, DAEMON_LOG), ...others].flatMap(fileSeen),
  } satisfies DaemonOutput;
};

/** The journal did not answer a page, in the words of what kept it from it. */
export class JournalUnread extends TaggedError('JournalUnread')<{ readonly message: string }> {}

/** A field's value in the journal's JSON: text, the bytes of one that is no plain text, or null for one left out. */
const JournalValue = Schema.NullOr(Schema.Union([Schema.String, Schema.Array(Schema.Finite)]));

const entryIn = Schema.decodeUnknownOption(
  Schema.fromJsonString(
    Schema.Struct({
      __CURSOR: Schema.String,
      MESSAGE: Schema.optionalKey(Schema.Union([JournalValue, Schema.Array(JournalValue)])),
    }),
  ),
);

/** The text of one value: bytes read as UTF-8, and an empty line for null. */
const valueText = (value: typeof JournalValue.Type) => {
  if (value === null) return '';
  return typeof value === 'string' ? value : new TextDecoder().decode(Uint8Array.from(value));
};

const isValue = Schema.is(JournalValue);

/** The text of an entry's message: its one value's, or the first of its several. */
const textOf = (message: typeof JournalValue.Type | readonly (typeof JournalValue.Type)[]) =>
  valueText(isValue(message) ? message : (message[0] ?? null));

/**
 * The entry a line of `journalctl`'s JSON holds, its cursor and its text, or undefined for a line that is no entry.
 * @param line The line as it was printed.
 */
export const journalEntryOf = (line: string) => {
  const entry = Option.getOrUndefined(entryIn(line));
  return entry === undefined ? undefined : { cursor: entry.__CURSOR, text: textOf(entry.MESSAGE ?? null) };
};

/** An entry of the journal: its own cursor, and its text. */
export type JournalEntry = NonNullable<ReturnType<typeof journalEntryOf>>;

/** The entries a read took, in the order it read them, and whether it stopped before the last of them. */
export type JournalRead = { readonly entries: readonly JournalEntry[]; readonly more: boolean };

/** The entries kept as they come: `taken` keeps one, and says whether the page is full, which it is once one is past its bounds. */
const pageOf = (bounds: { readonly lines: number; readonly bytes: number }) => {
  const entries: JournalEntry[] = [];
  let bytes = 0;
  const taken = (line: string) => {
    const entry = journalEntryOf(line);
    if (entry === undefined) return false;
    bytes += Buffer.byteLength(entry.text);
    if (entries.length === bounds.lines || (entries.length > 0 && bytes > bounds.bytes)) return true;
    entries.push(entry);
    return false;
  };
  return { entries, taken };
};

/**
 * A page of the journal: `program` run with `args` off the event loop, its lines read as they come, and stopped once the page holds
 * `bounds.lines` entries or `bounds.bytes` of text and one more is seen; it always holds one entry where there is one. It is stopped too
 * where the read is interrupted, and after ten seconds, which answers what it read by then. Fails with `JournalUnread` where the program is
 * not there, ends in an error, or answers nothing in that time.
 * @param program The program that reads the journal, `journalctl`.
 * @param args What it is given (`journalArgs`).
 * @param bounds The most lines and the most bytes of text the page holds.
 */
export const journalRead = (program: string, args: readonly string[], bounds: { readonly lines: number; readonly bytes: number }) =>
  Effect.suspend(() => {
    const { entries, taken } = pageOf(bounds);
    const unread = (why: string) => Effect.fail(new JournalUnread({ message: `the journal could not be read: ${why}` }));
    const read = Effect.callback<JournalRead, JournalUnread>((resume) => {
      const child = spawn(program, args, { stdio: ['ignore', 'pipe', 'pipe'] });
      let rest = '';
      let said = '';
      child.stdout.setEncoding('utf8').on('data', (chunk: string) => {
        const lines = (rest + chunk).split('\n');
        rest = lines.pop() ?? '';
        if (!lines.some(taken)) return;
        child.stdout.removeAllListeners('data');
        child.kill();
        resume(Effect.succeed({ entries, more: true }));
      });
      child.stderr.setEncoding('utf8').on('data', (chunk: string) => (said = (said + chunk).slice(0, SAID_MOST)));
      child.once('error', (err) => resume(unread(err.message)));
      child.once('close', (code, signal) =>
        resume(
          code === 0
            ? Effect.succeed({ entries, more: false })
            : unread(`${program} ended with ${signal ?? `exit ${code}`}${said === '' ? '' : `: ${said.trim()}`}`),
        ),
      );
      return Effect.sync(() => child.kill());
    });
    return read.pipe(
      Effect.timeoutOrElse({
        duration: JOURNAL_MS,
        orElse: () =>
          entries.length > 0
            ? Effect.succeed({ entries, more: true } satisfies JournalRead)
            : unread(`${program} answered nothing in ${JOURNAL_MS / 1000}s`),
      }),
    );
  });
