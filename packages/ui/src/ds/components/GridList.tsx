"use client";

import { createContext, useContext } from "react";
import {
  CollectionRendererContext,
  GridList as AriaGridList,
  GridListItem as AriaGridListItem,
  type GridListItemProps,
  type GridListProps,
  type GridListRenderProps,
  type Selection,
} from "react-aria-components";
import { GlideRow, GlideRows, glideRows } from "../glide";
import { DragIndicatorIcon } from "../icons";
import { extendRecipe, type RecipeExtension } from "../recipe";
import { useRecipe } from "../recipes-provider";
import { composeTailwindRenderProps } from "../render-props";
import { tv } from "../utils";
import IconButton from "./IconButton";

// What a drag shows. The place between two rows where the drop will land is
// React Aria's drop indicator, which it renders unstyled: a 2dp line on
// `primary`. A row, or the whole list, that is dropped *onto* takes the
// drop zone's look: a `primary` outline and its 8% tint.
const dropLine =
  "[&_.react-aria-DropIndicator[data-drop-target]]:outline-1 [&_.react-aria-DropIndicator[data-drop-target]]:outline-solid [&_.react-aria-DropIndicator[data-drop-target]]:outline-primary";
const droppedOnto =
  "data-drop-target:outline-2 data-drop-target:-outline-offset-2 data-drop-target:outline-solid data-drop-target:outline-primary data-drop-target:bg-primary/8";

/**
 * Material's list, as a recipe: its parts, `base` (the list) and `item` (a row's
 * box), and no axis. It is the one drawn where neither `GridListRecipeContext`
 * nor `RecipesProvider` gives one; a project's own is `extendGridListRecipe`.
 */
export const gridListRecipe = tv({
  slots: {
    base: ["relative overflow-auto", dropLine, droppedOnto, glideRows],
    // The ring is drawn inside the row: a row fills its list, and the list
    // scrolls, so it cuts what is drawn outside it. And it is drawn over the
    // row's content, by a pseudo-element: an outline of the row itself would
    // lie under what the row holds, a selected item's colour for one.
    item: [
      // Square unless a project gives it corners, which then wear the shape its
      // DESIGN.md gives (`--md3-corner-shape`), the ring too.
      "relative outline-none [corner-shape:var(--md3-corner-shape)]",
      "data-focus-visible:after:pointer-events-none data-focus-visible:after:absolute data-focus-visible:after:inset-0 data-focus-visible:after:z-10 data-focus-visible:after:rounded-[inherit] data-focus-visible:after:[corner-shape:inherit] data-focus-visible:after:outline-3 data-focus-visible:after:-outline-offset-3 data-focus-visible:after:outline-ring data-focus-visible:after:outline-solid data-focus-visible:after:content-['']",
      "group/grid-list-item",
      droppedOnto,
    ],
  },
});

/** The type of a list's recipe: the kit's, or a project's extension of it. */
export type GridListRecipe = typeof gridListRecipe;

/** What a project adds to a list's recipe, or puts in place of a value of it:
 *  `RecipeExtension` says what each part does. */
export type GridListRecipeExtension = RecipeExtension<"base" | "item", Record<never, never>, object>;

declare module "../recipes-provider" {
  interface Recipes {
    gridList: GridListRecipe;
  }
}

/**
 * A project's list: a recipe (Material's unless another is given) with the
 * project's classes added to its parts. Given to `RecipesProvider` as
 * `gridList`, every `GridList` under it is drawn with it.
 *
 *   const gridList = extendGridListRecipe({
 *     slots: {
 *       base: "flex flex-col gap-2",
 *       item: "rounded-none rounded-tr-[12px] [corner-shape:bevel] overflow-hidden",
 *     },
 *   });
 *
 * It has no axis. `item` is the box around a row: its corners are those of the
 * keyboard's ring, drawn inside it. The row's own look, its colours and its
 * state layer, is `ListItem`'s recipe (`listItem`), or that of the `Card` it
 * holds. How the rows glide is the kit's.
 */
export function extendGridListRecipe(
  extension: GridListRecipeExtension,
  from: GridListRecipe = gridListRecipe,
): GridListRecipe {
  return extendRecipe("GridList", from, extension);
}

/** A recipe for what is under it alone. It wins over `RecipesProvider`, the
    usual way; empty where none is given. */
export const GridListRecipeContext = createContext<GridListRecipe | null>(null);

/** The keys of the rows as they are drawn, those in a section too. */
function rowsOf({ collection }: GridListRenderProps["state"]) {
  const keys = [];
  for (
    let key = collection.getFirstKey();
    key !== null;
    key = collection.getKeyAfter(key)
  )
    if (collection.getItem(key)?.type === "item") keys.push(key);
  return keys;
}

