/**
 * Where the daemon's log is kept and what a read of it is of, pure: the place, from what the daemon sees of its own output
 * (`daemonLogPlace`, proved by `contracts/daemon-log-place.contract.ts`), and the unit it runs in, off its cgroup (`unitOf`); how many
 * lines a read takes, or its refusal (`daemonLogAsked`, proved by `contracts/daemon-log-asked.contract.ts`); the spelling of a position,
 * which a page gives and the next read names; and what systemd's `journalctl` is given for a page (`journalArgs`). A position says the
 * place it is in, so one kept across a restart that moved the log is never read as another line.
 */
import { createHash } from 'node:crypto';
import type { DaemonLogAskedOf } from '../../contracts/daemon-log-asked.contract.ts';
import type { DaemonLogPlace, DaemonLogPlaceOf, DaemonOutput, LogUnit } from '../../contracts/daemon-log-place.contract.ts';

export type { DaemonOutput };

/** The most bytes of the log one read takes, whatever it asks: a log has no end. */
export const DAEMON_LOG_BYTES = 256 * 1024;

/**
 * Where the daemon's log is kept: the journal under the unit it runs in, the file its stdout is written to, or nowhere it can be read.
 * @param seen What the daemon sees of its output.
 */
export const daemonLogPlace: DaemonLogPlaceOf = (seen) => {
  const { journal, unit } = seen;
  if (unit !== null && journal !== null && (journal === seen.stdout || journal === seen.stderr)) return { kind: 'journal', unit };
  const file = seen.files.find((one) => one.id === seen.stdout);
  return file === undefined ? { kind: 'nowhere' } : { kind: 'file', file };
};

/**
 * How many lines a read of the log takes, or what it is refused for.
 * @param ask What the read asked: at most one position, by the place it is in, and a count of lines.
 * @param place The place the log is kept in now.
 * @param bounds The page sizes: the default and the most a page holds.
 */
export const daemonLogAsked: DaemonLogAskedOf = (ask, place, bounds) => {
  const { from, before, limit } = ask;
  if (from !== null && before !== null) return { refused: 'positions' };
  if (limit !== null && !(Number.isInteger(limit) && limit >= 1)) return { refused: 'limit' };
  if ((from !== null && from !== place) || (before !== null && before !== place)) return { refused: 'moved' };
  return { lines: Math.min(limit ?? bounds.byDefault, bounds.most) };
};

/** The user's own manager, as a segment of a cgroup's path. */
const USER_MANAGER = /^user@[0-9]+\.service$/;

/**
 * The unit a process runs in, off the text of its `/proc/self/cgroup`: the innermost service of its path, the user's where the user's
 * manager runs it, else the machine's. Null for a process in a scope (a shell's, a session's) or in no unit, and for the user's manager
 * itself, which is never the daemon's unit.
 * @param cgroup The file's text: a line a hierarchy, `<id>:<controllers>:<path>`.
 */
export const unitOf = (cgroup: string) => {
  const [, path] = /^(?:0:|[0-9]+:name=systemd):(\/.*)$/m.exec(cgroup) ?? [];
  const segments = path?.split('/') ?? [];
  const name = segments.filter((segment) => segment.endsWith('.service') || segment.endsWith('.scope')).at(-1);
  if (name === undefined || name.endsWith('.scope') || USER_MANAGER.test(name)) return null;
  return { name, user: segments.some((segment) => USER_MANAGER.test(segment)) } satisfies LogUnit;
};

/** A place the log is read from. */
type LogKept = Exclude<DaemonLogPlace, { readonly kind: 'nowhere' }>;

/**
 * The digest of a place, 8 hex, which its positions carry: of the unit, or of the file's identity, so a file begun again is another place.
 * @param place The place the log is kept in.
 */
export const daemonLogDigest = (place: LogKept) =>
  createHash('sha256')
    .update(place.kind === 'journal' ? `${place.unit.user ? 'user' : 'machine'} ${place.unit.name}` : place.file.id)
    .digest('hex')
    .slice(0, 8);

/** A place in the log: the digest of where the log is kept, with the byte of a file, or the journal's own cursor of an entry. */
export type DaemonLogPosition = { readonly place: string } & ({ readonly byte: number } | { readonly cursor: string });

/** How a position is spelled: the place's digest, then the byte, or the cursor in base64url. */
const POSITION = /^([0-9a-f]{8})\.([A-Za-z0-9_-]+)$/;

/** The journal's cursor, as `journalctl` writes one: named hexadecimal numbers. */
const CURSOR = /^[a-z]=[0-9a-f]+(?:;[a-z]=[0-9a-f]+)*$/;

/**
 * A position as a page answers it.
 * @param position The position to spell.
 */
export const daemonLogPositionText = (position: DaemonLogPosition) =>
  `${position.place}.${'byte' in position ? position.byte : Buffer.from(position.cursor).toString('base64url')}`;

/**
 * The position `text` spells, or undefined where it spells none.
 * @param text The position as a read was handed it.
 */
export const daemonLogPositionOf = (text: string) => {
  const [, place, at] = POSITION.exec(text) ?? [];
  if (place === undefined || at === undefined) return undefined;
  if (/^[0-9]+$/.test(at)) return Number.isSafeInteger(Number(at)) ? ({ place, byte: Number(at) } satisfies DaemonLogPosition) : undefined;
  const cursor = Buffer.from(at, 'base64url').toString();
  return CURSOR.test(cursor) ? ({ place, cursor } satisfies DaemonLogPosition) : undefined;
};

/** Which entries of the journal a read takes: back from its end or from `cursor`, newest first, or on from `cursor`, oldest first. */
export type JournalWay = { readonly back: boolean; readonly cursor: string | null };

/**
 * What `journalctl` is given to print the entries of `unit`, a JSON object a line. A unit of the user's manager is asked by
 * `--user-unit`, with no `--user`, which reads only a journal kept on disk. No `--lines` is given: the reader stops it.
 * @param unit The unit the daemon runs in.
 * @param way Which way the entries are read, and from which.
 */
export const journalArgs = (unit: LogUnit, { back, cursor }: JournalWay) => [
  '--quiet',
  '--no-pager',
  '--all',
  '--output=json',
  '--output-fields=MESSAGE',
  `${unit.user ? '--user-unit' : '--unit'}=${unit.name}`,
  ...(back ? ['--reverse'] : []),
  ...(cursor === null ? [] : [`--after-cursor=${cursor}`]),
];
