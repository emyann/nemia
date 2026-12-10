/**
 * The two spellings a cursor of the feed has, one of the table's and one of the file's before it: what the cursor's laws take as given.
 * Written in what tsverify reads (no regular expression, no recursion), so that its purity is checked from this source. Pure.
 */

/** The character code of `0`, and of `9`: the decimal digits lie between them. */
const ZERO = 48;
const NINE = 57;

/**
 * Whether every character of `text` is a decimal digit.
 * @param text The word to look through.
 */
export const digitsOnly = (text: string) => {
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code < ZERO || code > NINE) return false;
  }
  return true;
};

/**
 * The value of `digits`, a decimal's characters read most significant first. Only digits are meant: `digitsOnly` says so first.
 * @param digits The digits to read.
 */
export const valueOf = (digits: string) => {
  let value = 0;
  for (let i = 0; i < digits.length; i++) value = value * 10 + (digits.charCodeAt(i) - ZERO);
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
