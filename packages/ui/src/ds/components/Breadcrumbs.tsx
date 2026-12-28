"use client";

import { createContext } from "react";
import {
  Breadcrumb as AriaBreadcrumb,
  type BreadcrumbProps as AriaBreadcrumbProps,
  Breadcrumbs as AriaBreadcrumbs,
  type BreadcrumbsProps as AriaBreadcrumbsProps,
  type LinkProps as AriaLinkProps,
} from "react-aria-components";

import { ChevronRightIcon } from "../icons";
import { extendRecipe, type RecipeExtension } from "../recipe";
import { useRecipe } from "../recipes-provider";
import { composeTailwindRenderProps } from "../render-props";
import { tv } from "../utils";
import { Link } from "./Link";

/**
 * The kit's path, as a recipe: the row (`base`), one level (`item`), its
 * `link` and the chevron after it (`separator`), and no axis. It is the one
 * drawn where neither `BreadcrumbsRecipeContext` nor `RecipesProvider` gives
 * one; a project's own is `extendBreadcrumbsRecipe`.
 */
export const breadcrumbsRecipe = tv({
  slots: {
    base: "m-0 flex list-none flex-wrap items-center gap-1 p-0 text-body-medium font-body-medium text-on-surface-variant",
    item: "flex items-center gap-1",
    // Added to the kit's `Link`. React Aria disables the current page's link.
    // It is not an unavailable control: it is where the person is.
    link: "inline-flex min-h-12 items-center data-current:data-disabled:cursor-default data-current:data-disabled:text-on-surface",
    separator: "shrink-0 rtl:-scale-x-100",
  },
});

/** The type of a path's recipe: the kit's, or a project's extension of it. */
export type BreadcrumbsRecipe = typeof breadcrumbsRecipe;

/** What a project adds to a path's recipe: classes for its parts. */
export type BreadcrumbsRecipeExtension = RecipeExtension<
  "base" | "item" | "link" | "separator",
  Record<never, never>,
  object
>;

declare module "../recipes-provider" {
  interface Recipes {
    breadcrumbs: BreadcrumbsRecipe;
  }
}

/**
 * A project's path: a recipe (the kit's unless another is given) with the
 * project's classes added to its parts. Given to `RecipesProvider` as
 * `breadcrumbs`, every `Breadcrumbs` under it is drawn with it.
 *
 *   const breadcrumbs = extendBreadcrumbsRecipe({
 *     slots: {
 *       base: "text-label-large font-label-large",
 *       link: "data-current:data-disabled:text-primary",
 *     },
 *   });
 *
 * It has no axis: a class added to a part wins over the kit's of the same
 * property and state. Each level is the kit's `Link`, so what the project's
 * `link` recipe makes of `inherit` and `hover` reaches it too.
 */
export function extendBreadcrumbsRecipe(
  extension: BreadcrumbsRecipeExtension,
  from: BreadcrumbsRecipe = breadcrumbsRecipe,
): BreadcrumbsRecipe {
  return extendRecipe("Breadcrumbs", from, extension);
}

/** A recipe for the paths under it alone. It wins over `RecipesProvider`, the
    usual way; empty where none is given. */
export const BreadcrumbsRecipeContext = createContext<BreadcrumbsRecipe | null>(null);

const useBreadcrumbsRecipe = () =>
  useRecipe("breadcrumbs", BreadcrumbsRecipeContext, breadcrumbsRecipe);

export type BreadcrumbsProps<T extends object> = Omit<
  AriaBreadcrumbsProps<T>,
  "className"
> & { className?: string };

/**
 * The path to the page a person is on: a row of links to each level above
 * it, then the page itself, which is not a link. On React Aria
 * `Breadcrumbs`.
 *
 *   <nav aria-label="Path">
 *     <Breadcrumbs>
 *       <Breadcrumb href="/">Team drive</Breadcrumb>
 *       <Breadcrumb href="/finance">Finance</Breadcrumb>
 *       <Breadcrumb>Invoices</Breadcrumb>
 *     </Breadcrumbs>
 *   </nav>
 *
 * It is a list (`ol`): put it in a `nav` with a name, so the path is a
 * landmark. The last `Breadcrumb` is the current page, whatever it is given:
 * it is announced as such (`aria-current="page"`) and does not navigate.
 * With `items` and a function it renders a path that is data, and `onAction`
 * is called with the `id` of the level pressed, for a path that changes
 * state instead of the address. `isDisabled` disables every level. A long
 * path wraps onto a second line. The look is a recipe (`breadcrumbsRecipe`,
 * `extendBreadcrumbsRecipe`).
 *
 * Material 3 does not describe this component. What it borrows:
 *
 * - **The type**: https://m3.material.io/styles/typography/type-scale-tokens —
 *   body-medium, the size of supporting text.
 * - **The colours**: https://m3.material.io/styles/color/roles —
 *   `on-surface-variant` for the levels above, `on-surface` for the page
 *   itself, as a list item's supporting text and its label.
 * - **The links**: the kit's `Link` (its doc comment cites what it borrows):
 *   underlined under the pointer and on focus, with the kit's focus ring.
 * - **The target**: https://m3.material.io/foundations/designing/structure —
 *   each level is 48dp high.
 * - **Right to left**: https://m3.material.io/foundations/layout/bidirectionality-rtl
 *   — the chevron between two levels is mirrored.
 */
export function Breadcrumbs<T extends object>({
  className,
  ...props
}: BreadcrumbsProps<T>) {
  const recipe = useBreadcrumbsRecipe();
  return (
    <AriaBreadcrumbs
      data-slot="breadcrumbs"
      {...props}
      className={recipe().base({ className })}
    />
  );
}

export type BreadcrumbProps = Omit<AriaBreadcrumbProps, "children"> &
  Pick<
    AriaLinkProps,
    "href" | "target" | "rel" | "download" | "routerOptions"
  > & {
    /** The level's name. */
    children: React.ReactNode;
    /** Classes for the named parts. */
    classNames?: { link?: string; separator?: string };
  };

/**
 * One level of a `Breadcrumbs` path: a link (`href`, with `target`, `rel`,
 * `download` and `routerOptions` as on the kit's `Link`), followed by a
 * chevron unless it is the last. The last one is the current page: drawn in
 * `on-surface`, not underlined, not a link to follow.
 *
 * Its parts, each with its key in `classNames`: `link` (`data-slot="link"`)
 * and `separator` (`breadcrumb-separator`). They are the `Breadcrumbs`
 * recipe's.
 *
 * Material 3 does not describe this component; `Breadcrumbs` says what it is
 * built from instead.
 */
export function Breadcrumb({
  href,
  target,
  rel,
  download,
  routerOptions,
  children,
  className,
  classNames,
  ...props
}: BreadcrumbProps) {
  const { item, link, separator } = useBreadcrumbsRecipe()();
  return (
    <AriaBreadcrumb
      data-slot="breadcrumb"
      {...props}
      className={composeTailwindRenderProps(className, item())}
    >
      {({ isCurrent }) => (
        <>
          <Link
            href={href}
            target={target}
            rel={rel}
            download={download}
            routerOptions={routerOptions}
            color="inherit"
            underline="hover"
            className={link({ className: classNames?.link })}
          >
            {children}
          </Link>
          {!isCurrent && (
            <ChevronRightIcon
              data-slot="breadcrumb-separator"
              size={18}
              className={separator({ className: classNames?.separator })}
            />
          )}
        </>
      )}
    </AriaBreadcrumb>
  );
}
