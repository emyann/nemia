"use client";

import { createContext, type ElementType, type HTMLAttributes, type ReactNode } from "react";

import { Label, Title } from "../primitives/Typography";
import { configOf, extendRecipe, type RecipeExtension, sayUnknownNames } from "../recipe";
import { useRecipe } from "../recipes-provider";
import { tv } from "../utils";

/**
 * Material's top app bar, as a recipe: its parts (`slots`) and the values of
 * `variant`. It is the one drawn where neither `TopAppBarRecipeContext` nor
 * `RecipesProvider` gives one; a project's own is `extendTopAppBarRecipe`.
 */
export const topAppBarRecipe = tv({
  slots: {
    // `md.comp.app-bar.*.container.color` = surface, elevation 0, square.
    base: "bg-surface text-on-surface flex w-full flex-col justify-center",
    // The row that carries the leading action and the trailing actions. Always
    // 64dp — the small bar's whole height, and the top band of the taller ones.
    row: "flex h-16 shrink-0 items-center gap-1 px-1",
    leading: "flex shrink-0 items-center",
    // Holds the title on the single-row types.
    inlineTitle: "min-w-0 flex-1 px-3",
    actions: "flex shrink-0 items-center gap-1",
    // The title block of the two-row types, bottom-aligned with 16dp padding.
    stackedTitle: "flex flex-col justify-end px-4 pb-6",
    // The search app bar's search (`md.comp.app-bar.search.{leading,trailing}
    // -space`, `…container.color`, `…label.color`).
    search: [
      "flex min-w-0 flex-1 items-center px-2",
      "[&_[data-slot=search-bar]]:bg-surface-container [&_[data-slot=search-bar]]:shadow-none",
      "[&_[data-slot=search-view]]:bg-surface-container [&_[data-slot=search-view]]:shadow-none",
    ],
    title: "truncate",
    subtitle: "text-on-surface-variant truncate",
  },
  variants: {
    // Each type's height, and the type-scale roles of its title and subtitle
    // (`…title.font`, `…subtitle.font`).
    variant: {
      small: {
        base: "h-16",
        title: "text-title-large font-title-large",
        subtitle: "text-label-medium font-label-medium",
      },
      // Both sides get the same minimum so a leading icon and a trailing one
      // balance and the title lands in the middle. With an uneven number of
      // actions it is centred in what is left, which is the honest fallback —
      // the spec's own configuration is one icon each side.
      "center-aligned": {
        base: "h-16",
        inlineTitle: "px-0 text-center",
        leading: "min-w-12 justify-start",
        actions: "min-w-12 justify-end",
        title: "text-title-large font-title-large",
        subtitle: "text-label-medium font-label-medium",
      },
      // `md.comp.app-bar.medium.container.height`
      medium: {
        base: "h-28",
        title: "text-headline-small font-headline-small",
        subtitle: "text-label-large font-label-large",
      },
      // `md.comp.app-bar.large.container.height`
      large: {
        base: "h-38",
        title: "text-headline-medium font-headline-medium",
        subtitle: "text-title-medium font-title-medium",
      },
    },
  },
  defaultVariants: { variant: "small" },
});

/** The type of a top app bar's recipe: Material's, or a project's extension of
 *  it. */
export type TopAppBarRecipe = typeof topAppBarRecipe;

type TopAppBarVariant = "small" | "center-aligned" | "medium" | "large";

type TopAppBarPart =
  | "row"
  | "leading"
  | "inlineTitle"
  | "stackedTitle"
  | "title"
  | "subtitle"
  | "search"
  | "actions";

/** What a project adds to a top app bar's recipe, or puts in place of a value
 *  of it: `RecipeExtension` says what each part does. */
export type TopAppBarRecipeExtension = RecipeExtension<
  "base" | TopAppBarPart,
  { variant: TopAppBarVariant },
  object
>;

declare module "../recipes-provider" {
  interface Recipes {
    topAppBar: TopAppBarRecipe;
  }
}

/**
 * A project's top app bar: a recipe (Material's unless another is given) with
 * the project's values put in place of those of the same name. Given to
 * `RecipesProvider` as `topAppBar`, every bar under it is drawn with it.
 *
 *   const topAppBar = extendTopAppBarRecipe({
 *     slots: { base: "border-b border-outline-variant" },
 *     variants: {
 *       variant: {
 *         small: { base: "h-16", title: "text-title-medium font-title-medium uppercase" },
 *       },
 *     },
 *     defaultVariants: { variant: "center-aligned" },
 *   });
 *
 * `variant` takes no new name: `small` and `center-aligned` draw the title on
 * the row of the actions, `medium` and `large` on a row of its own. A value
 * says the bar's height, and the type of the title and the subtitle: one left
 * out is `title-large`, or `label-medium` for the subtitle. A bar with
 * `search` is drawn in `small`.
 */
