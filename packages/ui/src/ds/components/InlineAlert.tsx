"use client";

import { createContext, type HTMLAttributes, type ReactNode } from "react";

import { configOf, extendRecipe, type RecipeExtension, sayUnknownNames } from "../recipe";
import { useRecipe } from "../recipes-provider";
import { tv } from "../utils";

/**
 * The kit's inline alert, as a recipe: its parts (`base`, `title`, `content`)
 * and the values of `variant` and `color`. It is the one drawn where neither
 * `InlineAlertRecipeContext` nor `RecipesProvider` gives one; a project's own
 * is `extendInlineAlertRecipe`.
 *
 * A colour is one entry: it sets measures, and each variant reads its own.
 */
export const inlineAlertRecipe = tv({
  slots: {
    base: "text-body-medium font-body-medium wrap-anywhere",
    title: "text-title-small font-title-small",
    content: "",
  },
  variants: {
    variant: {
      text: { base: "text-[color:var(--alert-ink)]" },
      contained: {
        base: "flex flex-col gap-1 rounded-shape-medium bg-[color:var(--alert-container)] px-4 py-3 text-[color:var(--alert-on-container)]",
      },
    },
    color: {
      error: {
        base: "[--alert-ink:var(--md-sys-color-error)] [--alert-container:var(--md-sys-color-error-container)] [--alert-on-container:var(--md-sys-color-on-error-container)]",
      },
      neutral: {
        base: "[--alert-ink:var(--md-sys-color-on-surface-variant)] [--alert-container:var(--md-sys-color-surface-container-highest)] [--alert-on-container:var(--md-sys-color-on-surface)]",
      },
    },
  },
  defaultVariants: { variant: "text", color: "error" },
});

/** The type of an inline alert's recipe: the kit's, or a project's extension of it. */
export type InlineAlertRecipe = typeof inlineAlertRecipe;

/** The names `variant` takes: the kit's two. A project that adds one to its
 *  recipe adds its name here (`extendInlineAlertRecipe` shows how). */
export interface InlineAlertVariants {
  text: true;
  contained: true;
}

/** The names `color` takes: the kit's two, open as `InlineAlertVariants` is. */
export interface InlineAlertColors {
  error: true;
  neutral: true;
}

type InlineAlertVariant = keyof InlineAlertVariants;
type InlineAlertColor = keyof InlineAlertColors;

/** What the recipe is called with, where a name may be a project's own. */
type Look = Parameters<InlineAlertRecipe>[0];

/** What a project adds to an inline alert's recipe, or puts in place of a
 *  value of it: `RecipeExtension` says what each part does. */
export type InlineAlertRecipeExtension = RecipeExtension<
  "base" | "title" | "content",
  { variant: InlineAlertVariant; color: InlineAlertColor },
  object
>;

declare module "../recipes-provider" {
  interface Recipes {
    inlineAlert: InlineAlertRecipe;
  }
}

/**
 * A project's inline alert: a recipe (the kit's unless another is given) with
 * the project's values added, or put in place of those of the same name. Given
 * to `RecipesProvider` as `inlineAlert`, every one under it is drawn with it,
 * a `Form`'s refusal included.
 *
 * Material has no role for a warning, so the kit has no `warning`. A project
 * that needs one defines the colour in its `DESIGN.md` (`warning-key`, a
 * static colour, which comes with its four roles), then names it here:
 *
 *   const inlineAlert = extendInlineAlertRecipe({
 *     variants: {
 *       color: {
 *         warning:
 *           "[--alert-ink:var(--md-sys-color-warning)] [--alert-container:var(--md-sys-color-warning-container)] [--alert-on-container:var(--md-sys-color-on-warning-container)]",
 *       },
 *     },
 *   });
 *
 * A new name is said to TypeScript once, where the project keeps its types:
 *
 *   declare module "@/components/ui/ds/components/InlineAlert" {
 *     interface InlineAlertColors { warning: true }
 *   }
 *
 * **A colour is one entry, and works in both variants.** It sets the three
 * measures they read: `--alert-ink`, the words of `text`, and
 * `--alert-container` with `--alert-on-container`, the box of `contained` and
 * the words on it.
 */
export function extendInlineAlertRecipe(
  extension: InlineAlertRecipeExtension,
  from: InlineAlertRecipe = inlineAlertRecipe,
): InlineAlertRecipe {
  return extendRecipe("InlineAlert", from, extension);
}

/** A recipe for the inline alerts under it alone. It wins over
    `RecipesProvider`, the usual way; empty where none is given. */
export const InlineAlertRecipeContext = createContext<InlineAlertRecipe | null>(null);

