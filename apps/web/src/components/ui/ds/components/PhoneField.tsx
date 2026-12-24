"use client";

import {
  createContext,
  useState,
  type CSSProperties,
  type FocusEvent,
  type ReactNode,
} from "react";
import {
  Button,
  FieldError,
  Input,
  Label,
  ListBox,
  ListBoxItem,
  Popover,
  Select as AriaSelect,
  SelectValue,
  Text,
  TextField as AriaTextField,
  type TextFieldProps as AriaTextFieldProps,
  type ValidationResult,
} from "react-aria-components";
import * as RPN from "react-phone-number-input";
import flags from "react-phone-number-input/flags";

import { CheckIcon, ChevronDownIcon, ErrorIcon, GlobeIcon } from "../icons";
import { popUpMotion } from "../motion";
import { composeTailwindRenderProps } from "../render-props";
import { extendRecipe, type RecipeExtension } from "../recipe";
import { useRecipe } from "../recipes-provider";
import { cn, focusRing, tv } from "../utils";
import {
  type FieldClassNames,
  type FieldLook,
  useFieldStyles,
} from "./field-recipe";
import { MenuItem } from "./MenuItem";

/**
 * What a phone field draws beside the field every field shares, as a recipe:
 * the country picker and the list it opens. The field itself, and the room it
 * leaves for the picker, are `fieldRecipe`'s (`./field-styles.ts`, the rule
 * `component: "phoneField"`), and a row of the list is `MenuItem`'s. A
 * project's own is `extendPhoneFieldRecipe`.
 */
export const phoneFieldRecipe = tv({
  slots: {
    trigger: [
      focusRing(),
      "flex h-10 shrink-0 items-center gap-1 rounded-shape-full px-2 text-on-surface-variant transition-colors motion-reduce:transition-none duration-short-4",
      "hover:bg-on-surface/8 data-pressed:bg-on-surface/10",
      "data-disabled:text-on-surface/38",
    ],
    flag: [
      "inline-flex h-4 w-6 shrink-0 items-center justify-center overflow-hidden rounded-[2px]",
      "[&>svg]:h-full [&>svg]:w-full",
    ],
    chevron:
      "transition-transform motion-reduce:transition-none duration-short-4 group-data-open/cs:rotate-180",
    popover: [
      "w-80 rounded-shape-extra-small bg-surface-container py-2 shadow-elevation-2",
      popUpMotion,
    ],
    listBox: "max-h-[inherit] overflow-auto outline-none",
  },
});

/** The type of a phone field recipe: Material's, or an extension of it. */
export type PhoneFieldRecipe = typeof phoneFieldRecipe;

type PhoneFieldPart = "trigger" | "flag" | "chevron" | "popover" | "listBox";

/** What a project adds to a phone field's own parts. The recipe has no axis:
 *  a part is changed through `slots`, whose classes come after the kit's. */
export type PhoneFieldRecipeExtension = RecipeExtension<
  PhoneFieldPart,
  Record<never, never>,
  Record<never, never>
>;

declare module "../recipes-provider" {
  interface Recipes {
    /** A phone field's country picker. Its box is `field`'s. */
    phoneField: PhoneFieldRecipe;
  }
}

/**
 * A project's country picker: a recipe (Material's unless another is given)
 * with the project's classes after the kit's. Given to `RecipesProvider` as
 * `phoneField`, beside `field`, which draws the box.
 *
 *   const phoneField = extendPhoneFieldRecipe({
 *     slots: { trigger: "rounded-none", popover: "rounded-none" },
 *   });
 *
 * The trigger is marked `data-pressed` for as long as its list is open:
 * `group-data-open/cs:` is open, and `data-pressed:not-group-data-open/cs:` a
 * press on a closed one.
 */
export function extendPhoneFieldRecipe(
  extension: PhoneFieldRecipeExtension,
  from: PhoneFieldRecipe = phoneFieldRecipe,
): PhoneFieldRecipe {
  return extendRecipe("PhoneField", from, extension);
}

/** A recipe for the phone fields under it alone. It wins over
    `RecipesProvider`; empty where none is given. */
export const PhoneFieldRecipeContext = createContext<PhoneFieldRecipe | null>(null);

export type PhoneFieldProps = Omit<
  AriaTextFieldProps,
  | "className"
  | "value"
  | "defaultValue"
  | "onChange"
  | "type"
  | "inputMode"
  | "pattern"
> &
  FieldLook & {
    label?: string;
    /** Helper text under the field; replaced by `errorMessage` when invalid. */
    supportingText?: ReactNode;
    errorMessage?: string | ((validation: ValidationResult) => string);
    /** The error icon's accessible name. Default `"Error"`. */
    errorLabel?: string;
    /** E.164 number, or `""` / `undefined` for empty (controlled). */
    value?: string;
    defaultValue?: string;
    /** E.164 number, or `undefined` once the field is emptied. */
    onChange?: (value: string | undefined) => void;
    /** Country pre-selected while the field is empty, e.g. `"FR"`. */
    defaultCountry?: RPN.Country;
    /** Restrict the picker to these countries. */
    countries?: RPN.Country[];
    /** Country names and the picker's label; defaults to English. */
    labels?: RPN.Labels;
    onCountryChange?: (country: RPN.Country | undefined) => void;
    /** Only shown while the label is floated, like MD3. */
    placeholder?: string;
    className?: string;
    inputClassName?: string;
    /** Classes for the named parts. */
    classNames?: Omit<
      FieldClassNames,
      "leadingIcon" | "affix" | "prefix" | "suffix" | "counter"
    > &
      Partial<Record<PhoneFieldPart, string>>;
  };

