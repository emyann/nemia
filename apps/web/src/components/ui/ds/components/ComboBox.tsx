"use client";

import {
  createContext,
  useContext,
  useEffect,
  useRef,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from "react";
import {
  Button,
  ComboBox as AriaComboBox,
  type ComboBoxProps as AriaComboBoxProps,
  type ComboBoxRenderProps,
  ComboBoxStateContext,
  FieldError,
  Group,
  Input,
  type Key,
  Label,
  ListBox,
  Popover,
  Tag,
  TagGroup,
  TagList,
  Text,
  type ValidationResult,
} from "react-aria-components";

import {
  ChevronDownIcon,
  ErrorIcon,
  renderIcon,
  XIcon,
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
import { SelectItem } from "./Select";
import { focusRing, tv } from "../utils";

/**
 * What a combo box draws beside the field every field shares, as a recipe: the
 * button that opens its menu, the input chips of a multiple selection, and the
 * menu. The field itself is `fieldRecipe` (`./field-styles.ts`), and a row of
 * the menu is `MenuItem`'s. A project's own is `extendComboBoxRecipe`.
 */
export const comboBoxRecipe = tv({
  slots: {
    trigger: [
      focusRing(),
      "-mr-2 ml-auto flex size-10 shrink-0 items-center justify-center rounded-shape-full text-on-surface-variant",
      "hover:bg-on-surface/8 data-pressed:bg-on-surface/10",
      "group-data-invalid/tf:text-error group-data-invalid/tf:group-hover/tfc:text-on-error-container group-data-invalid/tf:group-hover/tfc:group-focus-within/tfc:text-error group-data-disabled/tf:text-on-surface/38",
    ],
    chevron:
      "transition-transform motion-reduce:transition-none duration-short-4 group-data-open/tf:rotate-180",
    chips: "contents",
    chip: [
      focusRing(),
      "flex h-8 items-center gap-2 rounded-shape-small border border-outline-variant bg-surface-container-low pl-3 pr-1 text-label-large font-label-large text-on-surface-variant transition-colors motion-reduce:transition-none duration-short-4",
      "hover:bg-surface-container-high data-selected:border-transparent data-selected:bg-secondary-container data-selected:text-on-secondary-container",
      "group-data-disabled/tf:border-on-surface/12 group-data-disabled/tf:text-on-surface/38",
    ],
    chipRemove: [
      focusRing(),
      "flex size-6 items-center justify-center rounded-shape-full hover:bg-on-surface/8 data-pressed:bg-on-surface/10",
    ],
    popover: [
      "min-w-(--trigger-width) rounded-shape-extra-small bg-surface-container py-2 shadow-elevation-2",
      popUpMotion,
    ],
    listBox: "max-h-[inherit] overflow-auto outline-none",
    // Same 48dp row as `MenuItem`, but inert: it is a message, not an option.
    emptyState:
      "flex min-h-[48px] items-center px-3 py-2 text-body-medium font-body-medium text-on-surface-variant",
  },
});

/** The type of a combo box recipe: Material's, or a project's extension of it. */
export type ComboBoxRecipe = typeof comboBoxRecipe;

type ComboBoxPart = keyof ReturnType<ComboBoxRecipe>;

/** What a project adds to a combo box's own parts. The recipe has no axis: a
 *  part is changed through `slots`, whose classes come after the kit's. */
export type ComboBoxRecipeExtension = RecipeExtension<
  ComboBoxPart,
  Record<never, never>,
  Record<never, never>
>;

declare module "../recipes-provider" {
  interface Recipes {
    /** A combo box's trigger, chips and menu. Its box is `field`'s. */
    comboBox: ComboBoxRecipe;
  }
}

/**
 * A project's combo box: a recipe (Material's unless another is given) with
 * the project's classes after the kit's. Given to `RecipesProvider` as
 * `comboBox`, beside `field`, which draws the box.
 *
 *   const comboBox = extendComboBoxRecipe({
 *     slots: { chip: "rounded-none", chipRemove: "rounded-none", popover: "rounded-none" },
 *   });
 *
 * The box of a combo box that differs from the other fields is a rule of the
 * `field` recipe (`{ component: "comboBox", class: … }`, `extendFieldRecipe`).
 * The trigger is marked `data-pressed` for as long as the menu is open:
 * `data-pressed:not-group-data-open/tf:` is a press on a closed one.
 */
export function extendComboBoxRecipe(
  extension: ComboBoxRecipeExtension,
  from: ComboBoxRecipe = comboBoxRecipe,
): ComboBoxRecipe {
  return extendRecipe("ComboBox", from, extension);
}

/** A recipe for the combo boxes under it alone. It wins over `RecipesProvider`;
    empty where none is given. */
export const ComboBoxRecipeContext = createContext<ComboBoxRecipe | null>(null);

type ComboBoxClassNames = Omit<
  FieldClassNames,
  "affix" | "prefix" | "suffix" | "supportingText" | "counter"
> &
  Partial<Record<ComboBoxPart, string>>;

type SelectionMode = "single" | "multiple";

export type ComboBoxProps<
  T extends object,
  M extends SelectionMode = "single",
> = Omit<AriaComboBoxProps<T, M>, "className" | "children" | "defaultItems"> &
  FieldLook & {
    label?: string;
    /** Helper text under the field; replaced by `errorMessage` when invalid. */
    supportingText?: ReactNode;
    errorMessage?: string | ((validation: ValidationResult) => string);
    /** The error icon's accessible name. Default `"Error"`. */
    errorLabel?: string;
    leadingIcon?: IconProp;
    /** Only shown while the label is floated, like MD3. */
    placeholder?: string;
    /**
     * The options. May be empty at first and filled in by a query — the field
     * still opens, and fills in as they land. (`defaultItems` is spoken for:
     * this is what the component passes down as it.)
     */
    items?: Iterable<T>;
    children: ReactNode | ((item: T) => ReactNode);
    className?: string;
    /** Classes for the named parts. */
    classNames?: ComboBoxClassNames;
  };

/**
 * MD3 text field with a menu (autocomplete) on React Aria `ComboBox`.
 * Typing filters the options; `selectionMode="multiple"` turns the field into
 * a chips field — every selected option becomes an input chip inline with the
 * caret, removable from its trailing icon or with Backspace on an empty input.
 *
 *   <ComboBox label="Category" items={categories}>
 *     {(c) => <ComboBoxItem id={c.id} label={c.name} />}
 *   </ComboBox>
 *   <ComboBox label="Categories" selectionMode="multiple" items={categories} …>
 *
 * **Its value is an option, not the text.** `value` / `onChange` (single: a
 * key or `null`; multiple: an array of keys) say which option is chosen, and
 * text that matches no option is dropped when the field is left. For a field
 * whose value is the text itself, with options as suggestions (an address, a
 * tag to be created), pass `allowsCustomValue` and hold the text with
 * `inputValue` / `onInputChange`: the text typed then stays. The field always
 * draws the button that opens its menu, and with text that matches nothing
 * the menu says "No matches".
 *
 * Spec: text fields (the container —
 * https://m3.material.io/components/text-fields/{specs,guidelines,accessibility}:
 * 56dp container, 16dp padding / 12dp with icons, floating label, supporting
 * text 4dp below, error icon), chips (input chips "inline with the cursor in
 * a text field" — https://m3.material.io/components/chips/guidelines: 32dp,
 * 8dp corners, 16dp padding / 8dp beside an icon, trailing remove icon) and
 * menus (the autocomplete pattern —
 * https://m3.material.io/components/menus/guidelines#filtering: the list
 * filters as one types; baseline menu 4dp corners, 48dp items, a checkmark as
 * the second selection cue). Deviations: Backspace deletes the last chip
 * directly (the spec's intermediate "chip selected" step is not modelled);
 * chips wrap to new rows and the container grows (the spec's horizontally
 * scrolling variant is not offered); the chip's remove affordance is a 24dp
 * target inside the 32dp chip and the menu trigger a 40dp one — neither is
 * expanded to the 48dp touch target.
 *
 * The field itself is the shared `./field-styles.ts` module at
 * `kind="composite"` — the container holds the input *and* the chips, so it
 * carries the padding and grows past 56dp, and the label floats off
 * `data-populated` (set here: text typed or chips selected), `:focus-within`
 * or `data-open`. The outlined label notch uses `--md3-field-notch` like
 * `TextField`. Only the chips, the trigger and the menu are this file's
 * (`comboBoxRecipe`). A project gives the first its look as `field`
 * (`extendFieldRecipe`), for every field at once, and the second as
 * `comboBox` (`extendComboBoxRecipe`).
 *
 * Parts, each with its `data-slot` and its key in `classNames`: `container`
 * (`combo-box-container`), `input`, `label`, `leadingIcon` (`leading-icon`),
 * `trailingIcon` (`trailing-icon`, the error icon), `stateLayer`
 * (`state-layer`), `indicator` (`active-indicator`), `supporting`
 * (`supporting-text`), `trigger` (`combo-box-trigger`), `chevron`
 * (`combo-box-chevron`), `chips` (`combo-box-chips`), `chip` (`input-chip`),
 * `chipRemove` (`chip-remove`), `popover` (`combo-box-popover`), `listBox`
 * (`combo-box-list`) and `emptyState` (`combo-box-empty`). The root is
 * `data-slot="combo-box"` with `data-variant` and `data-shape`, and takes
 * `className`.
 *
 * `items` may arrive after mount (a query), so two things are wired for it:
 * they are handed to the `ComboBox` as `defaultItems` *and* to the `ListBox`,
 * and the menu is allowed to open on an empty collection.
 * `defaultItems` is what invalidates the hidden collection React Aria builds
 * for the closed popover — the `ListBox`'s own `items` only reach it when the
 * children element changes too, so a memoised child would freeze the options
 * at whatever had loaded. `allowsEmptyCollection` is what keeps the
 * interaction: without it `state.open()`/`toggle()` are no-ops while the
 * collection is empty, so the chevron, ArrowDown and typing were all silently
 * swallowed until the options landed, and the menu closed itself again the
 * moment a filter matched nothing. The empty menu says so instead.
 *
 * A press on the menu trigger also takes the focus itself, with the scroll
 * suppressed — see `useTriggerPressWithoutScroll` below, the other half of
 * why the first press used to do nothing.
 */
export function ComboBox<T extends object, M extends SelectionMode = "single">(
  props: ComboBoxProps<T, M>,
) {
  const {
    label,
    supportingText,
    errorMessage,
    errorLabel = "Error",
    leadingIcon,
    placeholder,
    items,
    children,
    variant,
    shape,
    className,
    classNames,
    ...comboBoxProps
  } = props;
  const s = useFieldStyles(
    "comboBox",
    {
      variant,
      shape,
      kind: "composite",
      hasLeadingIcon: !!leadingIcon,
      // The chevron, always drawn.
      hasTrailingIcon: true,
    },
    classNames,
  );
  const c = useRecipe("comboBox", ComboBoxRecipeContext, comboBoxRecipe)();
  const multiple = comboBoxProps.selectionMode === "multiple";

  return (
    <AriaComboBox
      data-slot="combo-box"
      {...s.dataProps}
      {...comboBoxProps}
      // Uncontrolled (`defaultItems`, not `items`): React Aria only runs its
      // own "contains" filter while the item list is *not* controlled, and
      // typing to filter is the whole point of the component.
      defaultItems={items}
      allowsEmptyCollection
      className={composeTailwindRenderProps(className, s.base())}
    >
      {(renderProps) => (
        <Field
          styles={s}
          chipStyles={c}
          classNames={classNames}
          label={label}
          supportingText={supportingText}
          errorMessage={errorMessage}
          errorLabel={errorLabel}
          leadingIcon={leadingIcon}
          placeholder={placeholder}
          isRequired={!!comboBoxProps.isRequired}
          isInvalid={renderProps.isInvalid}
          multiple={multiple}
        >
          <Popover
            data-slot="combo-box-popover"
            className={c.popover({ className: classNames?.popover })}
          >
            <ListBox
              data-slot="combo-box-list"
              items={items}
              renderEmptyState={() => (
                <EmptyOptions className={c.emptyState({ className: classNames?.emptyState })} />
              )}
              className={c.listBox({ className: classNames?.listBox })}
            >
              {children}
            </ListBox>
          </Popover>
        </Field>
      )}
    </AriaComboBox>
  );
}

/**
 * Take the focus off the trigger press, without letting the browser scroll.
 *
 * React Aria focuses the input when the menu trigger is pressed, and a plain
 * `focus()` scrolls the element into view. If the field sits in a scroll
 * container — a side sheet, a dialog body — and is only partly visible, that
 * scroll fires a frame after the menu opened, and `useCloseOnScroll` (which
 * `useOverlayPosition` wires up, because a scrolled trigger would leave the
 * popover mispositioned) closes it again: the press looks like it did
 * nothing, and only a second press opens the menu. Claiming the focus first
 * with `preventScroll` leaves React Aria's own `focus()` a no-op.
 *
 * A native listener in the capture phase, because it has to run before the
 * trigger's own `onPointerDown` — React dispatches that when the event
 * bubbles back up to the root, by which point the focus has already moved.
 */
function useTriggerPressWithoutScroll(group: RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    const el = group.current;
    if (!el) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!(e.target instanceof Element)) return;
      if (!e.target.closest('[data-slot="combo-box-trigger"]')) return;
      el.querySelector("input")?.focus({ preventScroll: true });
    };
    el.addEventListener("pointerdown", onPointerDown, true);
    return () => el.removeEventListener("pointerdown", onPointerDown, true);
  }, [group]);
}

