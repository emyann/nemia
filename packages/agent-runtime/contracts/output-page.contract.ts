/**
 * The page of a session's stream a bounded read answers (agent-runtime, src/core/output-page.ts, `outputPageCut`): which of the lines a
 * window of the stream's bytes holds. A stream that never ends (a process kept running) is never read whole: a read takes one window of
 * bytes, ending where the page ends (`back`, the latest lines first) or starting where it starts, and cuts the page out of it. The window
 * is split at its line ends into `held` pieces, the last with no line end where the stream or the window ends inside a line. `cutHead` says
 * the window may begin inside a line, `cutTail` that it ends inside one the stream goes on with. The page is the pieces `[from, to)`; a
 * page is read on from where it ends and back from where it begins, so what the laws keep is that nothing between two pages is lost and
 * that every read gets on. The bytes of a window, and characters cut in two at its ends, are the reader's: a test holds them.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** The window a page is cut from: its pieces, whether it is read back from its end, and which of its ends may fall inside a line. */
export type OutputWindow = {
  readonly held: number;
  readonly back: boolean;
  readonly cutHead: boolean;
  readonly cutTail: boolean;
};

/** The pieces of the window the page holds, from the first (`from`) to just past the last (`to`). */
export type OutputPageCut = { readonly from: number; readonly to: number };

/** How many pieces a page holds. */
const size = (page: OutputPageCut) => page.to - page.from;

/** The pieces of the window that are whole lines, or the stream's own unfinished last one: all but a piece the window itself cut. */
const whole = (w: OutputWindow) => w.held - ((w.back ? w.cutHead : w.cutTail) ? 1 : 0);

const outputPageCutSpec = spec<(window: OutputWindow, limit: number) => OutputPageCut>({
  requires: ({ input: [w, limit] }) => Number.isSafeInteger(w.held) && w.held >= 0 && Number.isSafeInteger(limit) && limit >= 1,
  ensures: {
    staysInTheWindow: {
      description: 'A page holds pieces the window holds, none twice',
      condition: ({ input: [w], output }) => 0 <= output.from && output.from <= output.to && output.to <= w.held,
    },
    noMoreThanAsked: {
      description: 'No page holds more lines than it was asked',
      condition: ({ input: [, limit], output }) => size(output) <= limit,
    },
    aPageBackEndsWhereAsked: {
      description: 'A page read back ends where it was asked to end, so no line is lost between it and the page after',
      condition: ({ input: [w], output }) => !w.back || output.to === w.held,
    },
    aPageOnStartsWhereAsked: {
      description: 'A page read on starts where it was asked to start, so no line is lost between it and the page before',
      condition: ({ input: [w], output }) => w.back || output.from === 0,
    },
    everyReadGetsOn: {
      description: 'A page of a window that holds anything holds something, so a line longer than the window never stops a reader',
      condition: ({ input: [w], output }) => w.held === 0 || size(output) >= 1,
    },
    aLineIsCutOnlyWhereItIsAlone: {
      description: 'A page holds a line the window cut only where the window holds nothing else',
      condition: ({ input: [w], output }) => w.held <= 1 || size(output) <= whole(w),
    },
    fullWhereTheWindowHoldsEnough: {
      description: 'A page holds as many lines as it was asked, unless the window holds fewer whole ones, and then all of those',
      condition: ({ input: [w, limit], output }) => size(output) >= limit || size(output) >= whole(w),
    },
  },
});

/** `outputPageCut`'s type, which `src/core/output-page.ts` takes. */
export type OutputPageCutOf = Implementation<typeof outputPageCutSpec>;
