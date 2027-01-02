"use client";

import { type ComponentProps, createContext } from "react";
import {
  Link as AriaLink,
  type LinkProps as AriaLinkProps,
} from "react-aria-components";

import { extendRecipe, type RecipeExtension, sayUnknownNames } from "../recipe";
import { useRecipe } from "../recipes-provider";
import { composeTailwindRenderProps } from "../render-props";
import { focusRing, tv } from "../utils";

/**
 * The kit's text link, as a recipe: one part (`base`), and the values of
 * `color` and `underline`. It is the one drawn where neither
 * `LinkRecipeContext` nor `RecipesProvider` gives one; a project's own is
 * `extendLinkRecipe`.
 */
export const linkRecipe = tv({
  slots: {
    base: [
      focusRing(),
      "cursor-pointer rounded-shape-extra-small underline-offset-2 transition-colors motion-reduce:transition-none duration-short-4",
      "data-disabled:cursor-default data-disabled:text-on-surface/38 data-disabled:no-underline",
    ],
  },
  variants: {
    color: {
      primary: { base: "text-primary" },
      inherit: { base: "text-inherit" },
    },
    // The underline, whole: at rest, under the pointer and on focus.
    underline: {
      always: { base: "underline data-hovered:decoration-2" },
      hover: {
        base: "no-underline data-hovered:underline data-hovered:decoration-2 data-focus-visible:underline",
      },
    },
  },
  defaultVariants: { color: "primary", underline: "always" },
});

/** The type of a link's recipe: the kit's, or a project's extension of it. */
export type LinkRecipe = typeof linkRecipe;

/** The names `color` takes: the kit's two. A project that adds one to its
 *  recipe adds its name here (`extendLinkRecipe` shows how). */
export interface LinkColors {
  primary: true;
  inherit: true;
}

/** The names `underline` takes: the kit's two, open as `LinkColors` is. */
export interface LinkUnderlines {
  always: true;
  hover: true;
}

type LinkColor = keyof LinkColors;
type LinkUnderline = keyof LinkUnderlines;

/** What a project adds to a link's recipe, or puts in place of a value of it:
 *  `RecipeExtension` says what each part does. */
export type LinkRecipeExtension = RecipeExtension<
  "base",
  { color: LinkColor; underline: LinkUnderline },
  object
>;

declare module "../recipes-provider" {
  interface Recipes {
    link: LinkRecipe;
  }
}

/**
 * A project's text link: a recipe (the kit's unless another is given) with the
 * project's values added, or put in place of those of the same name. Given to
 * `RecipesProvider` as `link`, every link under it is drawn with it.
 *
 *   const link = extendLinkRecipe({
 *     variants: {
 *       color: { accent: "text-tertiary" },
 *       underline: { dotted: "underline decoration-dotted data-hovered:decoration-solid" },
 *     },
 *     defaultVariants: { color: "accent", underline: "dotted" },
 *   });
 *
 * A new name is said to TypeScript once, where the project keeps its types:
 *
 *   declare module "@/components/ui/ds/components/Link" {
 *     interface LinkColors { accent: true }
 *     interface LinkUnderlines { dotted: true }
 *   }
 *
 * An underline that shows under the pointer alone also shows on
 * `data-focus-visible:`, as the kit's `hover` does. `Breadcrumbs` draws its
 * levels with `color="inherit"` and `underline="hover"`, by name: a project's
 * `hover` reaches them, and its defaults do not.
 */
export function extendLinkRecipe(
  extension: LinkRecipeExtension,
  from: LinkRecipe = linkRecipe,
): LinkRecipe {
  return extendRecipe("Link", from, extension);
}

/** A recipe for the links under it alone. It wins over `RecipesProvider`, the
    usual way; empty where none is given. */
export const LinkRecipeContext = createContext<LinkRecipe | null>(null);