/**
 * MD3 text field for phone numbers. The value is an E.164 string
 * (`"+33612345678"`) or `undefined` while empty; the input formats as you
 * type in international format (`+33 6 12 34 56 78`) and a country picker in
 * the leading slot — flag + chevron, opening a menu of countries with their
 * calling codes — pre-fills the calling code. Typing another `+` code in the
 * input switches the country back.
 *
 *   <PhoneField label="Phone" defaultCountry="FR" />
 *   <PhoneField label="Phone" value={phone} onChange={setPhone} />
 *
 * Behaviour comes from `react-phone-number-input` (parsing, formatting,
 * country detection, `libphonenumber-js` metadata); the field shell is React
 * Aria `TextField` (label, description, error, required / disabled wiring)
 * and the country picker a React Aria `Select`. Validate with the library's
 * `isValidPhoneNumber` / `isPossiblePhoneNumber` if a schema needs it.
 *
 * Spec: text fields —
 * https://m3.material.io/components/text-fields/{specs,guidelines,accessibility}
 * (container, floating label, supporting text and error icon are the shared
 * `./field-styles.ts`) and menus —
 * https://m3.material.io/components/menus/{specs,guidelines} for the country
 * list (48dp rows, a checkmark as the second selection cue, the calling code
 * in the trailing "shortcut" slot). Material 3 does not describe this component.
 * Deviations: MD3 has no phone field; the
 * country picker is a 40dp icon-button-shaped trigger in the leading-icon
 * position (a leading icon that opens a menu is not in the spec), labelled
 * "Phone number country" per the accessibility page's rule for interactive
 * leading / trailing icons. Picking a country returns focus to the trigger
 * (React Aria's popover focus restoration) rather than jumping into the
 * input — the library's `focusInputOnCountrySelection` is off to avoid the
 * two fighting over focus.
 *
 * A project's look: the box is the recipe every field shares, `field`
 * (`extendFieldRecipe`, `./field-recipe.ts`), and the country picker this
 * file's, `phoneField` (`extendPhoneFieldRecipe`), both given to
 * `RecipesProvider`.
 *
 * Parts, each with its `data-slot` and its key in `classNames`: `TextField`'s
 * (the box's `data-slot` is `phone-field-container`), and `trigger`
 * (`phone-field-country-trigger`), `flag` (`phone-field-flag`, in the trigger
 * and in each row), `chevron` (`phone-field-country-chevron`), `popover`
 * (`phone-field-country-popover`) and `listBox` (`phone-field-country-list`).
 */
export function PhoneField(props: PhoneFieldProps) {
  const {
    label,
    supportingText,
    errorMessage,
    errorLabel = "Error",
    value: controlledValue,
    defaultValue,
    onChange,
    defaultCountry,
    countries,
    labels,
    onCountryChange,
    placeholder,
    variant,
    shape,
    className,
    inputClassName,
    classNames,
    onBlur,
    onFocus,
    ...fieldProps
  } = props;

  // The library is controlled-only; keep a local value when the consumer
  // does not pass one.
  const [uncontrolled, setUncontrolled] = useState(defaultValue ?? "");
  const value = controlledValue !== undefined ? controlledValue : uncontrolled;

  const showErrorIcon = !!props.isInvalid;
  const s = useFieldStyles(
    "phoneField",
    { variant, shape, hasTrailingIcon: showErrorIcon },
    classNames,
  );

  return (
    <AriaTextField
      data-slot="phone-field"
      {...s.dataProps}
      {...fieldProps}
      className={composeTailwindRenderProps(className, s.base())}
    >
      <RPN.default
        value={value}
        onChange={(next) => {
          setUncontrolled(next ?? "");
          onChange?.(next);
        }}
        onBlur={onBlur}
        onFocus={(event: FocusEvent<HTMLElement>) => {
          onFocus?.(event as FocusEvent<HTMLInputElement>);
          // Tab selects a field's text, and here that text may be the
          // country's calling code alone: the first digit typed would
          // replace it. Put the caret after the code instead.
          const input = event.target;
          if (!(input instanceof HTMLInputElement)) return;
          requestAnimationFrame(() => {
            const whole =
              input.selectionStart === 0 &&
              input.selectionEnd === input.value.length;
            if (
              document.activeElement === input &&
              whole &&
              /^\+\d{1,4}\s?$/.test(input.value)
            ) {
              input.setSelectionRange(input.value.length, input.value.length);
            }
          });
        }}
        international
        defaultCountry={defaultCountry}
        countries={countries}
        labels={labels}
        onCountryChange={onCountryChange}
        disabled={props.isDisabled}
        readOnly={props.isReadOnly}
        name={props.name}
        focusInputOnCountrySelection={false}
        containerComponent={FieldContainer}
        containerComponentProps={{
          className: s.container(),
          after: (
            <>
              {label && (
                <Label data-slot="label" className={s.label()}>
                  {label}
                  {props.isRequired && (
                    <span aria-hidden="true" className="ml-0.5">
                      *
                    </span>
                  )}
                </Label>
              )}
              <div data-slot="state-layer" className={s.stateLayer()} />
              <div data-slot="active-indicator" className={s.indicator()} />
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
            </>
          ),
        }}
        countrySelectComponent={CountrySelect}
        countrySelectProps={{ classNames }}
        inputComponent={Input}
        numberInputProps={{
          "data-slot": "input",
          placeholder: placeholder ?? " ",
          className: cn(s.input(), inputClassName),
        }}
      />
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
    </AriaTextField>
  );
}

