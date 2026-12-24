"use client";

import { createContext, type ReactNode, useId } from "react";
import {
  Checkbox as AriaCheckbox,
  CheckboxGroup as AriaCheckboxGroup,
  type CheckboxGroupProps as AriaCheckboxGroupProps,
  type CheckboxProps as AriaCheckboxProps,
  composeRenderProps,
  FieldError,
  Label,
  Text,
  type ValidationResult,
} from "react-aria-components";

import { CheckIcon, MinusIcon } from "../icons";
import { extendRecipe, type RecipeExtension } from "../recipe";
import { useRecipe } from "../recipes-provider";
import { composeTailwindRenderProps } from "../render-props";
import { tv } from "../utils";

/**
 * Material's checkbox, as a recipe: its parts (`slots`), and what `selection`
 * makes of them. It is the one drawn where neither `CheckboxRecipeContext` nor
 * `RecipesProvider` gives one; a project's own is `extendCheckboxRecipe`.
 */
export const checkboxRecipe = tv({
  slots: {
    base: [
      // min-h-12 = the 48dp touch target (spec); the state layer stays 40dp.
      "group/cb inline-flex min-h-12 items-center gap-2 text-body-medium font-body-medium text-on-surface",
      "data-disabled:text-on-surface/38 data-disabled:pointer-events-none",
    ],
    // The 40px touch target that also hosts the state layer.
    target:
      "relative flex size-10 shrink-0 -m-2.5 items-center justify-center rounded-shape-full",
    // It takes the target's shape: that is where the focus shows.
    stateLayer: [
      "absolute inset-0 rounded-[inherit] [corner-shape:inherit] opacity-0 transition-opacity motion-reduce:transition-none",
      "group-hover/cb:state-opacity-hover group-data-focus-visible/cb:state-opacity-focus group-data-pressed/cb:state-opacity-pressed",
    ],
    box: [
      "flex size-[18px] items-center justify-center rounded-[2px] border-2 transition-colors motion-reduce:transition-none duration-short-2",
      "group-data-focus-visible/cb:outline-none",
    ],
    icon: "size-[18px] text-[color:var(--md-comp-checkbox-selected-icon-color,var(--md-sys-color-on-primary))]",
    // A box alone with an `errorMessage`: the wrapper, and the message under
    // the label's text, 18dp of box and 8dp of gap in.
    field: "inline-flex flex-col",
    error: "text-body-small font-body-small text-error pl-[26px]",
  },
  variants: {
    // An indeterminate box is `selected`.
    selection: {
      unselected: {
        box: "border-on-surface-variant bg-transparent group-data-invalid/cb:border-error group-data-disabled/cb:border-on-surface/38",
        stateLayer:
          "bg-on-surface group-data-invalid/cb:bg-error group-data-pressed/cb:bg-[color:var(--md-comp-checkbox-selected-container-color,var(--md-sys-color-primary))]",
      },
      selected: {
        box: "border-[color:var(--md-comp-checkbox-selected-container-color,var(--md-sys-color-primary))] bg-[color:var(--md-comp-checkbox-selected-container-color,var(--md-sys-color-primary))] group-data-invalid/cb:border-error group-data-invalid/cb:bg-error group-data-disabled/cb:border-transparent group-data-disabled/cb:bg-on-surface/38",
        stateLayer:
          "bg-[color:var(--md-comp-checkbox-selected-container-color,var(--md-sys-color-primary))] group-data-invalid/cb:bg-error group-data-pressed/cb:bg-on-surface",
        icon: "group-data-invalid/cb:text-on-error group-data-disabled/cb:text-surface",
      },
    },
  },
  defaultVariants: { selection: "unselected" },
});

/** The type of a checkbox's recipe: Material's, or a project's extension of it. */
export type CheckboxRecipe = typeof checkboxRecipe;

type CheckboxPart = "target" | "stateLayer" | "box" | "icon" | "field" | "error";

/** What a project adds to a checkbox's recipe, or puts in place of a value of
 *  it: `RecipeExtension` says what each part does. */
export type CheckboxRecipeExtension = RecipeExtension<
  "base" | CheckboxPart,
  { selection: "unselected" | "selected" },
  object,
  Record<never, never>,
  // `field` and `error` are drawn round the box, and do not know its state.
  { selection: "base" | Exclude<CheckboxPart, "field" | "error"> }
>;

