/**
 * Whether a view is too large to be saved (`viewOversize`, src/view/size.ts), asked of each view a write of an agent or a workflow sends,
 * its dry run included, and of none that is only read: a view already on disk, or frozen with a run, is read whatever its size. The largest
 * view Nemia ships is under 2,000 characters. Pure.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** The most characters a view may be, written as JSON with no spaces between: a file's layout is not counted. */
const VIEW_MOST = 32_768;

/** A view too large: its characters, and the most it may have. */
export type ViewOversize = { readonly size: number; readonly most: number };

const viewOversizeSpec = spec<(size: number) => ViewOversize | null>({
  requires: ({ input: [size] }) => Number.isSafeInteger(size) && size >= 0,
  ensures: {
    refusedPast: {
      description: 'A view past the limit is refused, and the refusal says its size and the limit',
      condition: ({ input: [size], output }) =>
        size <= VIEW_MOST || (output !== null && output.size === size && output.most === VIEW_MOST),
    },
    takenWithin: {
      description: 'A view at the limit or under it is not refused for its size',
      condition: ({ input: [size], output }) => size > VIEW_MOST || output === null,
    },
  },
});

export type ViewOversizeOf = Implementation<typeof viewOversizeSpec>;
