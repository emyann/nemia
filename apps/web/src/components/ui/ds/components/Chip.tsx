"use client";

import {
  glideBounce,
  GlideChildren,
  GlidePart,
  GlideSet,
  useGliding,
} from "../glide";
import { pressArea, pressMotion } from "../motion";
import { extendRecipe, type RecipeExtension } from "../recipe";
import { useRecipe } from "../recipes-provider";
import { focusRing, tv } from "../utils";
import {
  Button,
  type ButtonProps,
  type ButtonRenderProps,
  Link,
  type LinkProps,
  ToggleButton,
  ToggleButtonGroup,
  type ToggleButtonGroupProps,
  type ToggleButtonProps,
  composeRenderProps,
} from "react-aria-components";
import {
  type ComponentProps,
  createContext,
  type FocusEventHandler,
  type ReactNode,
  type JSX,
  type Ref,
  useId,
} from "react";
import {
  CheckIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  type IconComponent,
  XIcon,
} from "../icons";
import { Label } from "../primitives/Typography";

const chipPart = [
  focusRing(),
  "group/part relative flex h-full items-center rounded-[inherit] [corner-shape:inherit] text-inherit -outline-offset-2 [--press-outline:0px]",
  pressArea.box,
].join(" ");

/**
 * Material's chip, as a recipe: its parts (`slots`), and what each `variant`
 * makes of them. It is the one drawn where neither `ChipRecipeContext` nor
 * `RecipesProvider` gives one; a project's own is `extendChipRecipe`.
 */
