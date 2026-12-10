/**
 * The two spellings a cursor of the feed has, one of the table's and one of the file's before it: what the cursor's laws take as given.
 * Written in what tsverify reads (no regular expression), so that its purity is checked from this source. Pure.
 */

/** The digits of a decimal, in order: a digit's value is its place here. */
const DIGITS = '0123456789';

/**
 * Whether every character of `text` is a decimal digit.
 * @param text The word to look through.
 */
// oxlint-disable-next-line landmines-types/no-explicit-return-types -- a recursive function's type cannot be inferred
export const digitsOnly = (text: string): boolean => text === '' || (DIGITS.includes(text.charAt(0)) && digitsOnly(text.slice(1)));

/**
 * The value of the digits of `digits` read after `so` far, a decimal's.
 * @param digits The digits still to read, most significant first.
 * @param so The value of the digits read already.
 */
// oxlint-disable-next-line landmines-types/no-explicit-return-types -- a recursive function's type cannot be inferred
export const valueOf = (digits: string, so: number): number =>
  digits === '' ? so : valueOf(digits.slice(1), so * 10 + DIGITS.indexOf(digits.charAt(0)));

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
  const id = valueOf(digits, 0);
  return Number.isSafeInteger(id) ? id : undefined;
};
