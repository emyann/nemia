"use client";

import { createContext, type ReactNode } from "react";
import {
  Button,
  FieldError,
  Group,
  Input,
  Label,
  NumberField as AriaNumberField,
  type NumberFieldProps as AriaNumberFieldProps,
  Text,
  type ValidationResult,
} from "react-aria-components";

import {
  ErrorIcon,
  MinusIcon,
  PlusIcon,
  renderIcon,
  type IconProp,
} from "../icons";
import { composeTailwindRenderProps } from "../render-props";
import { extendRecipe, type RecipeExtension } from "../recipe";
import { useRecipe } from "../recipes-provider";
import { cn, focusRing, tv } from "../utils";
import {
  type FieldClassNames,
  type FieldLook,
  useFieldStyles,
} from "./field-recipe";

/**
 * What a number field draws beside the field every field shares, as a recipe:
 * its − / + buttons. The field itself is `fieldRecipe` (`./field-styles.ts`).
 * A project's own is `extendNumberFieldRecipe`.
 */
export const numberFieldRecipe = tv({
  slots: {
    steppers: "mr-1 flex shrink-0 items-center",
    stepper: [
      focusRing(),
      "flex size-10 shrink-0 items-center justify-center rounded-shape-full text-on-surface-variant transition-colors motion-reduce:transition-none duration-short-4",
      "hover:bg-on-surface/8 data-pressed:bg-on-surface/10",
      "data-disabled:text-on-surface/38 data-disabled:hover:bg-transparent",
      "group-data-disabled/tf:text-on-surface/38",
    ],
  },
});

/** The type of a number field recipe: Material's, or an extension of it. */
export type NumberFieldRecipe = typeof numberFieldRecipe;

/** What a project adds to a number field's own parts. The recipe has no axis:
 *  a part is changed through `slots`, whose classes come after the kit's. */
export type NumberFieldRecipeExtension = RecipeExtension<
  "steppers" | "stepper",
  Record<never, never>,
  Record<never, never>
>;

declare module "../recipes-provider" {
  interface Recipes {
    /** A number field's steppers. Its box is `field`'s. */
    numberField: NumberFieldRecipe;
  }
}

/**
 * A project's steppers: a recipe (Material's unless another is given) with the
 * project's classes after the kit's. Given to `RecipesProvider` as
 * `numberField`, beside `field`, which draws the box.
 *
 *   const numberField = extendNumberFieldRecipe({
 *     slots: { stepper: "rounded-none data-pressed:bg-tertiary-container" },
 *   });
 *
 * A state's effect is turned off by naming it (`hover:bg-transparent`).
 */
export function extendNumberFieldRecipe(
  extension: NumberFieldRecipeExtension,
  from: NumberFieldRecipe = numberFieldRecipe,
): NumberFieldRecipe {
  return extendRecipe("NumberField", from, extension);
}

/** A recipe for the number fields under it alone. It wins over
    `RecipesProvider`; empty where none is given. */
export const NumberFieldRecipeContext = createContext<NumberFieldRecipe | null>(null);

export type NumberFieldProps = Omit<AriaNumberFieldProps, "className"> &
  FieldLook & {
    label?: string;
    /** Helper text under the field; replaced by `errorMessage` when invalid. */
    supportingText?: ReactNode;
    errorMessage?: string | ((validation: ValidationResult) => string);
    /** The error icon's accessible name. Default `"Error"`. */
    errorLabel?: string;
    leadingIcon?: IconProp;
    trailingIcon?: IconProp;
    /** Only shown while the label is floated, like MD3. */
    placeholder?: string;
    /** Text before the input, e.g. a currency symbol not in `formatOptions`. */
    prefix?: string;
    /** Text after the input, e.g. a unit. */
    suffix?: string;
    /** Trailing − / + buttons. Keyboard users step with the arrow keys either way. */
    steppers?: boolean;
    className?: string;
    inputClassName?: string;
    /** Classes for the named parts. */
    classNames?: FieldClassNames & { steppers?: string; stepper?: string };
  };

