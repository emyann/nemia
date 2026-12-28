/**
 * How the board draws what grows in place (`DESIGN.md`, *The floating layer*), given to the kit by `MotionRoot`: a FAB, the surface a
 * FAB or a button grows into, and the menu a FAB opens. Their cuts are corners drawn with a bevel, not the look's clip (`cut.ts`): the kit grows the surface from its
 * button's computed corners, ground and shadow, which a clip is no part of, and a clip would take the focus ring off the corner. A browser
 * with no `corner-shape` draws them square.
 */
import { extendButtonRecipe } from '@/components/ui/ds/components/Button';
import { extendFabMenuRecipe } from '@/components/ui/ds/components/FabMenu';
import { extendGrowSurfaceRecipe } from '@/components/ui/ds/components/GrowSurface';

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

/**
 * The board's FAB menu: its button cut as the FAB is, open too, and its items on the grown plate's neutral ground, in the FAB's capitals,
 * so the button alone is the filled action. The kit's bounce is replaced for the whole menu by a curve that passes no end.
 */
export const fabMenuCutRecipe = extendFabMenuRecipe({
  slots: {
    base: '[--md-sys-motion-easing-expressive-fast-spatial:var(--md-sys-motion-easing-emphasized-decelerate)]',
    fab: 'hover:shadow-elevation-3',
    item: 'shadow-elevation-3 hover:shadow-elevation-3',
    label: 'text-label-large font-label-large uppercase',
  },
  variants: {
    color: {
      primary: {
        fab: 'bg-primary text-on-primary',
        fabStateLayer: 'bg-on-primary',
        item: 'bg-surface-container-high text-on-surface',
        itemStateLayer: 'bg-on-surface',
      },
    },
    shape: {
      round: {
        fab: 'rounded-none [corner-shape:bevel] supports-[corner-shape:bevel]:rounded-tr-[16px]',
        item: 'rounded-none [corner-shape:bevel] supports-[corner-shape:bevel]:rounded-tr-[12px]',
      },
    },
  },
});
