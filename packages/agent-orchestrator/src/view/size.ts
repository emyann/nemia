/**
 * How large a view may be: the one size a save and a preview take (`VIEW_MOST`, `viewOversize`, proved by
 * `contracts/view-size.contract.ts`), and the refusal of a view a write sends (`sentViewRefusal`). The doors that write ask it, and never
 * the loader: a view on disk, or frozen with a run, is read whatever its size. Pure.
 */
import type { ViewOversizeOf } from '../../contracts/view-size.contract.ts';

/** The most characters a view may be, written as JSON with no spaces between: a file's layout is not counted. */
export const VIEW_MOST = 32_768;

/**
 * Why a view of `size` characters is too large, or null where it is not.
 * @param size The characters of the view, as JSON with no spaces between.
 */
export const viewOversize: ViewOversizeOf = (size) => (size > VIEW_MOST ? { size, most: VIEW_MOST } : null);

/**
 * Whether `value` nests more than `most` lists and objects, read a level at a time, so no depth of it holds the stack.
 * @param value The value, as read from JSON.
 * @param most The most levels it may nest.
 */
export const nestsPast = (value: unknown, most: number) => {
  let level: readonly unknown[] = [value];
  for (let levels = 0; levels <= most; levels += 1) {
    level = level.filter((held) => typeof held === 'object' && held !== null);
    if (level.length === 0) return false;
    level = level.flatMap((held) => Object.values(held as object) as unknown[]);
  }
  return true;
};

/** The view `text` holds as JSON with no spaces between, or undefined where it is no JSON, which the loader refuses. */
const compact = (text: string) => {
  try {
    return JSON.stringify(JSON.parse(text));
  } catch {
    return undefined;
  }
};

/**
 * Why a write may not send the view `text`, said after the view's name, or undefined where it may: it is past the size a view may be, and
 * is not the view already there, which a save sends back as it found it.
 * @param text The text of the view's file, as it was sent.
 * @param held The text of the view already there, or undefined where there is none.
 */
export const sentViewRefusal = (text: string, held: string | undefined) => {
  const sent = compact(text);
  const over = sent === undefined ? null : viewOversize(sent.length);
  if (over === null || (held !== undefined && compact(held) === sent)) return undefined;
  return `is ${over.size} characters as JSON with no spaces, and a view is saved with at most ${over.most}: take nodes out of its \`elements\`, and place a field by name (a child \`field:<name>\`) rather than write its text or its nodes out.`;
};
