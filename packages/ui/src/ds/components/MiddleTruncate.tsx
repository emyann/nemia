"use client";

import { type ClipboardEvent, type ComponentProps, createContext } from "react";

import { extendRecipe, type RecipeExtension } from "../recipe";
import { useRecipe } from "../recipes-provider";
import { tv } from "../utils";

/**
 * The kit's text cut in its middle, as a recipe: its parts (`slots`). It is
 * the one drawn where neither `MiddleTruncateRecipeContext` nor
 * `RecipesProvider` gives one; a project's own is
 * `extendMiddleTruncateRecipe`.
 */
export const middleTruncateRecipe = tv({
  slots: {
    // Positioned for the whole text a screen reader gets, which is laid out
    // of sight; clipped for an end wider than the box.
    base: "relative inline-flex max-w-full min-w-0 overflow-clip",
    start: "min-w-0 overflow-hidden text-ellipsis whitespace-pre",
    end: "shrink-0 whitespace-pre",
  },
});

/** The type of this component's recipe: the kit's, or a project's extension of it. */
export type MiddleTruncateRecipe = typeof middleTruncateRecipe;

type MiddleTruncatePart = "start" | "end";

/** What a project adds to this component's recipe: `RecipeExtension` says what
 *  each part does. */
export type MiddleTruncateRecipeExtension = RecipeExtension<
  "base" | MiddleTruncatePart,
  Record<never, never>,
  object
>;

declare module "../recipes-provider" {
  interface Recipes {
    middleTruncate: MiddleTruncateRecipe;
  }
}

/**
 * A project's text cut in its middle: a recipe (the kit's unless another is
 * given) with the project's classes added. Given to `RecipesProvider` as
 * `middleTruncate`, every one under it is drawn with it.
 *
 *   const middleTruncate = extendMiddleTruncateRecipe({
 *     slots: { end: "text-on-surface-variant" },
 *   });
 */
export function extendMiddleTruncateRecipe(
  extension: MiddleTruncateRecipeExtension,
  from: MiddleTruncateRecipe = middleTruncateRecipe,
): MiddleTruncateRecipe {
  return extendRecipe("MiddleTruncate", from, extension);
}

/** A recipe for those under it alone. It wins over `RecipesProvider`, the
    usual way; empty where none is given. */
export const MiddleTruncateRecipeContext = createContext<MiddleTruncateRecipe | null>(null);

/** `text` in two, its last `endLength` characters apart. A character is what a
    person reads as one: an accent or an emoji is never cut from its letter. */
function halves(text: string, endLength: number): [start: string, end: string] {
  const characters = [...new Intl.Segmenter().segment(text)];
  const cut = characters[characters.length - Math.max(0, endLength)];
  if (characters.length <= endLength) return ["", text];
  return cut ? [text.slice(0, cut.index), text.slice(cut.index)] : [text, ""];
}

/**
 * Puts the whole text on the clipboard where the selection holds both halves:
 * the browser would write a line break between them. A selection inside one
 * half is the browser's, and so is one that reaches beyond this text, which
 * holds more than it.
 */
function copyWhole(event: ClipboardEvent<HTMLElement>, text: string) {
  const selection = document.getSelection();
  if (!selection?.rangeCount) return;
  const held = selection.getRangeAt(0).commonAncestorContainer;
  if (!(held instanceof Element) || !event.currentTarget.contains(held)) return;
  event.clipboardData.setData("text/plain", text);
  event.preventDefault();
}

export type MiddleTruncateProps = Omit<ComponentProps<"span">, "children" | "title"> & {
  /** The text. */
  children: string;
  /** How many characters of its end are always drawn; 10 by default. */
  endLength?: number;
  /** Classes for the named parts. */
  classNames?: Partial<Record<MiddleTruncatePart, string>>;
};

/**
 * A text on one line that is cut in its middle where it has too little room,
 * so that its start and its end are both read: a file's name and its
 * extension, a path, an address. One that fits is drawn whole.
 *
 *   <MiddleTruncate>quarterly-report-for-the-board-2026-final.pdf</MiddleTruncate>
 *   <MiddleTruncate endLength={4}>{order.reference}</MiddleTruncate>
 *
 * Material 3 does not describe this component. What it borrows:
 * https://m3.material.io/foundations/writing/text%20truncation, "Truncated
 * text can be replaced with an ellipsis if the text is available through a
 * tooltip or link".
 *
 * **What holds it must be able to shrink**: in a flex row or a grid, give that
 * parent `min-w-0`, or the text pushes it wider and is never cut. Nothing is
 * measured: the start gives way first, and its last `endLength` characters do
 * not.
 *
 * **The whole text** is read once by a screen reader, and shown on hover by
 * the browser's own tooltip (`title`). That tooltip is for a pointer alone: a
 * person who sees the page and uses only a keyboard or a touch screen has no
 * way to the part that is cut. Where the whole text matters, give them one: a
 * link to what it names, a `Tooltip` on something that takes the focus, or a
 * `CopyText` around it.
 *
 * Selected across its cut and copied, it is the whole text, on one line.
 *
 * It takes its type and its colour from the text it stands in, and its
 * direction from its own letters, so that a Latin name keeps its order on a
 * right-to-left page. Its look is a recipe (`middleTruncateRecipe`,
 * `extendMiddleTruncateRecipe`). Parts, each with its key in `classNames`:
 * `start` (`data-slot="middle-truncate-start"`) and `end`
 * (`middle-truncate-end`). The root is `data-slot="middle-truncate"` and takes
 * `className`.
 */
export function MiddleTruncate({
  children,
  endLength = 10,
  className,
  classNames,
  onCopy,
  ...props
}: MiddleTruncateProps) {
  const recipe = useRecipe("middleTruncate", MiddleTruncateRecipeContext, middleTruncateRecipe);
  const s = recipe();
  const [start, end] = halves(children, endLength);
  return (
    <span
      data-slot="middle-truncate"
      dir="auto"
      title={children}
      {...props}
      onCopy={(event) => {
        onCopy?.(event);
        if (!event.defaultPrevented) copyWhole(event, children);
      }}
      className={s.base({ className })}
    >
      <span className="sr-only select-none">{children}</span>
      {start && (
        <span
          aria-hidden
          data-slot="middle-truncate-start"
          className={s.start({ className: classNames?.start })}
        >
          {start}
        </span>
      )}
      {end && (
        <span
          aria-hidden
          data-slot="middle-truncate-end"
          className={s.end({ className: classNames?.end })}
        >
          {end}
        </span>
      )}
    </span>
  );
}

export default MiddleTruncate;
