/**
 * The choice's own button: the kit's recipe with one variant more, `choice`, which `ChoiceGroup` alone gives its buttons
 * (`DESIGN.md`, *Choices*). Its ground is a layer under its words, clipped to `--choice-shape`, which the part sets: a clip on the button
 * itself would cut its focus ring and its 48 px target. The state layer takes the same clip.
 */
import { extendButtonRecipe } from '@/components/ui/ds/components/Button';

declare module '@/components/ui/ds/components/Button' {
  interface ButtonVariants {
    choice: true;
  }
}

/** The ground's layer: under the words, inside the button's own stack, turning over in 200 ms, at once under reduced motion; the
 *  one in focus over its neighbours, 2 px away, so its ring is whole. */
const GROUND = [
  'isolate bg-transparent text-on-surface whitespace-nowrap data-focus-visible:z-10',
  "after:pointer-events-none after:absolute after:inset-0 after:-z-10 after:content-[''] after:[clip-path:var(--choice-shape)]",
  'after:bg-surface-container-highest after:transition-[background-color,clip-path] after:duration-short-4 after:ease-standard',
  'motion-reduce:after:transition-none',
].join(' ');

export const choiceRecipe = extendButtonRecipe({
  variants: {
    variant: { choice: { base: GROUND, stateLayer: 'bg-on-surface [clip-path:var(--choice-shape)]' } },
  },
  compoundVariants: [
    { variant: 'choice', selection: 'selected', class: { base: 'text-background after:bg-on-surface', stateLayer: 'bg-background' } },
    { variant: 'choice', isDisabled: true, class: { base: 'bg-transparent text-on-surface/38 after:bg-on-surface/12' } },
  ],
});
