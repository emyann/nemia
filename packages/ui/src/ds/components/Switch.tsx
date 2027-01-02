"use client";

import { createContext, useCallback, useId, useRef, type ReactNode, type Ref } from "react";
import {
  composeRenderProps,
  Switch as AriaSwitch,
  type SwitchProps as AriaSwitchProps,
} from "react-aria-components";

import { CheckIcon, XIcon } from "../icons";
import { configOf, extendRecipe, type RecipeExtension } from "../recipe";
import { useRecipe } from "../recipes-provider";
import { tv } from "../utils";
import { LoadingGlyph, useLoadingPress } from "./loading-button";

/**
 * Material's switch, as a recipe: its parts (`slots`), what `selection` makes
 * of them, and where the label is. It is the one drawn where neither
 * `SwitchRecipeContext` nor `RecipesProvider` gives one; a project's own is
 * `extendSwitchRecipe`.
 */
export const switchRecipe = tv({
  slots: {
    base: [
      // min-h-12 = the 48dp touch target (spec); the state layer stays 40dp.
      "group/sw inline-flex min-h-12 items-center gap-3 text-body-medium font-body-medium text-on-surface",
      "data-disabled:text-on-surface/38 data-disabled:pointer-events-none",
    ],
    track: [
      "relative flex h-8 w-13 shrink-0 items-center rounded-shape-full border-2 transition-colors motion-reduce:transition-none duration-short-4",
    ],
    // Handle wrapper = 40px state-layer target, slides across the track.
    target:
      "absolute top-1/2 flex size-10 -translate-y-1/2 items-center justify-center rounded-shape-full transition-[left] motion-reduce:transition-none duration-medium-3 ease-expressive-fast-spatial",
    // It takes the target's shape: that is where the focus shows.
    stateLayer: [
      "absolute inset-0 rounded-[inherit] [corner-shape:inherit] opacity-0 transition-opacity motion-reduce:transition-none",
      "group-hover/sw:state-opacity-hover group-data-focus-visible/sw:state-opacity-focus group-data-pressed/sw:state-opacity-pressed",
    ],
    // Its size bounces, as its position does above; its colour does not.
    handle: [
      "relative flex items-center justify-center rounded-shape-full transition-[width,height,background-color] motion-reduce:transition-none",
      "duration-[var(--md3-duration-medium-3),var(--md3-duration-medium-3),var(--md3-duration-short-4)]",
      "ease-[var(--md-sys-motion-easing-expressive-fast-spatial),var(--md-sys-motion-easing-expressive-fast-spatial),var(--md-sys-motion-easing-standard)]",
    ],
    icon: "",
    // The label's box, where it stands first or has a line under it; its two
    // lines, in that second case.
    text: "",
    label: "",
    supportingText: "text-on-surface-variant group-data-disabled/sw:text-on-surface/38",
  },
  variants: {
    // The handle's growth under a press is part of the value: one that names
    // no `group-data-pressed/sw:` size keeps its own.
    selection: {
      unselected: {
        track:
          "border-outline bg-surface-container-highest group-data-disabled/sw:border-on-surface/12 group-data-disabled/sw:bg-surface-container-highest/12",
        target: "-left-1",
        stateLayer: "bg-on-surface",
        handle:
          "size-4 bg-outline group-hover/sw:bg-on-surface-variant group-data-focus-visible/sw:bg-on-surface-variant group-data-pressed/sw:size-7 group-data-pressed/sw:bg-on-surface-variant group-data-disabled/sw:bg-on-surface/38",
        icon: "text-surface-container-highest",
      },
      selected: {
        track:
          "border-[color:var(--md-comp-switch-selected-track-color,var(--md-sys-color-primary))] bg-[color:var(--md-comp-switch-selected-track-color,var(--md-sys-color-primary))] group-data-disabled/sw:border-transparent group-data-disabled/sw:bg-on-surface/12",
        target: "left-4",
        stateLayer: "bg-[color:var(--md-comp-switch-selected-track-color,var(--md-sys-color-primary))]",
        handle:
          "size-6 bg-[color:var(--md-comp-switch-selected-handle-color,var(--md-sys-color-on-primary))] group-hover/sw:bg-[color:var(--md-comp-switch-selected-hover-handle-color,var(--md-sys-color-primary-container))] group-data-focus-visible/sw:bg-[color:var(--md-comp-switch-selected-hover-handle-color,var(--md-sys-color-primary-container))] group-data-pressed/sw:size-7 group-data-pressed/sw:bg-[color:var(--md-comp-switch-selected-hover-handle-color,var(--md-sys-color-primary-container))] group-data-disabled/sw:bg-surface",
        icon: "text-[color:var(--md-comp-switch-selected-icon-color,var(--md-sys-color-on-primary-container))] group-data-disabled/sw:text-on-surface/38",
      },
    },
    // `start` is a settings row: the label first, the switch at the far end.
    labelPosition: {
      start: { base: "flex w-full justify-between gap-4", text: "-order-1 min-w-0" },
      end: {},
    },
    // A cross on the handle when off, beside the check when on.
    hasIcons: {
      true: {},
      false: {},
    },
    hasSupportingText: {
      true: {},
      false: {},
    },
  },
  compoundVariants: [
    // With icons the off handle is 24px too (with-icon-handle-width).
    { hasIcons: true, selection: "unselected", class: { handle: "size-6" } },
    { hasSupportingText: true, class: { text: "flex min-w-0 flex-col" } },
  ],
  defaultVariants: {
    selection: "unselected",
    labelPosition: "end",
    hasIcons: false,
    hasSupportingText: false,
  },
});

