/**
 * What the host takes back of a session that ran under a folder of its own (`SpawnRequest.sessionFolder`), whatever its harness: the one
 * conversation its run is known by, as data, once nothing of the session runs any more, the folder then removed (`recordsTakenBy`). Where a
 * harness keeps a conversation in such a folder, and where it goes in the host's, is the harness's (`RecordPlace`): `claude/taken.ts`,
 * `codex/home.ts`.
 *
 * All that is found in the session's folder is its word: no link is followed, no FIFO waited on, and no path built from an id that is not a
 * plain one. Whether a conversation is taken is `recordTaken`'s, proved by `contracts/record-taken.contract.ts`: the id a session is known
 * by is one it printed, and gives it no right to another's record. Each call reads what is on disk now, so one cut short is done again by
 * the next ask, and one done changes nothing.
 */
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import type { RecordTakenOf } from '../../contracts/record-taken.contract.ts';
import { isFolder, ownOpened } from '../core/own-bytes.ts';
import { RunnerError } from './error.ts';
import { givenBack, removeWhole } from './forget.ts';
import type { RecordFolders } from './transcript.ts';

/**
 * What becomes of the conversation a session left in its own folder (`contracts/record-taken.contract.ts`).
 * @param kept What the host keeps under the conversation's id, compared with what the session left.
 * @param resumed Whether the host had the session resume that conversation.
 * @public
 */
export const recordTaken: RecordTakenOf = (kept, resumed) =>
  kept === 'none' ? 'take' : kept === 'holds' ? 'keep' : resumed ? 'take' : 'leave';

/** How much of a transcript is read at once, in bytes. */
const CHUNK_BYTES = 1024 * 1024;

/** What an open or a listing fails with of a path a session made unreadable: passed over, as what is no file is. */
const UNREADABLE = ['EACCES', 'EPERM', 'ENAMETOOLONG'];

/** `read`'s answer, or undefined where the session made what it reads unreadable. */
const unlessUnreadable = <A>(read: () => A) => {
  try {
    return read();
  } catch (err) {
    if (UNREADABLE.includes((err as NodeJS.ErrnoException).code ?? '')) return undefined;
    throw err;
  }
};

/** What `use` makes of the file `file` opened (`ownOpened`), or undefined where there is none to read. */
const withOwn = <A>(file: string, use: (fd: number) => A) => {
  const fd = unlessUnreadable(() => ownOpened(file));
  if (fd === undefined) return undefined;
  try {
    return use(fd);
  } finally {
    fs.closeSync(fd);
  }
};

/** The bytes of `fd` at `at`, as many as `into` holds or the file still has. */
const filled = (fd: number, into: Buffer, at: number) => {
  let got = 0;
  while (got < into.length) {
    const read = fs.readSync(fd, into, got, into.length - got, at + got);
    if (read === 0) break;
    got += read;
  }
  return into.subarray(0, got);
};

/** Whether the file `kept` begins with every byte of the file `left`. */
const beginsWith = (kept: number, left: number) => {
  const [ours, theirs] = [Buffer.alloc(CHUNK_BYTES), Buffer.alloc(CHUNK_BYTES)];
  for (let at = 0; ; at += CHUNK_BYTES) {
    const chunk = filled(left, theirs, at);
    if (!filled(kept, ours, at).subarray(0, chunk.length).equals(chunk)) return false;
    if (chunk.length < CHUNK_BYTES) return true;
  }
};

/** What the host keeps at `kept`, compared with what the session left at `left`. */
const comparedWith = (kept: string | undefined, left: string) => {
  if (kept === undefined) return 'none';
  return withOwn(kept, (ours) => withOwn(left, (theirs) => beginsWith(ours, theirs))) === true ? 'holds' : 'differs';
};

/** The name a file is written under beside its place: the host's own and short, since a session's may be as long as a name can be. */
const TAKING = '.taking';

/**
 * The regular file `from` copied to `to`, written beside it and renamed over what is there; nothing where `from` is no regular file.
 * @param from The file copied, which a session may have written.
 * @param to Where it goes, in a folder that is there.
 */