export const chipRecipe = tv({
  slots: {
    base: [
      focusRing(),
      "group/chip h-8 min-w-0 rounded-shape-small border [--press-outline:1px] border-outline-variant inline-flex items-center relative",
      pressMotion.colorsTime,
      pressArea.box,
    ],
    // The row clips what does not fit, and not the root: the root would cut
    // the area that keeps a press as the chip dips. A pixel wider than its
    // content on each side, or it shaves the last letter.
    row: "relative -mx-px flex h-full min-w-0 items-center overflow-hidden px-px",
    stateLayer: [
      // `corner-shape` is not inherited as a radius is: the layer takes it too.
      "absolute inset-0 rounded-[inherit] [corner-shape:inherit] transition motion-reduce:transition-none pointer-events-none",
      "opacity-0 group-hover/chip:state-opacity-hover group-data-focus-visible/chip:state-opacity-focus group-data-pressed/chip:state-opacity-pressed group-data-dragging/chip:state-opacity-dragged",
    ],
    label: "grow text-inherit",
    icon: "px-2",
    // The check of a selected filter chip, in the place of its icon.
    checkIcon: "px-2",
    // A filter chip's chevron, a removable chip's cross.
    trailingIcon: "px-2",
    // The two buttons of a chip that is pressed and removed. Each draws its
    // own state layer and focus ring, and dips by itself inside the outline,
    // which stays still and clips.
    action: chipPart,
    remove: `${chipPart} px-2`,
    partLayer: [
      "pointer-events-none absolute inset-0 opacity-0 transition motion-reduce:transition-none",
      "group-hover/part:state-opacity-hover group-data-focus-visible/part:state-opacity-focus group-data-pressed/part:state-opacity-pressed",
    ],
  },
  variants: {
    variant: {
      assist: {
        base: "bg-surface-container-low text-on-surface",
        icon: "text-primary",
        stateLayer: "bg-on-surface",
      },
      filter: {
        base: "bg-surface-container-low text-on-surface-variant",
        icon: "text-on-surface-variant",
        trailingIcon: "text-on-surface-variant",
        stateLayer: "bg-on-surface-variant",
      },
      input: {
        base: "bg-surface-container-low text-on-surface-variant hover:bg-secondary-container hover:text-on-secondary-container hover:border-on-secondary-container focus:bg-secondary-container focus:text-on-secondary-container focus:border-on-secondary-container",
        icon: "text-on-surface-variant group-hover:text-on-secondary-container group-focus:text-on-secondary-container",
        trailingIcon:
          "text-on-surface-variant group-hover:text-on-secondary-container group-focus:text-on-secondary-container",
        remove:
          "text-on-surface-variant group-hover:text-on-secondary-container group-focus:text-on-secondary-container",
        stateLayer: "bg-on-surface-variant",
        partLayer: "bg-on-secondary-container",
      },
    },
    // What a press does to the chip, or to the one of its two buttons that is
    // pressed. `dip` is the kit's 97 % (`DESIGN.md`, "Motion"), with the
    // growth of the `::before` that keeps the press under the pointer
    // (`motion.ts`, `pressArea`); `none` leaves it still.
    press: {
      dip: {
        base: `${pressMotion.dip} ${pressArea.target}`,
        action: `${pressMotion.alone} ${pressArea.target}`,
        remove: `${pressMotion.alone} ${pressArea.target}`,
      },
      none: {},
    },
    // A filter chip is `unselected` or `selected`; the others are `none`.
    selection: {
      none: {},
      unselected: {},
      selected: {},
    },
    // The check of a selected filter chip counts as a leading icon.
    hasLeadingIcon: {
      true: { base: "pl-0" },
      false: { base: "pl-4" },
    },
    hasTrailingIcon: {
      true: { base: "pr-0" },
      false: { base: "pr-4" },
    },
    // An input chip that is pressed and removed, by two buttons in one outline.
    hasTwoActions: {
      true: {},
      false: {},
    },
    isDisabled: {
      true: {},
      false: {},
    },
  },
  // In this order, since a later rule wins: disabled, selected, the two.
  compoundVariants: [
    {
      isDisabled: true,
      class: { base: "border-on-surface/12 text-on-surface/38 bg-on-surface/12" },
    },
    {
      isDisabled: true,
      variant: "input",
      class: {
        icon: "text-on-surface/38",
        trailingIcon: "text-on-surface/38",
        remove: "text-on-surface/38",
      },
    },
    {
      variant: "filter",
      selection: "selected",
      class: {
        base: "border-secondary-container border-0 [--press-outline:0px] text-on-secondary-container bg-secondary-container",
        checkIcon: "text-on-secondary-container",
      },
    },
    {
      isDisabled: true,
      variant: "filter",
      selection: "selected",
      class: { base: "bg-on-surface/12" },
    },
    { hasTwoActions: true, class: { base: "overflow-hidden before:content-none" } },
    {
      hasTwoActions: true,
      isDisabled: false,
      variant: "input",
      class: {
        base: "focus-within:border-on-secondary-container focus-within:bg-secondary-container focus-within:text-on-secondary-container",
      },
    },
    // The chip's own 16dp is the button's, so its focus ring and its state
    // layer reach the chip's edge.
    { hasTwoActions: true, hasLeadingIcon: false, class: { action: "-ml-4 pl-4" } },
  ],
  defaultVariants: {
    variant: "assist",
    press: "dip",
    selection: "none",
    hasLeadingIcon: false,
    hasTrailingIcon: false,
    hasTwoActions: false,
    isDisabled: false,
  },
});

/** The type of a chip recipe: Material's, or a project's extension of it. */
export type ChipRecipe = typeof chipRecipe;

/** The parts of a chip, each a slot of its recipe. */
type ChipPart =
  | "row"
  | "stateLayer"
  | "label"
  | "icon"
  | "checkIcon"
  | "trailingIcon"
  | "action"
  | "remove"
  | "partLayer";
type ChipSelection = "none" | "unselected" | "selected";

/** What a project adds to a chip's recipe, or puts in place of a value of it:
 *  `RecipeExtension` says what each part does. */
export type ChipRecipeExtension = RecipeExtension<
  "base" | ChipPart,
  { variant: "assist" | "filter" | "input"; press: "dip" | "none" },
  {
    selection?: ChipSelection | ChipSelection[];
    hasLeadingIcon?: boolean;
    hasTrailingIcon?: boolean;
    hasTwoActions?: boolean;
    isDisabled?: boolean;
  },
  { press: "dip" | "none" }
>;

