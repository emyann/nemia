import { popUpMotion } from "../motion";
import { tv, type VariantProps } from "../utils";

/** What leaves the calendar fades out first, then what comes fades in: the
    times and curves of a tab's content (`DESIGN.md`, "Motion"). */
const turn = [
  "motion-safe:transition-[opacity,translate] motion-safe:duration-short-4 motion-safe:delay-(--md3-duration-short-2) motion-safe:ease-standard-decelerate",
  "motion-safe:data-entering:transition-none motion-safe:data-entering:opacity-0",
  "motion-safe:data-exiting:duration-short-2 motion-safe:data-exiting:delay-0 motion-safe:data-exiting:ease-standard-accelerate motion-safe:data-exiting:opacity-0",
];

/**
 * The MD3 calendar — the **style module** `DatePicker` and `DateRangePicker`
 * render their calendar from: the docked popover, the header with its menu
 * buttons, the weekday row, the day cell in every state, the year grid, the
 * month and year lists, and a range's month headings. It is Material's recipe
 * for the key `datePicker` of `RecipesProvider`: a project changes both
 * pickers' calendars with `extendDatePickerRecipe` (`./DatePicker.tsx`), and
 * edits this file only for its anatomy; see the kit's docs, "Retheming — the
 * three layers": https://github.com/french-tech-homies/design-system/blob/main/docs/theming.md
 *
 * A part is found by its `data-slot`, `date-picker-` and the part's name
 * (`date-picker-band`), but for these: a state layer is `state-layer`, in the
 * part it is on; `cell` is `date-picker-day` and `day`, the circle in it,
 * `date-picker-day-box`; `list`, `listItem` and `listIcon` are
 * `date-picker-menu`, `date-picker-menu-item` and `date-picker-menu-check`;
 * `yearGrid` is `date-picker-years`.
 *
 * Every interactive part is `group/dpi` (never nested), and its states come
 * from React Aria's attributes: `data-hovered`, `data-focus-visible`,
 * `data-pressed`, `data-selected`, `data-today`, `data-outside-month`,
 * `data-disabled`, `data-unavailable`, `data-selection-start` and
 * `data-selection-end`.
 *
 * Spec: https://m3.material.io/components/date-pickers/specs (token db
 * 38.2.9):
 *
 * - **Docked container**: 360dp wide, `surface-container-high`, corner
 *   large, elevation level 3; its header 64dp, its menu buttons 40dp tall,
 *   corner full, `label-large` in `on-surface-variant` with an 18dp icon,
 *   `on-surface` at 38 % when disabled.
 * - **Date**: a 48dp target holding a 40dp circle (`*.date.state-layer.*`),
 *   `body-large`. Unselected `on-surface` with an `on-surface-variant`
 *   state layer; today a 1dp `primary` outline with `primary` text and
 *   layer; selected `primary` with `on-primary`; a docked picker's
 *   outside-month date `on-surface` at 38 % (the modal shows none).
 * - **Range**: the in-range band is `secondary-container`, 40dp tall,
 *   with `on-secondary-container` text and an `on-primary-container` state
 *   layer (`date-picker.modal.range-selection.*`); the month subhead is
 *   `title-small` in `on-surface-variant`.
 * - **Weekdays**: `body-large`, `on-surface`.
 * - **Year**: 72 by 36dp, corner full, `body-large`; unselected
 *   `on-surface-variant`, selected `primary` with `on-primary`.
 * - **Docked menu**: list items 48dp, `body-large` `on-surface` with an
 *   `on-surface` state layer; the selected one on `surface-variant` with a
 *   24dp check.
 *
 * Disabled and unavailable dates are `on-surface` at 38 % and answer to no
 * pointer: Material lists them in its element states without a token, and
 * 38 % is its disabled content everywhere else.
 *
 * **Motion** is in four slots: `stage` holds the `view` (the days, a menu or
 * the year grid), which fades, and `leaving`, the box of what leaves; `days`,
 * a month's rows, slide the way the person went. `DatePicker` sets
 * `data-entering`, `data-exiting` and `data-way` on them.
 */
