/**
 * How the board draws what grows in place (`DESIGN.md`, *The floating layer*), given to the kit by `MotionRoot`: a FAB, the surface a FAB
 * or a button grows into, and the menu a FAB opens, the board's one FAB menu. Their cuts are corners drawn with a bevel, not the look's
 * clip (`cut.ts`): the kit grows the surface from its button's computed corners, ground and shadow, which a clip is no part of, and a clip
 * would take the focus ring off the corner. A browser with no `corner-shape` draws them square.
 */
import { extendButtonRecipe } from 'ui/ds/components/Button';
import { extendFabMenuRecipe } from 'ui/ds/components/FabMenu';
import { extendGrowSurfaceRecipe } from 'ui/ds/components/GrowSurface';

/** The board's button: its FAB is cut at the top right, its words in capitals, and keeps one height under the pointer. */
export const growButtonRecipe = extendButtonRecipe({
  variants: { shape: { fab: '[corner-shape:bevel] supports-[corner-shape:bevel]:rounded-tr-[16px]' } },
  compoundVariants: [{ variant: 'fab', class: { base: 'hover:shadow-elevation-3', label: 'uppercase' } }],
});

/**
 * The board's grown surface: from a FAB (`head: 'trigger'`), a plate whose cut is smaller than the FAB's, its title in the FAB's capitals
 * over a hairline; from a button, a question as square as the button. The hairline is the body's edge and not the head's, since the head
 * travels at its full width while the plate is still narrow.
 */
export const growPlateRecipe = extendGrowSurfaceRecipe({
  compoundVariants: [
    {
      head: 'trigger',
      class: {
        surface: '[corner-shape:bevel] supports-[corner-shape:bevel]:rounded-tr-[12px]',
        title: 'uppercase',
        body: 'border-t border-outline-variant pt-4',
      },
    },
  ],
});

/** An item's words in the label role the FAB's are in: the kit sets them in `title-medium`, whose values are the label's on an item. */
const WORDS = [
  '[--md-sys-typescale-title-medium-font:var(--md-sys-typescale-label-large-font)]',
  '[--md-sys-typescale-title-medium-size:var(--md-sys-typescale-label-large-size)]',
  '[--md-sys-typescale-title-medium-line-height:var(--md-sys-typescale-label-large-line-height)]',
  '[--md-sys-typescale-title-medium-tracking:var(--md-sys-typescale-label-large-tracking)]',
  '[--md-sys-typescale-title-medium-weight:var(--md-sys-typescale-label-large-weight)]',
].join(' ');

/** An item's number, 01 nearest the button: a cell before its icon, yellow under the pointer, and said to no screen reader. */
const NUMBER = [
  '[counter-reset:fab-menu-item_calc(var(--fab-menu-index)_+_1)] after:content-[counter(fab-menu-item,decimal-leading-zero)_/_""]',
  'after:relative after:-order-1 after:flex after:h-full after:w-10 after:items-center after:justify-center',
  'after:border-e after:border-outline-variant after:text-on-surface-variant',
  'after:font-mono after:text-(length:--md-sys-typescale-body-small-size) after:font-normal after:tracking-normal',
  'after:[corner-shape:bevel] supports-[corner-shape:bevel]:after:rounded-bl-[8px]',
  'after:transition-colors after:duration-short-2 after:ease-standard motion-reduce:after:transition-none',
  'hover:after:border-yours hover:after:bg-yours hover:after:text-on-yours',
].join(' ');

/**
 * An item's part of the trace: a line down to the button (`before`) and a tick from the item to it (`after`). Its height is half an item
 * and the gap over the button, then an item and its gap for each one under it, so the lines of all the items lie on one another.
 */
const TRACE = [
  'absolute start-full top-1/2 h-[calc(2.125rem+var(--fab-menu-index)*3.25rem)] w-4',
  'before:absolute before:end-0 before:-top-2 before:bottom-0 before:w-px before:origin-bottom before:bg-outline',
  'after:absolute after:inset-x-0 after:top-0 after:h-px after:origin-right after:bg-outline',
].join(' ');

/** How the trace is drawn: its line upward, in the item's turn, then its tick; and back. */
const TRACED = [
  'before:transition-[scale] before:duration-short-4 before:ease-emphasized-decelerate motion-reduce:before:transition-none',
  'before:delay-[calc(var(--md3-duration-short-2)*var(--fab-menu-rank))]',
  'after:transition-[scale] after:duration-short-3 after:ease-emphasized-decelerate motion-reduce:after:transition-none',
  'after:delay-[calc(var(--md3-duration-short-2)*(var(--fab-menu-rank)_+_1))]',
  'motion-safe:data-exiting:before:scale-y-0 motion-safe:data-exiting:after:scale-x-0 motion-safe:data-exiting:after:delay-0',
].join(' ');

/**
 * The board's FAB menu (`DESIGN.md`, *The floating layer*): its items are plates on the grown plate's neutral ground, cut at the top right
 * and notched at the bottom left, each numbered and wired to the button by a hairline trace. Open, the button is a square in ink, since to
 * close is not the person's move. The items slide in from the right as the trace is drawn up to them, and the kit's bounce is replaced for
 * the whole menu by a curve that passes no end.
 */
export const fabMenuCutRecipe = extendFabMenuRecipe({
  slots: {
    base: 'gap-3 [--md-sys-motion-easing-expressive-fast-spatial:var(--md-sys-motion-easing-emphasized-decelerate)]',
    fab: 'hover:shadow-elevation-3',
    list: 'gap-2 pe-11',
    connector: TRACE,
    item: `h-11 gap-3 ps-0 pe-6 ${WORDS} ${NUMBER} shadow-elevation-3 hover:shadow-elevation-3`,
    icon: '[&>svg]:size-4',
    label: 'uppercase',
  },
  variants: {
    shape: {
      round: {
        fab: '[corner-shape:bevel] supports-[corner-shape:bevel]:rounded-tr-[16px]',
        item: '[corner-shape:bevel] supports-[corner-shape:bevel]:rounded-tr-[12px] supports-[corner-shape:bevel]:rounded-bl-[8px]',
      },
    },
  },
  compoundVariants: [
    { color: 'primary', class: { item: 'bg-surface-container-high text-on-surface', itemStateLayer: 'bg-on-surface' } },
    {
      state: 'open',
      class: { fab: 'bg-on-surface text-background supports-[corner-shape:bevel]:rounded-tr-[0px]', fabStateLayer: 'bg-background' },
    },
    {
      motion: 'grow',
      class: {
        fab: 'transition-[width,height,border-radius,box-shadow,scale,background-color,color]',
        connector: TRACED,
        item: 'motion-safe:data-exiting:translate-x-4 motion-safe:data-exiting:translate-y-0',
      },
    },
    {
      motion: 'grow',
      enters: true,
      class: {
        connector: 'motion-safe:starting:before:scale-y-0 motion-safe:starting:after:scale-x-0',
        item: 'motion-safe:starting:translate-x-4 motion-safe:starting:translate-y-0',
      },
    },
  ],
});
