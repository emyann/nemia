/**
 * What is drawn beside a view's box (`previewStandOf`, src/lib/viewPreview.ts), on the step's and the agent's form: the view filled by
 * the api's preview (`POST /api/view-previews`).
 *
 * The preview is asked only once the save's dry run finds the draft as it is now clean, since that answer holds the fields the view is
 * filled from. So a drawing is of the text as it is now, or it is the last good one: kept while the next is on its way, and said to be old
 * once the text as it is now draws none.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/**
 * What the drawing is told: whether the box holds a view; the dry run of the draft as it is now (`out` until it answers, `stopped` where
 * it refuses the draft or did not judge it); the preview of that draft (`out` until it answers, `stopped` where it refuses it or did not
 * come); and whether an earlier preview left a drawing.
 */
export type PreviewAsked = {
  readonly written: boolean;
  readonly check: 'out' | 'clean' | 'stopped';
  readonly preview: 'out' | 'drawn' | 'stopped';
  readonly kept: boolean;
};

/**
 * What stands beside the box: nothing (`none`), the wait for a first drawing (`first`), the drawing of the text as it is now (`now`), the
 * last good one while the next is on its way (`kept`), or the last good one of a text that no longer draws (`old`).
 */
export type PreviewStand = 'none' | 'first' | 'now' | 'kept' | 'old';

/** Whether the draft as it is now has its drawing. */
const drawsNow = (asked: PreviewAsked) => asked.check === 'clean' && asked.preview === 'drawn';

/** Whether an answer about the draft as it is now is still on its way: a check that stopped asks for no preview. */
const onItsWay = (asked: PreviewAsked) => asked.check === 'out' || (asked.check === 'clean' && asked.preview === 'out');

const previewStandSpec = spec<(asked: PreviewAsked) => PreviewStand>({
  ensures: {
    emptyDrawsNothing: {
      description: 'A box that holds no view has nothing drawn beside it, whatever was drawn before',
      condition: ({ input: [asked], output }) => asked.written || output === 'none',
    },
    nowOnlyWhenItIs: {
      description: 'A drawing is said to be of the text as it is now exactly where the dry run is clean and the preview drew it',
      condition: ({ input: [asked], output }) => (output === 'now') === (asked.written && drawsNow(asked)),
    },
    keptWhileTheNextComes: {
      description: 'The last good drawing stays exactly while an answer about the text as it is now is on its way',
      condition: ({ input: [asked], output }) => (output === 'kept') === (asked.written && asked.kept && onItsWay(asked)),
    },
    oldOnceItDrawsNoMore: {
      description: 'The last good drawing is said to be old exactly where the text as it is now was answered and draws none',
      condition: ({ input: [asked], output }) =>
        (output === 'old') === (asked.written && asked.kept && !onItsWay(asked) && !drawsNow(asked)),
    },
    firstWaits: {
      description: 'A wait is drawn exactly where the first drawing is on its way',
      condition: ({ input: [asked], output }) => (output === 'first') === (asked.written && !asked.kept && onItsWay(asked)),
    },
  },
});

/** `previewStandOf`'s type, which `src/lib/viewPreview.ts` takes: what is drawn beside a view's box. */
export type PreviewStandOf = Implementation<typeof previewStandSpec>;