/** The type of a switch's recipe: Material's, or a project's extension of it. */
export type SwitchRecipe = typeof switchRecipe;

type SwitchPart =
  | "track"
  | "target"
  | "stateLayer"
  | "handle"
  | "icon"
  | "text"
  | "label"
  | "supportingText";
type SwitchLabelPosition = "start" | "end";

/** What a project adds to a switch's recipe, or puts in place of a value of
 *  it: `RecipeExtension` says what each part does. */
export type SwitchRecipeExtension = RecipeExtension<
  "base" | SwitchPart,
  { selection: "unselected" | "selected"; labelPosition: SwitchLabelPosition },
  { hasIcons?: boolean; hasSupportingText?: boolean },
  { labelPosition: SwitchLabelPosition }
>;

/**
 * A project's switch: a recipe (Material's unless another is given) with the
 * project's values in place of those of the same name. Given to
 * `RecipesProvider` as `switch`, every switch under it is drawn with it.
 *
 *   const ownSwitch = extendSwitchRecipe({
 *     slots: { track: "rounded-none", target: "rounded-none", handle: "rounded-none" },
 *     variants: {
 *       selection: {
 *         // Where the handle is (`target`), and its size: one that names no
 *         // `group-data-pressed/sw:` size does not grow under a press.
 *         selected: {
 *           track: "border-tertiary bg-tertiary",
 *           target: "left-4",
 *           handle: "size-6 bg-on-tertiary",
 *           stateLayer: "bg-tertiary",
 *           icon: "text-tertiary",
 *         },
 *       },
 *     },
 *     defaultVariants: { labelPosition: "start" },
 *   });
 *
 * The keyboard's focus shows as the state layer, which takes the shape of
 * `target`: shape that part, and keep the layer. A value of the project's says
 * itself what it is disabled (`group-data-disabled/sw:`). To change a colour
 * alone, the component tokens (`--md-comp-switch-*`) are enough.
 */
export function extendSwitchRecipe(
  extension: SwitchRecipeExtension,
  from: SwitchRecipe = switchRecipe,
): SwitchRecipe {
  return extendRecipe("Switch", from, extension);
}

/** A recipe for those under it alone. It wins over `RecipesProvider`, the
    usual way; empty where none is given. */
export const SwitchRecipeContext = createContext<SwitchRecipe | null>(null);

declare module "../recipes-provider" {
  interface Recipes {
    switch: SwitchRecipe;
  }
}

export type SwitchProps = Omit<AriaSwitchProps, "className" | "children"> & {
  children?: ReactNode;
  /** Show a check / cross on the handle; `"selected"` shows the check only. */
  icons?: boolean | "selected";
  /** A line under the label, in `on-surface-variant`: what the setting
   *  does. It is the switch's description for a screen reader. */
  supportingText?: ReactNode;
  /**
   * `"start"` is a settings row: the label and its supporting line first,
   * the switch at the far end, the row as wide as what holds it and pressed
   * anywhere. Left out, it is the recipe's default: `"end"` in Material's.
   */
  labelPosition?: SwitchLabelPosition;
  /** The change this switch asked for is running: a round arc, or the glyph
   *  the project chose, stands on the handle, and the switch refuses every
   *  press until it is false again: the pointer, the keyboard and a click from
   *  code. It keeps its value, its look, its place in the tab order and the
   *  focus, and `isDisabled` is ignored meanwhile. The value it shows is the
   *  one you give (`isSelected`): the new one, or the old one until it is
   *  saved. The glyph and its words are the loading buttons', chosen once with
   *  `extendLoadingButtonRecipe`. */
  isLoading?: boolean;
  /** What a screen reader hears when the wait starts while the switch holds
   *  the focus: the project's words (`extendLoadingButtonRecipe`), or
   *  "Loading". */
  loadingLabel?: string;
  /** The switch's root, its `<label>`. */
  ref?: Ref<HTMLLabelElement>;
  className?: string;
  /** Classes for the named parts. */
  classNames?: Partial<Record<SwitchPart, string>>;
};

