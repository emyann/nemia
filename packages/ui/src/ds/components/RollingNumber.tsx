"use client";

import {
  type ComponentProps,
  createContext,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useLocale } from "react-aria-components";

import { transitionsEnd } from "../motion";
import { extendRecipe, type RecipeExtension } from "../recipe";
import { useRecipe } from "../recipes-provider";
import { tv } from "../utils";

/**
 * The kit's rolling number, as a recipe: its parts (`slots`). It is the one
 * drawn where neither `RollingNumberRecipeContext` nor `RecipesProvider` gives
 * one; a project's own is `extendRollingNumberRecipe`.
 *
 * A figure that comes in is `entering`, and is so for as long as it is the
 * number; the one it takes the place of is `leaving`. While they roll each
 * says which way in `data-direction`.
 */
export const rollingNumberRecipe = tv({
  slots: {
    // Both figures in one cell, cut at the line's own height.
    base: "inline-grid overflow-clip tabular-nums",
    entering: [
      "[grid-area:1/1]",
      "motion-safe:transition-[translate] motion-safe:duration-medium-1 motion-safe:ease-emphasized-decelerate",
      "motion-safe:data-[direction=up]:starting:translate-y-full motion-safe:data-[direction=down]:starting:-translate-y-full",
    ],
    // It was `entering` until now, and goes on from where that left it.
    leaving: [
      "[grid-area:1/1]",
      "motion-safe:transition-[translate] motion-safe:duration-medium-1 motion-safe:ease-emphasized-decelerate",
      "motion-safe:data-[direction=up]:-translate-y-full motion-safe:data-[direction=down]:translate-y-full",
    ],
  },
});

/** The type of a rolling number's recipe: the kit's, or a project's extension of it. */
export type RollingNumberRecipe = typeof rollingNumberRecipe;

type RollingNumberPart = "entering" | "leaving";

/** What a project adds to a rolling number's recipe: `RecipeExtension` says
 *  what each part does. */
export type RollingNumberRecipeExtension = RecipeExtension<
  "base" | RollingNumberPart,
  Record<never, never>,
  object
>;

declare module "../recipes-provider" {
  interface Recipes {
    rollingNumber: RollingNumberRecipe;
  }
}

/**
 * A project's rolling number: a recipe (the kit's unless another is given)
 * with the project's classes added. Given to `RecipesProvider` as
 * `rollingNumber`, every one under it is drawn with it.
 *
 *   const rollingNumber = extendRollingNumberRecipe({
 *     slots: {
 *       entering: "motion-safe:duration-short-4",
 *       leaving: "motion-safe:duration-short-4",
 *     },
 *   });
 *
 * Give `entering` and `leaving` one time and one curve, or the two figures
 * part or overlap on their way, and keep `motion-safe:` on each class that
 * moves them: without it they roll for a person who asked for stillness.
 */
export function extendRollingNumberRecipe(
  extension: RollingNumberRecipeExtension,
  from: RollingNumberRecipe = rollingNumberRecipe,
): RollingNumberRecipe {
  return extendRecipe("RollingNumber", from, extension);
}

/** A recipe for those under it alone. It wins over `RecipesProvider`, the
    usual way; empty where none is given. */
export const RollingNumberRecipeContext = createContext<RollingNumberRecipe | null>(null);

export type RollingNumberProps = Omit<ComponentProps<"span">, "children"> & {
  value: number;
  /** How the number is written, in the page's locale: `Intl.NumberFormat`'s
      options. */
  formatOptions?: Intl.NumberFormatOptions;
  /** Classes for the named parts. */
  classNames?: Partial<Record<RollingNumberPart, string>>;
};

/**
 * A number that rolls once when it changes, whoever changed it: a greater one
 * comes in from below as the old one leaves above, a lesser one the other way.
 *
 *   <RollingNumber value={orders.length} />
 *   <RollingNumber value={visits} formatOptions={{ notation: "compact" }} />
 *
 * Material 3 does not describe this component. It borrows from
 * https://m3.material.io/styles/motion/easing-and-duration/tokens-specs the time
 * (`medium-1`, 250 ms) and the curve (`emphasized-decelerate`). The kit's own
 * rule is in `DESIGN.md`, "Motion", which names it: it moves once at a change,
 * never by itself.
 *
 * The whole number rolls, not each of its digits. The first value is drawn at
 * once, so draw it once it is known, never as 0 before. A change that is not
 * seen in the number as it is written (1,201 to 1,202, both "1.2K") does not
 * roll, and neither does any change under `prefers-reduced-motion: reduce`.
 *
 * It is for a count of things that changes now and then: unread messages,
 * seats left. Not for a clock, a running cost or a figure that changes each
 * second, which would never rest: write those as plain text.
 *
 * A screen reader reads the number as it stands and is told of no change: the
 * component is no live region. Where a change must be heard, say it in a
 * `role="status"` element, in words ("3 new messages").
 *
 * The number is written in the locale React Aria reads (`I18nProvider`, else
 * the browser's), in figures of one width, in the type and colour of the text
 * it stands in. Its look is a recipe (`rollingNumberRecipe`,
 * `extendRollingNumberRecipe`). Parts, each with its key in `classNames`:
 * `entering` (`data-slot="rolling-number-entering"`), the number, and
 * `leaving` (`rolling-number-leaving`), the one it replaces, until it has
 * left. The root is `data-slot="rolling-number"` and takes `className`.
 */
export function RollingNumber({
  value,
  formatOptions,
  className,
  classNames,
  ...props
}: RollingNumberProps) {
  const recipe = useRecipe("rollingNumber", RollingNumberRecipeContext, rollingNumberRecipe);
  const s = recipe();
  const { locale } = useLocale();
  const format = useMemo(
    () => new Intl.NumberFormat(locale, formatOptions),
    [locale, formatOptions],
  );
  const figure = useRef<HTMLSpanElement>(null);

  // `turn` counts the rolls: it names each figure, so that the one that
  // leaves is the very element that was the number.
  const [shown, setShown] = useState<{ now: number; was: number | null; turn: number }>({
    now: value,
    was: null,
    turn: 0,
  });
  if (!Object.is(shown.now, value)) {
    const isSeen = format.format(shown.now) !== format.format(value);
    setShown(
      isSeen
        ? { now: value, was: shown.now, turn: shown.turn + 1 }
        : { ...shown, now: value },
    );
  }
  const { now, was, turn } = shown;
  const isRolling = was !== null;

  // Before the page is painted: where nothing moves, the old figure is never
  // seen beside the new one.
  useLayoutEffect(() => {
    if (!isRolling) return;
    const drop = () =>
      setShown((current) => (current.turn === turn ? { ...current, was: null } : current));
    const end = transitionsEnd(figure.current?.parentElement ?? null, { subtree: true });
    if (end) void end.then(drop);
    else drop();
  }, [isRolling, turn]);

  const direction = was === null ? undefined : now < was ? "down" : "up";
  return (
    <span data-slot="rolling-number" {...props} className={s.base({ className })}>
      {was !== null && (
        <span
          key={turn - 1}
          aria-hidden
          data-slot="rolling-number-leaving"
          data-direction={direction}
          className={s.leaving({ className: classNames?.leaving })}
        >
          {format.format(was)}
        </span>
      )}
      <span
        key={turn}
        ref={figure}
        data-slot="rolling-number-entering"
        data-direction={direction}
        className={s.entering({ className: classNames?.entering })}
      >
        {format.format(now)}
      </span>
    </span>
  );
}

export default RollingNumber;
