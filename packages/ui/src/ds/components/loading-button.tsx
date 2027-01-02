"use client";

import * as React from "react";

import { type IconComponent, SpinnerIcon } from "../icons";
import { useRecipe } from "../recipes-provider";
import { announce, cn } from "../utils";
import { useChosenLoadingIndicator } from "./loading-indicator-recipe";

/**
 * What a loading `Button`, a loading `IconButton` and a loading `Switch` share:
 * the glyph that stands in the icon's place, the project's choice of that glyph
 * and of the words a screen reader hears (the key `loadingButton` of
 * `RecipesProvider`), and how every press is refused.
 *
 * Material draws the wait of a button with its loading indicator
 * (https://m3.material.io/components/loading-indicator/guidelines).
 */

/**
 * What a project chooses of its loading buttons: `icon`, the glyph they draw,
 * and `label`, the words a screen reader hears as the wait starts. Data and no
 * class: the glyph takes the size and the colour of the icon it replaces.
 */
export type LoadingButtonRecipe = {
  readonly icon?: IconComponent;
  readonly label: string;
};

declare module "../recipes-provider" {
  interface Recipes {
    loadingButton: LoadingButtonRecipe;
  }
}

/** The kit's: no glyph of its own, so the loading indicator's shapes where the
    project chose some, else a round arc; and "Loading". */
export const loadingButtonRecipe: LoadingButtonRecipe = { label: "Loading" };

/**
 * A project's loading buttons, from the kit's or from `from`. A field left out,
 * or given `undefined`, keeps the one it extends.
 *
 *   const recipes = {
 *     loadingButton: extendLoadingButtonRecipe({ icon: OurRing, label: "Working…" }),
 *   };
 *
 * `icon` is any icon component. It is drawn as it is, with no animation laid
 * over it: it moves by itself, and keeps still by itself under
 * `prefers-reduced-motion: reduce`.
 */
export function extendLoadingButtonRecipe(
  { icon, label }: { icon?: IconComponent; label?: string },
  from: LoadingButtonRecipe = loadingButtonRecipe,
): LoadingButtonRecipe {
  return { icon: icon ?? from.icon, label: label ?? from.label };
}

/** A recipe for the loading buttons under it alone. It wins over
    `RecipesProvider`, wherever each one sits; empty where none is given. */
export const LoadingButtonRecipeContext = React.createContext<LoadingButtonRecipe | null>(null);

const useLoadingButtonRecipe = () =>
  useRecipe("loadingButton", LoadingButtonRecipeContext, loadingButtonRecipe);

/**
 * The wait, in the icon's place: the project's glyph, else the shapes of its
 * loading indicator, else a round arc. `className` is the icon's.
 */
export function LoadingGlyph({ size, className }: { size: number; className?: string }) {
  const { icon: Icon } = useLoadingButtonRecipe();
  const indicator = useChosenLoadingIndicator();
  return (
    // Named for the motion rule: one of the four parts that may repeat.
    <span
      data-slot="button-spinner"
      aria-hidden="true"
      // The icon's classes stand here for a project's glyph, so that one that
      // reads no `className` still takes its colour.
      className={cn("inline-flex shrink-0", Icon && className)}
    >
      {Icon ? (
        <Icon size={size} />
      ) : indicator ? (
        // The project's shapes turn by themselves.
        indicator.draw({ size, className })
      ) : (
        <SpinnerIcon
          className={cn("animate-spin motion-reduce:animate-none", className)}
          size={size}
        />
      )}
    </span>
  );
}

const keepFromHandlers = (event: Event) => event.stopPropagation();

/** Every key but the two that leave: Tab, and the Escape of what holds the button. */
const keepKeyFromHandlers = (event: KeyboardEvent) => {
  if (event.key !== "Tab" && event.key !== "Escape") event.stopPropagation();
};

/** The browser's own action goes too: a submit button sends no form. */
const cancelClick = (event: Event) => {
  event.preventDefault();
  event.stopPropagation();
};

/**
 * Whether the wait starts as Space is let go on `button`. React Aria says the
 * press on that `keyup`, React draws the wait before the event is over, and
 * the browser clicks only then: that click is the end of the press that started
 * the wait, and it is what sends the form. Enter and a pointer click before.
 */
function startsAsSpaceIsLetGo(button: HTMLElement) {
  // The event being handled now, as React itself reads it to rank an update.
  const event = button.ownerDocument.defaultView?.event;
  return (
    event?.type === "keyup" &&
    (event as KeyboardEvent).key === " " &&
    button.contains(event.target as Node | null)
  );
}

/**
 * Refuses every press of the button, or the switch, that `own` holds while `isLoading`, and says the
 * wait to a screen reader as it starts. Returns the props to spread after the
 * button's own.
 *
 * The events are stopped on the element, in the capture phase, before React
 * hears them: a trigger around the button (a menu, a select, a file trigger)
 * hands its press down by context, where no prop of the button takes it off.
 * `pointerup` and `keyup` pass, or a press begun before the wait, or on
 * another button, would never end. The press that starts the wait is whole: its
 * own click goes through.
 *
 * A submit button stays one. Enter in a field clicks it, and that click is
 * cancelled; a form with no submit button and one field is sent by Enter with
 * no click at all. React Aria's `isPending` is not used: it makes a submit
 * button a plain one, and leaves an unnamed announcer in the page.
 */
export function useLoadingPress(
  own: React.RefObject<HTMLElement | null>,
  isLoading: boolean,
  loadingLabel: string | undefined,
) {
  // In the commit that draws the wait, so that no press falls between the two.
  React.useLayoutEffect(() => {
    const button = own.current;
    if (!isLoading || !button) return;
    let lastClickIsDue = startsAsSpaceIsLetGo(button);
    // The browser clicks in the same task, or not at all.
    const due = setTimeout(() => (lastClickIsDue = false));
    const refuseClick = (event: MouseEvent) => {
      // A click from code is not the browser's.
      if (lastClickIsDue && event.isTrusted) lastClickIsDue = false;
      else cancelClick(event);
    };
    const capture = { capture: true };
    button.addEventListener("pointerdown", keepFromHandlers, capture);
    button.addEventListener("keydown", keepKeyFromHandlers, capture);
    button.addEventListener("click", refuseClick, capture);
    return () => {
      clearTimeout(due);
      button.removeEventListener("pointerdown", keepFromHandlers, capture);
      button.removeEventListener("keydown", keepKeyFromHandlers, capture);
      button.removeEventListener("click", refuseClick, capture);
    };
  }, [own, isLoading]);

  // The glyph says nothing: say that the action runs, when it starts under
  // the focus (the press that started it left the focus here).
  const { label } = useLoadingButtonRecipe();
  const words = loadingLabel ?? label;
  const wasLoading = React.useRef(false);
  React.useEffect(() => {
    if (isLoading && !wasLoading.current && own.current?.contains(document.activeElement)) {
      announce(words);
    }
    wasLoading.current = isLoading;
  }, [own, isLoading, words]);

  if (!isLoading) return {};
  return {
    // The wait wins: a button turned off as it starts to wait would lose the
    // focus and its look.
    isDisabled: false,
    "aria-disabled": true,
    // A press the wait interrupts ends unheard by these handlers, and sends no
    // form. Still heard is a key held since before the wait, as it is let go:
    // by the button's own `onClick`, and by the `onPress` a trigger hands down
    // (a file trigger opens its chooser). React Aria calls both from the
    // document, by what it read at the key down or from the context.
    onPress: undefined,
    onPressStart: undefined,
    onPressEnd: undefined,
    onPressUp: undefined,
  };
}
