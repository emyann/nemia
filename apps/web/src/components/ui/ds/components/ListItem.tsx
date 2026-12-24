"use client";

import { createContext, type ReactNode } from "react";

import { Body } from "../primitives/Typography";
import { extendRecipe, type RecipeExtension } from "../recipe";
import { useRecipe } from "../recipes-provider";
import { tv } from "../utils";

/**
 * Material's list item, as a recipe: its parts (`slots`) and what a selected
 * row is. It is the one drawn where neither `ListItemRecipeContext` nor
 * `RecipesProvider` gives one; a project's own is `extendListItemRecipe`.
 */
export const listItemRecipe = tv({
  slots: {
    // The pointer's hand only inside a `GridListItem`, which is what makes
    // a row pressable: a row in a plain `ul` is read, not pressed.
    base: "w-full min-h-[56px] py-2 pl-4 pr-4 flex items-center relative overflow-hidden transition-colors motion-reduce:transition-none duration-short-4 in-data-[slot=grid-list-item]:cursor-pointer",
    stateLayer: [
      "absolute inset-0 transition motion-reduce:transition-none pointer-events-none",
      "bg-on-surface opacity-0 group-hover/grid-list-item:state-opacity-hover group-data-focus-visible/grid-list-item:state-opacity-focus group-data-pressed/grid-list-item:state-opacity-pressed group-data-dragging/grid-list-item:state-opacity-dragged",
    ],
    // min-w-0: a flex child is at least as wide as its text unless told
    // otherwise, and a headline cut to one line could not be cut.
    content: "flex min-w-0 flex-col justify-center grow",
    headline: "text-on-surface",
    supportingText: "text-on-surface-variant",
    leadingElement: "mr-4 flex items-center justify-center shrink-0",
    trailingElement: "ml-4 flex items-center justify-center shrink-0",
  },
  // In this order, since a later axis wins: a selected row that is disabled
  // keeps the selected colours.
  variants: {
    isDisabled: {
      true: {
        base: "text-on-surface/38 in-data-[slot=grid-list-item]:cursor-default",
        headline: "text-on-surface/38",
        supportingText: "text-on-surface-variant/38",
      },
      false: {},
    },
    // Material's selected list item: the container on secondary-container,
    // and every text and icon on it on on-secondary-container
    // (md.comp.list.list-item.selected.*).
    selection: {
      unselected: {},
      selected: {
        base: "bg-secondary-container text-on-secondary-container",
        headline: "text-on-secondary-container",
        supportingText: "text-on-secondary-container",
      },
    },
    // Material's heights: 56dp for one line, 72dp for two.
    lines: {
      one: {},
      two: { base: "min-h-[72px]" },
    },
  },
  defaultVariants: { isDisabled: false, selection: "unselected", lines: "one" },
});

/** The type of a list item's recipe: Material's, or a project's extension of it. */
export type ListItemRecipe = typeof listItemRecipe;

/** What a project adds to a list item's recipe, or puts in place of a value of
 *  it: `RecipeExtension` says what each part does. */
export type ListItemRecipeExtension = RecipeExtension<
  | "base"
  | "stateLayer"
  | "content"
  | "headline"
  | "supportingText"
  | "leadingElement"
  | "trailingElement",
  { selection: "unselected" | "selected" },
  { isDisabled?: boolean; lines?: "one" | "two" },
  // The row says which it is: there is no default to change.
  Record<never, never>
>;

declare module "../recipes-provider" {
  interface Recipes {
    listItem: ListItemRecipe;
  }
}

/**
 * A project's list item: a recipe (Material's unless another is given) with
 * the project's values added, or put in place of those of the same name. Given
 * to `RecipesProvider` as `listItem`, every row under it is drawn with it.
 *
 *   const listItem = extendListItemRecipe({
 *     slots: { base: "px-6", stateLayer: "group-hover/grid-list-item:opacity-0" },
 *     variants: {
 *       selection: { selected: { base: "bg-tertiary-container", headline: "text-on-tertiary-container" } },
 *     },
 *   });
 *
 * `selection` is `unselected` or `selected`; a `selected` of the project's
 * says every part's colour, and one it leaves out is the plain row's. A state's
 * effect is left out by the class that undoes it on the part `stateLayer`: a
 * row's states are its `GridListItem`'s, read as `group-hover/grid-list-item:`,
 * `group-data-focus-visible/grid-list-item:`, `group-data-pressed/grid-list-item:`
 * and `group-data-dragging/grid-list-item:`. A rule may name `isDisabled` and
 * `lines` (`one`, or `two` with supporting text).
 */
export function extendListItemRecipe(
  extension: ListItemRecipeExtension,
  from: ListItemRecipe = listItemRecipe,
): ListItemRecipe {
  return extendRecipe("ListItem", from, extension);
}

