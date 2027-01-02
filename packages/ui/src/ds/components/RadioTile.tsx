"use client";

import { createContext, type ReactNode, useId } from "react";

import { configOf, extendRecipe, type RecipeExtension } from "../recipe";
import { useRecipe } from "../recipes-provider";
import { tv } from "../utils";
import { Radio, RadioGroup, type RadioGroupProps, type RadioProps } from "./Radio";

/**
 * The kit's radio tile, as a recipe: its parts (`slots`). It is the one drawn
 * where neither `RadioTileRecipeContext` nor `RecipesProvider` gives one; a
 * project's own is `extendRadioTileRecipe`.
 *
 * Its classes go over the `radio` recipe's, which draws the circle. `base`
 * reads the radio's states as React Aria marks them on the tile
 * (`data-selected:`), and a part as `group-data-selected/rd:`.
 */
export const radioTileRecipe = tv({
  slots: {
    base: [
      "min-w-0 gap-4 rounded-shape-medium border border-outline-variant px-4 py-1 transition-colors motion-reduce:transition-none duration-short-2",
      // Each state is kept off the others': which of two classes wins is the
      // stylesheet's order, and not theirs.
      "data-selected:not-data-invalid:not-data-disabled:border-primary data-selected:not-data-invalid:not-data-disabled:bg-primary/8",
      "data-invalid:not-data-disabled:border-error data-selected:data-invalid:not-data-disabled:bg-error/8",
      "data-disabled:border-on-surface/12",
    ],
    // The circle's box, a part of the radio's: the tile changes nothing of it.
    target: "",
    text: "flex min-w-0 flex-col py-1",
    title:
      "text-title-small font-title-small text-on-surface group-data-disabled/rd:text-on-surface/38",
    description:
      "text-body-medium font-body-medium text-on-surface-variant group-data-disabled/rd:text-on-surface/38",
  },
});

/** The type of a radio tile's recipe: the kit's, or a project's extension of it. */
export type RadioTileRecipe = typeof radioTileRecipe;

type RadioTilePart = "target" | "text" | "title" | "description";

/** What a project adds to a radio tile's recipe: `RecipeExtension` says what
 *  each part does. */
export type RadioTileRecipeExtension = RecipeExtension<
  "base" | RadioTilePart,
  Record<never, never>,
  object
>;

/**
 * A project's radio tile: a recipe (the kit's unless another is given) with
 * the project's classes added. Given to `RecipesProvider` as `radioTile`,
 * every one under it is drawn with it.
 *
 *   const radioTile = extendRadioTileRecipe({
 *     slots: { base: "rounded-none", title: "uppercase" },
 *   });
 *
 * The keyboard's focus shows on the circle. A project that hides it
 * (`target: "hidden"`) draws the focus on the tile, and keeps the choice from
 * resting on a colour alone:
 *
 *   slots: {
 *     target: "hidden",
 *     base: "outline-none outline-3 outline-offset-2 outline-ring data-focus-visible:outline-solid data-selected:border-2",
 *   }
 */
export function extendRadioTileRecipe(
  extension: RadioTileRecipeExtension,
  from: RadioTileRecipe = radioTileRecipe,
): RadioTileRecipe {
  return extendRecipe("RadioTile", from, extension);
}

/** A recipe for those under it alone. It wins over `RecipesProvider`, the
    usual way; empty where none is given. */
export const RadioTileRecipeContext = createContext<RadioTileRecipe | null>(null);

declare module "../recipes-provider" {
  interface Recipes {
    radioTile: RadioTileRecipe;
    radioTileGroup: RadioTileGroupRecipe;
  }
}

export type RadioTileProps = Omit<RadioProps, "children" | "classNames"> & {
  /** What is chosen: the radio's name. */
  title: ReactNode;
  /** A line under the title: the radio's description. */
  description?: ReactNode;
  /** Classes for the named parts, the radio's own (`stateLayer`, `ring`,
      `dot`) among them. */
  classNames?: Partial<Record<RadioTilePart, string>> & RadioProps["classNames"];
};

