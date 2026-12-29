/**
 * The words near one a person typed, among those a place takes: what a refusal suggests in place of it (`nearTo`). Two words are
 * compared by their stems first, case, dashes and a plural ending set aside, since `retry` and `retries` are three letters apart and the
 * same word; then as written, so `cheks` is nearer `checks` than `check`. Which of the measured words are near is `nearestWords`', proved
 * by `contracts/nearest-words.contract.ts`; the measure is a table's to hold, `near.test.ts`. Pure.
 */
import type { NearestWords } from '../../contracts/nearest-words.contract.ts';

/** How many letters of its stem may change for a typed word of `length` letters to be taken for another. */
const reachOf = (length: number) => {
  if (length < 3) return 0;
  return length < 6 ? 1 : 2;
};

/**
 * The words nearest the one typed, in the order given: those within its reach that no other word is nearer than.
 * @public tsverify proves it by its export.
 * @param length How many letters the typed word has.
 * @param words The words the place takes, each measured against the typed one.
 */
export const nearestWords: NearestWords = (length, words) =>
  words.filter(
    (word) =>
      word.stems <= reachOf(length) &&
      !words.some((other) => other.stems < word.stems || (other.stems === word.stems && other.letters < word.letters)),
  );

/** `word` with its case, its dashes and its plural ending set aside. */
const stemOf = (word: string) => {
  const plain = word.toLowerCase().replaceAll(/[-_]/g, '');
  if (plain.endsWith('ies')) return `${plain.slice(0, -3)}y`;
  return plain.endsWith('s') && !plain.endsWith('ss') ? plain.slice(0, -1) : plain;
};

/** The letters to add, drop or change to make `a` into `b`, two neighbours swapped counting one. */
const lettersBetween = (a: string, b: string) => {
  let before: readonly number[] = [];
  let last: readonly number[] = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      const held = a[i - 1] === b[j - 1] ? 0 : 1;
      const swapped = i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1] ? (before[j - 2] ?? Infinity) + 1 : Infinity;
      row.push(Math.min((last[j] ?? Infinity) + 1, (row[j - 1] ?? Infinity) + 1, (last[j - 1] ?? Infinity) + held, swapped));
    }
    before = last;
    last = row;
  }
  return last[b.length] ?? 0;
};

/**
 * The words among `words` near `word`, the nearest alone, two equally near both said; none where none is near.
 * @param word The word typed, which the place refused.
 * @param words The words the place takes.
 */
export const nearTo = (word: string, words: readonly string[]) =>
  word === ''
    ? []
    : nearestWords(
        word.length,
        [...new Set(words)].map((taken) => ({
          word: taken,
          stems: lettersBetween(stemOf(word), stemOf(taken)),
          letters: lettersBetween(word, taken),
        })),
      ).map((near) => near.word);
