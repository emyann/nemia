"use client";

import {
  Cell as AriaCell,
  type CellProps as AriaCellProps,
  Collection,
  CollectionRendererContext,
  Column as AriaColumn,
  type ColumnProps as AriaColumnProps,
  ColumnResizer,
  Group,
  ResizableTableContainer as AriaResizableTableContainer,
  type ResizableTableContainerProps as AriaResizableTableContainerProps,
  Row as AriaRow,
  type RowProps as AriaRowProps,
  Table as AriaTable,
  TableBody as AriaTableBody,
  type TableBodyProps as AriaTableBodyProps,
  TableFooter as AriaTableFooter,
  type TableFooterProps as AriaTableFooterProps,
  TableHeader as AriaTableHeader,
  type TableHeaderProps as AriaTableHeaderProps,
  type TableProps as AriaTableProps,
  TableStateContext,
  composeRenderProps,
  useTableOptions,
} from "react-aria-components";

import {
  createContext,
  type JSX,
  type ReactNode,
  type Ref,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";

import { Checkbox } from "./Checkbox";
import { Tooltip } from "./Tooltip";
import { GlideRow, GlideRows, glideRows } from "../glide";
import { ChevronDownIcon } from "../icons";
import { configOf, extendRecipe, type RecipeExtension, sayUnknownNames } from "../recipe";
import { useRecipe } from "../recipes-provider";
import { composeTailwindRenderProps } from "../render-props";
import { focusRing, tv } from "../utils";

/**
 * The kit's table, as one recipe: the parts of the table, its columns, its rows
 * and its cells (`slots`), and the values of `density`. It is the one drawn
 * where neither `TableRecipeContext` nor `RecipesProvider` gives one; a
 * project's own is `extendTableRecipe`.
 *
 * What a cell is (`align`, `truncate`) and whether the last row draws its line
 * (`showLastRowDivider`) are not its look: only a rule names them.
 */
export const tableRecipe = tv({
  slots: {
    // The corner of the table's frame is a measure, `--table-corner`: the
    // parts that lie in a corner (the table, its box, the last row and its end
    // cells, the heading's end cells) read it, so that their ground and the
    // ring they draw inside follow the frame. None unless a project sets it.
    base: [
      "w-full border-collapse overflow-clip text-on-surface",
      "rounded-[var(--table-corner,0px)] [corner-shape:var(--md3-corner-shape)]",
      glideRows,
    ],
    header: "",
    column: [
      focusRing(),
      "h-14 px-4 text-start align-middle text-label-large font-label-large text-on-surface-variant",
      "border-b border-outline-variant -outline-offset-2",
      "[corner-shape:var(--md3-corner-shape)] [:first-child>&]:first:rounded-ss-[var(--table-corner,0px)] [:first-child>&]:last:rounded-se-[var(--table-corner,0px)]",
    ],
    columnContent: "flex items-center gap-1",
    // A resizable column's heading: the label and the handle side by side.
    // The label is a focus stop of its own, between the heading and the
    // handle, so Enter on the heading still sorts.
    columnResizable: "flex items-center",
    columnLabel: [focusRing(), "min-w-0 flex-1 -outline-offset-2"],
    // The handle: a 1dp line in a 16dp strip to aim at, at the heading's
    // trailing edge. Under the pointer, on focus and while it is dragged it
    // is 2dp of `primary`.
    resizer: [
      focusRing(),
      "box-content h-6 w-px shrink-0 translate-x-4 cursor-col-resize touch-none px-2 -outline-offset-2",
      "bg-outline-variant bg-clip-content",
      "data-hovered:w-0.5 data-hovered:bg-primary data-focus-visible:w-0.5 data-focus-visible:bg-primary data-resizing:w-0.5 data-resizing:bg-primary",
    ],
    container: "relative w-full overflow-auto rounded-[var(--table-corner,0px)] [corner-shape:var(--md3-corner-shape)]",
    sortIcon:
      "inline-flex size-[18px] shrink-0 opacity-0 transition-transform motion-reduce:transition-none duration-short-4 group-data-[sort-direction]/column:opacity-100 group-data-[sort-direction=ascending]/column:rotate-180",
    body: "",
    row: [
      focusRing(),
      // Its line is a measure, `--table-line`: the row draws it twice.
      "group/row relative h-[52px] border-b border-[color:var(--table-line,var(--md-sys-color-outline-variant))] bg-surface text-body-medium font-body-medium transition-colors motion-reduce:transition-none duration-short-4 -outline-offset-2",
      "data-[href]:cursor-pointer data-selected:bg-secondary-container data-selected:text-on-secondary-container",
      "data-[interactive]:hover:bg-on-surface/8 data-[interactive]:data-pressed:bg-on-surface/10 data-[interactive]:data-focus-visible:bg-on-surface/10",
      "data-disabled:text-on-surface/38",
      // The last row of the table's last section: a footer's, or the body's.
      "[corner-shape:var(--md3-corner-shape)] [:last-child>&]:last:rounded-b-[var(--table-corner,0px)]",
      // The browser draws a collapsed table's lines on the table, and they
      // stay behind when a row glides. So a row carries the line above it on
      // its way, while Motion's `translate` is on it, as a background: a
      // pseudo-element of a row counts as one more column, and one that
      // inherits the row's border has every cell's style worked out again at
      // each frame. At rest it has none, whatever lines a project draws. A row
      // after one with no line carries none, and `:where` lets a row's own
      // classes win.
      "[:where([data-glides]_&[style*=translate]:not(:is(.border-b-0,.border-0,.border-none)+*))]:bg-[linear-gradient(var(--table-line,var(--md-sys-color-outline-variant))_0_0)] [:where([data-glides]_&[style*=translate]:not(:is(.border-b-0,.border-0,.border-none)+*))]:bg-size-[100%_1px] [:where([data-glides]_&[style*=translate]:not(:is(.border-b-0,.border-0,.border-none)+*))]:bg-no-repeat",
    ],
    cell: [
      focusRing(),
      "px-4 align-middle -outline-offset-2",
      "[corner-shape:var(--md3-corner-shape)] [:last-child>:last-child>&]:first:rounded-es-[var(--table-corner,0px)] [:last-child>:last-child>&]:last:rounded-ee-[var(--table-corner,0px)]",
    ],
    cellText: "block truncate",
    footer: "text-label-large font-label-large text-on-surface",
  },
  variants: {
    align: {
      // A cell under a column that says none: as its surroundings are.
      inherit: {},
      start: { column: "text-start", cell: "text-start" },
      center: { column: "text-center", columnContent: "justify-center", cell: "text-center" },
      end: { column: "text-end", columnContent: "flex-row-reverse", cell: "text-end" },
    },
    density: {
      default: {},
      dense: { column: "h-11", row: "h-10" },
    },
    showLastRowDivider: {
      true: {},
      // The last row of the table's last section: a footer's, or the body's.
      false: { row: "[:last-child>&]:last:border-b-0" },
    },
    // A cut cell takes no width of its own: its column's decides.
    truncate: {
      true: { cell: "max-w-0" },
      false: {},
    },
  },
  defaultVariants: {
    align: "inherit",
    density: "default",
    showLastRowDivider: true,
    truncate: false,
  },
});

/** The type of a table's recipe: the kit's, or a project's extension of it. */
export type TableRecipe = typeof tableRecipe;

/** The names `density` takes: the kit's two. A project that adds one to its
 *  recipe adds its name here (`extendTableRecipe` shows how). */
export interface TableDensities {
  default: true;
  dense: true;
}

type TableAlign = "start" | "center" | "end";
type TableDensity = keyof TableDensities;
type ColumnPart = "columnContent" | "columnResizable" | "columnLabel" | "resizer" | "sortIcon";
type TablePart =
  | "base"
  | "header"
  | "column"
  | ColumnPart
  | "body"
  | "row"
  | "cell"
  | "cellText"
  | "footer";

/** What a project adds to a table's recipe, or puts in place of a value of it:
 *  `RecipeExtension` says what each part does. */
export type TableRecipeExtension = RecipeExtension<
  "container" | TablePart,
  { density: TableDensity },
  { align?: TableAlign; truncate?: boolean; showLastRowDivider?: boolean },
  { density: TableDensity },
  // The box a resizable table sits in is around it, and cannot know it.
  { density: TablePart }
>;

declare module "../recipes-provider" {
  interface Recipes {
    table: TableRecipe;
  }
}

/**
 * A project's table: a recipe (the kit's unless another is given) with the
 * project's values added, or put in place of those of the same name. Given to
 * `RecipesProvider` as `table`, every table under it is drawn with it.
 *
 *   const table = extendTableRecipe({
 *     slots: {
 *       column: "uppercase",
 *       row: "[--table-line:var(--md-sys-color-outline)] data-[interactive]:hover:bg-surface",
 *     },
 *     variants: { density: { airy: { column: "h-16", row: "h-16", cell: "px-6" } } },
 *     defaultVariants: { density: "airy" },
 *   });
 *
 * A new name is said to TypeScript once, where the project keeps its types:
 *
 *   declare module "@/components/ui/ds/components/Table" {
 *     interface TableDensities { airy: true }
 *   }
 *
 * A density says the height of a row and of the heading, and may say any part
 * of the table: one it leaves out is `default`'s. **A row's line is the measure
 * `--table-line`**, set on the part `row`, so that it keeps its colour while the
 * row glides to another place. A row answers the pointer in its own background
 * (`data-[interactive]:hover:`), so a state is left out by the background at
 * rest under the same variant. A row, a heading and a cell draw their ring
 * inside, since the table clips.
 *
 * **A table inside a frame of the project's** (a card, a box that clips) takes
 * the frame's corner as the measure `--table-corner`, none by default, so that
 * the last row's hover and ring, and those of the cells in a corner, follow
 * it: `slots: { base: "[--table-corner:12px]" }`. A resizable table's box clips
 * too: give the measure to the part `container`, and the table inside reads
 * it. The corners wear the shape the project's DESIGN.md gives
 * (`--md3-corner-shape`).
 *
 * A rule may name `align` (`start`, `center`, `end`), `truncate` and
 * `showLastRowDivider`. How the rows glide is the kit's.
 */
export function extendTableRecipe(
  extension: TableRecipeExtension,
  from: TableRecipe = tableRecipe,
): TableRecipe {
  return extendRecipe("Table", from, extension);
}

/** A recipe for what is under it alone. It wins over `RecipesProvider`, the
    usual way; empty where none is given. */
export const TableRecipeContext = createContext<TableRecipe | null>(null);

/** The table's density, for every part under it. Empty outside a table. */
const TableDensityContext = createContext<TableDensity | undefined>(undefined);

/** The recipe drawn here, and what every part is asked with: `own`, else the
    density of the table around, else the recipe's default. The table itself
    (`isRoot`) does not read what is around it: one inside another takes the
    default. */
function useTable(own?: TableDensity, isRoot = false) {
  const recipe = useRecipe("table", TableRecipeContext, tableRecipe);
  const around = useContext(TableDensityContext);
  sayUnknownNames("Table", recipe, { density: own });
  const density =
    own ??
    (isRoot ? undefined : around) ??
    (configOf(recipe).defaultVariants.density as TableDensity);
  return {
    density,
    partsFor: (state: Omit<NonNullable<Parameters<TableRecipe>[0]>, "density"> = {}) =>
      recipe({ ...state, density } as Parameters<TableRecipe>[0]),
  };
}

/** Whether the table's last row draws its line, for the rows under it. */
const TableLastRowDividerContext = createContext(true);

export type TableProps = Omit<AriaTableProps, "className"> & {
  className?: string;
  /** `dense` draws 40dp rows under a 44dp header, `default` 52dp under 56dp, or
   *  a name the project gave its recipe. Left out, it is the recipe's default:
   *  `default` in the kit's. */
  density?: TableDensity;
  /**
   * `false` leaves the table's last row without its line: the footer's when
   * a `TableFooter` follows, otherwise the body's. Default `true`.
   */
  showLastRowDivider?: boolean;
};

/**
 * Data table on React Aria `Table`: keyboard-navigable grid, optional
 * sorting (`sortDescriptor` / `onSortChange`, `allowsSorting` per column)
 * and row selection (`selectionMode`, a leading checkbox column is added
 * for you), empty state via `renderEmptyState`.
 *
 *   <Table aria-label="Users" sortDescriptor={sort} onSortChange={setSort}>
 *     <TableHeader>
 *       <Column id="name" isRowHeader allowsSorting>Name</Column>
 *       <Column id="email">Email</Column>
 *       <Column id="action" align="end">Action</Column>
 *     </TableHeader>
 *     <TableBody items={users}>
 *       {(user) => (
 *         <Row>
 *           <Cell>{user.name}</Cell>
 *           <Cell>{user.email}</Cell>
 *           <Cell><Button variant="text">Remove</Button></Cell>
 *         </Row>
 *       )}
 *     </TableBody>
 *   </Table>
 *
 * Material 3 does not describe this component. It publishes no data-table page (the
 * M2 spec is the last one), so
 * the measurements are M2's carried onto M3 roles: 56dp header row with
 * label-large headers in `on-surface-variant`, 52dp body rows in
 * body-medium `on-surface`, 16dp cell padding, 1px `outline-variant`
 * dividers, rows on `surface`; the header cell and the row take the kit's
 * focus ring, interactive rows (selectable, or with `onRowAction`) show the
 * `on-surface` state layer at 8 / 10 % and selected rows sit on
 * `secondary-container` — the same states as `ListItem`. Wrap it in a
 * `Card` for an outlined container.
 *
 * **Alignment.** A `Column`'s `align` is its heading's and the default of
 * every cell under it; a `Cell`'s own `align` wins. With `allowsDragging` the
 * header gains a column the rows do not, so the default lands one cell off:
 * say `align` on the cells of a draggable table.
 *
 * **Density.** `<Table density="dense">` draws 40dp rows under a 44dp header,
 * the kit's own measures; a `Row`'s `className="h-…"` still wins. A 40dp row
 * holds an `xsmall` icon button, whose target it cuts to 48 by 40.
 *
 * **Edge.** The table clips at its own edge (`overflow-clip`): a control's
 * touch target that reaches under the last row is cut there, so the table's
 * content is never taller than the table and a box that scrolls it sideways
 * does not scroll upright too. A header, a row and a cell draw their focus
 * ring inside for the same reason.
 *
 * **Last row's line.** Every row draws a line under it. A table that closes
 * with an edge of the project's own (a frame, a card's border) says
 * `<Table showLastRowDivider={false}>` and the table's closing line is not
 * drawn: the footer's row when a `TableFooter` follows, otherwise the last
 * row of the body. The line between the body and a footer stays, since it
 * separates the total from the data, and so does the header's.
 *
 * **Order.** The rows glide to their new place when the table is sorted: give
 * each a stable `id`. A row that comes or goes changes the table at once, and
 * so does a table of more than 50 rows, one in React Aria's `Virtualizer`,
 * and one given a `render` of its own.
 *
 * **Cut cells.** `<Cell truncate>` cuts its text to one line. When the text is
 * really cut, the whole of it shows in a rich `Tooltip` while the pointer
 * rests on the cell (300 ms) or the keyboard is on it (arrow keys). It stays
 * 1.5 seconds after the pointer leaves and while the pointer is on it, and
 * Escape puts it away, that Escape going no further. One cut cell's
 * tooltip shows at a time: the next to open puts the last away. That count
 * is the table's own, apart from `TooltipTrigger`'s, so for up to 1.5
 * seconds a cut cell's tooltip can show beside the tooltip of a control in
 * the same row. A screen reader reads the whole text from the cell. A
 * touch screen shows no tooltip. A cut cell takes the width its column is
 * given and no more: give the `Column` one (`className="w-64"`, or `w-full`
 * for the column that takes what is left). A cell that holds more than text
 * (a value and a control) is the project's composition.
 *
 * **Its look is a recipe** (`tableRecipe`), one for the table and all it holds: a
 * project adds a density of its own, gives its classes to a part, or changes the
 * default, with `extendTableRecipe` and `RecipesProvider`.
 *
 * Parts, each with its `data-slot` and its key in `classNames`: on `Column`,
 * `columnContent` (`table-column-content`) and `sortIcon` (`table-sort-icon`),
 * and in one that is resized `columnResizable` (`table-column-resizable`),
 * `columnLabel` (`table-column-label`) and `resizer`
 * (`table-column-resizer`); on `Cell`, `cellText` (`table-cell-text`, drawn when
 * `truncate` is set). The roots are `table` (with `data-density`),
 * `table-header`, `table-column`, `table-body`, `table-row`, `table-cell`,
 * `table-footer` and `table-container`, and each takes `className`; in the
 * recipe they are `base`, `header`, `column`, `body`, `row`, `cell`, `footer`
 * and `container`.
 */
export function Table({
  className,
  density: densityProp,
  showLastRowDivider = true,
  ...props
}: TableProps) {
  const { density, partsFor } = useTable(densityProp, true);
  const { isVirtualized } = useContext(CollectionRendererContext);
  return (
    <TableDensityContext.Provider value={density}>
      <TableLastRowDividerContext.Provider value={showLastRowDivider}>
        <AriaTable
          data-slot="table"
          data-density={density}
          render={
            isVirtualized
              ? undefined
              : (dom, { state }) => (
                  <GlideRows
                    {...(dom as JSX.IntrinsicElements["table"])}
                    tag="table"
                    // Not its `getKeys()`, whose order does not follow a sort.
                    rows={state.collection.rows.map((row) => row.key)}
                  />
                )
          }
          {...props}
          className={composeTailwindRenderProps(className, partsFor().base())}
        />
      </TableLastRowDividerContext.Provider>
    </TableDensityContext.Provider>
  );
}

export type ResizableTableContainerProps = Omit<
  AriaResizableTableContainerProps,
  "className"
> & { className?: string };

/**
 * What a `Table` with columns that are resized sits in: React Aria's
 * `ResizableTableContainer`. It holds the columns' widths, scrolls the table
 * sideways when they add up to more than its own, and reports them
 * (`onResize`, `onResizeEnd`, each with a `Map` of column id to width, to
 * keep a person's widths). Give each column that may be resized
 * `allowsResizing`.
 *
 *   <ResizableTableContainer>
 *     <Table aria-label="Files">
 *       <TableHeader>
 *         <Column id="name" isRowHeader allowsResizing>Name</Column>
 *         <Column id="size" allowsResizing defaultWidth={120}>Size</Column>
 *         <Column id="date">Modified</Column>
 *       </TableHeader>
 *       …
 *     </Table>
 *   </ResizableTableContainer>
 *
 * Material 3 does not describe this component; `Table` says what it is
 * built from instead.
 */
export function ResizableTableContainer({
  className,
  ...props
}: ResizableTableContainerProps) {
  const { partsFor } = useTable();
  return (
    <AriaResizableTableContainer
      data-slot="table-container"
      {...props}
      className={partsFor().container({ className })}
    />
  );
}

export type ColumnProps = Omit<AriaColumnProps, "className"> & {
  className?: string;
  /** Text alignment of the column and its cells' default. */
  align?: TableAlign;
  /** Draws the handle that resizes the column, by pointer and by keyboard.
   *  The table then sits in a `ResizableTableContainer`. */
  allowsResizing?: boolean;
  /** Classes for the named parts. */
  classNames?: Partial<Record<ColumnPart, string>>;
};

/**
 * A column's heading cell: React Aria's `Column`, in `label-large`,
 * `on-surface-variant`, 56dp tall (44dp in a dense table) over the
 * `outline-variant` line. `align` sets the heading's alignment and the
 * default of every cell under it. With `allowsSorting` it shows an arrow
 * once the table is sorted by it, turned for ascending. Give it a width
 * (`width`, or `className="w-64"`) when its cells `truncate`.
 *
 * With `allowsResizing`, inside a `ResizableTableContainer`, it draws a
 * handle at its trailing edge: dragged by the pointer, or by the keyboard
 * (from the heading, the arrow keys reach the handle; Enter, the arrows,
 * Enter or Escape). `defaultWidth`, `width`, `minWidth` and `maxWidth` are
 * React Aria's, in pixels, percentages or `fr`.
 *
 * Material 3 does not describe this component; `Table` says what it is
 * built from instead.
 */
export function Column({
  className,
  classNames,
  align,
  allowsResizing,
  children,
  ...props
}: ColumnProps) {
  const { partsFor } = useTable();
  const s = partsFor({ align: align ?? "start" });
  return (
    <AriaColumn
      data-slot="table-column"
      // Read back by the cells under this column, which do not know it.
      data-align={align}
      {...props}
      className={composeTailwindRenderProps(
        className,
        `group/column ${s.column()}`,
      )}
    >
      {composeRenderProps(children, (children, { allowsSorting }) => {
        const content = (
          <span
            data-slot="table-column-content"
            className={s.columnContent({ className: classNames?.columnContent })}
          >
            <span className="truncate">{children}</span>
            {allowsSorting && (
              <span
                aria-hidden
                data-slot="table-sort-icon"
                className={s.sortIcon({ className: classNames?.sortIcon })}
              >
                <ChevronDownIcon className="size-full" />
              </span>
            )}
          </span>
        );
        if (!allowsResizing) return content;
        return (
          <span
            data-slot="table-column-resizable"
            className={s.columnResizable({ className: classNames?.columnResizable })}
          >
            <Group
              role="presentation"
              tabIndex={-1}
              data-slot="table-column-label"
              className={s.columnLabel({ className: classNames?.columnLabel })}
            >
              {content}
            </Group>
            <ColumnResizer
              data-slot="table-column-resizer"
              className={s.resizer({ className: classNames?.resizer })}
            />
          </span>
        );
      })}
    </AriaColumn>
  );
}

export type TableHeaderProps<T extends object> = Omit<
  AriaTableHeaderProps<T>,
  "className"
> & { className?: string };

/**
 * The table's header row: React Aria's `TableHeader`, holding the `Column`s
 * (or `columns` and a function that renders each). It adds the columns the
 * table needs before yours: a checkbox column, 56dp wide, when rows are
 * selected by checkbox (holding select-all when several can be), and an
 * empty one for the drag handle with `allowsDragging`.
 *
 * Material 3 does not describe this component; `Table` says what it is
 * built from instead.
 */
export function TableHeader<T extends object>({
  className,
  columns,
  children,
  ...props
}: TableHeaderProps<T>) {
  const { selectionBehavior, selectionMode, allowsDragging } =
    useTableOptions();
  const { partsFor } = useTable();
  const s = partsFor({ align: "start" });
  return (
    <AriaTableHeader
      data-slot="table-header"
      {...props}
      className={composeTailwindRenderProps(className, s.header())}
    >
      {allowsDragging && <AriaColumn className={s.column()} />}
      {selectionBehavior === "toggle" && (
        <AriaColumn width={56} minWidth={56} className={s.column()}>
          {selectionMode === "multiple" && (
            <Checkbox slot="selection" aria-label="Select all" />
          )}
        </AriaColumn>
      )}
      <Collection items={columns}>{children}</Collection>
    </AriaTableHeader>
  );
}

export type TableBodyProps<T extends object> = Omit<
  AriaTableBodyProps<T>,
  "className"
> & { className?: string };

/**
 * The table's rows: React Aria's `TableBody`, holding the `Row`s (or
 * `items` and a function that renders each), and `renderEmptyState` for a
 * table with none. It draws nothing of its own.
 *
 * Material 3 does not describe this component; `Table` says what it is
 * built from instead.
 */
export function TableBody<T extends object>({
  className,
  ...props
}: TableBodyProps<T>) {
  const { partsFor } = useTable();
  return (
    <AriaTableBody
      data-slot="table-body"
      {...props}
      className={composeTailwindRenderProps(className, partsFor().body())}
    />
  );
}

export type RowProps<T extends object> = Omit<AriaRowProps<T>, "className"> & {
  className?: string;
};

/**
 * One row of the table: React Aria's `Row`, 52dp tall (40dp in a dense
 * table) on `surface`, in `body-medium`, with the `outline-variant` line
 * under it. A row that can be selected or acted on (`href`, `onAction`, or
 * the table's `onRowAction`) shows the `on-surface` state layer on hover,
 * press and keyboard focus, and a selected row sits on
 * `secondary-container`. When rows are selected by checkbox, it adds the
 * leading cell that holds its own. A disabled row's text fades to 38 %.
 *
 * Material 3 does not describe this component; `Table` says what it is
 * built from instead.
 */
export function Row<T extends object>({
  className,
  columns,
  children,
  ...props
}: RowProps<T>) {
  const { selectionBehavior, selectionMode } = useTableOptions();
  const { partsFor } = useTable();
  const showLastRowDivider = useContext(TableLastRowDividerContext);
  const s = partsFor({ showLastRowDivider });
  const isInteractive =
    selectionMode !== "none" || props.href !== undefined || !!props.onAction;
  return (
    <AriaRow
      data-slot="table-row"
      data-interactive={isInteractive || undefined}
      render={(dom) => (
        <RowElement {...(dom as JSX.IntrinsicElements["tr"])} />
      )}
      {...props}
      className={composeTailwindRenderProps(className, s.row())}
    >
      {selectionBehavior === "toggle" && (
        <AriaCell className={s.cell()}>
          <Checkbox slot="selection" aria-label="Select row" />
        </AriaCell>
      )}
      <Collection items={columns}>{children}</Collection>
    </AriaRow>
  );
}

/** The row's element. `Row` itself runs where React Aria builds its
    collection; this is drawn in the table, and knows what is around it. */
function RowElement(props: JSX.IntrinsicElements["tr"]) {
  const { isVirtualized } = useContext(CollectionRendererContext);
  return isVirtualized ? (
    <div {...props} />
  ) : (
    <GlideRow {...props} tag="tr" />
  );
}

/**
 * React Aria's cell props without `render`: `Cell` places its own element
 * (`CellElement`, which carries the column's alignment), so a caller's
 * `render` would be dropped. The type refuses it instead.
 */
export type CellProps = Omit<AriaCellProps, "className" | "render"> & {
  className?: string;
  /** Text alignment. Left out, the cell takes its column's. */
  align?: TableAlign;
  /**
   * Cuts the text to one line. The whole text shows in a tooltip when the
   * pointer rests on the cell or the keyboard is on it.
   */
  truncate?: boolean;
  /** Classes for the named parts. */
  classNames?: {
    cellText?: string;
  };
};

/**
 * One cell of a `Row`: React Aria's `Cell`, 16dp in from each side, aligned
 * as its `Column` says unless its own `align` says otherwise. `truncate`
 * cuts its text to one line and shows the whole of it in a tooltip while
 * the cell is hovered or focused, as `Table` describes. It refuses
 * `render`: the cell places its own element.
 *
 * Material 3 does not describe this component; `Table` says what it is
 * built from instead.
 */
export function Cell({
  className,
  classNames,
  align,
  truncate,
  children,
  ...props
}: CellProps) {
  const { partsFor } = useTable();
  const s = partsFor({ align, truncate });
  return (
    <AriaCell
      data-slot="table-cell"
      {...props}
      // The caller's alone: the element adds the part's, once it knows its
      // column.
      className={composeTailwindRenderProps(className, "")}
      render={(domProps, { columnIndex }) => (
        <CellElement
          {...(domProps as CellElementProps)}
          columnIndex={columnIndex}
          align={align}
          truncate={truncate}
        />
      )}
    >
      {composeRenderProps(
        children,
        (children, { isHovered, isFocusVisible }) =>
          truncate ? (
            <CellText
              className={s.cellText({ className: classNames?.cellText })}
              isHovered={isHovered}
              isFocusVisible={isFocusVisible}
            >
              {children}
            </CellText>
          ) : (
            children
          ),
      )}
    </AriaCell>
  );
}

type CellElementProps = Omit<React.ComponentPropsWithoutRef<"td">, "align"> & {
  ref?: Ref<HTMLTableCellElement>;
  columnIndex?: number | null;
  align?: TableAlign;
  truncate?: boolean;
};

/**
 * The cell's element. `Cell` itself runs where React Aria builds its
 * collection, and knows no column there; this is drawn in the table, where
 * the column's `align` can be read. An `align` said on the cell wins over it.
 */
function CellElement({
  columnIndex,
  align,
  truncate,
  className,
  ...props
}: CellElementProps) {
  const { partsFor } = useTable();
  const state = useContext(TableStateContext);
  const { isVirtualized } = useContext(CollectionRendererContext);
  const column =
    columnIndex == null ? undefined : state?.collection.columns[columnIndex];
  const columnAlign = (
    column?.props as { "data-align"?: TableAlign } | undefined
  )?.["data-align"];
  const Element = (isVirtualized ? "div" : "td") as "td";
  return (
    <Element
      {...props}
      className={partsFor({ align: align ?? columnAlign, truncate }).cell({ className })}
    />
  );
}

/** The delays of a hovered cut cell's tooltip: `TooltipTrigger`'s. */
const CUT_TEXT_DELAY = 300;
const CUT_TEXT_CLOSE_DELAY = 1500;

/**
 * Puts away the cut cell's tooltip that shows, if one does: one at a time, as
 * under a `TooltipTrigger`, since each now outlasts the pointer.
 */
let closeShownCellText: (() => void) | null = null;

type CellTextProps = {
  children: ReactNode;
  className: string;
  isHovered: boolean;
  isFocusVisible: boolean;
};

/**
 * A cut cell's text. The cell keeps the focus and its role, so the tooltip is
 * driven from the cell's own states rather than by a trigger inside it, and
 * it shows only when the text is really cut. It behaves as a tooltip under a
 * `TooltipTrigger` does: it stays 1.5 seconds after the pointer leaves, and
 * while the pointer is on it, so the text can be reached and selected.
 */
function CellText({
  children,
  className,
  isHovered,
  isFocusVisible,
}: CellTextProps) {
  const ref = useRef<HTMLSpanElement>(null);
  const [isOpen, setOpen] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const wasHovered = useRef(false);
  const isTooltipHovered = useRef(false);

  const closeNow = useCallback(() => {
    clearTimeout(timer.current);
    setOpen(false);
  }, []);

  const schedule = useCallback(
    (open: boolean, delay: number) => {
      clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        const text = ref.current;
        const shows = open && !!text && text.scrollWidth > text.clientWidth;
        if (shows && closeShownCellText !== closeNow) {
          closeShownCellText?.();
          closeShownCellText = closeNow;
        } else if (!shows && closeShownCellText === closeNow) {
          closeShownCellText = null;
        }
        setOpen(shows);
      }, delay);
    },
    [closeNow],
  );

  useEffect(
    () => () => {
      if (closeShownCellText === closeNow) closeShownCellText = null;
    },
    [closeNow],
  );

  useEffect(() => {
    if (isFocusVisible) schedule(true, 0);
    else if (isHovered) schedule(true, CUT_TEXT_DELAY);
    // Left by the pointer, the tooltip waits to be reached; left by the
    // keyboard, it goes at once.
    else schedule(false, wasHovered.current ? CUT_TEXT_CLOSE_DELAY : 0);
    wasHovered.current = isHovered;
    return () => clearTimeout(timer.current);
  }, [isHovered, isFocusVisible, schedule]);

  // The tooltip asks to open when the pointer comes onto it and to close when
  // it leaves; it also asks to close when the page scrolls under it.
  const onOpenChange = (open: boolean) => {
    if (open) {
      isTooltipHovered.current = true;
      clearTimeout(timer.current);
    } else {
      schedule(false, isTooltipHovered.current ? CUT_TEXT_CLOSE_DELAY : 0);
      isTooltipHovered.current = false;
    }
  };

  // Escape puts the tooltip away until the cell is left: React Aria listens
  // for it on a trigger, and this tooltip has none. As there, that Escape is
  // the tooltip's alone: it does not go on to clear the table's selection or
  // close a dialog around it.
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      closeNow();
    };
    document.addEventListener("keydown", onKeyDown, true);
    return () => document.removeEventListener("keydown", onKeyDown, true);
  }, [isOpen, closeNow]);

  return (
    <>
      <span ref={ref} data-slot="table-cell-text" className={className}>
        {children}
      </span>
      <Tooltip
        variant="rich"
        triggerRef={ref}
        isOpen={isOpen}
        onOpenChange={onOpenChange}
      >
        {children}
      </Tooltip>
    </>
  );
}

export type TableFooterProps<T extends object> = Omit<
  AriaTableFooterProps<T>,
  "className"
> & { className?: string };

/** A trailing row for totals; render `Row` / `Cell` inside. */
export function TableFooter<T extends object>({
  className,
  ...props
}: TableFooterProps<T>) {
  const { partsFor } = useTable();
  return (
    <AriaTableFooter
      data-slot="table-footer"
      {...props}
      className={partsFor().footer({ className })}
    />
  );
}
