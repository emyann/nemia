import { extendDialogContentRecipe } from 'ui/ds/components/DialogContent';

/**
 * The frame of the board's one dialog (`DESIGN.md`, *The dialog*), as the kit's dialog content is restyled by it: a grid whose first three
 * rows, the title, the question and what the dialog holds, stand on a black screen (`before`), and whose last is the deck. Its corner is a
 * bevel and not the look's clip, since the kit grows the panel from the first ground it paints, with that ground's own corner. It is given
 * by `CutDialog` alone, which fills the deck. A browser with no `corner-shape` draws both corners square.
 */
export const cutDialogRecipe = extendDialogContentRecipe({
  slots: {
    base: [
      'grid max-h-[calc(100dvh-2rem)] max-w-none min-w-0 grid-cols-[minmax(0,1fr)] grid-rows-[auto_auto_minmax(0,1fr)_auto] overflow-visible',
      'border border-outline bg-surface-container-low p-[7px] shadow-none [--md3-field-notch:var(--md-sys-color-background)]',
      '[corner-shape:bevel] supports-[corner-shape:bevel]:rounded-tr-[18px]',
      'before:col-start-1 before:row-start-1 before:row-end-4 before:min-h-28 before:border before:border-outline-variant before:bg-background',
      'before:[corner-shape:bevel] supports-[corner-shape:bevel]:before:rounded-tr-[11px]',
    ].join(' '),
    header: 'col-start-1 row-start-1 mb-0 min-w-0 px-[22px] pt-5',
    title: [
      'm-0 font-plain text-[20px] leading-[26px] font-semibold tracking-normal break-words',
      'motion-safe:group-not-data-settled/dialog:group-data-[mark-way=title]/dialog:translate-x-[30px]',
      'motion-safe:group-data-settled/dialog:transition-[translate] motion-safe:group-data-settled/dialog:duration-[320ms]',
      'motion-safe:group-data-settled/dialog:ease-emphasized-decelerate',
    ].join(' '),
    supportingText: 'col-start-1 row-start-2 m-0 min-w-0 px-[22px] pt-2 wrap-anywhere nth-last-2:pb-5',
    body: 'col-start-1 row-start-3 m-px min-h-0 min-w-0 overflow-y-auto px-[21px] pt-3.5 pb-5',
    actions: 'col-start-1 row-start-4 mt-0 block min-w-0 space-x-0 pt-2',
  },
});
