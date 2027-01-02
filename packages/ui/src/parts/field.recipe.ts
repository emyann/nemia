/**
 * How the board draws every field of a form (`DESIGN.md`, *Where we differ*): the kit's own, its label above a box 38 px tall for one line,
 * cut 12 px at its top right and its bottom left. Given to the kit by what draws a surface, so that the text field, the amount, the select,
 * the field that suggests and the date are one family.
 *
 * The container is a grid, the label on its first row and the box on its second. The box is two layers of the container under the words,
 * its edge and its ground, each placed on the second row and clipped to the cut, so the clip takes nothing off the label, the ring or what
 * a person presses. The edge is a pixel of the outline's hue at rest, and two of the ring's with the focus in it or its list open.
 */
import { extendComboBoxRecipe } from '../ds/components/ComboBox.tsx';
import { extendFieldRecipe } from '../ds/components/field-recipe.ts';
import { extendSelectRecipe } from '../ds/components/Select.tsx';

/** The edge of the box: the cut's whole shape, in the hue its state gives it. */
const EDGE = [
  "before:pointer-events-none before:absolute before:inset-0 before:-z-20 before:col-span-full before:row-start-2 before:content-['']",
  'before:[clip-path:polygon(0_0,calc(100%-12px)_0,100%_12px,100%_100%,12px_100%,0_calc(100%-12px))]',
  'before:bg-outline-variant group-focus-within/tf:before:bg-ring group-data-open/tf:before:bg-ring group-data-invalid/tf:before:bg-error',
].join(' ');

/** The ground of the box, `--field-edge` inside its edge along the straight sides and the diagonals alike. */
const GROUND = [
  '[--field-edge:1px] group-focus-within/tf:[--field-edge:2px] group-data-open/tf:[--field-edge:2px]',
  '[--field-cut:calc(12px+var(--field-edge)*0.4142)]',
  "after:pointer-events-none after:absolute after:inset-0 after:-z-10 after:col-span-full after:row-start-2 after:content-['']",
  'after:bg-surface-container-high',
  'after:[clip-path:polygon(var(--field-edge)_var(--field-edge),calc(100%-var(--field-cut))_var(--field-edge),calc(100%-var(--field-edge))_var(--field-cut),calc(100%-var(--field-edge))_calc(100%-var(--field-edge)),var(--field-cut)_calc(100%-var(--field-edge)),var(--field-edge)_calc(100%-var(--field-cut)))]',
].join(' ');

/**
 * What stands in the box, from the left: an icon, what is written ahead of the value (half the field at most), the value, what follows it
 * and the control at the end.
 */
const COLUMNS = 'grid-cols-[auto_fit-content(50%)_minmax(0,1fr)_auto_auto]';

/** The kit's measures where its structure reads them: the value's room, and a label that never floats. */
const MEASURES =
  '[--field-inset:0.875rem] [--field-padding-top:0.5rem] [--field-padding-bottom:0.5rem] [--field-label-inset:0px] [--field-label-shift:0px]';

/** The choice a select holds, which the kit draws as its whole row of the menu: its words alone, on the field's one line. */
const CHOSEN = [
  'data-placeholder:text-on-surface-variant',
  '**:data-[slot=menu-item-content]:min-h-0 **:data-[slot=menu-item-content]:bg-transparent **:data-[slot=menu-item-content]:p-0',
  '**:data-[slot=menu-item-text]:min-w-0 **:data-[slot=menu-item-label]:truncate **:data-[slot=menu-item-label]:text-body-medium **:data-[slot=menu-item-label]:font-body-medium',
  '**:data-[slot=menu-item-supporting-text]:hidden **:data-[slot=menu-item-trailing-icon]:hidden **:data-[slot=state-layer]:hidden',
  'group-data-disabled/tf:**:data-[slot=menu-item-label]:text-on-surface/38',
].join(' ');

/** The field: Material's outlined one, drawn in the cut. */
export const fieldCutRecipe = extendFieldRecipe({
  variants: {
    variant: {
      outlined: {
        container: `isolate grid h-auto min-h-0 w-full ${COLUMNS} items-center gap-0 p-0 transition-none ${MEASURES} ${EDGE} ${GROUND}`,
        label: [
          'pointer-events-auto static col-span-full row-start-1 mb-1.5 translate-y-0 px-0 transition-none',
          'text-label-large! font-label-large! text-on-surface-variant! group-data-disabled/tf:text-on-surface/38!',
        ].join(' '),
        leadingIcon: 'col-start-1 row-start-2 ml-3',
        prefix: 'col-start-2 row-start-2 min-w-0 truncate',
        affix: 'text-body-medium font-body-medium',
        input:
          'col-start-3 row-start-2 h-auto w-full text-body-medium font-body-medium opacity-100 placeholder:text-on-surface-variant group-data-disabled/tf:placeholder:text-on-surface/38',
        suffix: 'col-start-4 row-start-2',
        trailingIcon: 'col-start-5 row-start-2 mr-3.5',
        indicator: 'hidden',
        stateLayer: 'hidden',
        supporting: 'px-0 pt-0 **:[[slot=description]]:pt-1.5 **:[[slot=errorMessage]]:pt-1.5',
        counter: 'pt-1.5',
      },
    },
  },
  compoundVariants: [
    { kind: ['composite', 'trigger', 'segmented'], class: { container: 'p-0', input: 'py-2 pr-2 pl-3.5' } },
    { kind: 'trigger', class: { input: CHOSEN } },
    {
      kind: 'segmented',
      class: {
        container: '[&>button]:col-start-5 [&>button]:row-start-2 [&>button]:mr-2.5 [&>button]:size-7',
        trailingIcon: 'm-0 *:size-4',
      },
    },
    { hasPrefix: true, class: { input: 'pl-0.5' } },
    { hasLeadingIcon: true, kind: 'composite', class: { container: 'pl-0' } },
    { multiline: true, class: { container: 'items-center' } },
  ],
});

/** A select's chevron, in the box's last column, quiet whatever the field's state but invalid. */
export const selectCutRecipe = extendSelectRecipe({
  slots: {
    chevron:
      'col-start-5 row-start-2 mr-4 size-4 group-data-focus-visible/tfc:text-on-surface-variant group-data-open/tf:text-on-surface-variant',
  },
});

/** The press that opens a combo box's list, in the box's last column and inside its cut, with no ground while the list is open. */
export const comboBoxCutRecipe = extendComboBoxRecipe({
  slots: { trigger: 'col-start-5 row-start-2 mr-2.5 size-7 group-data-open/tf:bg-transparent!', chevron: 'size-4' },
});
