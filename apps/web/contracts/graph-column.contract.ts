/**
 * How wide the runs table's graph column is (`graphColumn`, src/lib/graphMark.ts, read by `nowColumnWidth` in
 * src/components/look/Run.tsx): every row draws its run's graph at S whole, never folded and never scrolled inside its box, and the
 * columns line up down the list. So the column is exactly as wide as the widest graph of the table and takes no room none needs: one
 * wide graph widens the column for every row. That it fits every graph is tested (`graphColumnTestedSpec`), the rest proved.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** The widest a graph or a column is, in pixels: far past any window, so a sum of them never rounds. */
const FAR = 1_000_000;

/** Whether `n` is a width a graph or a column can be: a whole number of pixels, from none to `FAR`. */
const aWidth = (n: number) => Number.isInteger(n) && n >= 0 && n <= FAR;

const graphColumnSpec = spec<(widths: readonly number[]) => number>({
  /** The caller hands each row's graph width at S (`markLayout`'s `width`), a whole number of pixels. */
  requires: ({ input: [widths] }) => widths.every(aWidth),
  ensures: {
    noWiderThanItsWidestGraph: {
      description: 'The column is exactly as wide as its widest graph, or none where there is no graph: it takes no room no graph needs',
      condition: ({ input: [widths], output }) => output === 0 || widths.some((width) => width === output),
    },
  },
});

/**
 * The law of `graphColumn` held by a test (apps/web/test/graph-mark.test.ts) and not by the verifier: tsverify 0.10.3 leaves it
 * `bounded` (out of work, 13 s), a bound over every element against the widest found by a search. No function takes an
 * `Implementation` of it; the test runs it on the real function.
 */
export const graphColumnTestedSpec = spec<(widths: readonly number[]) => number>({
  requires: ({ input: [widths] }) => widths.every(aWidth),
  ensures: {
    everyGraphWhole: {
      description: 'Every graph of the table fits the column whole: none is cut or scrolled inside its row',
      condition: ({ input: [widths], output }) => widths.every((width) => output >= width),
    },
  },
});

/** `graphColumn`'s type, which src/lib/graphMark.ts takes. */
export type GraphColumnOf = Implementation<typeof graphColumnSpec>;
