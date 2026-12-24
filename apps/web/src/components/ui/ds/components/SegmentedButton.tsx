"use client";

import * as React from "react";
import {
  ToggleButton,
  type ToggleButtonProps,
  ToggleButtonGroup,
  type ToggleButtonGroupProps,
  composeRenderProps,
} from "react-aria-components";
import { pressArea, pressMotion } from "../motion";
import { extendRecipe, type RecipeExtension } from "../recipe";
import { useRecipe } from "../recipes-provider";
import { focusRing, tv } from "../utils";
import { CheckIcon, type IconComponent } from "../icons";

/**
 * Material's segmented button, as a recipe: the row (`base`), a `segment` and
 * its parts. It is the one drawn where neither
 * `SegmentedButtonRecipeContext` nor `RecipesProvider` gives one; a project's
 * own is `extendSegmentedButtonRecipe`.
 */
export const segmentedButtonRecipe = tv({
  slots: {
    base: "flex w-full items-stretch",
    segment: [
      focusRing(),
      // Each segment draws its own outline; neighbours overlap theirs by one
      // pixel, so that one line divides them. The outer corners are full,
      // the inner ones square.
      "group/segment relative flex h-10 min-w-12 flex-1 basis-0 items-center justify-center px-3",
      "border [--press-outline:1px] border-outline rounded-none not-first:-ms-px first:rounded-s-shape-full last:rounded-e-shape-full",
      "data-focus-visible:z-10",
      // A 40dp segment answers over Material's 48dp target, and as wide as
      // it is drawn, outline included.
      "before:absolute before:inset-[min(50%-1.5rem,-1*var(--press-outline,0px))] before:content-['']",
      pressMotion.colorsTime,
    ],
    stateLayer: [
      // `corner-shape` is not inherited as a radius is: the layer takes it too.
      "absolute inset-0 rounded-[inherit] [corner-shape:inherit] pointer-events-none opacity-0 transition-opacity motion-reduce:transition-none",
      "group-hover/segment:state-opacity-hover group-data-focus-visible/segment:state-opacity-focus group-data-pressed/segment:state-opacity-pressed",
    ],
    content: "relative flex min-w-0 items-center gap-2",
    icon: "inline-flex shrink-0",
    label: "truncate text-label-large font-label-large",
  },
  variants: {
    selection: {
      unselected: { segment: "bg-transparent text-on-surface", stateLayer: "bg-on-surface" },
      selected: {
        segment: "bg-secondary-container text-on-secondary-container",
        stateLayer: "bg-on-secondary-container",
      },
    },
    // What a press does to a segment. `dip` is the kit's 97 % (`DESIGN.md`,
    // "Motion"), with the growth of the `::before` that keeps the press under
    // the pointer (`motion.ts`, `pressArea`); `none` leaves it still.
    press: {
      dip: { segment: `${pressMotion.dip} ${pressArea.target}` },
      none: {},
    },
    isDisabled: {
      true: {},
      false: {},
    },
  },
  compoundVariants: [
    {
      isDisabled: true,
      class: { segment: "pointer-events-none text-on-surface/38 border-on-surface/12" },
    },
  ],
  defaultVariants: { selection: "unselected", press: "dip", isDisabled: false },
});

/** The type of a segmented button's recipe: Material's, or a project's extension of it. */
export type SegmentedButtonRecipe = typeof segmentedButtonRecipe;

type SegmentPart = "stateLayer" | "content" | "icon" | "label";

/** What a project adds to a segmented button's recipe, or puts in place of a
 *  value of it: `RecipeExtension` says what each part does. */
export type SegmentedButtonRecipeExtension = RecipeExtension<
  "base" | "segment" | SegmentPart,
  { selection: "unselected" | "selected"; press: "dip" | "none" },
  { isDisabled?: boolean },
  { press: "dip" | "none" },
  // The row is drawn once, whichever segment is selected.
  { selection: "segment" | SegmentPart }
>;

declare module "../recipes-provider" {
  interface Recipes {
    segmentedButton: SegmentedButtonRecipe;
  }
}

/**
 * A project's segmented button: a recipe (Material's unless another is given)
 * with the project's values in place of those of the same name. Given to
 * `RecipesProvider` as `segmentedButton`, every one under it is drawn with it.
 *
 *   const segmentedButton = extendSegmentedButtonRecipe({
 *     // A square row: its outer corners are the first and last segments'.
 *     slots: { segment: "first:rounded-s-none last:rounded-e-none" },
 *     variants: {
 *       selection: {
 *         selected: { segment: "bg-primary text-on-primary", stateLayer: "bg-on-primary" },
 *       },
 *     },
 *     defaultVariants: { press: "none" },
 *   });
 */
export function extendSegmentedButtonRecipe(
  extension: SegmentedButtonRecipeExtension,
  from: SegmentedButtonRecipe = segmentedButtonRecipe,
): SegmentedButtonRecipe {
  return extendRecipe("SegmentedButton", from, extension);
}

/** A recipe for the segmented buttons under it alone. It wins over
    `RecipesProvider`, the usual way; empty where none is given. */
export const SegmentedButtonRecipeContext = React.createContext<SegmentedButtonRecipe | null>(
  null,
);

const useSegmentedButtonRecipe = () =>
  useRecipe("segmentedButton", SegmentedButtonRecipeContext, segmentedButtonRecipe);

