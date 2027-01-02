"use client";

import {
  type ComponentProps,
  createContext,
  useCallback,
  useMemo,
  useSyncExternalStore,
} from "react";
import { useLocale } from "react-aria-components";

import { extendRecipe, type RecipeExtension, sayOnce } from "../recipe";
import { useRecipe } from "../recipes-provider";
import { tv } from "../utils";

/**
 * The kit's relative time, as a recipe: one part (`base`). It is the one drawn
 * where neither `RelativeTimeRecipeContext` nor `RecipesProvider` gives one; a
 * project's own is `extendRelativeTimeRecipe`.
 */
export const relativeTimeRecipe = tv({
  slots: {
    // No type and no colour: it is a word of the text it stands in.
    base: "whitespace-nowrap",
  },
});

/** The type of a relative time's recipe: the kit's, or a project's extension of it. */
export type RelativeTimeRecipe = typeof relativeTimeRecipe;

/** What a project adds to a relative time's recipe: `RecipeExtension` says what
 *  each part does. */
export type RelativeTimeRecipeExtension = RecipeExtension<"base", Record<never, never>, object>;

declare module "../recipes-provider" {
  interface Recipes {
    relativeTime: RelativeTimeRecipe;
  }
}

/**
 * A project's relative time: a recipe (the kit's unless another is given) with
 * the project's classes added. Given to `RecipesProvider` as `relativeTime`,
 * every relative time under it is drawn with it.
 *
 *   const relativeTime = extendRelativeTimeRecipe({
 *     slots: { base: "tabular-nums text-on-surface-variant" },
 *   });
 */
export function extendRelativeTimeRecipe(
  extension: RelativeTimeRecipeExtension,
  from: RelativeTimeRecipe = relativeTimeRecipe,
): RelativeTimeRecipe {
  return extendRecipe("RelativeTime", from, extension);
}

/** A recipe for those under it alone. It wins over `RecipesProvider`, the
    usual way; empty where none is given. */
export const RelativeTimeRecipeContext = createContext<RelativeTimeRecipe | null>(null);

/* ---- the clock ---------------------------------------------------------- */

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** What every relative time on the page is told by: one interval for them
    all, which runs only while there is one and the page can be seen. */
const listeners = new Set<() => void>();
let ticking: ReturnType<typeof setInterval> | undefined;

const tell = () => listeners.forEach((listener) => listener());

function start() {
  if (ticking === undefined && !document.hidden) ticking = setInterval(tell, MINUTE);
}

function stop() {
  clearInterval(ticking);
  ticking = undefined;
}

function seenOrHidden() {
  if (document.hidden) return stop();
  tell();
  start();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (listeners.size === 1) {
    document.addEventListener("visibilitychange", seenOrHidden);
    start();
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size) return;
    document.removeEventListener("visibilitychange", seenOrHidden);
    stop();
  };
}

const never = () => () => undefined;

/* ---- the words ---------------------------------------------------------- */

/** How far `at` is from now, in its largest whole unit, rounded toward now. */
function distance(at: number): [amount: number, unit: Intl.RelativeTimeFormatUnit] {
  const away = at - Date.now();
  const far = Math.abs(away);
  const whole = (unit: number) => Math.trunc(away / unit);
  if (far < MINUTE) return [0, "second"];
  if (far < HOUR) return [whole(MINUTE), "minute"];
  if (far < DAY) return [whole(HOUR), "hour"];
  if (far < 30 * DAY) return [whole(DAY), "day"];
  if (far < 365 * DAY) return [whole(30 * DAY), "month"];
  return [whole(365 * DAY), "year"];
}

export type RelativeTimeProps = Omit<
  ComponentProps<"time">,
  "dateTime" | "title" | "children"
