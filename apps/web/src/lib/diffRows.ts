/**
 * What the board decides of a diff before the look's `DiffLines` draws it: the words that changed inside a changed line (`wordMarks`),
 * each removed line paired with the added line that replaced it (`markedRows`), and a file's unified diff as numbered rows with its
 * mark taken out of its text (`unifiedRows`, the run gate's diff). Proved by `contracts/diff-rows.contract.ts`, on the token work of
 * `src/lib/diffWords.ts` that contract declares. Pure.
 */
import type { DiffRow, MarkedRowsOf, Segment, UnifiedRowsOf, WordMarksOf } from '../../contracts/diff-rows.contract.ts';
import { hunkStarts, leftOver, segmentsOf, tokensOf } from './diffWords.ts';

export type { DiffLine, DiffRow, Segment, SetChange, WordMarks } from '../../contracts/diff-rows.contract.ts';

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

/**
 * A file's unified diff as rows: a header or a `\ No newline` line a meta row, a hunk's header a hunk row that sets the counters, and
 * each other line a kept, removed or added row with its mark taken out of its text, numbered on the sides it stands on.
 * @param lines The lines of the diff, without their line breaks.
 */
export const unifiedRows: UnifiedRowsOf = (lines: readonly string[]) => {
  const rows: DiffRow[] = [];
  let was = 1;
  let now = 1;
  for (const line of lines) {
    if (line.startsWith('@@')) {
      const start = hunkStarts(line);
      if (start !== null) {
        was = start[0];
        now = start[1];
      }
      rows.push({ kind: 'hunk', was: null, now: null, words: plain(line) });
    } else if (line.startsWith('+++ ') || line.startsWith('--- ') || line.startsWith('\\'))
      rows.push({ kind: 'meta', was: null, now: null, words: plain(line) });
    else if (line.startsWith('+')) {
      rows.push({ kind: 'added', was: null, now, words: plain(line.slice(1)) });
      now++;
    } else if (line.startsWith('-')) {
      rows.push({ kind: 'removed', was, now: null, words: plain(line.slice(1)) });
      was++;
    } else if (line.startsWith(' ') || line === '') {
      rows.push({ kind: 'context', was, now, words: plain(line.slice(1)) });
      was++;
      now++;
    } else rows.push({ kind: 'meta', was: null, now: null, words: plain(line) });
  }
  return rows;
};
