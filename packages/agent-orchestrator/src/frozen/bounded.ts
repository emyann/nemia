/**
 * What a bounded memo of frozen steps decides, pure: how a text weighs as V8 holds it, and what an entry holds of its own.
 */

/**
 * The bytes V8 holds `text` in: one a character where every character is Latin-1, two where one is above U+00FF.
 * @param text The text of an entry.
 */
export const heldBytes = (text: string) => {
  for (let i = 0; i < text.length; i++) if (text.charCodeAt(i) > 0xff) return text.length * 2;
  return text.length;
};

/**
 * The bytes an entry parsed from `text` holds of its own: the text's weight (`heldBytes`) less the `sharedChars` characters of the long
 * strings its parse took from the process's table of shared texts, which that table holds and weighs once for every entry.
 * @param text The text the entry was parsed from.
 * @param sharedChars The characters of the strings the parse answered from the shared table.
 */
export const ownBytes = (text: string, sharedChars: number) =>
  text.length === 0 ? 0 : (heldBytes(text) / text.length) * Math.max(0, text.length - sharedChars);
