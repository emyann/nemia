/**
 * The board's tabs that a recipe draws otherwise than the kit: a page's section chips (`chipTabsRecipe`) and a strip that scrolls
 * (`stripTabsRecipe`).
 */
import { extendTabsRecipe } from 'ui/ds/components/Tabs';

declare module 'ui/ds/components/Tabs' {
  interface TabsVariants {
    chips: true;
  }
}

/** The section chip's cut, its top right corner alone, as `CutTag` cuts it. */
const CUT = '[clip-path:polygon(0_0,calc(100%-7px)_0,100%_7px,100%_100%,0_100%)]';

/** The fill and the ink turning over as a tab opens or closes, at once under reduced motion. */
const TURNS = 'transition-colors duration-short-4 ease-standard motion-reduce:transition-none';

/**
 * Tabs drawn as a page's section chips: the kit's recipe with one variant more, `chips`, which `SectionTabs` alone gives its tabs
 * (`DESIGN.md`, *Selection*). Each tab is a count chip, 32 px tall with its top right corner cut, in a 48 px target; the open one is filled
 * with the section head's light grey and the closed one with a control's quiet fill. The fill says which is open, so no line is drawn
 * under the row. The cut is on the chip's own layers: on the tab it would cut the focus ring and the target.
 */
export const chipTabsRecipe = extendTabsRecipe({
  variants: {
    variant: {
      chips: {
        list: 'w-auto gap-2.5 after:hidden',
        tab: "h-8 min-h-8 px-0 outline-offset-2 before:absolute before:inset-x-0 before:-inset-y-2 before:content-['']",
        content: `h-8 items-center bg-surface-container-highest px-3 ${CUT} ${TURNS}`,
        labelRow: 'py-0',
        label: `text-on-surface-variant ${TURNS}`,
        stateLayer: `z-10 bg-on-surface ${CUT}`,
        indicator: 'hidden',
        panel: 'pt-3.5 pb-0',
      },
    },
  },
  compoundVariants: [
    {
      variant: 'chips',
      selection: 'selected',
      class: { content: 'bg-inverse-surface', label: 'text-inverse-on-surface', stateLayer: 'bg-inverse-on-surface' },
    },
    { variant: 'chips', isScrollable: false, class: { tab: 'flex-none' } },
  ],
});

/**
 * The tabs of `StripTabList`: the kit's look, the line under the open tab laid over its place rather than in it. That line starts as wide
 * as the tab it comes from, which would widen its new tab for a frame, and so what the strip holds. It stands under the focus ring, as
 * the kit's does.
 */
export const stripTabsRecipe = extendTabsRecipe({
  slots: { content: 'relative', indicator: 'absolute bottom-0 left-0 -z-1' },
});
