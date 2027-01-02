"use client";

import {
  type ComponentProps,
  createContext,
  type ReactNode,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";

import { CheckIcon, CopyIcon, XIcon } from "../icons";
import { extendRecipe, type RecipeExtension } from "../recipe";
import { useRecipe } from "../recipes-provider";
import { announce, tv } from "../utils";
import IconButton from "./IconButton";

/**
 * The kit's text with a button that copies it, as a recipe: its parts
 * (`slots`). It is the one drawn where neither `CopyTextRecipeContext` nor
 * `RecipesProvider` gives one; a project's own is `extendCopyTextRecipe`. The
 * button itself is drawn by the `iconButton` recipe.
 */
export const copyTextRecipe = tv({
  slots: {
    base: "inline-flex max-w-full min-w-0 items-center gap-1",
    text: "min-w-0 wrap-anywhere",
    // Pulled in above and below, so that a line of body text is no taller for
    // its button; the button and its target keep their size.
    button: "-my-1.5",
  },
});

/** The type of this component's recipe: the kit's, or a project's extension of it. */
export type CopyTextRecipe = typeof copyTextRecipe;

type CopyTextPart = "text" | "button";

/** What a project adds to this component's recipe: `RecipeExtension` says what
 *  each part does. */
export type CopyTextRecipeExtension = RecipeExtension<
  "base" | CopyTextPart,
  Record<never, never>,
  object
>;

declare module "../recipes-provider" {
  interface Recipes {
    copyText: CopyTextRecipe;
  }
}

/**
 * A project's text with a button that copies it: a recipe (the kit's unless
 * another is given) with the project's classes added. Given to
 * `RecipesProvider` as `copyText`, every one under it is drawn with it.
 *
 *   const copyText = extendCopyTextRecipe({
 *     slots: { base: "data-[state=copied]:text-primary", text: "tabular-nums" },
 *   });
 */
export function extendCopyTextRecipe(
  extension: CopyTextRecipeExtension,
  from: CopyTextRecipe = copyTextRecipe,
): CopyTextRecipe {
  return extendRecipe("CopyText", from, extension);
}

/** A recipe for those under it alone. It wins over `RecipesProvider`, the
    usual way; empty where none is given. */
export const CopyTextRecipeContext = createContext<CopyTextRecipe | null>(null);

/** How long the button says what came of a press. */
const SAID_FOR = 2000;

const GLYPHS = { idle: CopyIcon, copied: CheckIcon, failed: XIcon };

export type CopyTextProps = Omit<ComponentProps<"span">, "children"> & {
  /** What is copied, whole. */
  value: string;
  /** What is shown, where it is not `value` as it stands: a short form of it,
      or `<MiddleTruncate>`. */
  children?: ReactNode;
  /** The button's action, which the text shown follows in its name; "Copy" by
      default. */
  copyLabel?: string;
  /** What a screen reader hears once it is copied; "Copied" by default. */
  copiedLabel?: string;
  /** What it hears where it could not be; "Could not copy" by default. */
  failedLabel?: string;
  /** Classes for the named parts. */
  classNames?: Partial<Record<CopyTextPart, string>>;
};

/**
 * A text with a button that copies it and says that it did: a reference, an
 * address, a command.
 *
 *   <CopyText value="ORD-2026-0417" />
 *   <CopyText value={url}><MiddleTruncate>{url}</MiddleTruncate></CopyText>
 *   <CopyText value={key} copyLabel="Copier" copiedLabel="Copié" failedLabel="Copie impossible">
 *     {key.slice(0, 8)}
 *   </CopyText>
 *
 * Material 3 does not describe this component. What it borrows:
 *
 * - **The button**: https://m3.material.io/components/icon-buttons/specs: the
 *   kit's `IconButton`, `standard` and `xsmall`, which answers over 48dp.
 * - **Its name**: https://m3.material.io/components/icon-buttons/accessibility,
 *   "describes the action the button is executing": `copyLabel`, then the text
 *   that is shown.
 * - **The colour of a failure**: https://m3.material.io/styles/color/roles,
 *   `error`.
 *
 * **A press** writes `value` to the clipboard. Once it is there the button
 * shows a check, and where the browser refused it a cross in `error`, for two
 * seconds; a screen reader hears `copiedLabel` or `failedLabel`. The glyph
 * changes at once, with no motion, and the button keeps the focus. A browser
 * gives a clipboard to a page served over HTTPS or from localhost alone: on
 * any other, every press says that it could not copy. The text can then still
 * be selected by hand, so show enough of it.
 *
 * The text wraps where it has too little room, anywhere in it, and the button
 * stays beside it. The type and the colour are those of the text around it.
 *
 * Its look is a recipe (`copyTextRecipe`, `extendCopyTextRecipe`). Parts, each
 * with its key in `classNames`: `text` (`data-slot="copy-text-text"`) and
 * `button` (`copy-text-button`). The root is `data-slot="copy-text"`, with
 * `data-state` (`idle`, `copied`, `failed`), and takes `className`.
 */
export function CopyText({
  value,
  children,
  copyLabel = "Copy",
  copiedLabel = "Copied",
  failedLabel = "Could not copy",
  className,
  classNames,
  ...props
}: CopyTextProps) {
  const recipe = useRecipe("copyText", CopyTextRecipeContext, copyTextRecipe);
  const s = recipe();
  const textId = useId();
  const buttonId = useId();
  const [state, setState] = useState<keyof typeof GLYPHS>("idle");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  // The last press alone is answered, and none once this has left the page.
  const presses = useRef(0);
  useEffect(
    () => () => {
      presses.current += 1;
      clearTimeout(timer.current);
    },
    [],
  );

  const copy = async () => {
    const press = ++presses.current;
    let done: "copied" | "failed" = "copied";
    try {
      // Where the page is not served securely there is no clipboard at all,
      // and reading it throws too.
      await navigator.clipboard.writeText(value);
    } catch {
      done = "failed";
    }
    if (press !== presses.current) return;
    setState(done);
    announce(done === "copied" ? copiedLabel : failedLabel);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setState("idle"), SAID_FOR);
  };

  return (
    <span data-slot="copy-text" data-state={state} {...props} className={s.base({ className })}>
      <span
        id={textId}
        data-slot="copy-text-text"
        className={s.text({ className: classNames?.text })}
      >
        {children ?? value}
      </span>
      <IconButton
        id={buttonId}
        data-slot="copy-text-button"
        variant="standard"
        size="xsmall"
        icon={GLYPHS[state]}
        aria-label={copyLabel}
        aria-labelledby={`${buttonId} ${textId}`}
        onPress={() => void copy()}
        className={s.button({ className: classNames?.button })}
        classNames={state === "failed" ? { icon: "text-error" } : undefined}
      />
    </span>
  );
}

export default CopyText;