declare module "../recipes-provider" {
  interface Recipes {
    chip: ChipRecipe;
    chipGroup: ChipGroupRecipe;
  }
}

/**
 * A project's chip: a recipe (Material's unless another is given) with the
 * project's values in place of those of the same name. Given to
 * `RecipesProvider` as `chip`, every chip under it is drawn with it.
 *
 *   const chip = extendChipRecipe({
 *     // Every chip's corners: the state layer and the two buttons of a
 *     // removable chip take them too.
 *     slots: { base: "rounded-none rounded-tr-[8px] rounded-bl-[8px] [corner-shape:bevel]" },
 *     variants: {
 *       variant: { filter: { base: "bg-transparent text-on-surface", stateLayer: "bg-on-surface" } },
 *     },
 *     compoundVariants: [
 *       { variant: "filter", selection: "selected", class: { base: "bg-tertiary text-on-tertiary" } },
 *     ],
 *     defaultVariants: { press: "none" },
 *   });
 *
 * The three variants keep their names, and take no other: each is another
 * element with another behaviour, so there is no name to add. A `filter` of
 * the project's keeps none of Material's rules for it, its selected colours
 * included, and says them with a rule, as above. The padding beside an icon
 * or a check, and the look of a disabled chip's box, are rules that stay.
 */
export function extendChipRecipe(
  extension: ChipRecipeExtension,
  from: ChipRecipe = chipRecipe,
): ChipRecipe {
  return extendRecipe("Chip", from, extension);
}

/** A recipe for the chips under it alone. It wins over `RecipesProvider`, the
    usual way, wherever each one sits; empty where none is given. */
export const ChipRecipeContext = createContext<ChipRecipe | null>(null);

const useChipRecipe = () => useRecipe("chip", ChipRecipeContext, chipRecipe);

type BaseChipProps = {
  children: ReactNode;
  /** Classes for the named parts. */
  classNames?: Partial<Record<ChipPart, string>>;
};

/** The interaction states an assist chip's styles read — common to React
 *  Aria's `Button` and `Link` render props, so one `className` fits both. */
type AssistChipRenderProps = Pick<
  ButtonRenderProps,
  "isHovered" | "isPressed" | "isFocused" | "isFocusVisible" | "isDisabled"
>;

type AssistChipProps = BaseChipProps &
  Omit<ButtonProps, "children" | "className"> &
  Pick<LinkProps, "href" | "target" | "rel" | "routerOptions" | "download"> & {
    variant?: "assist";
    icon?: IconComponent;
    className?: string | ((renderProps: AssistChipRenderProps) => string);
  };

type FilterChipProps = BaseChipProps &
  Omit<ToggleButtonProps, "children"> & {
    variant: "filter";
    icon?: IconComponent;
    hasTrailingIcon?: boolean;
  };

type InputChipProps = BaseChipProps &
  Omit<ButtonProps, "children"> & {
    variant: "input";
    icon?: IconComponent;
    /** Makes the chip removable: it draws the remove icon. With no `onPress`
     *  the whole chip is the remove control, named "Remove <its text>"; with
     *  one, the icon is a second button of that name beside the chip's own.
     *  Either way Backspace or Delete on the chip removes it. */
    onRemove?: () => void;
    /** The word before the chip's text in the remove control's name.
     *  Default `"Remove"`: pass the word of the page's language. */
    removeLabel?: string;
  };

type ChipProps = AssistChipProps | FilterChipProps | InputChipProps;

