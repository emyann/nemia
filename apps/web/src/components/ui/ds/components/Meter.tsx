"use client";

import { createContext, type ReactNode } from "react";
import {
  Label,
  Meter as AriaMeter,
  type MeterProps as AriaMeterProps,
} from "react-aria-components";

import { configOf, extendRecipe, type RecipeExtension, sayUnknownNames } from "../recipe";
import { useRecipe } from "../recipes-provider";
import { composeTailwindRenderProps } from "../render-props";
import { tv } from "../utils";

/**
 * The kit's meter, as a recipe: its parts (`slots`) and the values of `color`.
 * It is the one drawn where neither `MeterRecipeContext` nor `RecipesProvider`
 * gives one; a project's own is `extendMeterRecipe`.
 */
export const meterRecipe = tv({
  slots: {
    base: "flex w-full flex-col gap-2",
    header: "flex items-baseline justify-between gap-2",
    label: "text-label-large font-label-large text-on-surface",
    value: "text-label-medium font-label-medium text-on-surface-variant tabular-nums",
    track: "relative w-full overflow-hidden rounded-shape-full",
    activeIndicator:
      "absolute inset-y-0 start-0 rounded-shape-full forced-colors:bg-[CanvasText]",
    remainingTrack:
      "absolute inset-y-0 rounded-shape-full bg-secondary-container forced-colors:bg-[GrayText]",
    stopIndicator:
      "absolute top-1/2 -translate-y-1/2 rounded-shape-full forced-colors:bg-[CanvasText]",
  },
  variants: {
    color: {
      primary: { activeIndicator: "bg-primary", stopIndicator: "bg-primary" },
      secondary: { activeIndicator: "bg-secondary", stopIndicator: "bg-secondary" },
      tertiary: { activeIndicator: "bg-tertiary", stopIndicator: "bg-tertiary" },
      error: { activeIndicator: "bg-error", stopIndicator: "bg-error" },
    },
  },
  defaultVariants: { color: "primary" },
});

/** The type of a meter's recipe: the kit's, or a project's extension of it. */
export type MeterRecipe = typeof meterRecipe;

/** The names `color` takes: the kit's four. A project that adds one to its
 *  recipe adds its name here (`extendMeterRecipe` shows how). */
export interface MeterColors {
  primary: true;
  secondary: true;
  tertiary: true;
  error: true;
}

type MeterColor = keyof MeterColors;
type MeterPart =
  | "header"
  | "label"
  | "value"
  | "track"
  | "activeIndicator"
  | "remainingTrack"
  | "stopIndicator";

/** What a project adds to a meter's recipe, or puts in place of a value of it:
 *  `RecipeExtension` says what each part does. */
export type MeterRecipeExtension = RecipeExtension<
  "base" | MeterPart,
  { color: MeterColor },
  object
>;

declare module "../recipes-provider" {
  interface Recipes {
    meter: MeterRecipe;
  }
}

/**
 * A project's meter: a recipe (the kit's unless another is given) with the
 * project's values added, or put in place of those of the same name. Given to
 * `RecipesProvider` as `meter`, every meter under it is drawn with it.
 *
 *   const meter = extendMeterRecipe({
 *     slots: { track: "rounded-none", activeIndicator: "rounded-none" },
 *     variants: {
 *       color: { quota: { activeIndicator: "bg-inverse-surface", stopIndicator: "bg-inverse-surface" } },
 *     },
 *     defaultVariants: { color: "quota" },
 *   });
 *
 * A new name is said to TypeScript once, where the project keeps its types:
 *
 *   declare module "@/components/ui/ds/components/Meter" {
 *     interface MeterColors { quota: true }
 *   }
 *
 * A colour says both the active indicator and the stop indicator: one it
 * leaves out is not painted. The track's colour is the part
 * `remainingTrack`'s, and the thickness is the prop `thickness`.
 */
export function extendMeterRecipe(
  extension: MeterRecipeExtension,
  from: MeterRecipe = meterRecipe,
): MeterRecipe {
  return extendRecipe("Meter", from, extension);
}

/** A recipe for what is under it alone. It wins over `RecipesProvider`, the
    usual way; empty where none is given. */
export const MeterRecipeContext = createContext<MeterRecipe | null>(null);

