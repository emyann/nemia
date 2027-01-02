import { extendDialogContentRecipe } from 'ui/ds/components/DialogContent';
import { extendGrowSurfaceRecipe } from 'ui/ds/components/GrowSurface';

/** The frame's edge, ground and cut corner, on what the kit grows: the dialog's panel, and the grown surface. */
const FRAME =
  'border border-outline bg-surface-container-low shadow-none [corner-shape:bevel] supports-[corner-shape:bevel]:rounded-tr-[18px]';

/**
 * The black screen in the frame. The dialog paints it once behind its rows, as its panel's `before`; the grown surface paints it on what it
 * holds, its head, with the cut corner, and the box under it. Tailwind reads each class whole, so the two are written out, side by side.
 */
const SCREEN = {
  before: [
    'before:border before:border-outline-variant before:bg-background',
    'before:[corner-shape:bevel] supports-[corner-shape:bevel]:before:rounded-tr-[11px]',
  ].join(' '),
  head: 'border border-b-0 border-outline-variant bg-background [corner-shape:bevel] supports-[corner-shape:bevel]:rounded-tr-[11px]',
  box: 'border border-t-0 border-outline-variant bg-background',
};

/** The title's type, and where it stands until the second beat moves it. */
const TITLE = [
  'm-0 font-plain text-[20px] leading-[26px] font-semibold tracking-normal break-words',
  'motion-safe:group-not-data-settled/dialog:group-data-[mark-way=title]/dialog:translate-x-[30px]',
].join(' ');

/**
 * The frame of the board's one dialog (`DESIGN.md`, *The dialog*), as the kit's dialog content is restyled by it: a grid whose first three
 * rows, the title, the question and what the dialog holds, stand on a black screen (`before`), and whose last is the deck. Its corner is a
 * bevel and not the look's clip, since the kit grows the panel from the first ground it paints, with that ground's own corner. It is given
 * by `CutDialog` alone, which fills the deck. A browser with no `corner-shape` draws both corners square.
 */
export const cutDialogRecipe = extendDialogContentRecipe({
  slots: {
    base: [
      'grid max-h-[calc(100dvh-2rem)] max-w-none min-w-0 grid-cols-[minmax(0,1fr)] grid-rows-[auto_auto_minmax(0,1fr)_auto] overflow-visible',
      FRAME,
      'p-[7px] [--frame-edge:1px] [--md3-field-notch:var(--md-sys-color-background)]',
      'before:col-start-1 before:row-start-1 before:row-end-4 before:min-h-28',
      SCREEN.before,
    ].join(' '),
    header: 'col-start-1 row-start-1 mb-0 min-w-0 px-[22px] pt-5',
    title: [
      TITLE,
      'motion-safe:group-data-settled/dialog:transition-[translate] motion-safe:group-data-settled/dialog:duration-[320ms]',
      'motion-safe:group-data-settled/dialog:ease-emphasized-decelerate',
    ].join(' '),
    supportingText: 'col-start-1 row-start-2 m-0 min-w-0 px-[22px] pt-2 wrap-anywhere nth-last-2:pb-5',
    body: 'col-start-1 row-start-3 m-px min-h-0 min-w-0 overflow-y-auto px-[21px] pt-3.5 pb-5',
    actions: 'col-start-1 row-start-4 mt-0 block min-w-0 space-x-0 pt-2',
  },
});

/** How the grown screen's head comes and goes: as the kit's content does, in over the second half of the way in, out over the first. */
const FADES = [
  'motion-safe:group-data-morph/grow:[transition:opacity_calc(var(--md3-duration-medium-2)*0.5)_linear_calc(var(--md3-duration-medium-2)*0.5)]',
  'motion-safe:group-data-morph/grow:group-data-entering/grow:[transition:none]',
  'motion-safe:group-data-morph/grow:group-data-entering/grow:opacity-0',
  'motion-safe:group-data-morph/grow:group-data-exiting/grow:[transition:opacity_calc(var(--md3-duration-short-4)*0.5)_linear]',
  'motion-safe:group-data-morph/grow:group-data-exiting/grow:opacity-0',
].join(' ');

/**
 * The same frame on a surface that grows where its button stands (`CutGrow`), as the kit's grown surface is restyled by it. What grows is
 * `surface`, the frame's edge and ground; the black screen is the head and the box that scrolls under it (`GROWN_SCREEN`), one over the
 * other by a pixel so that no seam shows, and comes in with the content: at rest from the start, it would stand past the button. The
 * title comes with its head, so it has no fade of its own. The kit clips the panel's sides, for a head that travels from the button, which
 * this one does not: the clip is lifted, since the ticks stand 4 pixels outside.
 */
export const cutGrowRecipe = extendGrowSurfaceRecipe({
  slots: {
    base: 'p-2 [--frame-edge:0px] [--md3-field-notch:var(--md-sys-color-background)] [&>[role=dialog]]:overflow-visible',
    surface: FRAME,
    body: 'flex min-h-0 flex-col overflow-visible p-0',
  },
  compoundVariants: [
    {
      head: 'title',
      class: {
        head: ['block min-h-0 px-[21px] pt-[19px]', SCREEN.head, FADES].join(' '),
        title: [
          TITLE,
          'motion-safe:group-data-morph/grow:group-data-settled/dialog:[transition:translate_320ms_var(--md-sys-motion-easing-emphasized-decelerate)]',
          'motion-safe:group-data-morph/grow:group-data-entering/grow:opacity-100',
          'motion-safe:group-data-morph/grow:group-data-exiting/grow:opacity-100',
        ].join(' '),
      },
    },
  ],
});

/** The box of a grown surface's screen that scrolls, under its title. */
export const GROWN_SCREEN = `-mt-px min-h-0 min-w-0 overflow-y-auto px-[21px] pt-[15px] pb-5 ${SCREEN.box}`;