/**
 * MD3 chips — assist (`Button`), filter (`ToggleButton`) and input
 * (`Button` + remove action) in one component keyed by `variant`. Filter
 * chips group into a `ChipGroup` (single or multi-select set), other chips
 * into a `ChipSet`.
 *
 *   <ChipGroup label="Days" selectionMode="multiple">
 *     <Chip id="mon" variant="filter">Mon</Chip>
 *   </ChipGroup>
 *
 * An input chip with `onRemove` is removable, by Material's accessibility
 * page. Alone, the whole chip is one button named "Remove <its text>": a
 * press, Space or Enter removes it. With an `onPress` of its own it is two
 * buttons, the chip's and "Remove <its text>". Backspace or Delete on either
 * removes it too. `removeLabel` is the word "Remove", for another language.
 *
 *   <Chip variant="input" onRemove={() => remove(tag)}>{tag}</Chip>
 *
 * The chip that is removed held the focus: move it, to the next chip or to
 * the field the chips belong to. A `ChipSet` around input chips makes the
 * others glide into its place. In the two-button form the chip is a
 * `span` around the two: `className` is a string there, and every other
 * prop (`id`, `aria-label`, a ref) is the first button's.
 *
 * Spec: https://m3.material.io/components/chips/{overview,specs,guidelines,accessibility}
 * — 32dp container, 8dp corners, 18dp icons, 16dp padding (8dp next to an
 * icon), secondary-container when selected with a leading check.
 * Deviations: the container is the hit area (32dp, no 48dp expansion — the
 * a11y page only asks not to go *below* the default); a pressed chip dips to
 * 97 % (`DESIGN.md`, "Motion"), and of a chip with two buttons, the one that
 * is pressed; the outline uses
 * `outline-variant` (the spec's default) rather than the `outline` role the
 * a11y page offers as one way to signal interactivity — use a labelled
 * `ChipGroup` for that instead. Of the overview's four variants the kit
 * has three: there is no *suggestion* chip (an assist chip is the nearest),
 * and no elevated configuration — chips stay at the default level 0.
 *
 * The look is a recipe (`chipRecipe`): a project changes a part, a variant's
 * colours, or turns the dip off, with `extendChipRecipe` and
 * `RecipesProvider`. Parts, each with its key in `classNames`: `row`
 * (`data-slot="chip-row"`), `stateLayer` (`state-layer`), `label`
 * (`chip-label`), `icon` (`chip-icon`), `checkIcon` (`chip-check-icon`),
 * `trailingIcon` (`chip-trailing-icon`), and of a chip with two buttons
 * `action` (`chip-action`), `remove` (`chip-remove`) and `partLayer` (their
 * `state-layer`).
 */
function Chip(props: ChipProps): JSX.Element | null {
  switch (props.variant) {
    case "filter":
      return <FilterChip {...props} />;
    case "input":
      return <InputChip {...props} />;
    case "assist":
    default:
      return <AssistChip {...props} />;
  }
}

export default Chip;

/**
 * Assist chip. With `href` it is a React Aria `Link` (a real `<a>`, routed
 * through the app's router provider) with the same anatomy and states —
 * MD3's assist chips may open a destination ("Directions", "Edit") as well
 * as run an action.
 */
function AssistChip({
  className,
  classNames,
  children,
  icon: Icon,
  href,
  target,
  rel,
  routerOptions,
  download,
  ...buttonProps
}: AssistChipProps) {
  const recipe = useChipRecipe();
  const button = useGliding("button", buttonProps.render);
  // React Aria draws a disabled link as a span.
  const link = useGliding(
    buttonProps.isDisabled ? "span" : "a",
  ) as LinkProps["render"];
  const baseStyles = composeRenderProps(
    className,
    (className, renderProps: AssistChipRenderProps) =>
      recipe({
        variant: "assist",
        hasLeadingIcon: !!Icon,
        isDisabled: renderProps.isDisabled,
      }).base({ className }),
  );

  const content = ({ isDisabled }: { isDisabled: boolean }) => {
    const parts = recipe({ variant: "assist", hasLeadingIcon: !!Icon, isDisabled });
    return (
      <>
        <div
          data-slot="state-layer"
          className={parts.stateLayer({ className: classNames?.stateLayer })}
        />
        <div data-slot="chip-row" className={parts.row({ className: classNames?.row })}>
          {Icon && (
            <div data-slot="chip-icon" className={parts.icon({ className: classNames?.icon })}>
              <Icon size={18} />
            </div>
          )}
          <Label
            data-slot="chip-label"
            className={parts.label({ className: classNames?.label })}
            size="large"
            component="span"
          >
            {children}
          </Label>
        </div>
      </>
    );
  };

  if (href !== undefined) {
    const { isDisabled, onPress, onPressStart, onPressEnd, onPressChange } =
      buttonProps;
    return (
      <Link
        data-slot="chip"
        data-variant="assist"
        href={href}
        target={target}
        rel={rel}
        routerOptions={routerOptions}
        download={download}
        isDisabled={isDisabled}
        onPress={onPress}
        onPressStart={onPressStart}
        onPressEnd={onPressEnd}
        onPressChange={onPressChange}
        className={baseStyles}
        render={link}
      >
        {({ isDisabled }) => content({ isDisabled })}
      </Link>
    );
  }

  return (
    <Button
      data-slot="chip"
      data-variant="assist"
      {...buttonProps}
      className={baseStyles}
      render={button}
    >
      {({ isDisabled }) => content({ isDisabled })}
    </Button>
  );
}

