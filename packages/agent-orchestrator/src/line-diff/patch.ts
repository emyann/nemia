/**
 * The unified diff of a text (`patchOf`): hunks with three lines of context and no file header, over the line diff (`diff2Lines`). An
 * entry of the audit log keeps one of a file, and a session is told its factory's changed rules by one (`rulesWords`). Pure.
 */
import { diff2Lines, linesOf } from './line-diff.ts';

/** How many unchanged lines a hunk shows on each side of a change. */
const CONTEXT = 3;

/** The most lines of a file that is diffed: the line diff's table grows with both sides. */
const LINES_MOST = 2_000;

/** The most lines a diff keeps. */
const DIFF_MOST = 200;

/** A line of a diff: its mark (kept, removed, added) and its text, its newline with it. */
type Row = { readonly mark: ' ' | '-' | '+'; readonly text: string };

/** `lines`, each marked `mark`. */
const marked = (mark: Row['mark'], lines: readonly string[]) => lines.map((text) => ({ mark, text }) satisfies Row);

/** Every line of both sides, in order, each marked. */
const rowsOf = (was: readonly string[], now: readonly string[]) =>
  diff2Lines(was, now).flatMap((part) =>
    'clean' in part ? marked(' ', part.clean) : [...marked('-', part.conflict.ours), ...marked('+', part.conflict.theirs)],
  );

/**
 * The stretches of `rows` a hunk shows, each from its first row to the one past its last: every change and its context, joined where they
 * touch.
 */
const stretches = (rows: readonly Row[]) => {
  const out: { from: number; to: number }[] = [];
  for (const [at, row] of rows.entries()) {
    if (row.mark === ' ') continue;
    const from = Math.max(0, at - CONTEXT);
    const to = Math.min(rows.length, at + CONTEXT + 1);
    const last = out.at(-1);
    if (last !== undefined && from <= last.to) last.to = to;
    else out.push({ from, to });
  }
  return out;
};

/** One side's range in a hunk's header: a side with no line is named by the line before it, as `diff -u` does. */
const rangeOf = (before: number, count: number) => `${count === 0 ? before : before + 1},${count}`;

/** The lines a row is written as: itself, and the mark of a last line with no newline. */
const written = ({ mark, text }: Row) =>
  text.endsWith('\n') ? [`${mark}${text.slice(0, -1)}`] : [`${mark}${text}`, '\\ No newline at end of file'];

/**
 * What changed from `was` to `now`: the lines added and removed, and the unified diff, cut at `DIFF_MOST` lines (`cut`). Null where a
 * side is over `LINES_MOST` lines.
 * @param was The file's text before, empty for a file that was not there.
 * @param now The file's text after, empty for a file that is gone.
 */
export function patchOf(was: string, now: string) {
  const [before, after] = [linesOf(was), linesOf(now)];
  if (before.length > LINES_MOST || after.length > LINES_MOST) return null;
  const rows = rowsOf(before, after);
  const countIn = (from: number, to: number, mark: Row['mark']) => rows.slice(from, to).filter((row) => row.mark === mark).length;
  const lines = stretches(rows).flatMap(({ from, to }) => {
    const kept = countIn(0, from, ' ');
    const inside = countIn(from, to, ' ');
    const old = rangeOf(kept + countIn(0, from, '-'), inside + countIn(from, to, '-'));
    const fresh = rangeOf(kept + countIn(0, from, '+'), inside + countIn(from, to, '+'));
    return [`@@ -${old} +${fresh} @@`, ...rows.slice(from, to).flatMap(written)];
  });
  return {
    added: countIn(0, rows.length, '+'),
    removed: countIn(0, rows.length, '-'),
    diff: lines.slice(0, DIFF_MOST).join('\n'),
    cut: lines.length > DIFF_MOST,
  };
}
