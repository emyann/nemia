"use client";

import { createContext, useContext, type ReactNode } from "react";
import {
  Button,
  FieldError,
  Label,
  ListBox,
  ListBoxItem,
  type ListBoxItemProps,
  Popover,
  Select as AriaSelect,
  type SelectProps as AriaSelectProps,
  SelectStateContext,
  SelectValue,
  Text,
  type ValidationResult,
} from "react-aria-components";

import {
  CheckIcon,
  ChevronDownIcon,
  renderIcon,
  type IconProp,
} from "../icons";
import { popUpMotion } from "../motion";
import { extendRecipe, type RecipeExtension } from "../recipe";
import { useRecipe } from "../recipes-provider";
import { composeTailwindRenderProps } from "../render-props";
import {
  type FieldClassNames,
  type FieldLook,
  type FieldStyles,
  useFieldStyles,
} from "./field-recipe";
import { MenuItem } from "./MenuItem";
import { tv } from "../utils";

/**
 * What a select draws beside the field every field shares, as a recipe: its
 * chevron and the menu it opens. The field itself is `fieldRecipe`
 * (`./field-styles.ts`), so a project changes its fields and its menus apart,
 * and a row of the menu is `MenuItem`'s. A project's own is
 * `extendSelectRecipe`.
 */
export const selectRecipe = tv({
  slots: {
    chevron: [
      "shrink-0 text-on-surface-variant transition-transform motion-reduce:transition-none duration-short-4 group-data-open/tf:rotate-180",
      // The select token set turns the trailing icon `primary` with focus.
      "group-data-focus-visible/tfc:text-primary group-data-open/tf:text-primary",
      "group-data-invalid/tf:group-data-focus-visible/tfc:text-error group-data-invalid/tf:group-data-open/tf:text-error",
      "group-data-invalid/tf:text-error group-data-invalid/tf:group-hover/tfc:text-on-error-container group-data-invalid/tf:group-hover/tfc:group-data-focus-visible/tfc:text-error group-data-invalid/tf:group-hover/tfc:group-data-open/tf:text-error group-data-disabled/tf:text-on-surface/38",
    ],
    popover: [
      "min-w-(--trigger-width) rounded-shape-extra-small bg-surface-container py-2 shadow-elevation-2",
      popUpMotion,
    ],
    listBox: "max-h-[inherit] overflow-auto outline-none",
  },
});

/** The type of a select recipe: Material's, or a project's extension of it. */
export type SelectRecipe = typeof selectRecipe;

type SelectPart = keyof ReturnType<SelectRecipe>;

/** What a project adds to a select's own parts. The recipe has no axis: a
 *  part is changed through `slots`, whose classes come after the kit's. */
export type SelectRecipeExtension = RecipeExtension<
  SelectPart,
  Record<never, never>,
  Record<never, never>
>;

declare module "../recipes-provider" {
  interface Recipes {
    /** A select's chevron and menu. Its box is `field`'s. */
    select: SelectRecipe;
  }
}

/**
 * A project's select: a recipe (Material's unless another is given) with the
 * project's classes after the kit's. Given to `RecipesProvider` as `select`,
 * beside `field`, which draws the box.
 *
 *   const select = extendSelectRecipe({
 *     slots: { popover: "rounded-none", chevron: "group-data-open/tf:rotate-0" },
 *   });
 *
 * The box of a select that differs from the other fields is a rule of the
 * `field` recipe (`{ component: "select", class: … }`, `extendFieldRecipe`).
 */
export function extendSelectRecipe(
  extension: SelectRecipeExtension,
  from: SelectRecipe = selectRecipe,
): SelectRecipe {
  return extendRecipe("Select", from, extension);
}

/** A recipe for the selects under it alone. It wins over `RecipesProvider`;
    empty where none is given. */
export const SelectRecipeContext = createContext<SelectRecipe | null>(null);

export type SelectProps<T extends object> = Omit<
  AriaSelectProps<T>,
  "className" | "children"
> &
  FieldLook & {
    label?: string;
    supportingText?: ReactNode;
    errorMessage?: string | ((validation: ValidationResult) => string);
    leadingIcon?: IconProp;
    items?: Iterable<T>;
    children: ReactNode | ((item: T) => ReactNode);
    className?: string;
    /** Classes for the named parts. */
    classNames?: Omit<
      FieldClassNames,
      "trailingIcon" | "affix" | "prefix" | "suffix" | "supportingText" | "counter"
    > &
      Partial<Record<SelectPart, string>>;
  };

/**
 * MD3 exposed dropdown menu — a text-field-shaped trigger (filled or
 * outlined, floating label) that opens a menu of options. Built on React
 * Aria `Select` + `ListBox`; options render with the kit's `MenuItem`.
 *
 *   <Select label="Table" items={tables}>
 *     {(t) => <SelectItem id={t.id} label={t.name} />}
 *   </Select>
 *
 * The field itself is the shared `./field-styles.ts` module at
 * `kind="trigger"` — the container *is* the React Aria `Button`, so its
 * focused look keys on `data-focus-visible` and the label floats off
 * `data-populated` (set here from `SelectStateContext`) or `data-open`. The
 * outlined label notch uses `--md3-field-notch` like `TextField`. Only the
 * chevron and the menu the trigger opens are this file's (`selectRecipe`). A
 * project gives the first its look as `field` (`extendFieldRecipe`), for every
 * field at once, and the second as `select` (`extendSelectRecipe`).
 *
 * Parts, each with its `data-slot` and its key in `classNames`: `container`
 * (`select-trigger`), `input` (`select-value`), `label`, `leadingIcon`
 * (`leading-icon`), `stateLayer` (`state-layer`), `indicator`
 * (`active-indicator`), `supporting` (`supporting-text`), `chevron`
 * (`select-chevron`), `popover` (`select-popover`) and `listBox`
 * (`select-list`). The root is `data-slot="select"` with `data-variant` and
 * `data-shape`, and takes `className`.
 *
 * Spec: text field + menus —
 * https://m3.material.io/components/text-fields/specs (trigger anatomy) and
 * https://m3.material.io/components/menus/{specs,guidelines,accessibility}
 * (baseline menu: 4dp corners, 48dp items, a checkmark as the second
 * selection cue). Deviations: the spec says disabled items stay focusable;
 * React Aria's ListBox skips them (no `disabledBehavior` on ListBox in RAC
 * 1.20), so they are visible but not focusable. A closed trigger that merely
 * has keyboard focus keeps its resting label — MD3 floats the label on focus,
 * but there is nothing to type into until the menu opens. With `isRequired`
 * the label takes the asterisk a text field draws, and "required" in the
 * trigger's name: the trigger is a button, and a button has neither
 * `aria-required` nor `aria-invalid`. An error is its description.
 */