function FilterChip(props: FilterChipProps) {
  const {
    className,
    classNames,
    children,
    icon: Icon,
    hasTrailingIcon,
    ...toggleButtonProps
  } = props;
  const recipe = useChipRecipe();
  const render = useGliding("button", toggleButtonProps.render);
  const partsOf = (isSelected: boolean, isDisabled: boolean) =>
    recipe({
      variant: "filter",
      selection: isSelected ? "selected" : "unselected",
      hasLeadingIcon: isSelected || !!Icon,
      hasTrailingIcon: !!hasTrailingIcon,
      isDisabled,
    });

  return (
    <ToggleButton
      data-slot="chip"
      data-variant="filter"
      {...toggleButtonProps}
      className={composeRenderProps(className, (className, { isSelected, isDisabled }) =>
        partsOf(isSelected, isDisabled).base({ className }),
      )}
      render={render}
    >
      {({ isSelected, isPressed, isDisabled }) => {
        const parts = partsOf(isSelected, isDisabled);
        const Chevron = isPressed ? ChevronUpIcon : ChevronDownIcon;
        return (
          <>
            <div
              data-slot="state-layer"
              className={parts.stateLayer({ className: classNames?.stateLayer })}
            />
            <div data-slot="chip-row" className={parts.row({ className: classNames?.row })}>
              {isSelected ? (
                <div
                  data-slot="chip-check-icon"
                  className={parts.checkIcon({ className: classNames?.checkIcon })}
                >
                  <CheckIcon size={18} />
                </div>
              ) : Icon ? (
                <div data-slot="chip-icon" className={parts.icon({ className: classNames?.icon })}>
                  <Icon size={18} />
                </div>
              ) : null}
              <Label
                data-slot="chip-label"
                className={parts.label({ className: classNames?.label })}
                size="large"
                component="span"
              >
                {children}
              </Label>
              {hasTrailingIcon && (
                <div
                  data-slot="chip-trailing-icon"
                  className={parts.trailingIcon({ className: classNames?.trailingIcon })}
                >
                  <Chevron size={18} />
                </div>
              )}
            </div>
          </>
        );
      }}
    </ToggleButton>
  );
}

