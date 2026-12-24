"use client";

import { createContext, type ReactNode } from "react";
import {
  Button as AriaButton,
  Link as AriaLink,
  type ButtonProps as AriaButtonProps,
  type LinkProps as AriaLinkProps,
} from "react-aria-components";

import { extendRecipe, type RecipeExtension } from "../recipe";
import { useRecipe } from "../recipes-provider";
import { composeTailwindRenderProps } from "../render-props";
import { focusRing, tv } from "../utils";

/**
 * The kit's pressable, as a recipe: its two parts, and no axis. It is the one
 * drawn where neither `PressableRecipeContext` nor `RecipesProvider` gives
 * one; a project's own is `extendPressableRecipe`.
 */
export const pressableRecipe = tv({
  slots: {
    base: [
      focusRing(),
      "group/pressable rounded-shape-small relative inline-flex cursor-pointer items-center text-start text-inherit no-underline",
      "data-disabled:pointer-events-none data-disabled:cursor-default data-disabled:opacity-38",
    ],
    // `corner-shape` is not inherited as a radius is: the layer takes it too.
    stateLayer:
      "pointer-events-none absolute inset-0 rounded-[inherit] [corner-shape:inherit] bg-current opacity-0 transition-opacity motion-reduce:transition-none duration-short-4 group-hover/pressable:state-opacity-hover group-data-focus-visible/pressable:state-opacity-focus group-data-pressed/pressable:state-opacity-pressed",
  },
});

/** The type of a pressable's recipe: the kit's, or a project's extension of it. */
export type PressableRecipe = typeof pressableRecipe;

/** What a project adds to a pressable's recipe: classes for its parts. */
export type PressableRecipeExtension = RecipeExtension<
  "base" | "stateLayer",
  Record<never, never>,
  object
>;

declare module "../recipes-provider" {
  interface Recipes {
    pressable: PressableRecipe;
  }
}

/**
 * A project's pressable: a recipe (the kit's unless another is given) with the
 * project's classes added to its parts. Given to `RecipesProvider` as
 * `pressable`, every `Pressable` under it is drawn with it.
 *
 *   const pressable = extendPressableRecipe({
 *     slots: {
 *       base: "rounded-none rounded-tr-[12px] [corner-shape:bevel]",
 *       // No layer under the pointer; it still shows on focus and press.
 *       stateLayer: "group-hover/pressable:opacity-0",
 *     },
 *   });
 *
 * It has no axis: a class added to a part wins over the kit's of the same
 * property and state, so a state's effect is left out by the class that undoes
 * it. The keyboard's ring follows the corners: do not take it away.
 */
export function extendPressableRecipe(
  extension: PressableRecipeExtension,
  from: PressableRecipe = pressableRecipe,
): PressableRecipe {
  return extendRecipe("Pressable", from, extension);
}

/** A recipe for the pressables under it alone. It wins over `RecipesProvider`,
    the usual way; empty where none is given. */
export const PressableRecipeContext = createContext<PressableRecipe | null>(null);

type Common = {
  /** Whatever is pressed: an avatar, a card's content, a row of text. */
  children: ReactNode;
  className?: string;
  /** Classes for the named part. */
  classNames?: { stateLayer?: string };
};

export type PressableProps =
  | (Common & Omit<AriaButtonProps, "children" | "className"> & { href?: never })
  | (Common & Omit<AriaLinkProps, "children" | "className"> & { href: string });

/**
 * A button, or with `href` a link, that holds anything: an avatar that opens
 * a menu, a card pressed whole, a line of a transcript. It gives its content
 * what every pressable has (the keyboard, a name, the state layer on hover,
 * focus and press, the focus ring) and draws nothing else.
 *
 *   <Pressable aria-label="Account" onPress={openMenu} className="rounded-shape-full">
 *     <Avatar fallback="AM" />
 *   </Pressable>
 *
 *   <Pressable href="/help/invoices" className="rounded-shape-medium w-full p-4">
 *     <Title component="span">Send your first invoice</Title>
 *   </Pressable>
 *
 * Its shape is a `className`, or for every one the project's recipe
 * (`extendPressableRecipe`): the corner (`rounded-shape-full` around an
 * avatar), a padding, a width. The state layer takes that corner and the
 * colour of the text. Name it with `aria-label` where its content has no
 * text. Give it at least a 48dp target (`min-h-12 min-w-12`) where what it
 * holds is smaller.
 *
 * Use `Button`, `IconButton`, `Chip` or a `GridListItem` where one of them
 * is the control: they carry Material's shapes and sizes. This is for what
 * none of them holds. Do not put a control inside it: a button in a button
 * is reached by no keyboard.
 *
 * The root is `data-slot="pressable"`; its layer, `state-layer`, is
 * `classNames.stateLayer`.
 *
 * Material 3 does not describe this component. Its state layer and its
 * focus ring are those of https://m3.material.io/foundations/interaction/states.
 */
export function Pressable({ children, className, classNames, ...props }: PressableProps) {
  const { base, stateLayer } = useRecipe("pressable", PressableRecipeContext, pressableRecipe)();
  const content = (
    <>
      <span
        data-slot="state-layer"
        aria-hidden="true"
        className={stateLayer({ className: classNames?.stateLayer })}
      />
      {children}
    </>
  );
  if (props.href !== undefined) {
    return (
      <AriaLink
        data-slot="pressable"
        {...props}
        className={composeTailwindRenderProps(className, base())}
      >
        {content}
      </AriaLink>
    );
  }
  return (
    <AriaButton
      data-slot="pressable"
      {...props}
      className={composeTailwindRenderProps(className, base())}
    >
      {content}
    </AriaButton>
  );
}

export default Pressable;