export function Select<T extends object>(props: SelectProps<T>) {
  const {
    label,
    supportingText,
    errorMessage,
    leadingIcon,
    items,
    children,
    variant,
    shape,
    className,
    classNames,
    ...selectProps
  } = props;
  const s = useFieldStyles(
    "select",
    {
      variant,
      shape,
      kind: "trigger",
      hasLeadingIcon: !!leadingIcon,
      // The chevron, always drawn.
      hasTrailingIcon: true,
    },
    classNames,
  );
  const m = useRecipe("select", SelectRecipeContext, selectRecipe)();

  return (
    <AriaSelect
      data-slot="select"
      {...s.dataProps}
      {...selectProps}
      className={composeTailwindRenderProps(className, s.base())}
    >
      <Trigger
        styles={s}
        chevronClassName={m.chevron({ className: classNames?.chevron })}
        label={label}
        leadingIcon={leadingIcon}
        isRequired={!!selectProps.isRequired}
      />
      <div data-slot="supporting-text" className={s.supporting()}>
        <FieldError>{errorMessage}</FieldError>
        {supportingText && (
          <Text slot="description" className="group-data-invalid/tf:hidden">
            {supportingText}
          </Text>
        )}
      </div>
      <Popover
        data-slot="select-popover"
        className={m.popover({ className: classNames?.popover })}
      >
        <ListBox
          data-slot="select-list"
          items={items}
          className={m.listBox({ className: classNames?.listBox })}
        >
          {children}
        </ListBox>
      </Popover>
    </AriaSelect>
  );
}

/**
 * The trigger needs the select's state to tell the field container whether it
 * is populated, which is what floats the label.
 */
function Trigger({
  styles: s,
  chevronClassName,
  label,
  leadingIcon,
  isRequired,
}: {
  styles: FieldStyles;
  chevronClassName: string;
  label?: string;
  leadingIcon?: IconProp;
  isRequired: boolean;
}) {
  const state = useContext(SelectStateContext);
  const populated = (state?.selectedItems.length ?? 0) > 0;

  return (
    <Button
      data-slot="select-trigger"
      data-populated={populated || undefined}
      className={s.container()}
    >
      {leadingIcon && (
        <span data-slot="leading-icon" className={s.leadingIcon()}>
          {renderIcon(leadingIcon, 24)}
        </span>
      )}
      <SelectValue data-slot="select-value" className={s.input()} />
      {/* React Aria names the trigger "<value> <label>" (`aria-labelledby`
          of both), and keeps the label beside the button. Here the label is
          inside it, to float over the field, so the button's own text is the
          value and the label run together ("1 weekLink expires in"), which
          its name does not contain (WCAG 2.5.3, Label in Name). The space
          makes the text read as the name does; in a flex row it draws
          nothing. */}
      {label && " "}
      {label && (
        <Label data-slot="label" className={s.label()}>
          {label}
          {/* The asterisk a text field draws. The trigger is a button, which
              has no `aria-required`: the word is in its name instead. */}
          {isRequired && (
            <>
              <span aria-hidden="true" className="ml-0.5">
                *
              </span>
              <span className="sr-only">, required</span>
            </>
          )}
        </Label>
      )}
      <ChevronDownIcon size={24} data-slot="select-chevron" className={chevronClassName} />
      <span data-slot="state-layer" className={s.stateLayer()} />
      <span data-slot="active-indicator" className={s.indicator()} />
    </Button>
  );
}

export type SelectItemProps = Omit<
  ListBoxItemProps,
  "className" | "children"
> & {
  label: ReactNode;
  supportingText?: ReactNode;
  leadingIcon?: IconProp;
  trailingIcon?: IconProp;
  className?: string;
};

/** An option row, rendered with the kit's `MenuItem`. */
export function SelectItem({
  label,
  supportingText,
  leadingIcon,
  trailingIcon,
  className,
  ...props
}: SelectItemProps) {
  return (
    <ListBoxItem
      data-slot="select-item"
      textValue={typeof label === "string" ? label : props.textValue}
      {...props}
      className={composeTailwindRenderProps(className, "group outline-none")}
    >
      {({ isSelected, isDisabled }) => (
        <MenuItem
          label={label}
          supportingText={supportingText}
          leadingIcon={leadingIcon}
          // Checkmark = the recommended second selection cue besides color.
          trailingIcon={isSelected ? <CheckIcon size={24} /> : trailingIcon}
          isSelected={isSelected}
          isDisabled={isDisabled}
        />
      )}
    </ListBoxItem>
  );
}

export default Select;