export const fileCopied = (from: string, to: string) =>
  withOwn(from, (fd) => {
    const next = path.join(path.dirname(to), TAKING);
    fs.rmSync(next, { recursive: true, force: true });
    const out = fs.openSync(next, 'wx', 0o600);
    try {
      const buffer = Buffer.alloc(CHUNK_BYTES);
      for (let at = 0; ;) {
        const chunk = filled(fd, buffer, at);
        fs.writeFileSync(out, chunk);
        at += chunk.length;
        if (chunk.length < CHUNK_BYTES) break;
      }
    } finally {
      fs.closeSync(out);
    }
    fs.renameSync(next, to);
  });

/**
 * The folder `to` made for its owner alone, refused where something else, a link included, stands there.
 * @param to The folder a conversation is kept in.
 */
export const folderAt = (to: string) => {
  fs.mkdirSync(path.dirname(to), { recursive: true, mode: 0o700 });
  if (!isFolder(to) && fs.lstatSync(to, { throwIfNoEntry: false }) !== undefined)
    throw new Error(`${to} is no folder, so no conversation can be kept there: remove it, and the next pass asks again`);
  fs.mkdirSync(to, { recursive: true, mode: 0o700 });
};

/** `copy` done, or passed over where the host's folder makes the path longer than one can be. */
const unlessTooLong = (copy: () => void) => {
  try {
    copy();
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'ENAMETOOLONG') throw err;
  }
};

/**
 * Every regular file of the folder `from` copied into `to`, folder by folder; a link and anything else passed over. Where `to` holds a
 * folder under a file's name, or the other way round, what it holds is replaced, as a file is by its next version.
 * @param from The folder copied, which a session may have written.
 * @param to Where it goes.
 */
export const folderCopied = (from: string, to: string) => {
  if (!isFolder(from)) return;
  folderAt(to);
  for (const entry of unlessUnreadable(() => fs.readdirSync(from, { withFileTypes: true })) ?? []) {
    const [source, target] = [path.join(from, entry.name), path.join(to, entry.name)];
    if (entry.name === TAKING || (!entry.isDirectory() && !entry.isFile())) continue;
    unlessTooLong(() => {
      if (isFolder(target) !== entry.isDirectory()) removeWhole(target);
      if (entry.isDirectory()) folderCopied(source, target);
      else fileCopied(source, target);
    });
  }
};

/**
 * Where the folder `sessionFolder` is made anew, and where the one it replaces is put aside: beside it, each renamed whole.
 * @param sessionFolder The session's own folder.
 */
export const besideFolder = (sessionFolder: string) => ({ next: `${sessionFolder}.next`, old: `${sessionFolder}.old` });

/**
 * A replacement of `sessionFolder` cut short settled, once nothing of its session runs: the new one put in place where the old was
 * already aside, for it is whole then, and what is left beside it removed. The modes a session took off its folders are given back first.
 * @param sessionFolder The session's own folder.
 */
export const replacementSettled = (sessionFolder: string) => {
  if (!isFolder(path.dirname(sessionFolder))) return;
  givenBack(path.dirname(sessionFolder));
  const { next, old } = besideFolder(sessionFolder);
  if (isFolder(next) && fs.lstatSync(sessionFolder, { throwIfNoEntry: false }) === undefined) fs.renameSync(next, sessionFolder);
  for (const left of [next, old]) removeWhole(left);
};

/**
 * What a session that has ended left for the host: its own folder, the host's it is taken back into, the id its run is known by, and
 * whether the host had it resume that conversation (`resumed`), the host's own word.
 */
export type LeftRecord = {
  readonly sessionFolder: string;
  readonly harnessFolder: string;
  readonly id: string | undefined;
  readonly resumed: boolean;
};

/**
 * What a run's folders and ids say it left (`LeftRecord`); undefined for a run with no folder of its own, which wrote the host's.
 * @param folders The folders the run file names.
 * @param id The id the session is known by, absent where it never named one.
 * @param resumeFrom The conversation the host had it resume.
 */