export function extendTopAppBarRecipe(
  extension: TopAppBarRecipeExtension,
  from: TopAppBarRecipe = topAppBarRecipe,
): TopAppBarRecipe {
  return extendRecipe("TopAppBar", from, extension);
}

/** A recipe for the top app bars under it alone. It wins over
    `RecipesProvider`, the usual way; empty where none is given. */
export const TopAppBarRecipeContext = createContext<TopAppBarRecipe | null>(null);

export type TopAppBarProps = Omit<HTMLAttributes<HTMLElement>, "title"> & {
  /** Material's four types. Left out, it is the recipe's default: `small` in
   *  Material's. */
  variant?: TopAppBarVariant;
  title: ReactNode;
  /** A second line under the title, at the spec's per-size type role. */
  subtitle?: ReactNode;
  /** The navigation action — a menu or back `IconButton`. */
  leading?: ReactNode;
  /** Trailing actions for this screen. Three at most, says the spec. A
      `Toolbar` here makes them one toolbar. */
  actions?: ReactNode;
  /** The search app bar: a `SearchView` or `SearchBar` in the title's
      place. The title stays, as a visually hidden heading. */
  search?: ReactNode;
  /** Heading level for the title. Default 1. */
  headingLevel?: 1 | 2 | 3 | 4 | 5 | 6;
  className?: string;
  /** Classes for the named parts. */
  classNames?: Partial<Record<TopAppBarPart, string>>;
};

/**
 * The top app bar — a leading navigation action, the screen's title, and the
 * actions that belong to that screen.
 *
 *   <TopAppBar
 *     title="Tables & QR"
 *     leading={
 *       <IconButton variant="standard" icon={MenuIcon} aria-label="Open navigation" />
 *     }
 *     actions={
 *       <IconButton variant="standard" icon={SearchIcon} aria-label="Search tables" />
 *     }
 *   />
 *
 * Spec: https://m3.material.io/components/app-bars/overview · .../specs ·
 * .../guidelines · .../accessibility
 *
 * Four types, all four the spec's baseline set:
 *
 * | `variant` | height | title | title type |
 * | --- | --- | --- | --- |
 * | `small` (default) | 64dp | leading-aligned, on the action row | `title-large` |
 * | `center-aligned` | 64dp | centred, on the action row | `title-large` |
 * | `medium` | 112dp | leading-aligned, on its own row below | `headline-small` |
 * | `large` | 152dp | leading-aligned, on its own row below | `headline-medium` |
 *
 * (`md.comp.app-bar.{small,medium,large}.container.height`,
 * `…{small,medium,large}.title.font`.) The container is `surface` at
 * elevation 0 with square corners, the leading and trailing icons are 24dp and
 * `on-surface-variant`, and the optional `subtitle` takes the spec's per-size
 * type — `label-medium`, `label-large`, `title-medium`.
 *
 * **The title is a real heading.** `headingLevel` (default 1, since an app
 * bar's title is usually the page's own) renders it as `h1`…`h6`, so a screen
 * reader's heading list has the screen's name in it rather than a styled div.
 *
 * **The bar is a `<header>`, so at document level it is the page's `banner`
 * landmark** — and a page may have only one. That matches the spec, which puts
 * one top app bar on a screen. A second bar belonging to a pane rather than
 * the page goes inside a `<section>`, `<main>` or `<article>`, which takes its
 * header out of the banner role; `aria-label` passes through for the rest.
 *
 * **Its look is a recipe** (`topAppBarRecipe`): a project puts a variant of its
 * own in the place of one of Material's, or changes the default, with
 * `extendTopAppBarRecipe` and `RecipesProvider`. The names of `variant` stay
 * Material's four, since each decides where the title stands.
 *
 * Parts, each with its `data-slot` and its key in `classNames`: `row`
 * (`top-app-bar-row`), `leading` (`top-app-bar-leading`), `inlineTitle` or
 * `stackedTitle`, the box around the title on one row or on its own
 * (`top-app-bar-title`), `title` (`top-app-bar-headline`), `subtitle`
 * (`top-app-bar-subtitle`), `search` (`top-app-bar-search`), `actions`
 * (`top-app-bar-actions`). The root is `data-slot="top-app-bar"` with
 * `data-variant`, and takes `className`.
 *
 * It is a client part that a server page may draw. The
 * `leading` and `actions` slots take the interactive parts — pass
 * `IconButton`s, which bring their own client boundary. A screen that wants
 * its actions as Material's toolbar, with the arrow keys between them,
 * passes a `Toolbar` into `actions`; the bar does not make one itself.
 *
 * **The search app bar.** `search` puts a search where the title was, 8dp
 * from the leading and trailing elements (`md.comp.app-bar.search.*`): pass
 * the kit's `SearchView` (or `SearchBar`). The bar draws it on
 * `surface-container` with no shadow and its hint in `on-surface-variant`,
 * the search app bar's own colours, by its `data-slot`; another element is
 * passed through as it is. The title stays the page's heading, visually
 * hidden, so the heading list still names the screen. `search` makes the
 * bar one 64dp row whatever `variant` says: Material's search app bar is a
 * type of its own, not a medium or a large one.
 *
 * Deviations:
 * - **No on-scroll behaviour.** MD3's app bar changes elevation and, for the
 *   medium and large types, collapses to the small height as content scrolls
 *   under it. That needs a scroll container the kit does not own, so it is not
 *   implemented rather than half-implemented: the bar renders at one size, and
 *   an app that wants the collapse drives `variant` from its own scroll state.
 * - **The M3-Expressive "flexible" app bars are not implemented.** Expressive
 *   deprecates `medium` and `large` in favour of `medium-flexible` and
 *   `large-flexible` (112/120dp, with a two-line title). The kit follows the
 *   baseline token set throughout — the same choice `BottomNavigation` makes —
 *   so those two are what ship here.
 */
