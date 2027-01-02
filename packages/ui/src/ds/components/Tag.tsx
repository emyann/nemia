"use client";

import { createContext, type HTMLAttributes, type ReactNode } from "react";
import { Link as AriaLink, type LinkProps as AriaLinkProps, composeRenderProps } from "react-aria-components";

import { type IconProp, renderIcon } from "../icons";
import { Label } from "../primitives/Typography";
import { configOf, extendRecipe, type RecipeExtension, sayUnknownNames } from "../recipe";
import { useRecipe } from "../recipes-provider";
import { focusRing, tv } from "../utils";
import type { LinkRender } from "./Button";

/**
 * The kit's tag, as a recipe: its parts (`base`, `stateLayer`, `icon`,
 * `label`) and the values of `variant` and `color`. It is the one drawn where neither `TagRecipeContext`
 * nor `RecipesProvider` gives one; a project's own is `extendTagRecipe`.
 *
 * A colour is one entry: it sets measures, and each variant reads its own.
 */
export const tagRecipe = tv({
  slots: {
    base: "inline-flex h-6 shrink-0 items-center gap-1 whitespace-nowrap rounded-shape-small [corner-shape:var(--md3-corner-shape)] px-2 align-middle",
    // Drawn on a link alone, in the colour of its text.
    stateLayer: [
      // `corner-shape` is not inherited as a radius is: the layer takes it too.
      "pointer-events-none absolute inset-0 rounded-[inherit] [corner-shape:inherit] bg-current opacity-0 transition-opacity motion-reduce:transition-none duration-short-4",
      "group-hover/tag:state-opacity-hover group-data-focus-visible/tag:state-opacity-focus group-data-pressed/tag:state-opacity-pressed",
    ],
    icon: "inline-flex shrink-0",
    label: "text-inherit",
  },
  variants: {
    variant: {
      tonal: { base: "bg-[color:var(--tag-tonal)] text-[color:var(--tag-on-tonal)]" },
      filled: { base: "bg-[color:var(--tag-filled)] text-[color:var(--tag-on-filled)]" },
      // Drawn alike in each of the kit's colours, which set neither measure.
      outlined: {
        base: "border border-[color:var(--tag-outline,var(--md-sys-color-outline-variant))] text-[color:var(--tag-on-outline,var(--md-sys-color-on-surface-variant))]",
      },
      // `outlined` with its line broken: what is not settled yet, or is missing.
      dashed: {
        base: "border border-dashed border-[color:var(--tag-outline,var(--md-sys-color-outline-variant))] text-[color:var(--tag-on-outline,var(--md-sys-color-on-surface-variant))]",
      },
    },
    color: {
      neutral: {
        base: "[--tag-tonal:var(--md-sys-color-surface-container-highest)] [--tag-on-tonal:var(--md-sys-color-on-surface)] [--tag-filled:var(--md-sys-color-inverse-surface)] [--tag-on-filled:var(--md-sys-color-inverse-on-surface)]",
      },
      primary: {
        base: "[--tag-tonal:var(--md-sys-color-primary-container)] [--tag-on-tonal:var(--md-sys-color-on-primary-container)] [--tag-filled:var(--md-sys-color-primary)] [--tag-on-filled:var(--md-sys-color-on-primary)]",
      },
      secondary: {
        base: "[--tag-tonal:var(--md-sys-color-secondary-container)] [--tag-on-tonal:var(--md-sys-color-on-secondary-container)] [--tag-filled:var(--md-sys-color-secondary)] [--tag-on-filled:var(--md-sys-color-on-secondary)]",
      },
      tertiary: {
        base: "[--tag-tonal:var(--md-sys-color-tertiary-container)] [--tag-on-tonal:var(--md-sys-color-on-tertiary-container)] [--tag-filled:var(--md-sys-color-tertiary)] [--tag-on-filled:var(--md-sys-color-on-tertiary)]",
      },
      error: {
        base: "[--tag-tonal:var(--md-sys-color-error-container)] [--tag-on-tonal:var(--md-sys-color-on-error-container)] [--tag-filled:var(--md-sys-color-error)] [--tag-on-filled:var(--md-sys-color-on-error)]",
      },
    },
    // With `href`. A tag is drawn 24dp tall, so a centred, invisible `::before`
    // answers for Material's 48dp target.
    isLink: {
      true: {
        base: [
          focusRing(),
          "group/tag relative cursor-pointer before:absolute before:inset-[min(50%-1.5rem,0px)] before:content-['']",
        ],
      },
      false: {},
    },
    isDisabled: {
      true: { base: "pointer-events-none bg-on-surface/10 text-on-surface/38" },
      false: {},
    },
  },
  compoundVariants: [
    {
      isDisabled: true,
      variant: ["outlined", "dashed"],
      class: { base: "border-on-surface/12 bg-transparent" },
    },
  ],
  defaultVariants: { variant: "tonal", color: "secondary", isLink: false, isDisabled: false },
});