function InputChip({
  className,
  classNames,
  children,
  icon: Icon,
  onRemove,
  removeLabel = "Remove",
  ...buttonProps
}: InputChipProps) {
  const recipe = useChipRecipe();
  const partsOf = (isDisabled: boolean | undefined, hasTwoActions: boolean) =>
    recipe({
      variant: "input",
      hasLeadingIcon: !!Icon,
      hasTrailingIcon: !!onRemove,
      hasTwoActions,
      isDisabled: !!isDisabled,
    });
  const id = useId();
  const labelId = `${id}-label`;
  const removeId = `${id}-remove`;
  const render = useGliding("button", buttonProps.render);
  // Material: "Remove {chip content}". The name is the word, then the
  // chip's own text wherever it is drawn, so content that is not a string
  // is still said.
  const removeName = {
    id: removeId,
    "aria-label": removeLabel,
    "aria-labelledby": `${removeId} ${labelId}`,
  };
  // Material: Backspace or Delete removes the focused input chip.
  const removeByKey = onRemove
    ? (e: {
        key: string;
        preventDefault: () => void;
        continuePropagation: () => void;
      }) => {
        if (e.key === "Backspace" || e.key === "Delete") {
          e.preventDefault();
          onRemove();
        } else {
          e.continuePropagation();
        }
      }
    : undefined;

  const content = (parts: ReturnType<ChipRecipe>) => (
    <>
      {Icon && (
        <div data-slot="chip-icon" className={parts.icon({ className: classNames?.icon })}>
          <Icon size={18} />
        </div>
      )}
      <Label
        id={labelId}
        data-slot="chip-label"
        className={parts.label({ className: classNames?.label })}
        size="large"
        component="span"
      >
        {children}
      </Label>
    </>
  );

  // A chip that is also pressed has two actions, and Material asks for two
  // focusable elements: the chip's own, then its remove button.
  if (onRemove && buttonProps.onPress) {
    const { isDisabled } = buttonProps;
    const parts = partsOf(isDisabled, true);
    const layer = (
      <span
        data-slot="state-layer"
        className={parts.partLayer({ className: classNames?.partLayer })}
      />
    );
    return (
      <GlidePart
        tag="span"
        data-slot="chip"
        data-variant="input"
        data-disabled={isDisabled || undefined}
        className={parts.base({
          className: typeof className === "string" ? className : undefined,
        })}
      >
        <Button
          {...buttonProps}
          data-slot="chip-action"
          onKeyDown={removeByKey}
          className={parts.action({ className: classNames?.action })}
        >
          {layer}
          {content(parts)}
        </Button>
        <Button
          {...removeName}
          data-slot="chip-remove"
          isDisabled={isDisabled}
          onPress={onRemove}
          onKeyDown={removeByKey}
          className={parts.remove({ className: classNames?.remove })}
        >
          {layer}
          <XIcon size={18} />
        </Button>
      </GlidePart>
    );
  }

  const baseStyles = composeRenderProps(className, (className, { isDisabled }) =>
    partsOf(isDisabled, false).base({ className }),
  );

  // With no action of its own, a removable chip is one focusable element:
  // pressing it removes it, and it is named for that.
  return (
    <Button
      data-slot="chip"
      data-variant="input"
      {...buttonProps}
      // After the chip's own props: an `onPress` left undefined must not
      // take the remove away.
      {...(onRemove
        ? {
            onPress: onRemove,
            onKeyDown: removeByKey,
            ...(buttonProps["aria-label"] || buttonProps["aria-labelledby"]
              ? {}
              : removeName),
          }
        : {})}
      className={baseStyles}
      render={render}
    >
      {({ isDisabled }) => {
        const parts = partsOf(isDisabled, false);
        return (
          <>
            <div
              data-slot="state-layer"
              className={parts.stateLayer({ className: classNames?.stateLayer })}
            />
            <div data-slot="chip-row" className={parts.row({ className: classNames?.row })}>
              {content(parts)}
              {onRemove && (
                <div
                  data-slot="chip-trailing-icon"
                  className={parts.trailingIcon({ className: classNames?.trailingIcon })}
                >
                  <XIcon size={18} />
                </div>
              )}
            </div>
          </>
        );
      }}
    </Button>
  );
}

/**
 * Material's set of chips, as a recipe: a `ChipGroup`'s parts, and the `row` a
 * `ChipSet` draws its chips in too. It has no axis: a project changes its
 * parts, with `extendChipGroupRecipe`.
 */
