/**
 * The meanings as colours of the kit's `Tag`, given to the kit by `MotionRoot`: a tag in a meaning is `<Tag color="alive">`, at the kit
 * tag's own size and in its label type. Each hue of `ui/facts/meaning` is one entry, which sets the measures every variant reads. `ink`
 * is the board's one variant: the hue's ink with no ground and no border, for a tag whose cut draws its edge (`CutTag`'s `edge`), since
 * the kit's `outlined` keeps a border in its width.
 */
import { extendTagRecipe } from 'ui/ds/components/Tag';
import type { Hue } from 'ui/facts/meaning';

declare module 'ui/ds/components/Tag' {
  interface TagColors {
    yours: true;
    alive: true;
    failure: true;
    grey: true;
    sage: true;
  }
  interface TagVariants {
    ink: true;
  }
}

/** Each hue's measures: its container and the ink on it, itself and the ink on it, and its ink on the page's ground. */
const HUES = {
  yours:
    '[--tag-tonal:var(--meaning-yours-container)] [--tag-on-tonal:var(--meaning-on-yours-container)] [--tag-filled:var(--meaning-yours)] [--tag-on-filled:var(--meaning-on-yours)] [--tag-on-outline:var(--meaning-yours)]',
  alive:
    '[--tag-tonal:var(--meaning-alive-container)] [--tag-on-tonal:var(--meaning-on-alive-container)] [--tag-filled:var(--meaning-alive)] [--tag-on-filled:var(--meaning-on-alive)] [--tag-on-outline:var(--meaning-alive)]',
  failure:
    '[--tag-tonal:var(--meaning-failure-container)] [--tag-on-tonal:var(--meaning-on-failure-container)] [--tag-filled:var(--meaning-failure)] [--tag-on-filled:var(--meaning-on-failure)] [--tag-on-outline:var(--meaning-failure)]',
  grey: '[--tag-tonal:var(--md-sys-color-surface-container-highest)] [--tag-on-tonal:var(--md-sys-color-on-surface-variant)] [--tag-filled:var(--meaning-rest)] [--tag-on-filled:var(--meaning-on-rest)] [--tag-on-outline:var(--md-sys-color-on-surface-variant)]',
  sage: '[--tag-tonal:var(--md-sys-color-surface-container-highest)] [--tag-on-tonal:var(--md-sys-color-on-surface-variant)] [--tag-filled:var(--meaning-sage)] [--tag-on-filled:var(--meaning-on-sage)] [--tag-on-outline:var(--md-sys-color-on-surface-variant)]',
} satisfies Record<Hue, string>;

/** The board's tag: the kit's, with a colour for each hue and the `ink` variant. */
export const meaningTagRecipe = extendTagRecipe({
  variants: {
    color: HUES,
    variant: { ink: 'text-[color:var(--tag-on-outline,var(--md-sys-color-on-surface-variant))]' },
  },
});
