/**
 * Where the Debug panel's full-width graph scrolls to bring its lit state into view (`centredScroll`, src/facts/lifecyclePath.ts, read by
 * `LitInView` in src/components/step/DebugPanel.tsx once down and once across). Drawn at its own size, the graph runs past the sheet on
 * both axes: a lit state already whole inside the view moves nothing, one cut by an edge or out of view is scrolled to and centred, never
 * scrolled before the view's start, and a state not laid out yet (no size) is waited for, since there is nothing to scroll to.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/**
 * A box along one axis of the page, as `getBoundingClientRect` gives it: where it starts (its `top`, or its `left`) and how long it is
 * (its `height`, or its `width`).
 */
export type Span = { readonly start: number; readonly size: number };

/** The farthest a coordinate of the page reaches, in pixels: past it a sum of them would round by more than a pixel. */
const FAR = 10_000_000;

/** Whether `n` is a coordinate of the page: a whole number of pixels, within `FAR` of its origin. */
const onPage = (n: number) => Number.isInteger(n) && n >= -FAR && n <= FAR;

/** Whether `box` lies whole inside `view`, each of its edges at or inside the view's. */
const inside = (view: Span, box: Span) => box.start >= view.start && box.start + box.size <= view.start + view.size;

/** The middle of `span`. */
const middle = (span: Span) => span.start + span.size / 2;

/** Where `box`'s middle stands once a view scrolled `scrolled` along the axis is scrolled to `to` instead. */
const middleAfter = (box: Span, scrolled: number, to: number) => middle(box) - (to - scrolled);

const centredScrollSpec = spec<(view: Span, box: Span, scrolled: number) => number | null | undefined>({
  /** Every caller hands two boxes of the page and the view's scroll along the same axis, which is never before its start. */
  requires: ({ input: [view, box, scrolled] }) =>
    onPage(view.start) &&
    onPage(view.size) &&
    view.size >= 0 &&
    onPage(box.start) &&
    onPage(box.size) &&
    box.size >= 0 &&
    onPage(scrolled) &&
    scrolled >= 0,
  ensures: {
    notLaidOutYet: {
      description: 'A box with no size along the axis is not laid out yet: there is nothing to scroll to, and only then',
      condition: ({ input: [, box], output }) => (output === undefined) === (box.size === 0),
    },
    stillWhileInView: {
      description: 'A box laid out and already whole inside the view moves nothing, and only then',
      condition: ({ input: [view, box], output }) => box.size === 0 || (output === null) === inside(view, box),
    },
    neverBeforeTheStart: {
      description: 'A scroll is never before the view’s start',
      condition: ({ output }) => output === null || output === undefined || output >= 0,
    },
    centred: {
      description: 'Scrolled to, the box’s middle stands at the view’s middle, to a pixel, unless the view is held at its start',
      condition: ({ input: [view, box, scrolled], output }) =>
        output === null ||
        output === undefined ||
        output === 0 ||
        (2 * (box.start - (output - scrolled)) + box.size - (2 * view.start + view.size) <= 2 &&
          2 * (box.start - (output - scrolled)) + box.size - (2 * view.start + view.size) >= -2),
    },
    heldAtTheStartOnlyBeforeIt: {
      description: 'A view is held at its start only where centring the box would scroll before it',
      condition: ({ input: [view, box, scrolled], output }) => output !== 0 || middleAfter(box, scrolled, 0) <= middle(view) + 1,
    },
  },
});

/** `centredScroll`'s type, which src/facts/lifecyclePath.ts takes. */
export type CentredScroll = Implementation<typeof centredScrollSpec>;
