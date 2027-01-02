/**
 * The characters of a text a person cannot see, or that change the order the rest is read in, found so that a surface draws each as its
 * code (`HiddenText`): a line that holds one reads otherwise than it runs. Pure.
 */

/** A piece of a text: a run of it as it is (`code` null), or one hidden character with its code, `U+202E`. */
export type HiddenPart = { readonly text: string; readonly code: string | null };

/**
 * What is hidden: each control character but the tab, each format character, a direction-changing or zero-width one among them, the line
 * and paragraph separators, and each character Unicode says is ignored where it is not drawn. What spells an emoji is left alone: a
 * joiner or a variation selector after a pictograph, and a keycap's selector.
 */
const HIDDEN =
  /(?<!\p{Extended_Pictographic})(?<![0-9#*](?=\u{FE0F}\u{20E3}))\u{FE0F}|(?<!\p{Extended_Pictographic}(?:\u{FE0F}|\p{Emoji_Modifier})?)\u{200D}|(?!\t|\u{FE0F}|\u{200D})[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\p{Default_Ignorable_Code_Point}]/gu;

/** The code of a character, as Unicode writes it. */
const codeOf = (character: string) => `U+${(character.codePointAt(0) ?? 0).toString(16).toUpperCase().padStart(4, '0')}`;

/**
 * `text` cut into its plain runs and its hidden characters, in order; joined, the parts spell it.
 * @param text The text a person is shown.
 */
export const hiddenParts = (text: string) => {
  const parts: HiddenPart[] = [];
  let at = 0;
  for (const { 0: character, index } of text.matchAll(HIDDEN)) {
    if (index > at) parts.push({ text: text.slice(at, index), code: null });
    parts.push({ text: character, code: codeOf(character) });
    at = index + character.length;
  }
  if (at < text.length) parts.push({ text: text.slice(at), code: null });
  return parts;
};