/**
 * MD3 text field for numbers on React Aria `NumberField`. The value is a
 * `number` (`NaN` while empty), typed and shown in the user's locale —
 * `formatOptions` is `Intl.NumberFormat` (currency, percent, units, fraction
 * digits) and also decides which characters may be typed. On commit (blur,
 * Enter, a stepper) the value is clamped to `minValue` / `maxValue`, snapped
 * to `step` and rounded to the format's fraction digits; the default
 * `Intl` maximum is three, so pass `maximumFractionDigits` for anything finer.
 * Arrow keys, Page Up/Down and the scroll wheel step the value; `steppers`
 * adds a trailing − / + pair for pointer users.
 *
 *   <NumberField label="Price" formatOptions={{ style: "currency", currency: "EUR" }} />
 *   <NumberField label="Quantity" steppers minValue={1} maxValue={20} defaultValue={1} />
 *   <NumberField label="Latitude" formatOptions={{ maximumFractionDigits: 6 }} />
 *
 * `onChange` fires when the value is committed, not on every keystroke —
 * React Aria's contract, kept on purpose: a half-typed number has no value.
 *
 * Spec: text fields —
 * https://m3.material.io/components/text-fields/{specs,guidelines,accessibility}.
 * Container, floating label, icons, prefix / suffix, supporting text and the
 * error icon are the shared `./field-styles.ts` (same as `TextField`).
 * Material 3 does not describe this component. The field is Material's text
 * field; MD3 has no number field or stepper, so the steppers are React
 * Aria's increment / decrement buttons drawn as 40dp trailing icon buttons
 * (icon 12dp from the edge, like a trailing icon), out of the tab order
 * (keyboard users have the arrow keys) and labelled "Increment" /
 * "Decrement" as the accessibility page asks of interactive trailing icons;
 * they keep the neutral icon colour in the error state so the error icon
 * stays the one colour-independent error signal.
 *
 * A project's look: the box is the recipe every field shares, `field`
 * (`extendFieldRecipe`, `./field-recipe.ts`), and the steppers this file's,
 * `numberField` (`extendNumberFieldRecipe`), both given to `RecipesProvider`.
 *
 * Parts, each with its `data-slot` and its key in `classNames`: `TextField`'s,
 * the box's `data-slot` being `number-field-container`, and `steppers`
 * (`steppers`) and `stepper` (`stepper`, each button).
 */
export function NumberField(props: NumberFieldProps) {
  const {
    label,
    supportingText,
    errorMessage,
    errorLabel = "Error",
    leadingIcon,
    trailingIcon,
    placeholder,
    prefix,
    suffix,
    steppers = false,
    variant,
    shape,
    className,
    inputClassName,
    classNames,
    ...fieldProps
  } = props;

  // The error icon is MD3's second, colour-independent error signal. A
  // consumer-provided trailing icon takes precedence.
  const showErrorIcon = !!props.isInvalid && !trailingIcon;

  const s = useFieldStyles(
    "numberField",
    {
      variant,
      shape,
      hasLeadingIcon: !!leadingIcon,
      hasTrailingIcon: !!trailingIcon || showErrorIcon || steppers,
      hasPrefix: !!prefix,
      hasSuffix: !!suffix,
    },
    classNames,
  );
  const st = useRecipe("numberField", NumberFieldRecipeContext, numberFieldRecipe)();
  const stepper = st.stepper({ className: classNames?.stepper });

  return (
    <AriaNumberField
      data-slot="number-field"
      {...s.dataProps}
      {...fieldProps}
      className={composeTailwindRenderProps(className, s.base())}
    >
      <Group data-slot="number-field-container" className={s.container()}>
        {leadingIcon && (
          <span data-slot="leading-icon" className={s.leadingIcon()}>
            {renderIcon(leadingIcon, 24)}
          </span>
        )}
        {prefix && (
          <span
            data-slot="prefix"
            className={cn(s.affix(), s.prefix())}
          >
            {prefix}
          </span>
        )}
        <Input
          data-slot="input"
          placeholder={placeholder ?? " "}
          className={cn(s.input(), inputClassName)}
        />
        {suffix && (
          <span
            data-slot="suffix"
            className={cn(s.affix(), s.suffix())}
          >
            {suffix}
          </span>
        )}
        {label && (
          <Label data-slot="label" className={s.label()}>
            {label}
            {props.isRequired && (
              <span aria-hidden="true" className="ml-0.5">
                *
              </span>
            )}
            {(prefix || suffix) && (
              <span className="sr-only">
                {prefix ? `, prefix ${prefix}` : ""}
                {suffix ? `, suffix ${suffix}` : ""}
              </span>
            )}
          </Label>
        )}
        <div data-slot="state-layer" className={s.stateLayer()} />
        <div data-slot="active-indicator" className={s.indicator()} />
        {trailingIcon && (
          <span data-slot="trailing-icon" className={s.trailingIcon()}>
            {renderIcon(trailingIcon, 24)}
          </span>
        )}
        {showErrorIcon && (
          <span
            data-slot="trailing-icon"
            role="img"
            aria-label={errorLabel}
            className={s.trailingIcon()}
          >
            <ErrorIcon size={24} />
          </span>
        )}
        {steppers && (
          <div data-slot="steppers" className={st.steppers({ className: classNames?.steppers })}>
            <Button slot="decrement" data-slot="stepper" className={stepper}>
              <MinusIcon size={24} />
            </Button>
            <Button slot="increment" data-slot="stepper" className={stepper}>
              <PlusIcon size={24} />
            </Button>
          </div>
        )}
      </Group>
      <div data-slot="supporting-text" className={s.supporting()}>
        {/* Live region so assistive tech announces the swapped-in error. */}
        <div role="alert" className="contents">
          <FieldError data-slot="supporting-text-line" className={s.supportingText()}>
            {errorMessage}
          </FieldError>
        </div>
        {supportingText && (
          <Text
            slot="description"
            data-slot="supporting-text-line"
            className={`${s.supportingText()} group-data-invalid/tf:hidden`}
          >
            {supportingText}
          </Text>
        )}
      </div>
    </AriaNumberField>
  );
}

export default NumberField;