/**
 * A radio drawn as a tile, with a title and a description, in a
 * `RadioTileGroup`: a few choices that each need a word of explanation.
 *
 *   <RadioTileGroup label="Delivery day" defaultValue="tue">
 *     <RadioTile value="mon" title="Monday" description="16 November" />
 *     <RadioTile value="tue" title="Tuesday" description="17 November" />
 *   </RadioTileGroup>
 *
 * It is the kit's `Radio`, and takes its props: its keyboard, its form
 * behaviour and its states are the radio's. The whole tile is pressed. The
 * chosen one takes the `primary` outline over an 8 % tint, and the circle
 * stays, so that the choice does not rest on a colour.
 *
 * The title alone is the radio's name, and the description describes it.
 *
 * Material 3 does not describe this component. What it borrows:
 *
 * - **The radio**: https://m3.material.io/components/radio-button/specs, and
 *   https://m3.material.io/components/radio-button/accessibility: the label is
 *   pressed as the circle is, and is its name.
 * - **The tile**: https://m3.material.io/components/cards/specs: an outlined
 *   card's medium corner and its 1dp `outline-variant` outline.
 * - **The text**: https://m3.material.io/styles/typography: `title-small` over
 *   `body-medium`.
 *
 * Its look is a recipe (`radioTileRecipe`, `extendRadioTileRecipe`), and the
 * circle's is the radio's. Parts, each with its key in `classNames`: `target`
 * (`data-slot="radio-target"`), `text` (`radio-tile-text`), `title`
 * (`radio-tile-title`) and `description` (`radio-tile-description`). The root
 * is `data-slot="radio-tile"` and takes `className`.
 */
export function RadioTile({
  title,
  description,
  className,
  classNames,
  ...props
}: RadioTileProps) {
  const recipe = useRecipe("radioTile", RadioTileRecipeContext, radioTileRecipe);
  const s = recipe();
  const titleId = useId();
  const descriptionId = useId();
  const { target, text, title: titleClass, description: descriptionClass, ...circle } =
    classNames ?? {};
  // The radio is a label around all it holds: named by its title alone, so
  // that the description is not its name too.
  const describedBy =
    [props["aria-describedby"], description ? descriptionId : undefined]
      .filter(Boolean)
      .join(" ") || undefined;
  return (
    <Radio
      data-slot="radio-tile"
      {...props}
      aria-labelledby={props["aria-labelledby"] ?? (props["aria-label"] ? undefined : titleId)}
      aria-describedby={describedBy}
      className={s.base({ className })}
      classNames={{ ...circle, target: s.target({ className: target }) }}
    >
      <span data-slot="radio-tile-text" className={s.text({ className: text })}>
        <span
          id={titleId}
          data-slot="radio-tile-title"
          className={s.title({ className: titleClass })}
        >
          {title}
        </span>
        {description && (
          <span
            id={descriptionId}
            data-slot="radio-tile-description"
            className={s.description({ className: descriptionClass })}
          >
            {description}
          </span>
        )}
      </span>
    </Radio>
  );
}

/**
 * The kit's set of radio tiles, as a recipe: its parts, and its `layout`. A
 * project's own is `extendRadioTileGroupRecipe`. The label, the supporting
 * text and the error are drawn by the `radioGroup` recipe.
 */
export const radioTileGroupRecipe = tv({
  slots: {
    // Over the radio group's own: its label, its tiles and its supporting
    // text stand one under another, whichever way the tiles do.
    base: "flex-col flex-nowrap items-stretch gap-3",
    tiles: "gap-3",
  },
  variants: {
    layout: {
      // As many as fit, of one width, none narrower than `--radio-tile-min`.
      row: {
        tiles:
          "grid grid-cols-[repeat(auto-fit,minmax(min(100%,var(--radio-tile-min,10rem)),1fr))]",
      },
      column: { tiles: "flex flex-col" },
    },
  },
  defaultVariants: { layout: "row" },
});

