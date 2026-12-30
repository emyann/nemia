/**
 * Whose folder a harness's record of a session is in, and what every harness's records share: where a record is found (`RecordsLayout`),
 * and its place judged by its real path (`recordsJudge`).
 */
import fs from 'node:fs';
import path from 'node:path';
import type { RecordPlaceOf } from '../../contracts/record-fate.contract.ts';
import { quote } from '../core/quote.ts';
import type { SessionRecord } from './seam.ts';

/** A record as a harness's folders name it: the session it is of, and its path as it was walked to. */
export type FoundRecord = { sessionId: string; path: string };

/** Where a harness keeps its records of its sessions, as its spec says it (`HarnessSpec.transcript.records`). */
export type RecordsLayout = {
  /** The records under the harness folder `folder`, of the sessions `ids` alone, or of every session where it is absent. */
  in: (folder: string, ids?: ReadonlySet<string>) => readonly FoundRecord[];
  /** The records of the sessions `ids` under a session's own folder, whose parts are real folders. Absent: it gives none of its own. */
  own?: (sessionFolder: string, ids: ReadonlySet<string>) => readonly FoundRecord[];
  /** The harness folder of a session given none. */
  home: () => string;
  /** The machine user's own harness folders, and the folders in them that hold records, which no verb removes from. */
  users: () => readonly string[];
  /** The harness folder the runtime makes of its own under its store `root`, where it makes one. */
  ours?: (root: string) => string;
  /** The folder of its own a session held in this runtime was given, read off its run file, for a session no worker ran. */
  heldFolder?: (name: string) => string | undefined;
};

/**
 * Why a session is not continued whose record is gone, saying what to do instead.
 * @param harness The harness, as a person names it.
 * @param sessionId The session the task was to continue.
 * @param folder The harness folder its record was looked for in.
 */
export const resumeGoneWords = (harness: string, sessionId: string, folder: string) =>
  `${harness} keeps no record of the session ${quote(sessionId)} under ${folder}, so it cannot be continued: its record was removed, or it ran elsewhere. File the task again without \`resumeFrom\` to start afresh.`;

/** Whether `at` is `folder` or in it, both absolute and in their plainest form. */
const liesIn = (at: string, folder: string) => at === folder || at.startsWith(folder + '/');

/**
 * Whose folder a record is in: the machine user's own first, whatever else holds it, then one the caller handed or the runtime's.
 * @public tsverify proves it by its contract, which finds it by its export.
 * @param at The record's real path.
 * @param users The machine user's own harness folders, by their real paths.
 * @param handed The folders the caller handed and the runtime's own, by their real paths.
 */
export const recordPlace: RecordPlaceOf = (at, users, handed) => {
  if (users.some((folder) => liesIn(at, folder))) return 'UsersOwn';
  return handed.some((folder) => liesIn(at, folder)) ? 'Handed' : 'Outside';
};

/**
 * The real path of `at`, each link on the way followed, or its plainest form where nothing is there.
 * @param at The path asked about.
 */
const realOf = (at: string) => {
  try {
    return fs.realpathSync(at);
  } catch {
    return path.resolve(at);
  }
};

/** Each of `folders` as it is written and as it really is. */
const bothOf = (folders: readonly string[]) => [...new Set(folders.flatMap((folder) => [path.resolve(folder), realOf(folder)]))];

/**
 * A judge of records found: each by the real path of the folder that holds it, so a project folder that is a link into the user's own is
 * the user's, and the record itself never followed. A folder's real path is asked once.
 * @param users The machine user's own harness folders, as their harness names them.
 * @param handed The folders the caller handed and the runtime's own.
 */
export const recordsJudge = (users: readonly string[], handed: readonly string[]) => {
  const [theirs, given] = [bothOf(users), handed.map(realOf)];
  const real = new Map<string, string>();
  return ({ sessionId, path: found }: FoundRecord) => {
    const folder = path.dirname(found);
    const known = real.get(folder) ?? realOf(folder);
    real.set(folder, known);
    const at = path.join(known, path.basename(found));
    return { sessionId, path: at, place: recordPlace(at, theirs, given) } satisfies SessionRecord;
  };
};

/**
 * Whether the harness folder `folder` is the machine user's own, or in it.
 * @param folder The folder asked about.
 * @param users The machine user's own harness folders, as their harness names them.
 */
export const isUsersOwn = (folder: string, users: readonly string[]) => recordPlace(realOf(folder), bothOf(users), []) === 'UsersOwn';
