/**
 * A run's own folder, `<run>.own` beside its run file: the one place of the runtime's store the run's session writes, where its harness
 * says its closeout, its hold, its bridge and what it heard of the plan. A folder of each run's own, since the folder around it holds
 * every session's run file, whose command the worker starts outside the wall, and every session's request, which may hold a secret. And a
 * folder rather than the files themselves, since the hold and the bridge are replaced by a rename beside them, which a wall that binds
 * one file refuses.
 *
 * Everything in it is the session's word: a reader follows no link there and waits on no FIFO (`ownBytesOf`), and decodes what it reads.
 *
 * A session started before this folder was made writes beside its run file, `<run>.<file>`, and is read there to its end: a run with no
 * folder of its own is one of those. No other run is, since each spawn makes the folder.
 */
import fs from 'node:fs';
import path from 'node:path';

/** The end of a run's own folder, after the run's name. */
const OWN_END = '.own';

/** The closing statement's file, in a run's own folder. */
export const CLOSEOUT_FILE = 'closeout.json';

/** The files a run started before it had a folder of its own wrote beside its run file, by their names in the folder. */
const FORMER_FILES = [CLOSEOUT_FILE, 'hold', 'bridge'];

/**
 * The own folder of the run at `run`.
 * @param run The run's path in its harness's folder, with no end: `<root>/runs/<harness>/<name>`.
 */
export const ownFolderOf = (run: string) => `${run}${OWN_END}`;

/**
 * The own folder of the run at `run` made anew and empty, before its harness is started: what the attempt before left under the name goes,
 * a link removed and never followed, and so do the files a former runtime kept beside the run file.
 * @param run The run's path in its harness's folder, with no end.
 */
export const ownFolderMade = (run: string) => {
  const own = ownFolderOf(run);
  for (const at of [own, ...FORMER_FILES.map((file) => `${run}.${file}`)]) fs.rmSync(at, { recursive: true, force: true });
  fs.mkdirSync(own);
  return own;
};

/**
 * Where the session of the run at `run` wrote `file`: in the run's own folder, or beside its run file for a run that has none, started
 * before the folder was. Undefined where what stands at the folder's path is no folder: a session may have put a link there where its
 * wall is Seatbelt's, and what the link leads to is not the run's.
 * @param run The run's path in its harness's folder, with no end.
 * @param file The file's name in the folder.
 */
export const writtenFile = (run: string, file: string) => {
  const own = ownFolderOf(run);
  const there = fs.lstatSync(own, { throwIfNoEntry: false });
  if (there === undefined) return `${run}.${file}`;
  return there.isDirectory() ? path.join(own, file) : undefined;
};