/**
 * A project's checkbox: a recipe (Material's unless another is given) with the
 * project's values in place of those of the same name. Given to
 * `RecipesProvider` as `checkbox`, every checkbox under it is drawn with it.
 *
 *   const checkbox = extendCheckboxRecipe({
 *     slots: { target: "rounded-none", box: "rounded-none" },
 *     variants: {
 *       selection: {
 *         selected: { box: "border-tertiary bg-tertiary", stateLayer: "bg-tertiary", icon: "text-on-tertiary" },
 *       },
 *     },
 *   });
 *
 * The keyboard's focus shows as the state layer, which takes the shape of
 * `target`: shape that part, and keep the layer. A `selected` of the
 * project's says itself what it is invalid (`group-data-invalid/cb:`) and
 * disabled (`group-data-disabled/cb:`). To change a colour alone, the
 * component tokens (`--md-comp-checkbox-*`) are enough.
 */
export function extendCheckboxRecipe(
  extension: CheckboxRecipeExtension,
  from: CheckboxRecipe = checkboxRecipe,
): CheckboxRecipe {
  return extendRecipe("Checkbox", from, extension);
}

/** A recipe for those under it alone. It wins over `RecipesProvider`, the
    usual way; empty where none is given. */
export const CheckboxRecipeContext = createContext<CheckboxRecipe | null>(null);

declare module "../recipes-provider" {
  interface Recipes {
    checkbox: CheckboxRecipe;
    checkboxGroup: CheckboxGroupRecipe;
  }
}

export type CheckboxProps = Omit<
  AriaCheckboxProps,
  "className" | "children"
> & {
  children?: ReactNode;
  className?: string;
  /** What is wrong, shown under the box while `isInvalid` and read with it:
   *  for a box that stands alone (a consent, "I accept the terms"). A set
   *  of boxes takes its message on `CheckboxGroup`. Pass it at every
   *  render, `""` while there is nothing to say: the box is drawn inside a
   *  wrapper whenever the prop is given, and a prop that comes and goes
   *  would remake the box and drop its focus. */
  errorMessage?: string;
  /** Classes for the named parts. */
  classNames?: Partial<Record<CheckboxPart, string>>;
};

/**
 * MD3 checkbox: an 18dp box with 2dp corners, a 40dp state layer inside a
 * 48dp touch target, selected / indeterminate / error / disabled states, and
 * an optional label that also toggles it. `CheckboxGroup` adds a group label,
 * supporting text and an error message.
 *
 * A box alone that must be ticked takes `isRequired`, `isInvalid` and its
 * own `errorMessage`:
 *
 *   <Checkbox isRequired isInvalid={!accepted}
 *     errorMessage={accepted ? "" : "Accept the terms to continue"}>
 *     I accept the terms
 *   </Checkbox>
 *
 * The look is a recipe (`checkboxRecipe`, `extendCheckboxRecipe`). Parts, each
 * with its key in `classNames`: `target` (`data-slot="checkbox-target"`),
 * `stateLayer` (`state-layer`), `box` (`checkbox-box`), `icon`
 * (`checkbox-icon`), `field` (`checkbox-field`) and `error`
 * (`checkbox-error`).
 *
 * Spec: https://m3.material.io/components/checkbox/{overview,specs,guidelines,accessibility}
 */
export function Checkbox({
  children,
  className,
  classNames,
  errorMessage,
  ...props
}: CheckboxProps) {
  const recipe = useRecipe("checkbox", CheckboxRecipeContext, checkboxRecipe);
  const errorId = useId();
  const hasField = errorMessage !== undefined;
  const showError = !!errorMessage && !!props.isInvalid;
  const partsOf = (state: { isSelected: boolean; isIndeterminate: boolean }) =>
    recipe({
      selection: state.isSelected || state.isIndeterminate ? "selected" : "unselected",
    });
  const box = (
    <AriaCheckbox
      data-slot="checkbox"
      {...props}
      aria-describedby={
        [props["aria-describedby"], showError && errorId]
          .filter(Boolean)
          .join(" ") || undefined
      }
      className={(state) => partsOf(state).base({ className })}
    >
      {composeRenderProps(
        children,
        (children, { isSelected, isIndeterminate }) => {
          const s = partsOf({ isSelected, isIndeterminate });
          const Mark = isIndeterminate ? MinusIcon : CheckIcon;
          return (
            <>
              <span data-slot="checkbox-target" className={s.target({ className: classNames?.target })}>
                <span
                  data-slot="state-layer"
                  className={s.stateLayer({ className: classNames?.stateLayer })}
                />
                <span data-slot="checkbox-box" className={s.box({ className: classNames?.box })}>
                  {(isSelected || isIndeterminate) && (
                    <Mark
                      data-slot="checkbox-icon"
                      className={s.icon({ className: classNames?.icon })}
                      size={18}
                    />
                  )}
                </span>
              </span>
              {children}
            </>
          );
        },
      )}
    </AriaCheckbox>
  );
  if (!hasField) return box;
  // The message is outside the label, so a press on it does not tick the
  // box, and under the label's text. The
  // wrapper stays while the message comes and goes, so the box is the same
  // element before and after and keeps the focus.
  return (
    <span data-slot="checkbox-field" className={recipe().field({ className: classNames?.field })}>
      {box}
      {showError && (
        <span
          id={errorId}
          data-slot="checkbox-error"
          className={recipe().error({ className: classNames?.error })}
        >
          {errorMessage}
        </span>
      )}
    </span>
  );
}