export const datePickerRecipe = tv({
  slots: {
    /** The docked picker's popover. */
    popover: [
      "w-90 overflow-hidden rounded-shape-large bg-surface-container-high text-on-surface shadow-elevation-3 outline-none",
      popUpMotion,
    ],
    calendar: "flex flex-col outline-none",
    header: "flex shrink-0 items-center",
    /** A menu button: "Jun ▾", "2026 ▾", or the modal's "June 2026 ▾". */
    menuButton: [
      "group/dpi relative inline-flex h-10 items-center gap-2 rounded-shape-full pl-2 pr-1 text-label-large font-label-large text-on-surface-variant outline-none",
      "outline-none outline-3 outline-offset-2 outline-ring data-focus-visible:outline-solid",
      "data-disabled:text-on-surface/38",
    ],
    menuIcon:
      "shrink-0 transition-transform motion-reduce:transition-none duration-short-4 group-aria-expanded/dpi:rotate-180",
    /** Hover, focus and press for every interactive part but the date. */
    stateLayer: [
      "pointer-events-none absolute inset-0 rounded-[inherit] [corner-shape:inherit] bg-on-surface-variant opacity-0 transition-opacity motion-reduce:transition-none",
      "group-data-hovered/dpi:state-opacity-hover group-data-focus-visible/dpi:state-opacity-focus group-data-pressed/dpi:state-opacity-pressed",
      "group-data-disabled/dpi:hidden",
    ],
    /** What changes under the header: the view, and over it what leaves. */
    stage: "relative overflow-x-clip",
    view: turn,
    leaving: "pointer-events-none absolute inset-0 overflow-clip",
    /** A month's rows: 12px from the way the person went, then 12px against it. */
    days: [
      ...turn,
      "motion-safe:data-[way=forward]:data-entering:translate-x-3 motion-safe:data-[way=forward]:data-exiting:-translate-x-3 motion-safe:rtl:data-[way=forward]:data-entering:-translate-x-3 motion-safe:rtl:data-[way=forward]:data-exiting:translate-x-3",
      "motion-safe:data-[way=back]:data-entering:-translate-x-3 motion-safe:data-[way=back]:data-exiting:translate-x-3 motion-safe:rtl:data-[way=back]:data-entering:translate-x-3 motion-safe:rtl:data-[way=back]:data-exiting:-translate-x-3",
    ],
    grid: "border-collapse",
    weekday:
      "h-12 w-12 p-0 text-center text-body-large font-body-large text-on-surface",
    /** The 48dp target (React Aria's `CalendarCell`). */
    cell: [
      "group/dpi relative flex size-12 cursor-default items-center justify-center outline-none",
      "data-disabled:pointer-events-none data-unavailable:pointer-events-none",
    ],
    /** A range's band, behind the circle. */
    band: "hidden",
    /** The 40dp circle that carries the date. */
    day: [
      "relative flex size-10 items-center justify-center rounded-shape-full text-body-large font-body-large text-on-surface",
      "outline-none outline-3 outline-offset-2 outline-ring group-data-focus-visible/dpi:outline-solid",
      "group-data-today/dpi:border group-data-today/dpi:border-primary group-data-today/dpi:text-primary",
      "group-data-disabled/dpi:text-on-surface/38 group-data-unavailable/dpi:text-on-surface/38 group-data-today/dpi:group-data-disabled/dpi:border-on-surface/38",
    ],
    dayStateLayer: [
      "pointer-events-none absolute inset-0 rounded-[inherit] [corner-shape:inherit] bg-on-surface-variant opacity-0 transition-opacity motion-reduce:transition-none",
      "group-data-today/dpi:bg-primary",
      "group-data-hovered/dpi:state-opacity-hover group-data-focus-visible/dpi:state-opacity-focus group-data-pressed/dpi:state-opacity-pressed",
    ],
    yearGrid: "grid grid-cols-3 content-start gap-x-6 gap-y-2 overflow-y-auto px-3 py-2 outline-none",
    year: [
      "group/dpi relative flex h-9 w-18 cursor-default items-center justify-center justify-self-center rounded-shape-full text-body-large font-body-large text-on-surface-variant outline-none",
      "outline-none outline-3 outline-offset-2 outline-ring data-focus-visible:outline-solid",
      "data-selected:bg-primary data-selected:text-on-primary",
    ],
    list: "overflow-y-auto py-2 outline-none",
    listItem: [
      "group/dpi relative flex h-12 cursor-default items-center gap-4 pl-4 pr-6 text-body-large font-body-large text-on-surface outline-none",
      "outline-none -outline-offset-3 outline-3 outline-ring data-focus-visible:outline-solid",
      "data-selected:bg-surface-variant",
    ],
    /** The same for a row of the month and year menus. */
    listStateLayer: [
      "pointer-events-none absolute inset-0 rounded-[inherit] [corner-shape:inherit] bg-on-surface opacity-0 transition-opacity motion-reduce:transition-none",
      "group-data-hovered/dpi:state-opacity-hover group-data-focus-visible/dpi:state-opacity-focus group-data-pressed/dpi:state-opacity-pressed",
      "group-data-disabled/dpi:hidden",
    ],
    listIcon: "size-6 shrink-0",
    monthHeading:
      "px-6 pb-2 pt-4 text-title-small font-title-small text-on-surface-variant",
  },
  variants: {
    /** Which calendar it is: its sizes and its side padding. */
    layout: {
      none: {},
      docked: {
        header: "h-16 justify-between px-1",
        grid: "mx-auto",
        list: "h-84",
      },
      modal: {
        calendar: "pb-2",
        header: "h-14 justify-between pl-4 pr-3",
        grid: "mx-auto",
        yearGrid: "h-84",
      },
      range: {
        calendar: "min-h-0 flex-1",
        weekday: "flex items-center justify-center",
        monthHeading: "px-3",
      },
    },
    /** Docked shows the neighbouring months' dates; the modal leaves them blank. */
    outsideMonth: {
      shown: {
        day: "group-data-outside-month/dpi:text-on-surface/38",
      },
      hidden: {
        cell: "data-outside-month:invisible",
      },
    },
    range: {
      false: {
        // Today chosen: its `primary` text would be the disc's own colour.
        // The doubled variant outranks today's.
        day: "group-data-selected/dpi:border-0 group-data-selected/dpi:bg-primary group-data-selected/dpi:text-on-primary group-data-today/dpi:group-data-selected/dpi:text-on-primary",
        dayStateLayer: "group-data-selected/dpi:bg-on-primary group-data-today/dpi:group-data-selected/dpi:bg-on-primary",
      },
      true: {
        band: [
          "absolute inset-x-0 top-1 block h-10 bg-secondary-container opacity-0",
          "group-data-selected/dpi:opacity-100",
          "group-data-selection-start/dpi:left-1/2 group-data-selection-end/dpi:right-1/2",
          "group-data-selection-start/dpi:group-data-selection-end/dpi:opacity-0",
        ],
        day: [
          "group-data-selected/dpi:text-on-secondary-container",
          "group-data-selection-start/dpi:border-0 group-data-selection-start/dpi:bg-primary group-data-selection-start/dpi:text-on-primary",
          "group-data-selection-end/dpi:border-0 group-data-selection-end/dpi:bg-primary group-data-selection-end/dpi:text-on-primary",
          // Today in a range: in the band it takes the band's text and
          // loses its outline's colour clash; at an end, the disc's.
          "group-data-today/dpi:group-data-selected/dpi:text-on-secondary-container",
          "group-data-today/dpi:group-data-selected/dpi:group-data-selection-start/dpi:text-on-primary",
          "group-data-today/dpi:group-data-selected/dpi:group-data-selection-end/dpi:text-on-primary",
        ],
        dayStateLayer: [
          "group-data-selected/dpi:bg-on-primary-container",
          "group-data-selection-start/dpi:bg-on-primary group-data-selection-end/dpi:bg-on-primary",
          "group-data-today/dpi:group-data-selected/dpi:bg-on-primary-container",
          "group-data-today/dpi:group-data-selected/dpi:group-data-selection-start/dpi:bg-on-primary",
          "group-data-today/dpi:group-data-selected/dpi:group-data-selection-end/dpi:bg-on-primary",
        ],
      },
    },
  },
  defaultVariants: { layout: "none", outsideMonth: "hidden", range: false },
});

/** What the recipe takes, for a project that draws a calendar of its own from
    it. The kit's own pickers do not use it. */
export type DatePickerVariantProps = VariantProps<typeof datePickerRecipe>;
