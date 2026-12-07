/**
 * How wide the runs table's graph column is (`graphColumn`, src/lib/graphMark.ts, read by `FlightTable` in
 * src/components/run/FlightTable.tsx): every row draws its run's graph at S whole, never folded and never scrolled inside its box, and
 * the columns line up down the list. So the column is as wide as the widest graph of the table, and never narrower than the floor the
 * design gives it (about 440 px, the runs row of 6 Dec): one wide graph widens the column for every row.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** The widest a graph or a column is, in pixels: far past any window, so a sum of them never rounds. */
const FAR = 1_000_000;

/** Whether `n` is a width a graph or a column can be: a whole number of pixels, from none to `FAR`. */
const aWidth = (n: number) => Number.isInteger(n) && n >= 0 && n <= FAR;

const graphColumnSpec = spec<(floor: number, widths: readonly number[]) => number>({
  /** The caller hands the design's floor and each row's graph width at S (`markLayout`'s `width`), each a whole number of pixels. */
  requires: ({ input: [floor, widths] }) => aWidth(floor) && widths.every(aWidth),
  ensures: {
    neverUnderTheFloor: {
      description: 'The column is never narrower than the floor the design gives it, whatever its graphs',
      condition: ({ input: [floor], output }) => output >= floor,
    },
    everyGraphWhole: {
      description: 'Every graph of the table fits the column whole: none is cut or scrolled inside its row',
      condition: ({ input: [, widths], output }) => widths.every((width) => output >= width),
    },
    noWiderThanItsWidestGraph: {
      description: 'The column is the floor, or exactly as wide as its widest graph: it takes no room no graph needs',
      condition: ({ input: [floor, widths], output }) => output === floor || widths.some((width) => width === output),
    },
  },
});

/** `graphColumn`'s type, which src/lib/graphMark.ts takes. */
export type GraphColumnOf = Implementation<typeof graphColumnSpec>;
