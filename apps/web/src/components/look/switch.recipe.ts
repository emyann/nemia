/**
 * How the board draws every switch (`DESIGN.md`, *The switch*), given to the kit by `MotionRoot`: a plate that says On or Off in a cell.
 * With its label after it (`labelPosition="end"`) the whole switch is the plate; in a settings row (`"start"`) the cell alone is. On, the
 * cell turns over to ink, the plate's cut opens at its top right and three ticks step out from its other corners. The word is drawn and
 * never read out: its text for a screen reader is empty, since the switch says its own state. The plate is two clipped layers under the
 * words, its line and its ground, so the clip takes nothing off the focus ring, the ticks or the press target.
 */
import { focusRing } from '@/components/ui/ds';
import { extendSwitchRecipe } from '@/components/ui/ds/components/Switch';

/** What the parts read, set on the switch: its ink, its line and its ground by its state, the cut's shape, the ticks and their curve. */
const VALUES = [
  '[--plate-ink:var(--md-sys-color-on-surface)] [--plate-cut:0px] [--plate-snap:cubic-bezier(.34,1.45,.5,1)]',
  '[--plate-shape:polygon(0_0,calc(100%-var(--plate-cut))_0,100%_var(--plate-cut),100%_100%,0_100%)]',
  '[--plate-across:linear-gradient(var(--plate-ink),var(--plate-ink))] [--plate-ticks:var(--plate-across)_0_0/8px_1.5px_no-repeat,var(--plate-across)_0_0/1.5px_8px_no-repeat,var(--plate-across)_0_100%/8px_1.5px_no-repeat,var(--plate-across)_0_100%/1.5px_8px_no-repeat,var(--plate-across)_100%_100%/8px_1.5px_no-repeat,var(--plate-across)_100%_100%/1.5px_8px_no-repeat]',
  'data-hovered:[--plate-ground:var(--md-sys-color-surface-container-highest)] data-pressed:[--plate-ground:var(--md-sys-color-outline-variant)]',
  'data-disabled:[--plate-ink:color-mix(in_srgb,var(--md-sys-color-on-surface)_38%,var(--md-sys-color-background))]',
].join(' ');

/** The word in the cell, whichever it is. */
const WORD =
  'after:font-mono after:text-[11px] after:leading-none after:font-medium after:transition-[color] after:duration-short-3 after:ease-linear motion-reduce:after:transition-none';

/** The plate's layers where the switch is the plate: its line, and its ground a pixel inside it. */
const LAYERS = [
  "before:absolute before:inset-0 before:-z-20 before:bg-(--plate-line) before:content-[''] before:[clip-path:var(--plate-shape)]",
  'before:transition-[clip-path,background-color] before:duration-[var(--md3-duration-medium-2),var(--md3-duration-short-3)] before:ease-[var(--plate-snap),linear] motion-reduce:before:transition-none',
  "after:absolute after:inset-px after:-z-10 after:bg-(--plate-ground) after:content-[''] after:[clip-path:var(--plate-shape)]",
  'after:transition-[clip-path,background-color] after:duration-[var(--md3-duration-medium-2),var(--md3-duration-short-3)] after:ease-[var(--plate-snap),linear] motion-reduce:after:transition-none',
].join(' ');

/** The plate where the cell alone is it: one layer under the word, its line a border. */
const CELL = [
  "before:absolute before:inset-0 before:-z-10 before:border before:border-(--plate-line) before:bg-(--plate-ground) before:content-[''] before:[clip-path:var(--plate-shape)]",
  'before:transition-[clip-path,background-color,border-color] before:duration-[var(--md3-duration-medium-2),var(--md3-duration-short-3),var(--md3-duration-short-3)] before:ease-[var(--plate-snap),linear,linear] motion-reduce:before:transition-none',
].join(' ');

/** The board's switch. */
export const switchPlateRecipe = extendSwitchRecipe({
  slots: {
    base: VALUES,
    track: `h-[34px] justify-center border-0 duration-short-3 ease-linear ${WORD}`,
    target: 'pointer-events-none',
    handle: 'hidden',
  },
  variants: {
    selection: {
      unselected: {
        base: '[--plate-ground:var(--md-sys-color-surface-container-low)] [--plate-line:var(--md-sys-color-outline-variant)] data-disabled:[--plate-line:color-mix(in_srgb,var(--md-sys-color-on-surface)_12%,transparent)]',
        track: "after:text-on-surface-variant after:content-['Off'_/_''] group-data-disabled/sw:after:text-(--plate-ink)",
      },
      selected: {
        base: '[--plate-ground:var(--md-sys-color-surface-container-high)] [--plate-line:var(--plate-ink)]',
        track: "after:text-background after:content-['On'_/_'']",
      },
    },
    labelPosition: {
      end: {
        base: `relative isolate h-9 min-h-0 gap-4 pr-4.5 pl-px whitespace-nowrap ${focusRing({ className: 'outline-offset-6 data-[focus-visible]:outline-solid' })} ${LAYERS}`,
        track: [
          'static w-[42px] border-r border-r-(--plate-line)',
          "before:pointer-events-none before:absolute before:-inset-1 before:content-[''] before:[background:var(--plate-ticks)]",
          'before:transition-[opacity,scale] before:duration-[120ms,var(--md3-duration-medium-2)] before:ease-[linear,var(--plate-snap)] motion-reduce:before:transition-none',
        ].join(' '),
        target: 'pointer-events-auto static size-0 translate-none',
        stateLayer: '-inset-y-1.5 inset-x-0',
      },
      start: {
        base: 'flex w-full justify-between gap-4 px-1 py-1.5',
        text: '-order-1 min-w-0',
        track: `isolate w-13 ${focusRing({ className: 'outline-offset-6 group-data-focus-visible/sw:outline-solid' })} ${CELL}`,
        target:
          '-inset-1 size-auto translate-none [background:var(--plate-ticks)] transition-[opacity,scale] duration-[120ms,var(--md3-duration-medium-2)] ease-[linear,var(--plate-snap)]',
        stateLayer: 'hidden',
      },
    },
  },
  compoundVariants: [
    { labelPosition: 'end', selection: 'unselected', class: { track: 'before:scale-x-94 before:scale-y-80 before:opacity-0' } },
    { labelPosition: 'end', selection: 'selected', class: { base: '[--plate-cut:10px]', track: 'bg-(--plate-ink)' } },
    { labelPosition: 'start', selection: 'unselected', class: { target: 'scale-x-94 scale-y-80 opacity-0' } },
    { labelPosition: 'start', selection: 'selected', class: { base: '[--plate-cut:9px]', track: 'before:bg-(--plate-ink)' } },
  ],
});
