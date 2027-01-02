"use client";

import { createContext, type ReactNode, type Ref, useContext, useMemo } from "react";

import { Body, Headline } from "../primitives/Typography";
import { configOf, extendRecipe, type RecipeExtension, sayUnknownNames } from "../recipe";
import { useRecipe } from "../recipes-provider";
import { tv } from "../utils";
import type { CardContentProps, CardProps, CardRootProps, CardVariants } from "./Card";

/**
 * The client part of `Card.tsx`, which is the file to import from: a recipe
 * reaches a component through a React context, and `Card.tsx` stays
 * server-safe for a page that passes it a function.
 */

/**
 * Material's card, as a recipe: the parts of `Card` and of its `CardContent`
 * (`slots`), and the values of `variant`. It is the one drawn where neither
 * `CardRecipeContext` nor `RecipesProvider` gives one; a project's own is
 * `extendCardRecipe`.
 */
export const cardRecipe = tv({
  slots: {
    base: "relative rounded-shape-medium [corner-shape:var(--md3-corner-shape)] overflow-hidden transition-colors motion-reduce:transition-none duration-short-4",
    stateLayer: [
      // `corner-shape` is not inherited as a radius is: the layer takes it too.
      "absolute inset-0 rounded-[inherit] [corner-shape:inherit] transition motion-reduce:transition-none pointer-events-none",
      "bg-on-surface opacity-0 group-hover/grid-list-item:state-opacity-hover group-data-focus-visible/grid-list-item:state-opacity-focus group-data-pressed/grid-list-item:state-opacity-pressed group-data-dragging/grid-list-item:state-opacity-dragged",
    ],
    content: "flex flex-col p-4",
    media: "relative w-full mb-4 overflow-hidden",
    header: "mb-2",
    headline: "text-on-surface mb-1",
    supportingText: "text-on-surface-variant",
    actions: "mt-4 flex justify-end",
  },
  variants: {
    variant: {
      filled: {
        base: "[--md3-field-notch:var(--md-sys-color-surface-container-highest)] bg-surface-container-highest",
      },
      outlined: {
        // Said here too: an outlined card in a dialog or a sheet would
        // otherwise take the colour that one sets.
        base: "[--md3-field-notch:var(--md-sys-color-surface)] bg-surface border border-outline-variant",
      },
      // At rest, Material's level 1.
      elevated: {
        base: "[--md3-field-notch:var(--md-sys-color-surface-container-low)] bg-surface-container-low shadow-elevation-1",
      },
    },
    // What the prop asks. What each draws is a rule of the variant's.
    elevation: {
      low: {},
      medium: {},
      high: {},
    },
    // With media, the padding moves off the card and onto the text, so the
    // media runs to the card's edges.
    hasMedia: {
      true: { content: "p-0", header: "p-4", actions: "px-4 pb-4" },
      false: {},
    },
    mediaAspectRatio: {
      "16:9": { media: "aspect-video" },
      "4:3": { media: "aspect-[4/3]" },
      "1:1": { media: "aspect-square" },
      auto: {},
    },
    isDisabled: {
      true: { base: "opacity-38 cursor-default" },
      false: {},
    },
    isDragged: {
      true: { stateLayer: "state-opacity-dragged" },
      false: {},
    },
  },
  compoundVariants: [
    { variant: "elevated", elevation: "medium", class: { base: "shadow-elevation-2" } },
    { variant: "elevated", elevation: "high", class: { base: "shadow-elevation-3" } },
    // Material's dragged elevations: level 4 for an elevated card, level 3
    // for a filled or an outlined one.
    {
      isDragged: true,
      variant: "elevated",
      class: { base: "shadow-elevation-4" },
    },
    {
      isDragged: true,
      variant: ["filled", "outlined"],
      class: { base: "shadow-elevation-3" },
    },
  ],
  defaultVariants: {
    variant: "filled",
    hasMedia: false,
    mediaAspectRatio: "auto",
    isDisabled: false,
    isDragged: false,
  },
});

/** The type of a card's recipe: Material's, or a project's extension of it. */
export type CardRecipe = typeof cardRecipe;

type CardVariant = keyof CardVariants;
type CardElevation = "low" | "medium" | "high";

/** What the recipe is called with, where a name may be a project's own. */
type Look = Parameters<CardRecipe>[0];

/** What a project adds to a card's recipe, or puts in place of a value of it:
 *  `RecipeExtension` says what each part does. */
export type CardRecipeExtension = RecipeExtension<
  | "base"
  | "stateLayer"
  | "content"
  | "media"
  | "header"
  | "headline"
  | "supportingText"
  | "actions",
  { variant: CardVariant },
  {
    elevation?: CardElevation | CardElevation[];
    hasMedia?: boolean;
    mediaAspectRatio?: "16:9" | "4:3" | "1:1" | "auto";
    isDisabled?: boolean;
    isDragged?: boolean;
  }
>;

declare module "../recipes-provider" {
  interface Recipes {
    card: CardRecipe;
  }
}