/**
 * MD3 switch: a 52×32dp track whose handle grows from 16dp (off) to 24dp
 * (on) and 28dp while pressed, with a 40dp state layer inside a 48dp touch
 * target. The handle bounces as it moves and as it changes size (`DESIGN.md`,
 * "Motion"). `icons` shows a check on the handle when on and a cross when off;
 * `icons="selected"` is the spec's "icon on selected switch" configuration.
 *
 *   <Switch labelPosition="start" supportingText="A sound for each message">
 *     Notification sounds
 *   </Switch>
 *
 * The label is its children. `supportingText` is a second line under it and
 * the switch's description; `labelPosition="start"` makes the whole a
 * settings row, the label first and the switch at the end: Material's
 * guidelines give switches for "standalone or more verbose options in a
 * list, like settings", and describe no row; this one is the kit's.
 *
 * `isLoading` waits for the change to be saved as a loading `Button` does: every
 * press is refused, and the glyph of the project's loading buttons stands on
 * the handle, in the place of the check and the cross (the part `icon`). A
 * screen reader reads the switch as read-only meanwhile.
 *
 * The look is a recipe (`switchRecipe`, `extendSwitchRecipe`). Parts, each with
 * its key in `classNames`: `track` (`data-slot="switch-track"`), `target`
 * (`switch-target`), `stateLayer` (`state-layer`), `handle`
 * (`switch-handle`), `icon` (`switch-icon`), `text` (`switch-text`: the
 * label's box, drawn where it stands first or has a `supportingText`), and
 * with a `supportingText` `label` (`switch-label`) and `supportingText`
 * (`supporting-text`).
 *
 * Spec: https://m3.material.io/components/switch/{overview,specs,guidelines,accessibility}
 * Deviations: the spec lists Enter as a toggle key; React Aria's switch (a
 * native checkbox input) toggles with Space only. And the guidelines ask that
 * the icon on the handle always say the selection: while it waits, the glyph
 * there does not, and the handle's place and the track's colour still do.
 */
export function Switch({
  children,
  icons = false,
  supportingText,
  labelPosition: labelPositionProp,
  isLoading = false,
  loadingLabel,
  ref,
  className,
  classNames,
  ...props
}: SwitchProps) {
  // Held here too, and by one callback, as `Button` holds its own.
  const own = useRef<HTMLLabelElement | null>(null);
  const hold = useCallback(
    (node: HTMLLabelElement | null) => {
      own.current = node;
      if (typeof ref === "function") return ref(node);
      if (ref) ref.current = node;
    },
    [ref],
  );
  const waiting = useLoadingPress(own, isLoading, loadingLabel);
  const recipe = useRecipe("switch", SwitchRecipeContext, switchRecipe);
  const labelPosition =
    labelPositionProp ?? (configOf(recipe).defaultVariants.labelPosition as SwitchLabelPosition);
  const partsOf = (isSelected: boolean) =>
    recipe({
      selection: isSelected ? "selected" : "unselected",
      labelPosition,
      hasIcons: icons === true || isLoading,
      hasSupportingText: !!supportingText,
    });
  const descriptionId = useId();
  // The switch is a label around all it holds: named by its first line
  // alone, so the supporting line is its description and not its name too.
  const titleId = useId();
  const describedBy =
    [props["aria-describedby"], supportingText ? descriptionId : undefined]
      .filter(Boolean)
      .join(" ") || undefined;
  return (
    <AriaSwitch
      data-slot="switch"
      data-label-position={labelPosition}
      {...props}
      {...waiting}
      ref={hold}
      isReadOnly={isLoading || props.isReadOnly}
      onMouseDown={(event) => {
        props.onMouseDown?.(event);
        // A press on the label would take the focus off the input, which
        // React Aria is not there to give back.
        if (isLoading) event.preventDefault();
      }}
      aria-describedby={describedBy}
      aria-labelledby={
        props["aria-labelledby"] ?? (supportingText ? titleId : undefined)
      }
      className={({ isSelected }) => partsOf(isSelected).base({ className })}
    >
      {composeRenderProps(children, (children, { isSelected }) => {
        const s = partsOf(isSelected);
        const Mark = isSelected ? CheckIcon : XIcon;
        return (
          <>
            <span data-slot="switch-track" className={s.track({ className: classNames?.track })}>
              <span
                data-slot="switch-target"
                className={s.target({ className: classNames?.target })}
              >
                <span
                  data-slot="state-layer"
                  className={s.stateLayer({ className: classNames?.stateLayer })}
                />
                <span
                  data-slot="switch-handle"
                  className={s.handle({ className: classNames?.handle })}
                >
                  {isLoading ? (
                    <LoadingGlyph size={16} className={s.icon({ className: classNames?.icon })} />
                  ) : (
                    (icons === true || (icons && isSelected)) && (
                      <Mark
                        data-slot="switch-icon"
                        size={16}
                        className={s.icon({ className: classNames?.icon })}
                      />
                    )
                  )}
                </span>
              </span>
            </span>
            {supportingText ? (
              <span data-slot="switch-text" className={s.text({ className: classNames?.text })}>
                <span
                  id={titleId}
                  data-slot="switch-label"
                  className={s.label({ className: classNames?.label })}
                >
                  {children}
                </span>
                <span
                  id={descriptionId}
                  data-slot="supporting-text"
                  className={s.supportingText({ className: classNames?.supportingText })}
                >
                  {supportingText}
                </span>
              </span>
            ) : labelPosition === "start" ? (
              <span data-slot="switch-text" className={s.text({ className: classNames?.text })}>
                {children}
              </span>
            ) : (
              children
            )}
          </>
        );
      })}
    </AriaSwitch>
  );
}

export default Switch;
