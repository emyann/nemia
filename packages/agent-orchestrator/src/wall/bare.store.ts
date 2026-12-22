/**
 * A person's word that this store's sessions run bare, with no wall, on a machine that cannot make one: `$WF_ROOT/bare.json`
 * (`{at, by, why?, actor}`), written by `nemia bare allow` and removed by `nemia bare off`, and read the same way by every process, at
 * each pass and each start. A file that does not read allows nothing. Beside it, `wall-warned.json`: that an upgrade's carry already
 * told its person this machine cannot wall (`carryVerdict`).
 *
 * The store's root is no module's to read: every function here takes it as a required `home: string`, as `pause-timeout.store.ts` does.
 */
import fs from 'node:fs';
import path from 'node:path';
import { Option, Schema } from 'effect';
import { BareAllowed } from 'objects';
import { writeWhole } from '../whole-file/whole-file.store.ts';

/** The person's word: when it was given, by whom, and why where they said. */
export type Bare = BareAllowed;

/**
 * The word's file.
 * @param home The store's root.
 */
export const bareFile = (home: string) => path.join(home, 'bare.json');

const read = Schema.decodeUnknownOption(Schema.fromJsonString(BareAllowed));

/**
 * The person's word, or undefined where none stands or its file does not read.
 * @param home The store's root.
 */
export const readBare = (home: string) => {
  try {
    return Option.getOrUndefined(read(fs.readFileSync(bareFile(home), 'utf8')));
  } catch {
    return undefined;
  }
};

/**
 * The word written whole, in place of one that does not read.
 * @param home The store's root.
 * @param bare Who allows it, when and why.
 */
export const putBare = (home: string, bare: Bare) => {
  fs.mkdirSync(home, { recursive: true });
  writeWhole(bareFile(home), `${JSON.stringify(bare)}\n`);
};

/**
 * The word taken back: whether a file was there.
 * @param home The store's root.
 */
export const removeBare = (home: string) => removed(bareFile(home));

/** The mark that an upgrade was refused once for the wall. */
const warnedFile = (home: string) => path.join(home, 'wall-warned.json');

/**
 * Whether a carry already refused an upgrade of this store for the wall.
 * @param home The store's root.
 */
export const wallWarned = (home: string) => fs.existsSync(warnedFile(home));

/**
 * The mark put, so the same upgrade typed again goes on.
 * @param home The store's root.
 * @param at When it was refused, an ISO 8601 time.
 */
export const putWallWarned = (home: string, at: string) => writeWhole(warnedFile(home), `${JSON.stringify({ at })}\n`);

/**
 * The mark removed, once nothing would be held: a machine that loses its wall later is told again.
 * @param home The store's root.
 */
export const removeWallWarned = (home: string) => removed(warnedFile(home));

/** `file` removed: whether it was there. */
const removed = (file: string) => {
  const was = fs.existsSync(file);
  fs.rmSync(file, { force: true });
  return was;
};