type FieldProps = {
  styles: FieldStyles;
  chipStyles: ReturnType<ComboBoxRecipe>;
  classNames?: ComboBoxClassNames;
  label?: string;
  supportingText?: ReactNode;
  errorMessage?: string | ((validation: ValidationResult) => string);
  errorLabel: string;
  leadingIcon?: IconProp;
  placeholder?: string;
  isRequired: boolean;
  isInvalid: boolean;
  multiple: boolean;
  children: ReactNode;
};

/**
 * Everything that needs the combobox state: the label floats when the input
 * has text or chips are selected, Backspace on an empty input removes the
 * last chip, and the chip set writes back through `state.setValue`.
 */
function Field({
  styles: s,
  chipStyles: c,
  classNames,
  label,
  supportingText,
  errorMessage,
  errorLabel,
  leadingIcon,
  placeholder,
  isRequired,
  isInvalid,
  multiple,
  children,
}: FieldProps) {
  const state = useContext(ComboBoxStateContext);
  const selected = state?.selectedItems ?? [];
  const populated = (state?.inputValue ?? "") !== "" || selected.length > 0;
  const group = useRef<HTMLDivElement>(null);
  useTriggerPressWithoutScroll(group);

  // In multiple mode the value is the array of selected keys.
  const currentKeys = (): Key[] =>
    state && Array.isArray(state.value) ? (state.value as Key[]) : [];

  const removeKeys = (keys: Set<Key>) => {
    state?.setValue(currentKeys().filter((k) => !keys.has(k)));
  };
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (!multiple || e.key !== "Backspace" || state?.inputValue !== "") return;
    const keys = currentKeys();
    if (keys.length === 0) return;
    e.preventDefault();
    state.setValue(keys.slice(0, -1));
  };

  return (
    <>
      {/* A Group makes React Aria size and anchor the popover to the whole
          field instead of the bare input. */}
      <Group
        ref={group}
        data-slot="combo-box-container"
        data-populated={populated || undefined}
        // Tab commits the option the list has under the focus. In multiple
        // mode the list stays open on the option just chosen, and to commit
        // it again takes it back out: close the list first, before React
        // Aria's own handler, and Tab leaves the choice as it is.
        onKeyDownCapture={(e) => {
          if (multiple && e.key === "Tab" && state?.isOpen) state.close();
        }}
        className={s.container()}
      >
        {leadingIcon && (
          <span data-slot="leading-icon" className={s.leadingIcon()}>
            {renderIcon(leadingIcon, 24)}
          </span>
        )}
        {multiple && selected.length > 0 && (
          <TagGroup
            data-slot="combo-box-chips"
            aria-label="Selected"
            onRemove={removeKeys}
            className={c.chips({ className: classNames?.chips })}
          >
            <TagList items={selected} className={c.chips({ className: classNames?.chips })}>
              {(item) => (
                <Tag
                  id={item.key}
                  textValue={item.textValue}
                  data-slot="input-chip"
                  className={c.chip({ className: classNames?.chip })}
                >
                  {item.textValue}
                  <Button
                    slot="remove"
                    data-slot="chip-remove"
                    className={c.chipRemove({ className: classNames?.chipRemove })}
                  >
                    <XIcon size={18} />
                  </Button>
                </Tag>
              )}
            </TagList>
          </TagGroup>
        )}
        <Input
          data-slot="input"
          placeholder={placeholder ?? " "}
          onKeyDown={onKeyDown}
          className={s.input()}
        />
        {label && (
          <Label data-slot="label" className={s.label()}>
            {label}
            {isRequired && (
              <span aria-hidden="true" className="ml-0.5">
                *
              </span>
            )}
          </Label>
        )}
        {isInvalid && (
          <span
            data-slot="trailing-icon"
            role="img"
            aria-label={errorLabel}
            className={s.trailingIcon()}
          >
            <ErrorIcon size={24} />
          </span>
        )}
        <Button
          data-slot="combo-box-trigger"
          aria-label="Show options"
          className={c.trigger({ className: classNames?.trigger })}
        >
          <ChevronDownIcon
            size={24}
            data-slot="combo-box-chevron"
            className={c.chevron({ className: classNames?.chevron })}
          />
        </Button>
        <span data-slot="state-layer" className={s.stateLayer()} />
        <span data-slot="active-indicator" className={s.indicator()} />
      </Group>
      <div data-slot="supporting-text" className={s.supporting()}>
        <div role="alert" className="contents">
          <FieldError>{errorMessage}</FieldError>
        </div>
        {supportingText && (
          <Text slot="description" className="group-data-invalid/tf:hidden">
            {supportingText}
          </Text>
        )}
      </div>
      {children}
    </>
  );
}

/**
 * What the menu shows instead of options. It opens on an empty collection now
 * (see the note at the top), so it has to say why it is empty: the field is
 * still waiting for its options, or the filter matched none of them.
 */
function EmptyOptions({ className }: { className: string }) {
  const state = useContext(ComboBoxStateContext);
  const filtering = (state?.inputValue ?? "") !== "";
  return (
    <div data-slot="combo-box-empty" className={className}>
      {filtering ? "No matches" : "No options"}
    </div>
  );
}

/** An option row — the same `MenuItem`-backed row as `SelectItem`. */
export const ComboBoxItem = SelectItem;
export type { SelectItemProps as ComboBoxItemProps } from "./Select";
export type { ComboBoxRenderProps };

export default ComboBox;
