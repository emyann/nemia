/**
 * The files strip's carousel: the kit's recipe with square plates that draw their own ground, edge and cut (`FileStrip`), so the item has
 * no ground, no shadow under the pointer and no state layer, which would tint a picture. `FileStrip` alone gives it.
 */
import { extendCarouselRecipe } from '@/components/ui/ds/components/Carousel';

export const stripRecipe = extendCarouselRecipe({
  slots: {
    container: 'overflow-visible rounded-none bg-transparent data-hovered:shadow-none',
    stateLayer: 'hidden',
  },
});
