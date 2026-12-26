/**
 * A run's own folder, `<run>.own` beside its run file: the one place of the runtime's store the run's session writes, where its harness
 * says its closing statement, its hold, its bridge and what it heard of the plan. A folder of each run's own, since the folder around it
 * holds every session's run file, whose command the worker starts outside the wall, and every session's request, which may hold a secret.
 * And a folder rather than the files themselves, since the hold and the bridge are replaced by a rename beside them, which a wall that
 * binds one file refuses.
 *
 * Everything in it is the session's word: a reader follows no link there and waits on no FIFO (`ownBytesOf`), and decodes what it reads.
 */
import fs from 'node:fs';
import path from 'node:path';
import { removeWhole } from '../forget.ts';

/** The end of a run's own folder, after the run's name. */
const OWN_END = '.own';

/**
 * The own folder of the run at `run`.
 * @param run The run's path in its harness's folder, with no end: `<root>/runs/<harness>/<name>`.
 */
export const ownFolderOf = (run: string) => `${run}${OWN_END}`;

/**
 * The own folder of the run at `run` made anew and empty, before its harness is started: what the attempt before left under the name goes,
 * a link removed and never followed.
 * @param run The run's path in its harness's folder, with no end.
 */
export const ownFolderMade = (run: string) => {
  const own = ownFolderOf(run);
  removeWhole(own);
  fs.mkdirSync(own);
  return own;
};

/**
 * Where the session of the run at `run` wrote `file`, in the run's own folder. Undefined where no folder stands at the folder's path: a
 * session may have put a link there where its wall is Seatbelt's, and what the link leads to is not the run's.
 * @param run The run's path in its harness's folder, with no end.
 * @param file The file's name in the folder.
 */
export const writtenFile = (run: string, file: string) => {
  const own = ownFolderOf(run);
  return fs.lstatSync(own, { throwIfNoEntry: false })?.isDirectory() ? path.join(own, file) : undefined;
};
