/**
 * The files strip's carousel: the kit's recipe with square plates that draw their own ground, edge and cut (`FileStrip`), so the item has
 * no ground, no shadow under the pointer and no state layer, which would tint a picture. From 48rem of the frame's container it is a
 * column as tall as its place, that scrolls down. `FileStrip` alone gives it.
 */
import { extendCarouselRecipe } from '../ds/components/Carousel.tsx';

export const stripRecipe = extendCarouselRecipe({
  slots: {
    base: '@3xl/files:h-full',
    scroller: '@3xl/files:h-full @3xl/files:overflow-x-hidden @3xl/files:overflow-y-auto',
    frame: '@3xl/files:w-full',
    layer: '@3xl/files:flex-col',
    container: 'overflow-visible bg-transparent data-hovered:shadow-none',
    stateLayer: 'hidden',
  },
});