export type SegmentedButtonProps = Omit<
  ToggleButtonGroupProps,
  "orientation" | "className" | "style"
> & {
  className?: string;
};

/**
 * MD3 segmented button: two to five options in one outlined row, single
 * (`selectionMode="single"`, the default) or multiple select.
 *
 * Material no longer recommends it: "Segmented buttons are no longer
 * recommended in the Material 3 expressive update. For those who have
 * updated, use the connected button group instead". The kit ships it because
 * it ships every component Material describes; for new work prefer
 * `<ButtonGroup variant="connected" selectionMode=…>`.
 *
 * Built on React Aria's `ToggleButtonGroup` and `ToggleButton`: `single` is a
 * `radiogroup` of radios, `multiple` a group of buttons with `aria-pressed`.
 * Tab lands on the first segment, whatever is selected, the arrow keys move
 * between segments, Space or Enter selects and unselects the focused one. Name the group with
 * `aria-label` (what it chooses, "Sort by") and each segment by its label,
 * or by `aria-label` where it shows an icon alone.
 *
 * Specs (`md.comp.outlined-segmented-button.*`): 40dp tall, a 1dp `outline`
 * outline, full outer corners, segments of equal width, `label-large`, 18dp
 * icons, at least 12dp side padding and 8dp between elements. Selected,
 * `secondary-container` with `on-secondary-container`; unselected
 * `on-surface`. Disabled, the content is `on-surface` at 38 % and the
 * outline `on-surface` at 12 %; a disabled selected segment keeps its
 * container. A selected segment shows a check: it
 * replaces the icon of a segment with an icon and a label, and comes before
 * the label of a segment with a label alone. Each segment answers over a
 * 48dp tall target.
 *
 * The root is `data-slot="segmented-button"`, each segment
 * `data-slot="segment"`; a segment's parts are `state-layer`,
 * `segment-content`, `segment-icon` and `segment-label`, reached with
 * `classNames` (`stateLayer`, `content`, `icon`, `label`). The look is a
 * recipe (`segmentedButtonRecipe`), which a project changes with
 * `extendSegmentedButtonRecipe` and `RecipesProvider`.
 *
 * Deviations, by name:
 * - **Press**: a pressed segment dips to 97 % (`DESIGN.md`, "Motion").
 * - **Icon-only segments** keep their icon when selected: the container
 *   colour and the radio's or button's state say it.
 * - **Density** (each step 4dp shorter) is not built.
 * - **Two to five segments** is Material's rule, said here and not
 *   enforced.
 *
 * Spec: https://m3.material.io/components/segmented-buttons/{overview,specs,guidelines,accessibility}
 */
export function SegmentedButton(props: SegmentedButtonProps) {
  const { className, selectionMode = "single", ...groupProps } = props;
  const recipe = useSegmentedButtonRecipe();
  return (
    <ToggleButtonGroup
      data-slot="segmented-button"
      {...groupProps}
      selectionMode={selectionMode}
      className={recipe({ isDisabled: groupProps.isDisabled }).base({ className })}
    >
      {props.children}
    </ToggleButtonGroup>
  );
}

export type SegmentProps = Omit<ToggleButtonProps, "children" | "className"> & {
  /** The segment's key in the group's `selectedKeys`. */
  id: string;
  /** The label text. Left out, give the segment an `aria-label`. */
  children?: React.ReactNode;
  icon?: IconComponent;
  className?: ToggleButtonProps["className"];
  /** Classes for the named parts. */
  classNames?: Partial<Record<SegmentPart, string>>;
};

/** One option of a `SegmentedButton`. */
export function Segment(props: SegmentProps) {
  const { children, icon: Icon, className, classNames, ...segmentProps } = props;
  const recipe = useSegmentedButtonRecipe();
  const partsOf = (isSelected: boolean, isDisabled: boolean) =>
    recipe({ selection: isSelected ? "selected" : "unselected", isDisabled });
  return (
    <ToggleButton
      data-slot="segment"
      {...segmentProps}
      className={composeRenderProps(className, (className, { isSelected, isDisabled }) =>
        partsOf(isSelected, isDisabled).segment({ className }),
      )}
    >
      {({ isSelected, isDisabled }) => {
        const { stateLayer, content, icon, label } = partsOf(isSelected, isDisabled);
        const hasLabel = children !== undefined;
        // The check replaces the icon of a labelled segment and comes before
        // the label of a segment with no icon; an icon-only segment keeps
        // its icon.
        const ShownIcon =
          isSelected && (hasLabel || !Icon) ? CheckIcon : Icon;
        return (
          <>
            <span
              data-slot="state-layer"
              className={stateLayer({ className: classNames?.stateLayer })}
            />
            <span
              data-slot="segment-content"
              className={content({ className: classNames?.content })}
            >
              {ShownIcon && (
                <span
                  data-slot="segment-icon"
                  className={icon({ className: classNames?.icon })}
                >
                  <ShownIcon size={18} />
                </span>
              )}
              {hasLabel && (
                <span
                  data-slot="segment-label"
                  className={label({ className: classNames?.label })}
                >
                  {children}
                </span>
              )}
            </span>
          </>
        );
      }}
    </ToggleButton>
  );
}

export default SegmentedButton;
