/**
 * The two spellings a cursor of the feed has, one of the table's and one of the file's before it: what the cursor's laws take as given.
 * Pure.
 */

/**
 * Whether `text` is a byte offset of the feed of before: digits alone, as the file's cursors were written.
 * @param text The cursor as the reader gave it.
 */
export const bytesOfBefore = (text: string) => /^[0-9]+$/.test(text);

/**
 * The id a cursor of the table spells (`f` and the id, a decimal with no sign and no leading zero), or undefined for any other text.
 * @param text The cursor as the reader gave it.
 */
export const idSpelled = (text: string) => {
  const spelled = /^f(0|[1-9][0-9]*)$/.exec(text);
  if (spelled === null) return undefined;
  const id = Number(spelled[1]);
  return Number.isSafeInteger(id) ? id : undefined;
};