/** A recipe for the rows under it alone. It wins over `RecipesProvider`, the
    usual way; empty where none is given. */
export const ListItemRecipeContext = createContext<ListItemRecipe | null>(null);

export type ListItemProps = {
  className?: string;
  /** Classes for the named parts. */
  classNames?: {
    stateLayer?: string;
    leadingElement?: string;
    content?: string;
    headline?: string;
    supportingText?: string;
    trailingElement?: string;
  };
  headline: ReactNode;
  supportingText?: ReactNode;
  leadingElement?: ReactNode;
  trailingElement?: ReactNode;
  isDisabled?: boolean;
  isSelected?: boolean;
  // Interaction states forwarded from the parent `GridListItem` render props.
  // Styling is driven by the `group-*/grid-list-item` classes in `stateLayer`,
  // so these are accepted but not consumed directly.
  isHovered?: boolean;
  isPressed?: boolean;
  isFocused?: boolean;
};

/**
 * MD3 list item: a headline, optional supporting text, and a leading and a
 * trailing element. It draws the row; `GridListItem` gives it its behaviour.
 * In a plain `ul` or `li` it is a row that is read: no hover, no pointer's
 * hand, nothing to press.
 *
 *   <ListItem
 *     headline="Design principles"
 *     supportingText="Edited yesterday"
 *     leadingElement={<Avatar alt="Ada Martin" fallback="AM" />}
 *     trailingElement={<Label>12 MB</Label>}
 *   />
 *
 * `headline` is Material's label text, in body-large on `on-surface`;
 * `supportingText` is body-medium on `on-surface-variant`. Both are any
 * node, drawn in a `div`, and both wrap: to cut a long name to one line, pass
 * it wrapped (`<span className="block truncate">`) and give the list a
 * width. `leadingElement` and `trailingElement` are whatever a slot holds
 * (an icon, an avatar, a checkbox, text), 16dp from the text. The row is at
 * least 56dp high, 72dp with supporting text, with 16dp at each side.
 * `isDisabled` draws it at 38%, `isSelected` on `secondary-container` with
 * its text on `on-secondary-container`.
 *
 * Gaps: Material's three-line item (88dp, its content aligned to the top),
 * its overline, and the expressive list's segmented shapes are not built. `isHovered`, `isPressed` and
 * `isFocused` are accepted and not read: the state layer follows the
 * `GridListItem` around it.
 *
 * **Its look is a recipe** (`listItemRecipe`): a project gives its own classes
 * to a part, or its own `selected`, with `extendListItemRecipe` and
 * `RecipesProvider`. It is a client part that a server page may draw.
 *
 * Parts, each with its `data-slot` and its key in `classNames`: `stateLayer`
 * (`state-layer`), `leadingElement` (`list-item-leading-element`), `content`
 * (`list-item-content`), `headline` (`list-item-headline`), `supportingText`
 * (`list-item-supporting-text`), `trailingElement`
 * (`list-item-trailing-element`). The root is `data-slot="list-item"` and
 * takes `className`.
 *
 * Spec: https://m3.material.io/components/lists/{overview,specs,guidelines,accessibility}
 */
export default function ListItem(props: ListItemProps) {
  const {
    className,
    classNames,
    headline,
    supportingText,
    leadingElement,
    trailingElement,
    isDisabled,
    isSelected,
  } = props;

  const recipe = useRecipe("listItem", ListItemRecipeContext, listItemRecipe);
  const s = recipe({
    isDisabled,
    selection: isSelected ? "selected" : "unselected",
    lines: supportingText ? "two" : "one",
  });

  return (
    <div data-slot="list-item" className={s.base({ className })}>
      <div
        data-slot="state-layer"
        className={s.stateLayer({ className: classNames?.stateLayer })}
      />
      <div className="relative flex w-full items-center">
        {leadingElement && (
          <div
            data-slot="list-item-leading-element"
            className={s.leadingElement({ className: classNames?.leadingElement })}
          >
            {leadingElement}
          </div>
        )}
        <div
          data-slot="list-item-content"
          className={s.content({ className: classNames?.content })}
        >
          {/* Material's list item label text is body-large (16/24), in
              on-surface: md.comp.list.list-item.label-text. */}
          <Body
            size="large"
            data-slot="list-item-headline"
            className={s.headline({ className: classNames?.headline })}
            component="div"
          >
            {headline}
          </Body>
          {supportingText && (
            <Body
              data-slot="list-item-supporting-text"
              className={s.supportingText({ className: classNames?.supportingText })}
              component="div"
            >
              {supportingText}
            </Body>
          )}
        </div>
        {trailingElement && (
          <div
            data-slot="list-item-trailing-element"
            className={s.trailingElement({ className: classNames?.trailingElement })}
          >
            {trailingElement}
          </div>
        )}
      </div>
    </div>
  );
}
