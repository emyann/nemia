/**
 * What a bounded memo of frozen steps decides, pure: how a text weighs as V8 holds it.
 */

/**
 * The bytes V8 holds `text` in: one a character where every character is Latin-1, two where one is above U+00FF.
 * @param text The text of an entry.
 */
export const heldBytes = (text: string) => {
  for (let i = 0; i < text.length; i++) if (text.charCodeAt(i) > 0xff) return text.length * 2;
  return text.length;
};