/**
 * Material's set of checkboxes, as a recipe: its parts, and no axis. A
 * project's own is `extendCheckboxGroupRecipe`.
 */
export const checkboxGroupRecipe = tv({
  slots: {
    base: "group/cbg data-disabled:text-on-surface/38 flex flex-col gap-3",
    label:
      "text-title-small font-title-small text-on-surface group-data-disabled/cbg:text-on-surface/38",
    supportingText:
      "text-body-small font-body-small text-on-surface-variant group-data-invalid/cbg:hidden",
    error: "text-body-small font-body-small text-error",
  },
});

/** The type of a checkbox group's recipe: Material's, or a project's extension of it. */
export type CheckboxGroupRecipe = typeof checkboxGroupRecipe;

type CheckboxGroupPart = "label" | "supportingText" | "error";

/** What a project adds to a checkbox group's recipe: classes for its parts. */
export type CheckboxGroupRecipeExtension = RecipeExtension<
  "base" | CheckboxGroupPart,
  Record<never, never>,
  object
>;

/**
 * A project's set of checkboxes: a recipe (Material's unless another is given)
 * with the project's classes added to its parts. Given to `RecipesProvider` as
 * `checkboxGroup`.
 *
 *   const checkboxGroup = extendCheckboxGroupRecipe({ slots: { base: "gap-1", label: "uppercase" } });
 */
export function extendCheckboxGroupRecipe(
  extension: CheckboxGroupRecipeExtension,
  from: CheckboxGroupRecipe = checkboxGroupRecipe,
): CheckboxGroupRecipe {
  return extendRecipe("CheckboxGroup", from, extension);
}

/** A recipe for those under it alone. It wins over `RecipesProvider`, the
    usual way; empty where none is given. */
export const CheckboxGroupRecipeContext = createContext<CheckboxGroupRecipe | null>(null);

export type CheckboxGroupProps = Omit<
  AriaCheckboxGroupProps,
  "className" | "children"
> & {
  label?: string;
  supportingText?: ReactNode;
  errorMessage?: string | ((validation: ValidationResult) => string);
  children?: ReactNode;
  className?: string;
  /** Classes for the named parts. */
  classNames?: Partial<Record<CheckboxGroupPart, string>>;
};

/**
 * A set of `Checkbox`es with one name and one value: React Aria's
 * `CheckboxGroup`, the `value` an array of the selected checkboxes'
 * `value`s. It draws the group's `label` (`title-small`) above the boxes and,
 * under them, the `supportingText` (`body-small`, `on-surface-variant`), which
 * the `errorMessage` replaces while the group is invalid; both are read with
 * the group. Disabling the group disables every box and fades the label to
 * 38 %. The boxes stack 12dp apart.
 *
 * The look is a recipe (`checkboxGroupRecipe`, `extendCheckboxGroupRecipe`).
 * Parts, each with its key in `classNames`: `label`
 * (`data-slot="checkbox-group-label"`), `supportingText`
 * (`checkbox-group-supporting-text`) and `error` (`checkbox-group-error`).
 *
 * Spec: https://m3.material.io/components/checkbox/{overview,specs,guidelines,accessibility}
 */
export function CheckboxGroup({
  label,
  supportingText,
  errorMessage,
  children,
  className,
  classNames,
  ...props
}: CheckboxGroupProps) {
  const parts = useRecipe("checkboxGroup", CheckboxGroupRecipeContext, checkboxGroupRecipe)();
  return (
    <AriaCheckboxGroup
      data-slot="checkbox-group"
      {...props}
      className={composeTailwindRenderProps(className, parts.base())}
    >
      {label && (
        <Label
          data-slot="checkbox-group-label"
          className={parts.label({ className: classNames?.label })}
        >
          {label}
        </Label>
      )}
      {children}
      {supportingText && (
        <Text
          slot="description"
          data-slot="checkbox-group-supporting-text"
          className={parts.supportingText({ className: classNames?.supportingText })}
        >
          {supportingText}
        </Text>
      )}
      <FieldError
        data-slot="checkbox-group-error"
        className={parts.error({ className: classNames?.error })}
      >
        {errorMessage}
      </FieldError>
    </AriaCheckboxGroup>
  );
}

export default Checkbox;