> & {
  /** The instant: a `Date`, an ISO string, or milliseconds since 1970. */
  value: Date | string | number;
  /** What the instant is of ("Delivered"), said before the full date on hover. */
  label?: string;
  /** How the words are written, over `{ numeric: "auto", style: "short" }`:
      `{ style: "long" }` for "3 minutes ago", `{ numeric: "always" }` for
      "1 day ago" in the place of "yesterday". */
  formatOptions?: Intl.RelativeTimeFormatOptions;
};

/**
 * An instant, said from now: "now", "3 min. ago", "in 2 hr.", "yesterday". A
 * `<time>` with the instant in its `dateTime`, and the full date and time in
 * the browser's own tooltip.
 *
 *   <RelativeTime value={order.sentAt} />
 *   <RelativeTime value={order.sentAt} label="Sent" formatOptions={{ style: "long" }} />
 *
 * Material 3 does not describe this component. It borrows one thing:
 * https://m3.material.io/foundations/writing/text%20truncation asks that what
 * a text leaves out can still be reached, and here the full date is, on hover.
 *
 * **The words** are `Intl.RelativeTimeFormat`'s, in the locale React Aria reads
 * (`I18nProvider`, else the browser's). The largest whole unit is said, and a
 * part of one is dropped, past and future alike: 119 seconds ago is 1 minute
 * ago. A day is 24 hours, a month 30 days and a year 365: "yesterday" is said
 * from 24 hours to 48, whatever the calendar's day.
 *
 * **They keep up.** One clock, for every relative time on the page, ticks each
 * minute. It stops when the last one leaves, and while the page is hidden; a
 * page seen again is brought up to date at once. A time renders again only
 * when its words change. Nothing is announced to a screen reader.
 *
 * **The full date is for a pointer alone.** It is the `title` the browser
 * shows on hover, in the viewer's time zone. A person who uses only a keyboard
 * or a touch screen never sees it, and a screen reader may not read it. Where
 * the exact instant matters, write it on the page too, or behind something
 * they can press.
 *
 * On a server the time is drawn as its date alone, in UTC, since a server
 * knows neither the viewer's zone nor the moment the page is read; the words
 * and the `title` take its place once the page is live. A `value` that is no
 * date draws an empty `<time>` and says so once in the console.
 *
 * It takes its type and its colour from the text it stands in. Its look is a
 * recipe (`relativeTimeRecipe`, `extendRelativeTimeRecipe`) of one part, the
 * root: `data-slot="relative-time"`, which takes `className`.
 */
export function RelativeTime({
  value,
  label,
  formatOptions,
  className,
  ...props
}: RelativeTimeProps) {
  const recipe = useRecipe("relativeTime", RelativeTimeRecipeContext, relativeTimeRecipe);
  const { locale } = useLocale();
  const at = new Date(value).getTime();
  const isDate = !Number.isNaN(at);
  if (!isDate) sayOnce(`RelativeTime: "${String(value)}" is not a date.`);

  const format = useMemo(
    () =>
      new Intl.RelativeTimeFormat(locale, { numeric: "auto", style: "short", ...formatOptions }),
    [locale, formatOptions],
  );
  // The words themselves are the snapshot: the same words, no new render.
  const words = useSyncExternalStore(
    subscribe,
    useCallback(() => (isDate ? format.format(...distance(at)) : ""), [format, at, isDate]),
    () =>
      isDate
        ? new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "UTC" }).format(at)
        : "",
  );
  const isLive = useSyncExternalStore(
    never,
    () => true,
    () => false,
  );
  const title = useMemo(() => {
    if (!isDate || !isLive) return undefined;
    const full = new Intl.DateTimeFormat(locale, { dateStyle: "full", timeStyle: "short" }).format(at);
    return label ? `${label}: ${full}` : full;
  }, [isDate, isLive, locale, at, label]);

  return (
    <time
      data-slot="relative-time"
      {...props}
      dateTime={isDate ? new Date(at).toISOString() : undefined}
      title={title}
      className={recipe().base({ className })}
    >
      {words}
    </time>
  );
}

export default RelativeTime;
