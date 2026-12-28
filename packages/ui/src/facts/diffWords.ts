/**
 * The token work under `wordMarks` (`src/facts/diffRows.ts`): a line cut into tokens, the tokens two lines leave out of the longest run
 * they share, and tokens joined into lit and unlit segments. Loops over strings and a table of the longest shared run, which the verifier
 * does not read (tsverify's `docs/reads.md`): `contracts/diff-rows.contract.ts` declares each with the laws `wordMarks` leans on, and
 * `test/diff-rows.test.ts` holds them on real lines. Pure, and free of any import.
 */

/** The most cells of the table of shared runs this fills: a pair of lines past it shares nothing, so it is left to its band. */
const MOST_CELLS = 4_000_000;

/** The characters that stand alone as a token: punctuation and symbols of the ASCII range. */
const ALONE = '!"#$%&\'()*+,-./:;<=>?@[\\]^`{|}~';

/** The characters of a run of spaces. */
const SPACES = ' \t\n\r';

/**
 * `text` as tokens: runs of letters and digits (any character past ASCII too), runs of spaces, and each other character alone.
 * @param text The line.
 */
export function tokensOf(text: string) {
  const tokens: string[] = [];
  let at = 0;
  while (at < text.length) {
    const end = tokenEnd(text, at);
    tokens.push(text.slice(at, end));
    at = end;
  }
  return tokens;
}

/** Where the token that opens at `at` in `text` ends: a run of spaces, a run of word characters, or one other character. */
function tokenEnd(text: string, at: number) {
  const first = text.charAt(at);
  const spaced = SPACES.includes(first);
  if (!spaced && ALONE.includes(first)) return at + 1;
  const goes = (c: string) => SPACES.includes(c) === spaced && (spaced || !ALONE.includes(c));
  let end = at + 1;
  while (end < text.length && goes(text.charAt(end))) end++;
  return end;
}

/**
 * The length of the longest run of tokens `a` from `i` and `b` from `j` share, for every `i` and `j`, row after row of `b.length + 1`.
 * @param a The tokens of the old line.
 * @param b The tokens of the new line.
 */
function runTable(a: readonly string[], b: readonly string[]) {
  const width = b.length + 1;
  const common: number[] = [];
  for (let k = 0; k < (a.length + 1) * width; k++) common.push(0);
  const at = (i: number, j: number) => common[i * width + j] ?? 0;
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--)
      common[i * width + j] = a[i] === b[j] ? at(i + 1, j + 1) + 1 : Math.max(at(i + 1, j), at(i, j + 1));
  return at;
}

/**
 * Which tokens of each side the longest run both share leaves out: true where a token is left out, false where it is matched. Past
 * `MOST_CELLS` of table every token is left out.
 * @param a The tokens of the old line.
 * @param b The tokens of the new line.
 */
export function leftOver(a: readonly string[], b: readonly string[]) {
  const leftA: boolean[] = [];
  const leftB: boolean[] = [];
  for (const _token of a) leftA.push(true);
  for (const _token of b) leftB.push(true);
  if ((a.length + 1) * (b.length + 1) > MOST_CELLS) return { leftA, leftB };
  const at = runTable(a, b);
  let i = 0;
  let j = 0;
  const pairs: [number, number][] = [];
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      leftA[i] = false;
      leftB[j] = false;
      pairs.push([i, j]);
      i++;
      j++;
    } else if (at(i + 1, j) >= at(i, j + 1)) i++;
    else j++;
  }
  for (const [x, y] of pairs) if (bridges(a, b, leftA, leftB, x, y)) leftA[x] = leftB[y] = true;
  return { leftA, leftB };
}

/** Whether the matched spaces `a[x]` and `b[y]` stand between two left-out tokens on each side: one band across them, not two. */
function bridges(a: readonly string[], b: readonly string[], leftA: readonly boolean[], leftB: readonly boolean[], x: number, y: number) {
  return (
    SPACES.includes(a[x]?.charAt(0) ?? 'x') &&
    leftA[x - 1] === true &&
    leftA[x + 1] === true &&
    leftB[y - 1] === true &&
    leftB[y + 1] === true
  );
}

/**
 * `tokens` as segments, each lit where its token is left out, side by side tokens of one state joined into one segment.
 * @param tokens The tokens of a line.
 * @param left Whether each token is left out, as `leftOver` gives it.
 */
export function segmentsOf(tokens: readonly string[], left: readonly boolean[]) {
  const words: { text: string; changed: boolean }[] = [];
  tokens.forEach((token, at) => {
    const changed = left[at] === true;
    const last = words.at(-1);
    if (last !== undefined && last.changed === changed) last.text += token;
    else words.push({ text: token, changed });
  });
  return words;
}

/** A hunk header, `@@ -a,b +c,d @@`: where its old side and its new side open, and how many lines each holds (one where none is said). */
const HUNK = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/;

/**
 * Where a hunk's old side and new side open and how many lines each holds, off its header; null where the header says none.
 * @param line A hunk's header.
 */
export function hunkOf(line: string) {
  const found = HUNK.exec(line);
  if (found === null) return null;
  const [was, count, now, counted] = [found[1], found[2], found[3], found[4]].map((digits) => (digits === undefined ? 1 : Number(digits)));
  const small = (n: number | undefined) => n !== undefined && n < 1_000_000_000;
  return small(was) && small(count) && small(now) && small(counted) ? { was, count, now, counted } : null;
}