/** MD3 baseline: 4dp thickness (`md.comp.progress-indicator.linear.active-indicator.thickness`). */
const THICKNESS = 4;
/** MD3: a 4dp stop indicator at every thickness (`…linear.stop-indicator.size`, `…linear.thick.stop-indicator.size`). */
const STOP = 4;
/** MD3 baseline: 4dp between the active indicator and the track (`…linear.track-active-indicator-space`). */
const GAP = 4;

export type MeterProps = Omit<AriaMeterProps, "children"> & {
  /** A visible label that says what is measured. Prefer it over `aria-label`
      where there is room. */
  label?: ReactNode;
  /** Show the formatted value (or `valueLabel`) beside the label. */
  showValue?: boolean;
  /** The colour role of the active and stop indicators, or a name the project
      gave its recipe. Left out, it is the recipe's default: `primary` in the
      kit's. The track stays `secondary-container`. */
  color?: MeterColor;
  /** Track and active-indicator thickness in px; default 4. */
  thickness?: number;
  className?: string;
  /** Classes for the named parts. */
  classNames?: Partial<Record<MeterPart, string>>;
};

/**
 * A meter: a quantity within a known range — a quota, a disk's use, a score —
 * on React Aria's `Meter`, so the `meter` role, `aria-valuenow`,
 * `aria-valuemin`, `aria-valuemax`, `aria-valuetext` and the locale-formatted
 * value come from the behaviour layer (`value`, `minValue`, `maxValue`,
 * `formatOptions`, `valueLabel`). It is not progress on a task: for that,
 * `ProgressIndicator`.
 *
 *   <Meter label="Storage used" value={62} showValue />
 *   <Meter label="Boards this month" value={3} maxValue={5} valueLabel="3 of 5" showValue />
 *   <Meter label="Over your plan" value={100} color="error" />
 *
 * Material 3 does not describe this component. It is Material-derived: its
 * anatomy is the determinate linear progress indicator's, and each borrowing
 * is cited by its page.
 *
 * - **Anatomy, colour roles and measures**:
 *   https://m3.material.io/components/progress-indicators/specs — the track,
 *   the active indicator and the stop indicator; the active and stop
 *   indicators `primary` (`md.comp.progress-indicator.active-indicator.color`,
 *   `…stop-indicator.color`) and the track `secondary-container`
 *   (`…track.color`); every end `rounded-shape-full` (`…track.shape`,
 *   `…active-indicator.shape` = `md.sys.shape.corner.full`); 4dp thick
 *   (`…linear.active-indicator.thickness`), configurable ("Track thickness …
 *   Configurable"); a 4dp gap between the active indicator and the track
 *   (`…linear.track-active-indicator-space`); a 4dp stop indicator
 *   (`…linear.stop-indicator.size`) flush with the trailing end
 *   (`…linear.stop-indicator.trailing-space` 0dp), and on a thicker bar
 *   still 4dp, centred in the rounded end (`…linear.thick.stop-indicator.
 *   size` 4dp, `…trailing-space` 2dp at 8dp).
 * - **The low value as a dot, the stop indicator, the mirroring**:
 *   https://m3.material.io/components/progress-indicators/guidelines — "At
 *   low percentages … this should appear as a dot", so a non-zero value
 *   draws at least one thickness; the stop indicator marks the end of the
 *   track; "Linear progress indicators should be mirrored horizontally" in
 *   right-to-left, so the bar is placed with logical insets.
 * - **Contrast and the name**:
 *   https://m3.material.io/components/progress-indicators/accessibility — the
 *   active indicator at 3:1 against its surface; the stop indicator kept
 *   while the track is below 3:1 with what is around it, which
 *   `secondary-container` on a surface is; a label that says what is
 *   measured.
 * - **The four colours**: https://m3.material.io/styles/color/roles — `color`
 *   takes `primary` (default, the progress indicator's own), `secondary`,
 *   `tertiary` or `error` ("Use error roles to communicate error states") for
 *   the active and stop indicators. The track stays `secondary-container`
 *   whatever the colour. There is no neutral: Material gives the active
 *   indicator no surface role.
 * - **The label and the value**: https://m3.material.io/styles/typography —
 *   written as `ProgressIndicator` writes them: the label `label-large` in
 *   `on-surface`, the value `label-medium` in `on-surface-variant`, with
 *   tabular figures; `showValue` defaults to false.
 * - **The shape**: https://m3.material.io/styles/shape — the full corner.
 * - **Right to left**: https://m3.material.io/foundations/layout/bidirectionality-rtl
 *
 * Not kept, because a meter is a reading and not a task under way: the
 * indeterminate states, the circular form, the wavy active indicator, and
 * motion — a value that changes is drawn at once, with no transition. Not
 * applicable: a state layer and the 48dp target, because a meter is read,
 * not driven; it takes no focus, press or hover.
 *
 * Accessibility: pass `label` (a React Aria `Label`, wired through
 * `aria-labelledby`) or `aria-label`. Colour never carries the meaning alone:
 * the label or the value text says it ("Over your plan"). React Aria clamps
 * the value to `minValue`…`maxValue`, so a quantity over the range reads and
 * draws as the maximum; say that it is over in the label or in `valueLabel`.
 * In forced-colours mode the bar is drawn in system colours.
 *
 * Its look is a recipe (`meterRecipe`): a project adds a colour of its own, or
 * changes the default, with `extendMeterRecipe` and `RecipesProvider`. Parts,
 * each with its `data-slot` and its key in `classNames`: `header`
 * (`meter-header`), `label` (`meter-label`), `value` (`meter-value`), `track`
 * (`meter-track`), `activeIndicator` (`meter-active-indicator`),
 * `remainingTrack` (`meter-remaining-track`) and `stopIndicator`
 * (`meter-stop-indicator`). The root is `data-slot="meter"` with `data-color`,
 * and takes `className`.
 */