export const chipGroupRecipe = tv({
  slots: {
    base: "flex min-w-0 flex-col gap-2",
    label: "text-title-small font-title-small text-on-surface",
    row: `gap-2 ${glideBounce}`,
    // The strip that scrolls. It clips, so a removed chip holds none of its
    // width: a row scrolled to its end is shorter at once, and the others
    // glide once, not again when the chip has faded. Its padding is the room
    // of a focus ring, which the scrolling would cut.
    strip: "relative flex w-max min-w-full gap-2 overflow-clip p-1.5",
    message: "text-body-small font-body-small text-on-surface-variant",
  },
  variants: {
    // The rows of a set, against which a chip that leaves is placed.
    //
    // They clip sideways, so a chip that bounces past the edge gives a page that
    // scrolls nothing to scroll; but not while a chip shows its focus ring, which
    // is drawn outside it and would be cut. A clip margin does not help: Chromium
    // ignores it for a clip on one axis, and for two what it lets out is scrolled.
    //
    // Downwards nothing is clipped, on purpose. A chip that was alone on its row
    // fades below the set, and others come up from there: a clip would hide both.
    // A box that scrolls and just fits the set can be scrolled for that moment.
    isScrollable: {
      true: { row: "-m-1.5 overflow-x-auto" },
      false: { row: "relative flex flex-wrap not-has-data-focus-visible:overflow-x-clip" },
    },
    orientation: {
      horizontal: {},
      vertical: { strip: "flex-col items-start" },
    },
    isDisabled: {
      true: { label: "text-on-surface/38", message: "text-on-surface/38" },
      false: {},
    },
    // The message is an error's.
    isError: {
      true: { message: "text-error" },
      false: {},
    },
  },
  compoundVariants: [
    { isScrollable: false, orientation: "vertical", class: { row: "flex-col items-start" } },
  ],
  defaultVariants: {
    isScrollable: false,
    orientation: "horizontal",
    isDisabled: false,
    isError: false,
  },
});

/** The type of a chip group's recipe: Material's, or a project's extension of it. */
export type ChipGroupRecipe = typeof chipGroupRecipe;

type ChipGroupPart = "label" | "row" | "strip" | "message";

/** What a project adds to a chip group's recipe: classes for its parts, and
 *  rules for its states. `RecipeExtension` says what each does. */
export type ChipGroupRecipeExtension = RecipeExtension<
  "base" | ChipGroupPart,
  Record<never, never>,
  {
    isScrollable?: boolean;
    orientation?: "horizontal" | "vertical";
    isDisabled?: boolean;
    isError?: boolean;
  }
>;

/**
 * A project's chip group: a recipe (Material's unless another is given) with
 * the project's classes added to its parts. Given to `RecipesProvider` as
 * `chipGroup`, every `ChipGroup` under it is drawn with it, and every
 * `ChipSet` takes its `row`.
 *
 *   const chipGroup = extendChipGroupRecipe({ slots: { label: "uppercase", row: "gap-1" } });
 */
export function extendChipGroupRecipe(
  extension: ChipGroupRecipeExtension,
  from: ChipGroupRecipe = chipGroupRecipe,
): ChipGroupRecipe {
  return extendRecipe("ChipGroup", from, extension);
}

/** A recipe for the chip groups and sets under it alone. It wins over
    `RecipesProvider`, the usual way; empty where none is given. */
export const ChipGroupRecipeContext = createContext<ChipGroupRecipe | null>(null);

const useChipGroupRecipe = () =>
  useRecipe("chipGroup", ChipGroupRecipeContext, chipGroupRecipe);

export type ChipSetProps = ComponentProps<"div">;

/**
 * Chips that are not a selection: the input chips of a field, a few assist
 * chips. They wrap onto new rows with 8dp gaps and make room for each other
 * as a `ChipGroup`'s do. Filter chips go in a `ChipGroup`.
 *
 *   <ChipSet role="group" aria-label="Guests">
 *     {guests.map((guest) => (
 *       <Chip key={guest.id} variant="input" onRemove={() => remove(guest)}>
 *         {guest.name}
 *       </Chip>
 *     ))}
 *   </ChipSet>
 *
 * The chips are its direct children, each with a `key`: only then does one
 * that is removed fade as it leaves. It stays on the page for that time,
 * `inert`: pass over it when you look for the chip to give the focus to
 * (`[data-slot=chip]:not([inert])`).
 */
export function ChipSet({ children, className, ...props }: ChipSetProps) {
  const recipe = useChipGroupRecipe();
  return (
    <GlideSet
      data-slot="chip-set"
      {...props}
      className={recipe().row({ className })}
    >
      <GlideChildren>{children}</GlideChildren>
    </GlideSet>
  );
}

