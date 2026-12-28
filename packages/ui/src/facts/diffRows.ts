/**
 * What the board decides of a diff before the look's `DiffLines` draws it: the words that changed inside a changed line (`wordMarks`),
 * each removed line paired with the added line that replaced it (`markedRows`), and a file's unified diff as numbered rows with its
 * mark taken out of its text (`unifiedRows`, the run gate's diff). Proved by `contracts/diff-rows.contract.ts`, on the token work of
 * `src/facts/diffWords.ts` that contract declares. Pure.
 */
import type { DiffRow, MarkedRowsOf, Segment, UnifiedRowsOf, WordMarksOf } from '../../contracts/diff-rows.contract.ts';

export type { DiffRow } from '../../contracts/diff-rows.contract.ts';
import { hunkOf, leftOver, segmentsOf, tokensOf } from './diffWords.ts';

/** `text` whole, lit nowhere: no segment where it is empty. */
const plain = (text: string) => (text === '' ? [] : [{ text, changed: false } satisfies Segment]);

/** The text a row's segments spell. */
const spelled = (words: readonly Segment[]) => words.map((word) => word.text).join('');

/**
 * The two sides of a changed line, the words each leaves out of what they share lit: runs of letters and digits, of spaces, and single
 * other characters, the fewest left out, side by side ones as one band. A pair whose shared text is under half of the longer line, or
 * that shares no character, lights nothing, so a rewritten line is left to its band.
 * @param was The old line.
 * @param now The new line.
 */
export const wordMarks: WordMarksOf = (was: string, now: string) => {
  if (was === now || was === '' || now === '') return { was: plain(was), now: plain(now) };
  const a = tokensOf(was);
  const b = tokensOf(now);
  const { leftA, leftB } = leftOver(a, b);
  const shared = a.filter((_, at) => leftA.at(at) === false).join('').length;
  if (shared === 0 || shared * 2 < Math.max(was.length, now.length)) return { was: plain(was), now: plain(now) };
  return { was: segmentsOf(a, leftA), now: segmentsOf(b, leftB) };
};

/** `out` with the rows `gone` and `came` of `rows`, a removed line and the added line that replaced it, lit where they differ. */
function lit(out: DiffRow[], rows: readonly DiffRow[], gone: number, came: number) {
  const was = rows.at(gone);
  const now = rows.at(came);
  if (was === undefined || now === undefined) return;
  const marks = wordMarks(spelled(was.words), spelled(now.words));
  out[gone] = { kind: was.kind, was: was.was, now: was.now, words: marks.was };
  out[came] = { kind: now.kind, was: now.was, now: now.now, words: marks.now };
}

/**
 * Each run of removed rows paired, one to one in order, with the run of added rows that follows it, and each pair's words lit
 * (`wordMarks`). A row left unpaired, and every other kind, lights nothing.
 * @param rows The rows of a diff, none of them lit.
 */
export const markedRows: MarkedRowsOf = (rows: readonly DiffRow[]) => {
  const out = [...rows];
  let start = 0;
  let end = 0;
  let after = false;
  rows.forEach((row, at) => {
    if (row.kind === 'removed') {
      if (!after || end !== at) start = at;
      end = at + 1;
      after = true;
    } else if (row.kind === 'added' && after) {
      if (start + (at - end) < end) lit(out, rows, start + (at - end), at);
    } else after = false;
  });
  return out;
};

/** The row of a line outside a hunk's body: a hunk's header, or a header of the file, each unnumbered. */
const bareRow = (line: string) =>
  ({ kind: line.startsWith('@@') ? 'hunk' : 'meta', was: null, now: null, words: plain(line) }) satisfies DiffRow;

/** How many lines of each side of a hunk a row of each kind uses up: the old side, then the new. */
const EATS = { added: [0, 1], removed: [1, 0], context: [1, 1], bare: [0, 0] } as const;

/**
 * What a line of a diff is by its mark: inside a hunk's body every `+` and `-` line is an added or a removed one, outside it a `+++ `
 * or `--- ` line opens a file's header; a space or an empty line is kept, anything else is no row of the body.
 */
function markOf(line: string, inBody: boolean) {
  const mark = line.charAt(0);
  if (mark === '+' && (inBody || !line.startsWith('+++ '))) return 'added';
  if (mark === '-' && (inBody || !line.startsWith('--- '))) return 'removed';
  return mark === ' ' || line === '' ? 'context' : 'bare';
}

/**
 * A file's unified diff as rows: a header or a `\ No newline` line a meta row, a hunk's header a hunk row that sets the counters and how
 * many lines each side still holds, and each line of a hunk's body a kept, removed or added row with its mark taken out of its text,
 * numbered on the sides it stands on: so a removed `-- note`, written `--- note`, is a removed row, not a header.
 * @param lines The lines of the diff, without their line breaks.
 */
export const unifiedRows: UnifiedRowsOf = (lines: readonly string[]) => {
  const rows: DiffRow[] = [];
  let [was, now, wasLeft, nowLeft] = [1, 1, 0, 0];
  for (const line of lines) {
    const hunk = line.startsWith('@@') ? hunkOf(line) : null;
    if (hunk !== null) [was, now, wasLeft, nowLeft] = [hunk.was, hunk.now, hunk.count, hunk.counted];
    const kind = line.startsWith('@@') || line.startsWith('\\') ? 'bare' : markOf(line, wasLeft > 0 || nowLeft > 0);
    const words = plain(line.slice(1));
    if (kind === 'added') rows.push({ kind, was: null, now: now++, words });
    else if (kind === 'removed') rows.push({ kind, was: was++, now: null, words });
    else if (kind === 'context') rows.push({ kind, was: was++, now: now++, words });
    else rows.push(bareRow(line));
    wasLeft -= EATS[kind][0];
    nowLeft -= EATS[kind][1];
  }
  return rows;
};
