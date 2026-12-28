import { type HTMLAttributes, type Ref } from "react";

import { BadgeView } from "./BadgeView";

// The recipe is the client part's; a project imports it from here.
export {
  type BadgeRecipe,
  BadgeRecipeContext,
  type BadgeRecipeExtension,
  badgeRecipe,
  extendBadgeRecipe,
} from "./BadgeView";

/**
 * The names `color` takes: the roles a badge is drawn in. `error` is
 * Material's. A project that adds one to its recipe adds its name here
 * (`extendBadgeRecipe` shows how).
 */
export interface BadgeColors {
  primary: true;
  secondary: true;
  tertiary: true;
  error: true;
}

export type BadgeColor = keyof BadgeColors;

/** A host's `badge`: a count or a short status, or `true` for the dot. */
export type BadgeValue = number | string | true;

/** The longest number shown before it becomes "999+". */
export const BADGE_MAX = 999;

/** The text a large badge shows, or `undefined` for the small one. */
function shownText(value: BadgeValue | undefined, max: number) {
  if (value === undefined || value === true) return undefined;
  if (typeof value === "number" && value > max) return `${max}+`;
  return String(value);
}

/** Whether a host's `badge` draws anything at all. */
export function hasBadge(value: BadgeValue | undefined | false | null) {
  return value !== undefined && value !== false && value !== null &&
    value !== 0 && value !== "";
}

/**
 * The words a badge adds to its destination's name: `label` when given, else
 * the count as it is shown, else "New notification" for the small badge, as
 * the accessibility page says. `undefined` when the badge draws nothing.
 */
export function badgeAccessibleText(
  value: BadgeValue | undefined,
  label?: string,
  max: number = BADGE_MAX,
) {
  if (!hasBadge(value)) return undefined;
  return label ?? shownText(value, max) ?? "New notification";
}

export type BadgeProps = Omit<HTMLAttributes<HTMLSpanElement>, "children"> & {
  /** A count or a short status. Left out (or `true`), the small badge. */
  value?: BadgeValue;
  /** A number above it shows as `${max}+`. Default 999. */
  max?: number;
  /** On the top trailing corner of the positioned parent, the icon's box. */
  anchored?: boolean;
  /**
   * The fill, its text in the matching `on-` role, or a colour the project
   * named in its recipe. Left out, it is the recipe's default: `error`,
   * Material's. The others are not Material's, for a project whose colours
   * mean something else ("waits on you" rather than "failed").
   */
  color?: BadgeColor;
  /** Classes for the named parts. */
  classNames?: { text?: string };
  ref?: Ref<HTMLSpanElement>;
};

/**
 * Material 3 badge: a notification dot (small) or a count (large) on the
 * trailing top corner of a destination's icon.
 *
 *   <Badge />                       small: a 6dp dot, "New notification"
 *   <Badge value={3} />             large: 16dp high, the count in it
 *   <Badge value={1200} />          "999+": four characters at most
 *   <Badge value={3} anchored />    on the icon's corner (the hosts do this)
 *   <Badge value={3} color="primary" />   not Material's: see Colour
 *
 * Spec: https://m3.material.io/components/badges/overview · .../specs ·
 * .../guidelines · .../accessibility
 *
 * The measurements are the spec's (`md.comp.badge.*`): the small badge is a
 * 6dp circle, the large one 16dp high and 16dp wide at least, growing with its
 * text to 34dp, with 4dp of padding beside the text, both fully rounded, on
 * `error` with `label-small` text in `on-error` (unless `color` says
 * otherwise, below). A number above `max` (999 by
 * default) is shown as "999+", the spec's four characters with the "+".
 *
 * **Placement.** `anchored` sets the badge on the top trailing corner of its
 * positioned parent, the icon's box: the small badge's bottom leading corner
 * 6dp from the icon's top trailing corner each way, the large one's 14dp down
 * and 12dp in, as the spec's measurements give. The offsets are logical
 * (`inset-inline-start`), so the badge moves to the left corner in a
 * right-to-left page, as the guidelines ask. Where a label follows the icon
 * on the same line (an expanded rail, an inline-icon tab), a host sets a
 * large badge after the label instead, at the trailing edge.
 *
 * **What is announced.** The badge is `aria-hidden`: a badge is read after
 * its destination, so the host joins it to the destination's own name
 * ("Inbox, 3"; "Inbox, New notification" for the small badge). The words are
 * `badgeAccessibleText`'s, which `NavigationItem`, `Tab` and `IconButton` use
 * through their `badge` and `badgeLabel`. A count of 0 draws nothing and says
 * nothing.
 *
 * **Leaving.** A badge whose host clears it (no value, 0 or an empty text)
 * shrinks and fades away in `short-4`, with its last value, while the host's
 * name changes at once. The host keeps it and marks it `data-exiting`
 * (`useLeaving`, `motion.ts`); used on its own, a badge goes with whatever
 * draws it. One that appears does so at once, and under reduced motion one
 * that leaves is gone at once.
 *
 * **Its look is a recipe** (`badgeRecipe`): a project adds a colour, or
 * changes the default, with `extendBadgeRecipe` and `RecipesProvider`, which
 * reaches the badges other components draw. The badge is drawn by a client
 * part (`BadgeView.tsx`); this file is server-safe, so a server page may call
 * `hasBadge` and `badgeAccessibleText`. The root is `data-slot="badge"` with
 * `data-size` and `data-color`, and takes `className`; its one part is `text`
 * (`badge-text`), a key of `classNames`.
 *
 * **Colour.** `color` draws the badge in `primary`, `secondary` or
 * `tertiary` instead, the text in the matching `on-` role, as `Meter` and
 * `Tag` take theirs. This is not Material's: its badge is always `error`,
 * and its guidelines ask to keep that mapping, allowing another role only
 * where it is needed and contrasts at least 3:1. A project needs it where
 * its colours carry meanings of their own, so that a count of what waits on
 * the reader is not drawn as a failure. The default stays `error`, so a
 * badge given no colour is Material's. The hosts take it as a destination's
 * `badgeColor`.
 *
 * Deviations: `color`, above. Hiding a badge once its
 * destination is opened is the app's: it owns the unread count the badge
 * shows, and passes no `badge` when there is nothing unread.
 */
export function Badge({
  value,
  max = BADGE_MAX,
  ...rest
}: BadgeProps) {
  if (value === 0 || value === "") return null;
  return <BadgeView {...rest} text={shownText(value, max)} />;
}

export default Badge;