/** The type of a radio tile group's recipe: the kit's, or a project's extension of it. */
export type RadioTileGroupRecipe = typeof radioTileGroupRecipe;

type RadioTileLayout = "row" | "column";

/** What a project adds to a radio tile group's recipe, or puts in place of a
 *  value of it: `RecipeExtension` says what each part does. */
export type RadioTileGroupRecipeExtension = RecipeExtension<
  "base" | "tiles",
  { layout: RadioTileLayout },
  object
>;

/**
 * A project's set of radio tiles: a recipe (the kit's unless another is given)
 * with the project's values in place of those of the same name. Given to
 * `RecipesProvider` as `radioTileGroup`.
 *
 *   const radioTileGroup = extendRadioTileGroupRecipe({
 *     slots: { tiles: "gap-2 [--radio-tile-min:14rem]" },
 *     defaultVariants: { layout: "column" },
 *   });
 */
export function extendRadioTileGroupRecipe(
  extension: RadioTileGroupRecipeExtension,
  from: RadioTileGroupRecipe = radioTileGroupRecipe,
): RadioTileGroupRecipe {
  return extendRecipe("RadioTileGroup", from, extension);
}

/** A recipe for those under it alone. It wins over `RecipesProvider`, the
    usual way; empty where none is given. */
export const RadioTileGroupRecipeContext = createContext<RadioTileGroupRecipe | null>(null);

export type RadioTileGroupProps = Omit<RadioGroupProps, "orientation" | "classNames"> & {
  /** Tiles side by side, on as many lines as they need, or one under another.
      Left out, it is the recipe's default: `row` in the kit's. */
  layout?: RadioTileLayout;
  /** Classes for the named parts, the radio group's own (`label`,
      `supportingText`, `error`) among them. */
  classNames?: { tiles?: string } & RadioGroupProps["classNames"];
};

/**
 * The one choice among `RadioTile`s: the kit's `RadioGroup`, with its label,
 * its supporting text, its error message and its form behaviour, around tiles
 * laid out side by side (`layout="row"`) or one under another (`column`).
 *
 * In a row every tile has one width and one height, as many on a line as fit
 * at 10rem or more; a class that sets `--radio-tile-min` gives another least
 * width. It is one tab stop, and the arrow keys move the choice, the way the
 * page is read.
 *
 * Material 3 does not describe this component. It borrows the set of radio
 * buttons (https://m3.material.io/components/radio-button/accessibility), and
 * departs from one advice of
 * https://m3.material.io/components/radio-button/guidelines: "Avoid using
 * horizontal radio button lists". In a plain row it is unclear which circle a
 * label belongs to; here an outline holds each pair together. Keep to five
 * tiles or fewer, and prefer `column` where the descriptions are long.
 *
 * Its look is a recipe (`radioTileGroupRecipe`,
 * `extendRadioTileGroupRecipe`), whose default `layout` a project may change.
 * Its one part, with its key in `classNames`, is `tiles`
 * (`data-slot="radio-tile-group-tiles"`). The root is
 * `data-slot="radio-tile-group"` with `data-layout`, and takes `className`.
 */
export function RadioTileGroup({
  layout: layoutProp,
  children,
  className,
  classNames,
  ...props
}: RadioTileGroupProps) {
  const recipe = useRecipe("radioTileGroup", RadioTileGroupRecipeContext, radioTileGroupRecipe);
  const layout =
    layoutProp ?? (configOf(recipe).defaultVariants.layout as RadioTileLayout);
  const s = recipe({ layout });
  const { tiles, ...group } = classNames ?? {};
  return (
    <RadioGroup
      data-slot="radio-tile-group"
      data-layout={layout}
      {...props}
      // In a row, the arrow keys follow the reading direction.
      orientation={layout === "row" ? "horizontal" : "vertical"}
      className={s.base({ className })}
      classNames={group}
    >
      <div data-slot="radio-tile-group-tiles" className={s.tiles({ className: tiles })}>
        {children}
      </div>
    </RadioGroup>
  );
}

export default RadioTile;
