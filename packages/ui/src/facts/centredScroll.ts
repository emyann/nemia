import type { CentredScroll } from '../../contracts/centred-scroll.contract.ts';

/**
 * Where a scrolling view, scrolled `scrolled` along one axis, must scroll to show a box centred along that axis: `null` when the box
 * already lies whole inside the view, and `undefined` when the box is not laid out yet (no size), so there is nothing to scroll to.
 * @param view The scrolling view's span on the page, in whole pixels: its top and height, or its left and width.
 * @param box The span of the box to show, on the page, along the same axis, in whole pixels.
 * @param scrolled How far the view is scrolled along the axis now, in whole pixels.
 */
export const centredScroll: CentredScroll = (view, box, scrolled) => {
  if (box.size === 0) return undefined;
  if (box.start >= view.start && box.start + box.size <= view.start + view.size) return null;
  return Math.max(0, scrolled + box.start + box.size / 2 - (view.start + view.size / 2));
};