export function Meter({
  label,
  showValue = false,
  color: colorProp,
  thickness = THICKNESS,
  className,
  classNames,
  ...props
}: MeterProps) {
  const recipe = useRecipe("meter", MeterRecipeContext, meterRecipe);
  sayUnknownNames("Meter", recipe, { color: colorProp });
  const color = colorProp ?? (configOf(recipe).defaultVariants.color as MeterColor);
  const s = recipe({ color } as Parameters<MeterRecipe>[0]);
  const stop = Math.min(STOP, thickness);

  return (
    <AriaMeter
      data-slot="meter"
      data-color={color}
      {...props}
      className={composeTailwindRenderProps(className, s.base())}
    >
      {({ percentage, valueText }) => (
        <>
          {(label || showValue) && (
            <div data-slot="meter-header" className={s.header({ className: classNames?.header })}>
              {label ? (
                <Label
                  data-slot="meter-label"
                  className={s.label({ className: classNames?.label })}
                >
                  {label}
                </Label>
              ) : (
                <span />
              )}
              {showValue && (
                <span
                  data-slot="meter-value"
                  className={s.value({ className: classNames?.value })}
                >
                  {valueText}
                </span>
              )}
            </div>
          )}
          <div
            data-slot="meter-track"
            className={s.track({ className: classNames?.track })}
            style={{ height: thickness }}
          >
            <div
              data-slot="meter-active-indicator"
              className={s.activeIndicator({ className: classNames?.activeIndicator })}
              // A non-zero value is at least a dot, one thickness wide.
              style={{
                inlineSize: `${percentage}%`,
                minInlineSize: percentage > 0 ? thickness : 0,
              }}
            />
            <div
              data-slot="meter-remaining-track"
              className={s.remainingTrack({ className: classNames?.remainingTrack })}
              // The gap only exists once there is an active indicator to be
              // separated from; at 0 % the track runs edge to edge.
              style={{
                insetInlineStart:
                  percentage > 0
                    ? `calc(max(${percentage}%, ${thickness}px) + ${GAP}px)`
                    : 0,
                insetInlineEnd: 0,
              }}
            />
            <div
              data-slot="meter-stop-indicator"
              className={s.stopIndicator({ className: classNames?.stopIndicator })}
              // 4dp, centred in the track's rounded end: 0dp from the end at
              // 4dp thick, 2dp at 8dp, as Material's thick bar gives it.
              style={{
                height: stop,
                width: stop,
                insetInlineEnd: (thickness - stop) / 2,
              }}
            />
          </div>
        </>
      )}
    </AriaMeter>
  );
}

export default Meter;