export function TopAppBar({
  variant: variantProp,
  title,
  subtitle,
  leading,
  actions,
  search,
  headingLevel = 1,
  className,
  classNames,
  ...rest
}: TopAppBarProps) {
  const recipe = useRecipe("topAppBar", TopAppBarRecipeContext, topAppBarRecipe);
  sayUnknownNames("TopAppBar", recipe, { variant: variantProp });
  const variant =
    variantProp ?? (configOf(recipe).defaultVariants.variant as TopAppBarVariant);
  const hasSearch = search !== undefined && search !== null;
  const s = recipe({ variant: hasSearch ? "small" : variant });
  const isStacked = !hasSearch && (variant === "medium" || variant === "large");

  const heading = `h${headingLevel}` as ElementType;

  const titleBlock = (
    <>
      <Title
        component={heading as "h1"}
        data-slot="top-app-bar-headline"
        className={s.title({ className: classNames?.title })}
      >
        {title}
      </Title>
      {subtitle ? (
        <Label
          component="div"
          data-slot="top-app-bar-subtitle"
          className={s.subtitle({ className: classNames?.subtitle })}
        >
          {subtitle}
        </Label>
      ) : null}
    </>
  );

  return (
    <header
      data-slot="top-app-bar"
      data-variant={variant}
      {...rest}
      className={s.base({ className })}
    >
      <div data-slot="top-app-bar-row" className={s.row({ className: classNames?.row })}>
        <div
          data-slot="top-app-bar-leading"
          className={s.leading({ className: classNames?.leading })}
        >
          {leading}
        </div>
        {/* On a stacked bar this row holds only the actions; the title moves
            below it, which is the whole difference between the types. */}
        {hasSearch ? (
          <>
            <div data-slot="top-app-bar-title" className="sr-only">
              {titleBlock}
            </div>
            <div
              data-slot="top-app-bar-search"
              className={s.search({ className: classNames?.search })}
            >
              {search}
            </div>
          </>
        ) : isStacked ? (
          <div className="flex-1" />
        ) : (
          <div
            data-slot="top-app-bar-title"
            className={s.inlineTitle({ className: classNames?.inlineTitle })}
          >
            {titleBlock}
          </div>
        )}
        <div
          data-slot="top-app-bar-actions"
          className={s.actions({ className: classNames?.actions })}
        >
          {actions}
        </div>
      </div>
      {isStacked ? (
        <div
          data-slot="top-app-bar-title"
          className={s.stackedTitle({ className: classNames?.stackedTitle })}
        >
          {titleBlock}
        </div>
      ) : null}
    </header>
  );
}

export default TopAppBar;
