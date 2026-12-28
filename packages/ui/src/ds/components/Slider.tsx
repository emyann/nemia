"use client";

import { createContext, useEffect, useRef } from "react";
import { extendRecipe, type RecipeExtension } from "../recipe";
import { useRecipe } from "../recipes-provider";
import { tv } from "../utils";
import {
  Label,
  Slider as AriaSlider,
  SliderOutput,
  SliderThumb,
  SliderTrack,
  type SliderProps as AriaSliderProps,
} from "react-aria-components";

/**
 * Material's extra-small slider, as a recipe: a 16dp track with 8dp ends, a
 * 4dp by 44dp handle with 6dp of air on each side, and a 4dp stop where the
 * track ends. It is the one drawn where neither `SliderRecipeContext` nor
 * `RecipesProvider` gives one; a project's own is `extendSliderRecipe`.
 */
export const sliderRecipe = tv({
  slots: {
    base: "group grid w-full gap-2 grid-cols-[1fr_auto] [grid-template-areas:'label_output'_'track_track']",
    label: "text-label-large font-label-large text-on-surface [grid-area:label]",
    output: "text-label-large font-label-large text-on-surface-variant [grid-area:output]",
    // `--slider-gap` is the room between the middle of a handle and the
    // segment beside it: half the handle and Material's 6dp.
    track: "relative [grid-area:track] col-span-2 h-11 w-full touch-none [--slider-gap:8px]",
    // Its place is the component's, from the values and the gap; the first
    // and the last hold the track's two ends (`data-first`, `data-last`).
    // Clipped: with the handle at an end its segment has no width, and its
    // stop goes with it.
    segment:
      "absolute top-1/2 h-4 -translate-y-1/2 overflow-hidden rounded-[2px] data-first:rounded-l-[8px] data-last:rounded-r-[8px]",
    stop: "absolute top-1/2 size-1 -translate-y-1/2 rounded-shape-full data-first:left-1 data-last:right-1",
    thumb: [
      // React Aria places the thumb: its own style centres it on both axes.
      "top-1/2 h-11 w-1 rounded-shape-full transition-[width,background-color] motion-reduce:transition-none duration-short-2",
      "bg-[color:var(--md-comp-slider-active-handle-color,var(--md-sys-color-primary))]",
      // The handle is 4dp wide: a pointer gets 20dp around it.
      "before:absolute before:inset-y-0 before:-inset-x-2",
      // Material narrows the handle while it is held.
      "data-dragging:w-0.5",
      // Focus is on the hidden input inside the thumb, so the ring keys on
      // React Aria's attribute.
      "outline-none outline-3 outline-offset-2 outline-ring data-focus-visible:outline-solid",
    ],
  },
  variants: {
    // The part of the track up to the handle, or between two, and the rest.
    track: {
      active: {
        segment: "bg-[color:var(--md-comp-slider-active-track-color,var(--md-sys-color-primary))]",
        stop: "bg-[color:var(--md-comp-slider-active-stop-indicator-container-color,var(--md-sys-color-on-primary))]",
      },
      inactive: { segment: "bg-secondary-container", stop: "bg-on-secondary-container" },
    },
    isDisabled: {
      true: {},
      false: {},
    },
  },
  compoundVariants: [
    { isDisabled: true, class: { thumb: "bg-on-surface/38" } },
    { isDisabled: true, track: "active", class: { segment: "bg-on-surface/38" } },
    {
      isDisabled: true,
      track: "inactive",
      class: { segment: "bg-on-surface/12", stop: "bg-on-surface/38" },
    },
  ],
  defaultVariants: { track: "inactive", isDisabled: false },
});

/** The type of a slider's recipe: Material's, or a project's extension of it. */
export type SliderRecipe = typeof sliderRecipe;

type SliderPart = "label" | "output" | "track" | "segment" | "stop" | "thumb";

/** What a project adds to a slider's recipe, or puts in place of a value of
 *  it: `RecipeExtension` says what each part does. */
export type SliderRecipeExtension = RecipeExtension<
  "base" | SliderPart,
  { track: "active" | "inactive" },
  { isDisabled?: boolean },
  Record<never, never>,
  // The other parts are drawn once for the whole track.
  { track: "segment" | "stop" }
>;

/**
 * A project's slider: a recipe (Material's unless another is given) with the
 * project's values in place of those of the same name. Given to
 * `RecipesProvider` as `slider`, every slider under it is drawn with it.
 *
 *   const slider = extendSliderRecipe({
 *     slots: {
 *       // A wider gap round the handle.
 *       track: "[--slider-gap:12px]",
 *       segment: "rounded-none data-first:rounded-l-none data-last:rounded-r-none",
 *       // No narrowing while it is held.
 *       thumb: "w-2 rounded-none data-dragging:w-2",
 *     },
 *   });
 *
 * The colours of the two parts of the track are the values of the axis
 * `track`; one of the project's says itself what it is disabled, with a rule
 * (`{ isDisabled: true, track: "active", class }`). To change a colour alone,
 * the component tokens (`--md-comp-slider-*`) are enough.
 */
export function extendSliderRecipe(
  extension: SliderRecipeExtension,
  from: SliderRecipe = sliderRecipe,
): SliderRecipe {
  return extendRecipe("Slider", from, extension);
}

/** A recipe for those under it alone. It wins over `RecipesProvider`, the
    usual way; empty where none is given. */
export const SliderRecipeContext = createContext<SliderRecipe | null>(null);

declare module "../recipes-provider" {
  interface Recipes {
    slider: SliderRecipe;
  }
}