/** The type of a tag's recipe: the kit's, or a project's extension of it. */
export type TagRecipe = typeof tagRecipe;

/** The names `variant` takes: the kit's four. A project that adds one to its
 *  recipe adds its name here (`extendTagRecipe` shows how). */
export interface TagVariants {
  tonal: true;
  filled: true;
  outlined: true;
  dashed: true;
}

/** The names `color` takes: the kit's five, open as `TagVariants` is. */
export interface TagColors {
  neutral: true;
  primary: true;
  secondary: true;
  tertiary: true;
  error: true;
}

type TagVariant = keyof TagVariants;
type TagColor = keyof TagColors;

/** What the recipe is called with, where a name may be a project's own. */
type Look = Parameters<TagRecipe>[0];

/** What a project adds to a tag's recipe, or puts in place of a value of it:
 *  `RecipeExtension` says what each part does. */
export type TagRecipeExtension = RecipeExtension<
  "base" | "stateLayer" | "icon" | "label",
  { variant: TagVariant; color: TagColor },
  { isLink?: boolean; isDisabled?: boolean }
>;

declare module "../recipes-provider" {
  interface Recipes {
    tag: TagRecipe;
  }
}

/**
 * A project's tag: a recipe (the kit's unless another is given) with the
 * project's values added, or put in place of those of the same name. Given to
 * `RecipesProvider` as `tag`, every tag under it is drawn with it.
 *
 *   const tag = extendTagRecipe({
 *     slots: { base: "rounded-none" },
 *     variants: {
 *       color: {
 *         waiting:
 *           "[--tag-tonal:#ffe08a] [--tag-on-tonal:#3d2e00] [--tag-filled:#7a5c00] [--tag-on-filled:#ffffff] [--tag-outline:#7a5c00] [--tag-on-outline:#7a5c00]",
 *       },
 *     },
 *     defaultVariants: { variant: "outlined" },
 *   });
 *
 * A new name is said to TypeScript once, where the project keeps its types:
 *
 *   declare module "@/components/ui/ds/components/Tag" {
 *     interface TagColors { waiting: true }
 *   }
 *
 * **A colour is one entry, and works in every variant.** It sets the measures
 * the variants read: `--tag-tonal` and `--tag-on-tonal`, `--tag-filled` and
 * `--tag-on-filled`, and `--tag-outline` and `--tag-on-outline`, which may be
 * left out (the outline is then `outline-variant`, its text
 * `on-surface-variant`, as in each of the kit's colours). A variant of the
 * project's reads those it wants, and so draws the kit's colours too. A
 * value may be a colour, or a variable of the project's theme, which then
 * changes in dark.
 *
 * **A tag wears the corner shape the project's DESIGN.md gives**
 * (`--md3-corner-shape`). One cut at a single corner says its own:
 * `slots: { base: "rounded-none rounded-tr-[8px] [corner-shape:bevel]" }`. A
 * rule may name `isLink` (a tag with `href`) and `isDisabled`, of a link
 * alone.
 */
export function extendTagRecipe(
  extension: TagRecipeExtension,
  from: TagRecipe = tagRecipe,
): TagRecipe {
  return extendRecipe("Tag", from, extension);
}

/** A recipe for the tags under it alone. It wins over `RecipesProvider`, the
    usual way; empty where none is given. */
export const TagRecipeContext = createContext<TagRecipe | null>(null);

type BaseTagProps = {
  /** `tonal`, `filled`, `outlined`, `dashed`, or one the project named in its recipe.
   *  Left out, it is the recipe's default: `tonal` in the kit's. */
  variant?: TagVariant;
  /** `neutral`, `primary`, `secondary`, `tertiary`, `error`, or one the
   *  project named in its recipe. Left out, it is the recipe's default:
   *  `secondary` in the kit's. */
  color?: TagColor;
  /** An icon before the word, drawn at 16 pixels: a component
   *  (`icon={Clock}`) or an element. It is decoration, and is not read out:
   *  the word says it all. */
  icon?: IconProp;
  children: ReactNode;
  className?: string;
  /** Classes for the named parts. */
  classNames?: { stateLayer?: string; icon?: string; label?: string };
};

export type TagProps = Omit<HTMLAttributes<HTMLSpanElement>, "color" | keyof BaseTagProps> &
  BaseTagProps & { href?: undefined };