/* ---- pieces handed to react-phone-number-input ------------------------ */
/* Module-level so their identity is stable across renders — an inline
   component would remount the input on every keystroke. */

type FieldContainerProps = {
  className?: string;
  style?: CSSProperties;
  children?: ReactNode;
  /** Rendered after the picker and the input, so the label is the input's
      next sibling and the `peer` floating-label CSS applies. */
  after?: ReactNode;
};

function FieldContainer({
  className,
  style,
  children,
  after,
}: FieldContainerProps) {
  return (
    <div data-slot="phone-field-container" className={className} style={style}>
      {children}
      {after}
    </div>
  );
}

const INTERNATIONAL = "__international__";

type CountrySelectProps = {
  name?: string;
  "aria-label"?: string;
  value?: RPN.Country;
  onChange: (country?: RPN.Country) => void;
  onFocus?: () => void;
  onBlur?: () => void;
  options: { value?: RPN.Country; label: string }[];
  disabled?: boolean;
  readOnly?: boolean;
  classNames?: PhoneFieldProps["classNames"];
};

function CountrySelect({
  value,
  onChange,
  onFocus,
  onBlur,
  options,
  disabled,
  readOnly,
  classNames,
  "aria-label": ariaLabel,
}: CountrySelectProps) {
  const ps = useRecipe("phoneField", PhoneFieldRecipeContext, phoneFieldRecipe)();
  const flagClassName = ps.flag({ className: classNames?.flag });
  const items = options.map((o) => ({
    id: o.value ?? INTERNATIONAL,
    country: o.value,
    label: o.label,
    code: o.value ? `+${RPN.getCountryCallingCode(o.value)}` : undefined,
  }));

  return (
    <AriaSelect
      data-slot="phone-field-country"
      aria-label={ariaLabel}
      selectedKey={value ?? INTERNATIONAL}
      onSelectionChange={(key) =>
        onChange(key === INTERNATIONAL ? undefined : (key as RPN.Country))
      }
      isDisabled={disabled || readOnly}
      onFocus={onFocus}
      onBlur={onBlur}
      className="group/cs flex shrink-0 self-center"
    >
      <Button
        data-slot="phone-field-country-trigger"
        className={ps.trigger({ className: classNames?.trigger })}
      >
        <CountryFlag
          country={value}
          title={items.find((i) => i.country === value)?.label}
          className={flagClassName}
        />
        <ChevronDownIcon
          size={20}
          data-slot="phone-field-country-chevron"
          className={ps.chevron({ className: classNames?.chevron })}
        />
        <SelectValue className="sr-only">
          {({ selectedText }) => selectedText}
        </SelectValue>
      </Button>
      <Popover
        data-slot="phone-field-country-popover"
        className={ps.popover({ className: classNames?.popover })}
      >
        <ListBox
          data-slot="phone-field-country-list"
          items={items}
          className={ps.listBox({ className: classNames?.listBox })}
        >
          {(item) => (
            <ListBoxItem textValue={item.label} className="group outline-none">
              {({ isSelected, isDisabled }) => (
                <MenuItem
                  label={item.label}
                  shortcut={item.code}
                  leadingIcon={
                    <CountryFlag
                      country={item.country}
                      title={item.label}
                      className={flagClassName}
                    />
                  }
                  trailingIcon={
                    isSelected ? <CheckIcon size={24} /> : undefined
                  }
                  isSelected={isSelected}
                  isDisabled={isDisabled}
                />
              )}
            </ListBoxItem>
          )}
        </ListBox>
      </Popover>
    </AriaSelect>
  );
}

function CountryFlag({
  country,
  title,
  className,
}: {
  country?: RPN.Country;
  title?: string;
  className?: string;
}) {
  const Flag = country ? flags[country] : undefined;
  return (
    <span data-slot="phone-field-flag" className={className} aria-hidden="true">
      {Flag ? <Flag title={title ?? country ?? ""} /> : <GlobeIcon size={20} />}
    </span>
  );
}

export default PhoneField;