// Define types for our slider props
interface SliderProps<T extends number | number[]> extends AriaSliderProps<T> {
  label?: string;
  thumbLabels?: string[];
  showOutput?: boolean;
  /** The value as words, where a number and `formatOptions` do not say it:
   *  a time ("1:05"), a size ("Large"). It is what the output draws and
   *  what a screen reader hears for the handle. */
  formatValue?: (value: number) => string;
  className?: string;
  /** Classes for the named parts. */
  classNames?: Partial<Record<SliderPart, string>>;
}

/**
 * MD3 slider on React Aria `Slider`: one handle for a number, one per value
 * for an array (a range). The track is filled from its start to the handle,
 * or between the two handles of a range.
 *
 *   <Slider label="Volume" defaultValue={40} />
 *   <Slider label="Price" defaultValue={[20, 80]} thumbLabels={["From", "To"]} />
 *
 * It is as wide as what holds it: give it, or its container, a width
 * (`className="max-w-xs"`). `label` names it and `showOutput` writes the
 * value beside the label; with no `label`, pass `aria-label`. A range names
 * each handle with `thumbLabels`. The value is written by React Aria's
 * `formatOptions` (a percentage, a unit) or, where a number does not say
 * it, by `formatValue` (`(s) => "1:05"`).
 *
 * This is Material's extra-small slider: a 16dp track, the active part on
 * `primary` and the rest on `secondary-container`, a 4dp by 44dp handle
 * that narrows while held, and a stop where the track ends. Gaps: the
 * larger sizes (S to XL) and their inset icon, the value indicator that
 * rises from the handle (the value is written beside the label), the stops
 * of a stepped slider, and the centred and vertical configurations.
 *
 * The look is a recipe (`sliderRecipe`, `extendSliderRecipe`). Parts, each with
 * its key in `classNames`: `label` (`data-slot="slider-label"`), `output`
 * (`slider-output`), `track` (`slider-track`), `segment` (`slider-segment`),
 * `stop` (`slider-stop`) and `thumb` (`slider-thumb`).
 *
 * Spec: https://m3.material.io/components/sliders/{overview,specs,guidelines,accessibility}
 */
function Slider<T extends number | number[]>({
  label,
  thumbLabels,
  showOutput = true,
  formatValue,
  className,
  classNames,
  ...props
}: SliderProps<T>) {
  const recipe = useRecipe("slider", SliderRecipeContext, sliderRecipe);
  const parts = recipe({ isDisabled: props.isDisabled });

  const own = useRef<HTMLDivElement>(null);

  return (
    <AriaSlider
      data-slot="slider"
      {...props}
      ref={own}
      className={parts.base({ className })}
    >
      {label && (
        <Label data-slot="slider-label" className={parts.label({ className: classNames?.label })}>
          {label}
        </Label>
      )}
      {showOutput && (
        <SliderOutput
          data-slot="slider-output"
          className={parts.output({ className: classNames?.output })}
        >
          {({ state }) =>
            state.values
              .map((value, i) =>
                formatValue ? formatValue(value) : state.getThumbValueLabel(i),
              )
              .join(" – ")
          }
        </SliderOutput>
      )}
      <SliderTrack
        data-slot="slider-track"
        className={parts.track({ className: classNames?.track })}
      >
        {({ state, isDisabled }) => {
          const at = state.values.map((_, i) => state.getThumbPercent(i));
          // One handle: the track is active up to it. Two: between them.
          const edges = [0, ...at, 1];
          const isRange = at.length > 1;
          return (
            <>
              {edges.slice(0, -1).map((start, i) => {
                const end = edges[i + 1] ?? 1;
                const active = isRange ? i > 0 && i < at.length : i === 0;
                const s = recipe({ isDisabled, track: active ? "active" : "inactive" });
                const stop = s.stop({ className: classNames?.stop });
                const first = i === 0;
                const last = i === edges.length - 2;
                return (
                  <div
                    key={i}
                    data-slot="slider-segment"
                    data-active={active || undefined}
                    data-first={first || undefined}
                    data-last={last || undefined}
                    className={s.segment({ className: classNames?.segment })}
                    style={{
                      left: `calc(${start * 100}% + ${first ? "0px" : "var(--slider-gap)"})`,
                      right: `calc(${(1 - end) * 100}% + ${last ? "0px" : "var(--slider-gap)"})`,
                    }}
                  >
                    {last && <div data-slot="slider-stop" data-last className={stop} />}
                    {first && isRange && (
                      <div data-slot="slider-stop" data-first className={stop} />
                    )}
                  </div>
                );
              })}
              {formatValue && (
                <SpokenValues
                  root={own}
                  values={state.values}
                  formatValue={formatValue}
                />
              )}
              {state.values.map((_, i) => (
                <SliderThumb
                  data-slot="slider-thumb"
                  key={i}
                  index={i}
                  aria-label={thumbLabels?.[i]}
                  className={recipe({ isDisabled }).thumb({ className: classNames?.thumb })}
                />
              ))}
            </>
          );
        }}
      </SliderTrack>
    </AriaSlider>
  );
}

/** React Aria writes each handle's `aria-valuetext` from the number and
    gives no way to say it otherwise: written again here, after it, each
    time a value moves. Draws nothing. */
function SpokenValues({
  root,
  values,
  formatValue,
}: {
  root: React.RefObject<HTMLDivElement | null>;
  values: number[];
  formatValue: (value: number) => string;
}) {
  useEffect(() => {
    root.current?.querySelectorAll("input").forEach((input, i) => {
      const value = values[i];
      if (value !== undefined) {
        input.setAttribute("aria-valuetext", formatValue(value));
      }
    });
  });
  return null;
}

export { Slider };
export type { SliderProps };