export type LinkProps = AriaLinkProps & {
  /** `primary` draws the link in the primary role. `inherit` takes the colour
   *  of the text around it, for a list of links that is already set in a role
   *  of its own, such as a footer column. Or one the project named in its
   *  recipe. Left out, it is the recipe's default: `primary` in the kit's. */
  color?: LinkColor;
  /** `always` underlines the link. `hover` underlines it only under the
   *  pointer and on keyboard focus: for a list of links, where position says
   *  what they are, and never in running text, where colour alone would be
   *  the only cue. Or one the project named. Left out, it is the recipe's
   *  default: `always` in the kit's. */
  underline?: LinkUnderline;
  /** The browser's own tooltip, as on any link. A pointer alone shows it: say
   *  nothing there that the link's text does not. */
  title?: string;
};

/** React Aria's `Link` drops a `title`: this puts it on the element, drawn by
    the caller's `render` where there is one. A disabled link is a `span`, as
    React Aria draws it, though the props it hands over still hold the `href`. */
const titled =
  (title: string, render: AriaLinkProps["render"]): NonNullable<AriaLinkProps["render"]> =>
  (props, state) => {
    if (render) return render({ ...props, title }, state);
    if ("href" in props && !state.isDisabled) return <a {...props} title={title} />;
    const spanProps = { ...(props as ComponentProps<"span">), href: undefined };
    return <span {...spanProps} title={title} />;
  };

/**
 * A text link: a word or a phrase that goes somewhere, in a sentence or in a
 * list of links. On React Aria `Link`, so `href` is routed through the
 * router adapter, and without `href` it is a link that acts (`onPress`).
 *
 *   <Body>Read the <Link href="/terms">terms of service</Link>.</Body>
 *   <Link href="/pricing" color="inherit" underline="hover">Pricing</Link>
 *   <Link href="https://example.com" target="_blank">Documentation</Link>
 *   <Link isDisabled>Not available yet</Link>
 *
 * It takes React Aria's `Link` props (`href`, `target`, `rel`, `download`,
 * `routerOptions`, `onPress`, `isDisabled`, `aria-current`) with `color`,
 * `underline` and `title`, which stays on the link where it has no `href`, is
 * disabled, or is drawn by your own `render`. It sets no type: it takes the size and the weight of the
 * text it sits in, so put a link that stands alone inside a type primitive
 * (`<Body>`, `<Label>`). For a link that should look like a button, use
 * `Button` with `href`.
 *
 * Its look is a recipe (`linkRecipe`): a project adds a colour or an underline
 * of its own, or changes a default, with `extendLinkRecipe` and
 * `RecipesProvider`. It has one part, the root (`data-slot="link"`), which
 * takes `className`.
 *
 * Material 3 does not describe this component. It has buttons that navigate
 * and no text link. What this one borrows:
 *
 * - **The colour**: https://m3.material.io/styles/color/roles — `primary`,
 *   the role for the most prominent actions on a surface, and `on-surface`
 *   at 38% when disabled.
 * - **The states**: https://m3.material.io/foundations/interaction/states —
 *   the focus indicator is the kit's focus ring, on the extra-small corner.
 *   Text has no container for a state layer, so hover thickens the underline
 *   instead.
 * - **The shape**: https://m3.material.io/styles/shape — the extra-small
 *   corner of the focus ring.
 * - **The words**: https://m3.material.io/foundations/designing/elements —
 *   a link's text says where it goes; "Learn more" alone does not.
 *
 * The underline is the cue that does not depend on colour. A link inside a
 * line of text is not held to the 48dp target, which is for controls that
 * stand alone.
 */
export function Link({ color, underline, title, render, className, ...props }: LinkProps) {
  const recipe = useRecipe("link", LinkRecipeContext, linkRecipe);
  sayUnknownNames("Link", recipe, { color, underline });
  return (
    <AriaLink
      data-slot="link"
      {...props}
      render={title === undefined ? render : titled(title, render)}
      className={composeTailwindRenderProps(
        className,
        recipe({ color, underline } as Parameters<LinkRecipe>[0]).base(),
      )}
    />
  );
}

export default Link;