/**
 * The collection an MD3 list is built on: React Aria `GridList`, which gives
 * the rows their keyboard navigation, selection and actions. It draws
 * nothing of its own; render a `ListItem` inside each `GridListItem`.
 *
 * With `dragAndDropHooks` it shows where a drop will land: a `primary` line
 * between two rows, and a `primary` outline with its tint on a row, or on
 * the list, that is dropped onto.
 *
 * Its rows glide to their new place when their order changes, by a drop or
 * from the page: give each a stable `id`. A row that comes or goes changes the
 * list at once, and so does a list of more than 50 rows, one in React Aria's
 * `Virtualizer`, and one given a `render` of its own.
 *
 * Escape clears the selection, React Aria's default, and the key goes no
 * further. Where the selection is where the app is (the folder that is
 * open, the row a pane shows) and is never cleared, pass
 * `escapeKeyBehavior="none"`: left as it is, Escape would never reach the
 * dialog or the sheet around the list, and never close it.
 *
 * Its look and a `GridListItem`'s are one recipe (`gridListRecipe`): a project
 * gives its own classes to the list, `base` (`data-slot="grid-list"`), and to a
 * row's box, `item` (`grid-list-item`), with `extendGridListRecipe` and
 * `RecipesProvider`. Each takes `className`.
 *
 * Spec: https://m3.material.io/components/lists/{overview,specs,guidelines,accessibility}
 */
export function GridList<T extends object>({
  children,
  ...props
}: GridListProps<T>) {
  const s = useRecipe("gridList", GridListRecipeContext, gridListRecipe)();
  const { isVirtualized } = useContext(CollectionRendererContext);
  return (
    <AriaGridList
      data-slot="grid-list"
      render={
        isVirtualized
          ? undefined
          : (dom, { state }) => (
              <GlideRows {...dom} tag="div" rows={rowsOf(state)} />
            )
      }
      {...props}
      className={composeTailwindRenderProps(
        props.className,
        s.base(),
      )}
    >
      {children}
    </AriaGridList>
  );
}

/**
 * One row of a `GridList`: React Aria's `GridListItem`, which gives the row
 * its focus, its selection, its action and its drag. It draws the kit's
 * focus ring and nothing else; put the row's look inside it (a `ListItem`,
 * or a `Card`, whose state layer follows the row's hover, focus, press and
 * drag). When its children are a string, that string is the row's
 * `textValue` for type-ahead; otherwise give `textValue` yourself.
 *
 * In a list that is dragged (`dragAndDropHooks` on the `GridList`), put a
 * `GridListDragHandle` in each row: the pointer drags the row from anywhere,
 * and the handle is how the keyboard and a screen reader pick it up.
 *
 * Spec: https://m3.material.io/components/lists/{overview,specs,guidelines,accessibility}
 */
export function GridListItem(props: GridListItemProps) {
  const { children, className, ...gridListItemProps } = props;

  const s = useRecipe("gridList", GridListRecipeContext, gridListRecipe)();
  const textValue = typeof children === "string" ? children : undefined;
  return (
    <AriaGridListItem
      data-slot="grid-list-item"
      textValue={textValue}
      render={(dom) => <GlideRow {...dom} tag="div" />}
      {...gridListItemProps}
      className={composeTailwindRenderProps(className, s.item())}
    >
      {children}
    </AriaGridListItem>
  );
}

type GridListDragHandleProps = {
  /** The handle's accessible name. Default `"Drag"`: pass the word of the
   *  page's language, and the row's name with it where rows are many
   *  ("Drag Table A1"). */
  "aria-label"?: string;
  className?: string;
};

/**
 * The handle a row of a dragged list is picked up by: a standard icon button
 * in React Aria's `drag` slot, to put in a `ListItem`'s `leadingElement` or
 * `trailingElement`.
 *
 *   <GridListItem textValue={item.name}>
 *     <ListItem headline={item.name} trailingElement={<GridListDragHandle />} />
 *   </GridListItem>
 *
 * The pointer drags a row from anywhere on it, so the handle does not answer
 * the pointer. It is for the keyboard and for a screen reader: the arrow keys
 * reach it inside the row, Enter picks the row up, the arrows choose where it
 * goes, Enter drops it and Escape puts it back. Without one, a keyboard user
 * cannot move a row, and React Aria says so in the console.
 *
 * Material 3 does not describe a drag handle. Its lists have a dragged state
 * (https://m3.material.io/components/lists/specs), which the row's state
 * layer draws; the handle is a standard icon button
 * (https://m3.material.io/components/icon-buttons/specs).
 */
export function GridListDragHandle({
  "aria-label": label = "Drag",
  className,
}: GridListDragHandleProps) {
  return (
    <IconButton
      slot="drag"
      data-slot="grid-list-drag-handle"
      variant="standard"
      icon={DragIndicatorIcon}
      aria-label={label}
      className={className}
    />
  );
}

export type { GridListDragHandleProps, GridListItemProps, Selection };