/**
 * A project's card: a recipe (Material's unless another is given) with the
 * project's values added, or put in place of those of the same name. Given to
 * `RecipesProvider` as `card`, every card under it is drawn with it.
 *
 *   const card = extendCardRecipe({
 *     slots: { base: "rounded-none rounded-tr-[12px] [corner-shape:bevel]" },
 *     variants: {
 *       variant: {
 *         quiet: { base: "bg-surface-container-low", headline: "text-primary" },
 *       },
 *     },
 *     compoundVariants: [
 *       { variant: "quiet", isDragged: true, class: { base: "shadow-elevation-3" } },
 *     ],
 *     defaultVariants: { variant: "quiet" },
 *   });
 *
 * A new name is said to TypeScript once, where the project keeps its types:
 *
 *   declare module "@/components/ui/ds/components/Card" {
 *     interface CardVariants { quiet: true }
 *   }
 *
 * A value may style a part of `CardContent` too: the card hands it its look.
 * A `CardContent` outside a card is drawn in the recipe's default.
 *
 * A variant of the project's, new or in the place of one of Material's, says
 * itself, with a rule each, what it is where Material's differ: `isDragged:
 * true`, and `elevation: "medium"` and `"high"` where it answers them. Without
 * those rules it has the shadow its value gives, and no other. `isDisabled`,
 * `hasMedia` and `mediaAspectRatio` are the recipe's, for every variant.
 */
export function extendCardRecipe(
  extension: CardRecipeExtension,
  from: CardRecipe = cardRecipe,
): CardRecipe {
  return extendRecipe("Card", from, extension);
}

/** A recipe for the cards under it alone. It wins over `RecipesProvider`, the
    usual way; empty where none is given. */
export const CardRecipeContext = createContext<CardRecipe | null>(null);

/** The look a card is drawn with, for the `CardContent` inside it: the two are
    apart in the tree, and a variant's value may style a part in either. */
const CardLookContext = createContext<Look>({});

/** `Card`, drawn. `hasMedia` is what `Card` read of its children. */
export function CardView(props: CardProps & { hasMedia: boolean }) {
  const {
    children,
    variant,
    isDragged,
    isDisabled,
    className,
    classNames,
    component: Component = "div",
    ref,
    hasMedia,
    ...rest
  } = props;
  // What is the card's own never reaches the DOM: the states a parent
  // `GridListItem` forwards, and `elevation`, which is on one member of the
  // union only.
  const rootProps: CardRootProps & {
    elevation?: CardElevation;
    isHovered?: boolean;
    isPressed?: boolean;
    isFocused?: boolean;
  } = { ...rest };
  const elevation = rootProps.elevation;
  delete rootProps.elevation;
  delete rootProps.isHovered;
  delete rootProps.isPressed;
  delete rootProps.isFocused;

  const recipe = useRecipe("card", CardRecipeContext, cardRecipe);
  sayUnknownNames("Card", recipe, { variant });
  const look = useMemo(
    () => ({ variant, elevation, isDragged, isDisabled }) as Look,
    [variant, elevation, isDragged, isDisabled],
  );
  const s = recipe({ ...look, hasMedia });

  return (
    <Component
      {...rootProps}
      // One ref type for four elements: each is an HTMLElement.
      ref={ref as Ref<never>}
      data-slot="card"
      data-variant={variant ?? (configOf(recipe).defaultVariants.variant as CardVariant)}
      className={s.base({ className })}
    >
      <div
        data-slot="state-layer"
        className={s.stateLayer({ className: classNames?.stateLayer })}
      />
      <div data-slot="card-content" className={s.content({ className: classNames?.content })}>
        <CardLookContext.Provider value={look}>{children}</CardLookContext.Provider>
      </div>
    </Component>
  );
}

type CardContentViewProps = Pick<
  CardContentProps,
  "headline" | "supportingText" | "mediaAspectRatio" | "actions" | "classNames"
> & {
  /** The media, drawn. */
  media?: ReactNode;
  hasMedia: boolean;
};

/** `CardContent`, drawn in the look of the card around it. */
export function CardContentView({
  headline,
  supportingText,
  media,
  hasMedia,
  mediaAspectRatio,
  actions,
  classNames,
}: CardContentViewProps) {
  const recipe = useRecipe("card", CardRecipeContext, cardRecipe);
  const s = recipe({ ...useContext(CardLookContext), hasMedia, mediaAspectRatio });

  return (
    <>
      {hasMedia && (
        <div data-slot="card-media" className={s.media({ className: classNames?.media })}>
          {media}
        </div>
      )}
      <div data-slot="card-header" className={s.header({ className: classNames?.header })}>
        {headline && (
          <Headline
            size="medium"
            component="div"
            data-slot="card-headline"
            className={s.headline({ className: classNames?.headline })}
          >
            {headline}
          </Headline>
        )}
        {supportingText && (
          <Body
            component="div"
            data-slot="card-supporting-text"
            className={s.supportingText({ className: classNames?.supportingText })}
          >
            {supportingText}
          </Body>
        )}
      </div>
      {actions && (
        <div data-slot="card-actions" className={s.actions({ className: classNames?.actions })}>
          {actions}
        </div>
      )}
    </>
  );
}