export type ChipGroupProps = Omit<
  ToggleButtonGroupProps,
  "className" | "children"
> & {
  /** Visible label — the spec's preferred way to show a chip set is interactive. */
  label?: string;
  supportingText?: ReactNode;
  errorMessage?: string;
  isInvalid?: boolean;
  /** Fires when focus leaves any chip in the set (form "touched" tracking). */
  onBlur?: FocusEventHandler<HTMLDivElement>;
  /** One row that scrolls sideways where the chips do not fit, in place of
   *  wrapping onto more rows: a filter row on a phone. Material's
   *  guidelines: "Chip sets can be scrolled horizontally", and past two
   *  rows of wrapping they ask for it. */
  isScrollable?: boolean;
  /** The group's element: to scroll it into view, or to find a chip in it
   *  and give it the focus. */
  ref?: Ref<HTMLDivElement>;
  children?: ReactNode;
  className?: string;
  /** Classes for the named parts. */
  classNames?: Partial<Record<ChipGroupPart, string>>;
};

/**
 * A set of filter chips with one shared selection (React Aria
 * `ToggleButtonGroup`): `selectionMode="multiple"` renders a `toolbar` of
 * `aria-pressed` buttons, `"single"` a `radiogroup` — arrow keys move
 * between chips either way, as the a11y page asks. Chips wrap onto new rows
 * with 8dp gaps; the group is labelled and described for assistive
 * technology, and `errorMessage` replaces `supportingText` when invalid.
 *
 * When a chip is added, removed or widens as it is selected, the others glide
 * to their new place, with the theme's small bounce, and a removed one fades
 * out, `inert`, over 200 ms (`DESIGN.md`, "Motion"). The chips are its direct
 * children, each with a `key`. A `render` of your own replaces the row, and
 * its chips do not glide.
 *
 * Its look is a recipe (`chipGroupRecipe`, `extendChipGroupRecipe`). Parts,
 * each with its key in `classNames`: `label` (`chip-group-label`), `row`
 * (`chip-group-row`), `strip` (`chip-group-strip`, what scrolls) and
 * `message` (`chip-group-message`).
 */
export function ChipGroup({
  label,
  supportingText,
  errorMessage,
  isInvalid = false,
  isDisabled = false,
  onBlur,
  isScrollable = false,
  ref,
  children,
  className,
  classNames,
  ...props
}: ChipGroupProps) {
  const labelId = useId();
  const messageId = useId();
  const showError = isInvalid && !!errorMessage;
  const message = showError ? errorMessage : supportingText;
  const parts = useChipGroupRecipe()({
    isScrollable,
    orientation: props.orientation ?? "horizontal",
    isDisabled,
    isError: showError,
  });

  return (
    <div
      data-slot="chip-group"
      data-invalid={isInvalid || undefined}
      data-disabled={isDisabled || undefined}
      onBlur={onBlur}
      ref={ref}
      className={parts.base({ className })}
    >
      {label && (
        <span
          id={labelId}
          data-slot="chip-group-label"
          className={parts.label({ className: classNames?.label })}
        >
          {label}
        </span>
      )}
      <ToggleButtonGroup
        data-slot="chip-group-row"
        aria-labelledby={label ? labelId : undefined}
        aria-describedby={message ? messageId : undefined}
        {...props}
        isDisabled={isDisabled}
        render={props.render ?? ((row) => <GlideSet {...row} />)}
        className={parts.row({ className: classNames?.row })}
      >
        {isScrollable ? (
          <div
            data-slot="chip-group-strip"
            className={parts.strip({ className: classNames?.strip })}
          >
            <GlideChildren>{children}</GlideChildren>
          </div>
        ) : (
          <GlideChildren>{children}</GlideChildren>
        )}
      </ToggleButtonGroup>
      {message && (
        <span
          id={messageId}
          role={showError ? "alert" : undefined}
          data-slot="chip-group-message"
          className={parts.message({ className: classNames?.message })}
        >
          {message}
        </span>
      )}
    </div>
  );
}
