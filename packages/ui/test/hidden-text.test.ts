/**
 * Which characters of a text are hidden from a person who reads it (`src/facts/hiddenText.ts`), a row a class: those shown by their code,
 * and those left alone. No contract: the verifier reads no regular expression over Unicode's properties.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { hiddenParts } from '../src/facts/hiddenText.ts';

describe('a hidden character is cut out with its code, the text around it kept', () => {
  for (const [what, character, code] of [
    ['a right-to-left override', '\u{202E}', 'U+202E'],
    ['an isolate', '\u{2066}', 'U+2066'],
    ['a zero-width space', '\u{200B}', 'U+200B'],
    ['a byte order mark', '\u{FEFF}', 'U+FEFF'],
    ['a Hangul filler', '\u{3164}', 'U+3164'],
    ['a tag letter', '\u{E0041}', 'U+E0041'],
    ['a line separator', '\u{2028}', 'U+2028'],
    ['a NUL', '\u{0}', 'U+0000'],
    ['a carriage return', '\r', 'U+000D'],
    ['a variation selector after a letter', '\u{FE0F}', 'U+FE0F'],
    ['a joiner after a letter', '\u{200D}', 'U+200D'],
  ] as const)
    test(what, () => {
      assert.deepEqual(hiddenParts(`a${character}b`), [
        { text: 'a', code: null },
        { text: character, code },
        { text: 'b', code: null },
      ]);
    });
  test('two side by side, each by itself', () => {
    assert.deepEqual(
      hiddenParts('\u{202E}\u{200B}').map((part) => part.code),
      ['U+202E', 'U+200B'],
    );
  });
});

describe('what a person sees is left whole', () => {
  for (const [what, text] of [
    ['a tab', '\tindented'],
    ['an accented letter', 'd\u{E9}j\u{E0}, e\u{301}'],
    ['an emoji with its selector', '\u{2764}\u{FE0F}'],
    ['a joined emoji', '\u{1F469}\u{200D}\u{1F4BB}'],
    ['a joined emoji with its selector', '\u{1F3F3}\u{FE0F}\u{200D}\u{1F308}'],
    ['a joined emoji with a skin tone', '\u{1F469}\u{1F3FD}\u{200D}\u{1F4BB}'],
    ['a keycap', '1\u{FE0F}\u{20E3}'],
  ] as const)
    test(what, () => {
      assert.deepEqual(hiddenParts(text), [{ text, code: null }]);
    });
  test('an empty text has no part', () => {
    assert.deepEqual(hiddenParts(''), []);
  });
});
