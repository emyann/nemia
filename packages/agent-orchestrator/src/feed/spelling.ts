import type { CursorWord } from '../../contracts/feed-cursor.contract.ts';

/**
 * The two spellings a cursor of the feed has, one of the table's and one of the file's before it: what the cursor's laws take as given.
 * `cursorWordOf` makes of them the word `contracts/feed-cursor.contract.ts`'s laws read; `src/feed/cursor.test.ts` tests them. Pure.
 */

/** The decimal digits, in order: a digit's value is its place here. */
const DIGITS = '0123456789';

/**
 * Whether every character of `text` is a decimal digit.
 * @param text The word to look through.
 */
export const digitsOnly = (text: string) => {
  for (let i = 0; i < text.length; i++) if (!DIGITS.includes(text.charAt(i))) return false;
  return true;
};

/**
 * The value of `digits`, a decimal's characters read most significant first. A character that is no digit counts as 0:
 * `digitsOnly` says first whether there is one.
 * @param digits The digits to read.
 */
export const valueOf = (digits: string) => {
  let value = 0;
  for (let i = 0; i < digits.length; i++) value = value * 10 + Math.max(0, DIGITS.indexOf(digits.charAt(i)));
  return value;
};

/**
 * Whether `text` is a byte offset of the feed of before: digits alone, as the file's cursors were written.
 * @param text The cursor as the reader gave it.
 */
export const bytesOfBefore = (text: string) => text !== '' && digitsOnly(text);

/**
 * The id a cursor of the table spells (`f` and the id, a decimal with no sign and no leading zero), or undefined for any other text.
 * @param text The cursor as the reader gave it.
 */
export const idSpelled = (text: string) => {
  const digits = text.slice(1);
  const spelled = text.startsWith('f') && digits !== '' && digitsOnly(digits) && (digits === '0' || !digits.startsWith('0'));
  if (!spelled) return undefined;
  const id = valueOf(digits);
  return Number.isSafeInteger(id) ? id : undefined;
};

/**
 * The word a cursor's spelling makes: a byte offset of the feed of before, the id of a row of the table, or no cursor.
 * @param text The cursor as the reader gave it.
 */
export const cursorWordOf = (text: string) => {
  const id = idSpelled(text);
  const word: CursorWord = bytesOfBefore(text) ? { kind: 'bytes' } : id === undefined ? { kind: 'none' } : { kind: 'id', id };
  return word;
};
