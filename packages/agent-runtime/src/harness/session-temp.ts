/**
 * A walled session's own temp folder, on a system whose wall gives it no private `/tmp` (macOS): a folder inside the user's temp folder,
 * made anew by the wall as it wraps the session's command (`wall-backend.ts`), named to the session as `TMPDIR`, and removed once nothing
 * of the session runs, by its runner's `release` or `forget`. Its name is worked out from the store and the session's name, so whoever
 * removes it needs no record of it. It is not in the run's own folder, whose path leaves too little of a Unix socket's 103 characters.
 *
 * What a session leaves in it is the session's word: a link at its path is removed, never followed.
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { removeWhole } from './forget.ts';

/** How many characters of the digest name the folder: few, for the sockets in it, and enough that no two sessions meet. */
const NAMED_BY = 12;

/**
 * The path of a session's temp folder, whether or not it was made.
 * @param root The runtime's store the session is of.
 * @param name The session's name.
 */
export const sessionTempOf = (root: string, name: string) => {
  const digest = createHash('sha256').update(JSON.stringify([path.resolve(root), name]));
  return path.join(os.tmpdir(), `ae-${digest.digest('hex').slice(0, NAMED_BY)}`);
};

/**
 * A session's temp folder made anew and empty, its user's alone, and its path: what an attempt before left at the path goes.
 * @param root The runtime's store the session is of.
 * @param name The session's name.
 */
export const sessionTempMade = (root: string, name: string) => {
  const temp = sessionTempOf(root, name);
  removeWhole(temp);
  fs.mkdirSync(temp, { mode: 0o700 });
  return temp;
};

/**
 * Removes a session's temp folder with all in it; none there is no error.
 * @param root The runtime's store the session is of.
 * @param name The session's name, of which nothing runs any more.
 */
export const sessionTempGone = (root: string, name: string) => removeWhole(sessionTempOf(root, name));