export type InlineAlertProps = Omit<HTMLAttributes<HTMLElement>, "color" | "title" | "role"> & {
  /** `text` (a line, in running text or under what failed), `contained` (a
   *  box), or one the project named in its recipe. Left out, it is the
   *  recipe's default: `text` in the kit's. */
  variant?: InlineAlertVariant;
  /** `error`, `neutral`, or one the project named in its recipe. Left out, it
   *  is the recipe's default: `error` in the kit's. */
  color?: InlineAlertColor;
  /** What happened, in a few words, before `children`. */
  title?: ReactNode;
  /** The words: why, and what to do next. */
  children?: ReactNode;
  /** How it is said: `alert` at once, `status` when the person is idle, `note`
   *  not at all, for one that is on the page from the start.
   *  @default "alert" */
  role?: "alert" | "status" | "note";
  /** The element of the `text` variant: `span` inside a paragraph. The box of
   *  `contained` is always a `div`.
   *  @default "p" */
  component?: "p" | "span" | "div";
  className?: string;
  /** Classes for the named parts. */
  classNames?: { title?: string; content?: string };
};

/**
 * What went wrong, or what a person must know, said where it happened: a line
 * in running text, or a box with a title and the words.
 *
 *   <InlineAlert>The file could not be read.</InlineAlert>
 *   <InlineAlert title="Not saved.">The name is taken.</InlineAlert>
 *   <InlineAlert variant="contained" title="Not saved">The name is taken.</InlineAlert>
 *   <InlineAlert variant="contained" color="neutral" role="note">Times are in UTC.</InlineAlert>
 *
 * It stays as long as what it says is true. For the passing word on an action
 * that is over, `snackbar`; for an error of one field, that field's
 * `errorMessage`; for what was refused of a whole form, `Form`'s.
 *
 * **Its role says how it is heard.** `alert`, the default, is announced at
 * once when it arrives, and takes no focus: draw it when the thing happens,
 * not before. `status` waits until the person is idle, for what is no
 * failure. `note` is not announced: take it for an alert that is on the page
 * from the start. An alert whose words do not change is not announced again:
 * take it away as the person tries again.
 *
 * Its look is a recipe (`inlineAlertRecipe`): a project adds a colour or a
 * variant of its own, or changes a default, with `extendInlineAlertRecipe`
 * and `RecipesProvider`. There is no `warning` in the kit, since Material has
 * no role for it: `extendInlineAlertRecipe` shows how a project adds one.
 *
 * The root is `data-slot="inline-alert"` with `data-variant` and
 * `data-color`, and takes `className`. Its parts are `title`
 * (`inline-alert-title`) and `content` (`inline-alert-content`), the keys of
 * `classNames`. It is a client part that a server page may draw.
 *
 * Material 3 does not describe this component. What it borrows:
 *
 * - **The colours**: https://m3.material.io/styles/color/roles — `error` for
 *   text on a surface, `error-container` with `on-error-container` for a box;
 *   `neutral` is supporting text's `on-surface-variant`, and
 *   `surface-container-highest` with `on-surface`.
 * - **The box**: https://m3.material.io/components/cards/specs — the medium
 *   corner and 16dp at the sides. It has 12dp above and below, and no
 *   elevation: it lies in the page.
 * - **The type**: https://m3.material.io/styles/typography — title-small over
 *   body-medium, which share one line height, so a title stands in a line.
 *
 * The kit draws no icon in it: the words carry the meaning, never the colour
 * alone. A project that wants one writes it in `title`.
 */
export function InlineAlert({
  variant: variantProp,
  color: colorProp,
  title,
  children,
  role = "alert",
  component = "p",
  className,
  classNames,
  ...rest
}: InlineAlertProps) {
  const recipe = useRecipe("inlineAlert", InlineAlertRecipeContext, inlineAlertRecipe);
  sayUnknownNames("InlineAlert", recipe, { variant: variantProp, color: colorProp });
  const defaults = configOf(recipe).defaultVariants as {
    variant: InlineAlertVariant;
    color: InlineAlertColor;
  };
  const variant = variantProp ?? defaults.variant;
  const color = colorProp ?? defaults.color;
  const s = recipe({ variant, color } as Look);
  const inText = variant === "text";
  const Root = inText ? component : "div";
  const Part = inText ? "span" : "div";
  const hasTitle = isSaid(title);
  const hasContent = isSaid(children);

  return (
    <Root
      data-slot="inline-alert"
      data-variant={variant}
      data-color={color}
      {...rest}
      role={role}
      className={s.base({ className })}
    >
      {hasTitle && (
        <Part
          data-slot="inline-alert-title"
          className={s.title({ className: classNames?.title })}
        >
          {title}
        </Part>
      )}
      {inText && hasTitle && hasContent && " "}
      {hasContent && (
        <Part
          data-slot="inline-alert-content"
          className={s.content({ className: classNames?.content })}
        >
          {children}
        </Part>
      )}
    </Root>
  );
}

/** Whether React draws anything of `node`. */
const isSaid = (node: ReactNode) =>
  node !== undefined && node !== null && node !== "" && typeof node !== "boolean";

export default InlineAlert;