export const leftRecordOf = (folders: RecordFolders, id: string | undefined, resumeFrom: unknown) => {
  const { sessionFolder, harnessFolder } = folders;
  return sessionFolder === undefined || harnessFolder === undefined
    ? undefined
    : ({ sessionFolder, harnessFolder, id, resumed: id !== undefined && resumeFrom === id } satisfies LeftRecord);
};

/** Where a harness keeps a conversation, for the host to take one back: in a folder the session wrote, and in the host's. */
export type RecordPlace = {
  /**
   * The record `id` in the session's own folder, each folder on the way a folder itself and the record a regular file; undefined for none.
   */
  readonly own: (sessionFolder: string, id: string) => string | undefined;
  /** The record the host keeps under `id`, its folder `harnessFolder` looked in first; undefined for none. */
  readonly kept: (id: string, harnessFolder: string) => string | undefined;
  /** Where the record `found` of a session goes in the host's folder, given what the host keeps under its id. */
  readonly goes: (harnessFolder: string, found: string, kept: string | undefined) => string;
  /** The record `from` copied to `to` with all the harness keeps beside it, `to` written last. */
  readonly copied: (from: string, to: string) => void;
};

/**
 * How a harness that keeps its conversations as `place` says has one taken back, asked of what a session that has ended left and whether
 * its folder stays (`copyAlone`), for a session nobody has seen the last process of yet: the conversation goes into the host's folder, by
 * `recordTaken`, and the session's folder is removed; kept where the record is left, since it is then the only copy. Answers what became of
 * the record, undefined where the session left none. Harmless when repeated. The modes the session took off its folders are given back
 * first, but for a copy alone, whose session may still run: what it made unreadable is then no record yet. Throws where the host's folder
 * cannot be written.
 * @param place Where the harness keeps a conversation.
 */
export const recordsTakenBy =
  (place: RecordPlace) =>
  (left: LeftRecord, copyAlone = false) => {
    const { sessionFolder, harnessFolder, id, resumed } = left;
    if (!copyAlone) replacementSettled(sessionFolder);
    if (![path.dirname(sessionFolder), sessionFolder].every(isFolder)) return undefined;
    const found = id === undefined ? undefined : place.own(sessionFolder, id);
    if (found !== undefined && !copyAlone) fs.chmodSync(found, 0o600);
    const kept = id === undefined || found === undefined ? undefined : place.kept(id, harnessFolder);
    const done = found === undefined ? undefined : recordTaken(comparedWith(kept, found), resumed);
    if (found !== undefined && done === 'take') place.copied(found, place.goes(harnessFolder, found, kept));
    if (done !== 'leave' && !copyAlone) removeWhole(sessionFolder);
    return done;
  };

/** The sessions' folders whose record was left, each warned of once by this process. */
const warned = new Set<string>();

/**
 * What `taken` answers as the effect of a verb, its failure the verb's, so the engine asks again; a record left is warned of once.
 * @param harness The harness's name, which a failure is worded by.
 * @param taken How the harness has a conversation taken back (`recordsTakenBy`).
 */
export const takenBackBy =
  (harness: string, taken: ReturnType<typeof recordsTakenBy>) => (verb: string, name: string, left: LeftRecord | undefined) =>
    Effect.try({
      try: () => (left === undefined ? undefined : taken(left)),
      catch: (cause) =>
        new RunnerError({
          verb,
          message: `${harness}: the conversation of \`${name}\` was not taken back: ${cause instanceof Error ? cause.message : String(cause)}`,
        }),
    }).pipe(
      Effect.flatMap((done) => {
        if (left === undefined || done !== 'leave' || warned.has(left.sessionFolder)) return Effect.void;
        warned.add(left.sessionFolder);
        return Effect.logWarning(
          `${name} says it is the session ${left.id}, which it was not started on and whose record in ${left.harnessFolder} says otherwise: that record stands, and this run's own stays in ${left.sessionFolder} until the run is forgotten`,
        );
      }),
    );
