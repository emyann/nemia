/**
 * How the board draws what grows in place (`DESIGN.md`, *The floating layer*), given to the kit by `MotionRoot`: a FAB, and the surface a
 * FAB or a button grows into. Their cuts are corners drawn with a bevel, not the look's clip (`cut.ts`): the kit grows the surface from its
 * button's computed corners, ground and shadow, which a clip is no part of, and a clip would take the focus ring off the corner. A browser
 * with no `corner-shape` draws them square.
 */
import { extendButtonRecipe } from '@/components/ui/ds/components/Button';
import { extendGrowSurfaceRecipe } from '@/components/ui/ds/components/GrowSurface';

/** The board's button: its FAB is cut at the top right, its words in capitals, and keeps one height under the pointer. */
export const growButtonRecipe = extendButtonRecipe({
  variants: { shape: { fab: '[corner-shape:bevel] supports-[corner-shape:bevel]:rounded-tr-[16px]' } },
  compoundVariants: [{ variant: 'fab', class: { base: 'hover:shadow-elevation-3', label: 'uppercase' } }],
});

/**
 * The board's grown surface: from a FAB (`head: 'trigger'`), a plate whose cut is smaller than the FAB's, its title in the FAB's capitals
 * over a hairline; from a button, a question as square as the button. The hairline is the body's edge and not the head's, since the head
 * travels at its full width while the plate is still narrow. That travel starts at the button, past the plate's own edge and the window's,
 * so the dialog clips it sideways, or the window would scroll while the plate grows; the ground and its shadow stand outside the dialog.
 */
export const growPlateRecipe = extendGrowSurfaceRecipe({
  slots: { base: '*:[[role=dialog]]:overflow-x-clip' },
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