/** The props of a tag that is a link: React Aria's `Link`'s (`target`, `rel`,
 *  `download`, `routerOptions`, `onPress`, `isDisabled`), and its `render`,
 *  which draws the anchor, so a router's own link takes its place. */
export type TagLinkProps = Omit<AriaLinkProps, "href" | "render" | keyof BaseTagProps> &
  BaseTagProps & { href: string; render?: LinkRender };

/**
 * A small label — an order number, a plan name, a status, a price — drawn
 * on a colour-role container. Static, or a link to what it names with `href`.
 * Not a chip (chips are actions and filters) and not a badge (the notification dot or count
 * anchored on an icon: `Badge`).
 *
 *   <Tag>#42</Tag>
 *   <Tag color="error">Canceled</Tag>
 *   <Tag variant="filled" color="primary">Paid</Tag>
 *   <Tag variant="outlined">Required</Tag>
 *   <Tag variant="dashed" icon={Clock}>To confirm</Tag>
 *   <Tag icon={Hash} href="/orders/42">42</Tag>
 *
 * **As a link** it is React Aria's `Link`, and shows the kit's ring and a state
 * layer in the colour of its text. It answers over an invisible area 48 pixels
 * tall (and at least 48 wide) centred on it: leave that much room around it,
 * as in a line of text set close the area covers the lines above and below.
 * A tag that runs an action is a `Chip`.
 *
 * Its look is a recipe (`tagRecipe`): a project adds a colour or a variant of
 * its own, or changes a default, with `extendTagRecipe` and
 * `RecipesProvider`, and then writes `<Tag color="waiting">`. A colour known
 * only at run time (one a person picked) is given on the tag, through the
 * same measures:
 *
 *   <Tag style={{ "--tag-tonal": fill, "--tag-on-tonal": text } as CSSProperties}>
 *
 * The root is `data-slot="tag"` with `data-variant` and `data-color`, and
 * takes `className`. Its parts are `icon` (`tag-icon`), `label` (`tag-label`)
 * and, on a link, `stateLayer` (`state-layer`), each a key of `classNames`. It
 * is a client part that a server page may draw, giving the icon as an element
 * (`icon={<Clock size={16} />}`).
 *
 * Material 3 does not describe this component. The spec has no standalone
 * label pill. The
 * anatomy borrows from chips (small-shape 8dp corners, label-medium type,
 * 8dp side padding) at 24dp, with a 16dp icon 4dp before its word, so it sits inside a line of body text; colours
 * are the tonal container pairs (`<color>-container` / `on-<color>-container`,
 * default secondary) or the filled pairs (`<color>` / `on-<color>`), neutral
 * being `surface-container-highest` and `inverse-surface` respectively, so a
 * palette swap restyles every tag.
 */
export function Tag(props: TagLinkProps): ReactNode;
export function Tag(props: TagProps): ReactNode;
export function Tag({
  variant,
  color,
  icon,
  className,
  classNames,
  children,
  ...rest
}: TagProps | TagLinkProps) {
  const recipe = useRecipe("tag", TagRecipeContext, tagRecipe);
  const defaults = configOf(recipe).defaultVariants as { variant: TagVariant; color: TagColor };
  sayUnknownNames("Tag", recipe, { variant, color });
  const dataProps = {
    "data-slot": "tag",
    "data-variant": variant ?? defaults.variant,
    "data-color": color ?? defaults.color,
  };
  const partsFor = (state?: { isLink: boolean; isDisabled: boolean }) =>
    recipe({ variant, color, ...state } as Look);
  const content = (s: ReturnType<TagRecipe>) => (
    <>
      {icon && (
        <span
          aria-hidden
          data-slot="tag-icon"
          className={s.icon({ className: classNames?.icon })}
        >
          {renderIcon(icon, 16)}
        </span>
      )}
      <Label
        size="medium"
        component="span"
        data-slot="tag-label"
        className={s.label({ className: classNames?.label })}
      >
        {children}
      </Label>
    </>
  );

  if (rest.href !== undefined) {
    const { render, ...link } = rest;
    return (
      <AriaLink
        {...dataProps}
        {...link}
        render={render as AriaLinkProps["render"]}
        className={composeRenderProps(className, (className, { isDisabled }) =>
          partsFor({ isLink: true, isDisabled }).base({ className }),
        )}
      >
        {({ isDisabled }) => {
          const s = partsFor({ isLink: true, isDisabled });
          return (
            <>
              <span
                data-slot="state-layer"
                className={s.stateLayer({ className: classNames?.stateLayer })}
              />
              {content(s)}
            </>
          );
        }}
      </AriaLink>
    );
  }

  const s = partsFor();
  return (
    <span {...dataProps} {...rest} className={s.base({ className })}>
      {content(s)}
    </span>
  );
}

export default Tag;
