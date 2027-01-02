"use client";

import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  Button,
  Disclosure as AriaDisclosure,
  DisclosureGroup as AriaDisclosureGroup,
  DisclosurePanel as AriaDisclosurePanel,
  DisclosureStateContext,
  Heading,
  type DisclosureGroupProps as AriaDisclosureGroupProps,
  type DisclosurePanelProps as AriaDisclosurePanelProps,
  type DisclosureProps as AriaDisclosureProps,
} from "react-aria-components";

import { ChevronDownIcon, renderIcon, type IconProp } from "../icons";
import { configOf, extendRecipe, type RecipeExtension, sayUnknownNames } from "../recipe";
import { useRecipe } from "../recipes-provider";
import { composeTailwindRenderProps } from "../render-props";
import { cn, focusRing, tv } from "../utils";

/* -------------------------------------------------------------------------
   The recipe
   ---------------------------------------------------------------------- */

/**
 * The kit's disclosure and its group, as one recipe: their parts (`slots`) and
 * the values of `variant`. It is the one drawn where neither
 * `DisclosureRecipeContext` nor `RecipesProvider` gives one; a project's own is
 * `extendDisclosureRecipe`.
 */
export const disclosureRecipe = tv({
  slots: {
    group: "w-full",
    base: "group/disclosure w-full",
    header: "m-0",
    trigger: [
      focusRing(),
      "group/disclosure-trigger relative isolate flex w-full items-center gap-4",
      "min-h-14 px-4 py-2 text-start",
      "cursor-pointer outline-none disabled:cursor-default",
    ],
    stateLayer:
      "pointer-events-none absolute inset-0 -z-10 rounded-[inherit] [corner-shape:inherit] bg-on-surface opacity-0 transition-opacity motion-reduce:transition-none duration-short-4 group-hover/disclosure-trigger:state-opacity-hover group-data-focus-visible/disclosure-trigger:state-opacity-focus group-data-pressed/disclosure-trigger:state-opacity-pressed group-disabled/disclosure-trigger:opacity-0",
    leadingIcon:
      "size-6 shrink-0 text-on-surface-variant group-disabled/disclosure-trigger:text-on-surface/38",
    label:
      "min-w-0 flex-1 text-title-medium font-title-medium text-on-surface group-disabled/disclosure-trigger:text-on-surface/38",
    indicator: [
      "size-6 shrink-0 text-on-surface-variant",
      "transition-transform motion-reduce:transition-none duration-medium-1 ease-standard",
      "group-data-expanded/disclosure:rotate-180",
      "group-disabled/disclosure-trigger:text-on-surface/38",
    ],
    // It clips while it opens, while it closes and while it is closed, by its
    // own `aria-hidden`: one inside an open one is closed by itself. The clip
    // goes when the height's time has passed, and comes at once. `flow-root`
    // keeps the margins of what it holds inside it, clipped or not.
    panel: [
      "flow-root h-(--disclosure-panel-height) overflow-visible aria-hidden:overflow-clip",
      "motion-safe:transition-[height,overflow] motion-safe:transition-discrete motion-safe:ease-standard",
      "motion-safe:duration-[var(--md3-duration-medium-2),0s] motion-safe:delay-[0s,var(--md3-duration-medium-2)] motion-safe:aria-hidden:delay-0",
    ],
    panelContent: "px-4 pt-1 pb-4 text-body-medium font-body-medium text-on-surface-variant",
  },
  variants: {
    variant: {
      // Rows on the surface they sit on, separated by hairlines — the list
      // reading, and what a group of related questions wants.
      plain: {
        group: "divide-y divide-outline-variant",
        trigger: "rounded-shape-extra-small",
      },
      // Each section in its own box — the card reading, for sections that are
      // not a single list.
      outlined: {
        group: "flex flex-col gap-2",
        base: "rounded-shape-medium border border-outline-variant overflow-hidden",
        // The box clips: the ring is drawn inside the row.
        trigger: "rounded-none -outline-offset-3",
      },
    },
  },
  defaultVariants: { variant: "plain" },
});

/** The names `variant` takes: the kit's two. A project that adds one to its
 *  recipe adds its name here (`extendDisclosureRecipe` shows how). */
export interface DisclosureVariants {
  plain: true;
  outlined: true;
}

type DisclosureVariant = keyof DisclosureVariants;
type TriggerPart = "stateLayer" | "leadingIcon" | "label" | "indicator";

/** What the recipe is called with, where a name may be a project's own. */
type Look = Parameters<DisclosureRecipe>[0];

/** The type of a disclosure's recipe: the kit's, or a project's extension of it. */
export type DisclosureRecipe = typeof disclosureRecipe;

/** What a project adds to a disclosure's recipe, or puts in place of a value of it:
 *  `RecipeExtension` says what each part does. */
export type DisclosureRecipeExtension = RecipeExtension<
  "group" | "base" | "header" | "trigger" | TriggerPart | "panel" | "panelContent",
  { variant: DisclosureVariant },
  object
>;

declare module "../recipes-provider" {
  interface Recipes {
    disclosure: DisclosureRecipe;
  }
}

/**
 * A project's disclosure: a recipe (the kit's unless another is given) with the
 * project's values added, or put in place of those of the same name. Given to
 * `RecipesProvider` as `disclosure`, every `Disclosure` and `DisclosureGroup`
 * under it is drawn with it.
 *
 *   const disclosure = extendDisclosureRecipe({
 *     slots: { stateLayer: "group-hover/disclosure-trigger:opacity-0" },
 *     variants: {
 *       variant: {
 *         tinted: {
 *           group: "flex flex-col gap-1",
 *           base: "bg-surface-container",
 *           trigger: "rounded-none -outline-offset-3",
 *           label: "text-primary",
 *         },
 *       },
 *     },
 *     defaultVariants: { variant: "tinted" },
 *   });
 *
 * A new name is said to TypeScript once, where the project keeps its types:
 *
 *   declare module "@/components/ui/ds/components/Disclosure" {
 *     interface DisclosureVariants { tinted: true }
 *   }
 *
 * A variant whose `base` clips (`overflow-hidden`) draws the ring inside its
 * trigger, with `-outline-offset-3` on the part `trigger`. A state's effect is
 * left out by the class that undoes it on the part `stateLayer`:
 * `group-hover/disclosure-trigger:`,
 * `group-data-focus-visible/disclosure-trigger:` and
 * `group-data-pressed/disclosure-trigger:`. How the panel opens is the kit's.
 */
export function extendDisclosureRecipe(
  extension: DisclosureRecipeExtension,
  from: DisclosureRecipe = disclosureRecipe,
): DisclosureRecipe {
  return extendRecipe("Disclosure", from, extension);
}

/** A recipe for what is under it alone. It wins over `RecipesProvider`, the
    usual way; empty where none is given. */
export const DisclosureRecipeContext = createContext<DisclosureRecipe | null>(null);

/** A `DisclosureGroup` styles the rows inside it, so every `Disclosure` in a
    group reads its variant from here instead of being told twice, and so do the
    parts of a `Disclosure`. Empty where none says one: it is then the
    recipe's default. */
const VariantContext = createContext<DisclosureVariant | undefined>(undefined);

/** The recipe drawn here, asked with `own`, else with the variant around it,
    else with its default. A group (`isRoot`) does not read what is around it:
    one inside another takes the default. */
function useDisclosure(own?: DisclosureVariant, isRoot = false) {
  const recipe = useRecipe("disclosure", DisclosureRecipeContext, disclosureRecipe);
  const around = useContext(VariantContext);
  sayUnknownNames("Disclosure", recipe, { variant: own });
  const variant =
    own ??
    (isRoot ? undefined : around) ??
    (configOf(recipe).defaultVariants.variant as DisclosureVariant);
  return { variant, s: recipe({ variant } as Look) };
}

/* -------------------------------------------------------------------------
   DisclosureGroup — the accordion
   ---------------------------------------------------------------------- */

export type DisclosureGroupProps = AriaDisclosureGroupProps & {
  /** `plain` separates rows with hairlines, `outlined` boxes each, or a name
      the project gave its recipe. Left out, it is the recipe's default:
      `plain` in the kit's. */
  variant?: DisclosureVariant;
  children: ReactNode;
};

/**
 * The accordion: React Aria's `DisclosureGroup` around `Disclosure`s. It
 * takes the group's expanded keys (`expandedKeys`, `defaultExpandedKeys`,
 * `onExpandedChange`), `allowsMultipleExpanded` (off by default, so opening
 * one section closes the one that was open) and `isDisabled`, and a
 * `variant` that every `Disclosure` inside reads unless it says its own:
 * `plain` rows separated by `outline-variant` hairlines, or `outlined`
 * boxes 8dp apart.
 *
 * Material 3 does not describe this component; `Disclosure` says what it is
 * built from instead.
 */
export function DisclosureGroup({
  variant: variantProp,
  className,
  children,
  ...props
}: DisclosureGroupProps) {
  const { variant, s } = useDisclosure(variantProp, true);

  return (
    <VariantContext.Provider value={variant}>
      <AriaDisclosureGroup
        data-slot="disclosure-group"
        data-variant={variant}
        {...props}
        className={composeTailwindRenderProps(className, s.group())}
      >
        {children}
      </AriaDisclosureGroup>
    </VariantContext.Provider>
  );
}

/* -------------------------------------------------------------------------
   Disclosure — one expandable section
   ---------------------------------------------------------------------- */

export type DisclosureProps = AriaDisclosureProps & {
  /** Overrides the variant a surrounding `DisclosureGroup` set. */
  variant?: DisclosureVariant;
  children: ReactNode;
};

/**
 * An expand/collapse section, and a group of them — what other systems call a
 * collapsible and an accordion. Behaviour is React Aria's `Disclosure` /
 * `DisclosureGroup`, so the trigger carries `aria-expanded` and
 * `aria-controls`, the panel is labelled by its trigger, Enter and Space
 * toggle it, and focus stays on the trigger.
 *
 *   <Disclosure>
 *     <DisclosureHeader>System requirements</DisclosureHeader>
 *     <DisclosurePanel>Details…</DisclosurePanel>
 *   </Disclosure>
 *
 *   <DisclosureGroup allowsMultipleExpanded defaultExpandedKeys={["a"]}>
 *     <Disclosure id="a"> … </Disclosure>
 *     <Disclosure id="b"> … </Disclosure>
 *   </DisclosureGroup>
 *
 * **Material 3 does not describe this component.** It has no page for it, so
 * there is no spec to cite.
 * M2 had an "expansion panel"; M3 dropped it and never replaced it, and
 * m3.material.io has no accordion, disclosure or expansion-panel entry —
 * `npm run md3 -- page …` will not find one. The anatomy here is therefore
 * assembled from MD3 parts rather than copied from a page, the same way
 * `Table` follows M2's data-table measurements on M3 roles:
 *
 * - the trigger is a **list row**: 56dp minimum height, 16dp side padding,
 *   `title-medium` label, `on-surface-variant` trailing icon
 *   (`https://m3.material.io/components/lists/specs`);
 * - it carries the standard **state layer** — `on-surface` at the
 *   `state-opacity-*` values — and the kit's `focusRing`, like every other
 *   pressable (`conventions.md`, "Interaction states");
 * - **`outline-variant` hairlines** separate the rows of a `plain` group, and
 *   box each row of an `outlined` one at `rounded-shape-medium`, which is the
 *   divider role and the card shape rather than anything invented here;
 * - the chevron turns 180° over `duration-medium-1` on `ease-standard`, and
 *   the panel's height transition runs `duration-medium-2` — MD3 motion
 *   tokens, no animation library.
 *
 * Deviations worth knowing: there is no MD3 "expanded" elevation change (the
 * spec has no opinion, and raising a row on expand fights the flat list it
 * lives in), and the panel animates height only where the reader allows
 * motion — React Aria measures the panel and publishes
 * `--disclosure-panel-height`, which is what the transition reads, and the
 * whole transition is behind `motion-safe:`. The panel clips only as it moves
 * and while it is closed: a menu, a ring or a shadow reaches out of an open
 * one. An `outlined` section still clips, at its rounded box.
 *
 * Its look is a recipe (`disclosureRecipe`), its group's, header's and panel's
 * too: a project adds a variant of its own, or changes the default, with
 * `extendDisclosureRecipe` and `RecipesProvider`. The parts: `group`
 * (`disclosure-group`), `base` (`disclosure`), `header` (`disclosure-header`),
 * `trigger` (`disclosure-trigger`), `panel` (`disclosure-panel`) and
 * `panelContent` (`disclosure-panel-content`), each reached by its own
 * component's `className`, `headerClassName` or `contentClassName`; and in the
 * trigger, by its `classNames`, `stateLayer` (`state-layer`), `leadingIcon` (the
 * icon itself, which carries no `data-slot`), `label` (`disclosure-label`) and
 * `indicator` (`disclosure-indicator`).
 */
export function Disclosure({
  variant: variantProp,
  className,
  children,
  ...props
}: DisclosureProps) {
  const { variant, s } = useDisclosure(variantProp);

  return (
    <VariantContext.Provider value={variant}>
      <AriaDisclosure
        data-slot="disclosure"
        data-variant={variant}
        {...props}
        className={composeTailwindRenderProps(className, s.base())}
      >
        {children}
      </AriaDisclosure>
    </VariantContext.Provider>
  );
}

/* -------------------------------------------------------------------------
   Trigger and header
   ---------------------------------------------------------------------- */

export type DisclosureTriggerProps = {
  children: ReactNode;
  /** Leading icon, before the label. */
  icon?: IconProp;
  /** The turning chevron. Off when the trigger draws its own affordance. */
  showIndicator?: boolean;
  /** Rendered after the label and before the chevron — a count, a `Tag`.
      Keep it non-interactive: this is the inside of a `<button>`. */
  trailing?: ReactNode;
  className?: string;
  /** Classes for the named parts. */
  classNames?: Partial<Record<TriggerPart, string>>;
};

/**
 * The pressable row. Use it directly when the header is not a heading — a
 * dashboard card's own title bar, say; otherwise prefer `DisclosureHeader`,
 * which wraps this in a `<Heading>` as the ARIA disclosure pattern asks.
 *
 * Its children end up inside a `<button>`, so they must not be interactive.
 */
export function DisclosureTrigger({
  children,
  icon,
  showIndicator = true,
  trailing,
  className,
  classNames,
}: DisclosureTriggerProps) {
  const { s } = useDisclosure();

  return (
    <Button
      slot="trigger"
      data-slot="disclosure-trigger"
      className={s.trigger({ className })}
    >
      <span
        data-slot="state-layer"
        className={s.stateLayer({ className: classNames?.stateLayer })}
      />
      {icon ? renderIcon(icon, 24, s.leadingIcon({ className: classNames?.leadingIcon })) : null}
      <span
        data-slot="disclosure-label"
        className={s.label({ className: classNames?.label })}
      >
        {children}
      </span>
      {trailing}
      {showIndicator ? (
        <ChevronDownIcon
          data-slot="disclosure-indicator"
          className={s.indicator({ className: classNames?.indicator })}
        />
      ) : null}
    </Button>
  );
}

export type DisclosureHeaderProps = DisclosureTriggerProps & {
  /** Heading level for the row, so the page's outline stays sane. Default 3. */
  level?: 1 | 2 | 3 | 4 | 5 | 6;
  /** Class for the `<Heading>`; `className` still styles the trigger. */
  headerClassName?: string;
};

/** A `<Heading>` whose only child is the trigger — the ARIA disclosure shape. */
export function DisclosureHeader({
  level = 3,
  headerClassName,
  ...props
}: DisclosureHeaderProps) {
  const { s } = useDisclosure();

  return (
    <Heading
      level={level}
      data-slot="disclosure-header"
      className={s.header({ className: headerClassName })}
    >
      <DisclosureTrigger {...props} />
    </Heading>
  );
}

/* -------------------------------------------------------------------------
   Panel
   ---------------------------------------------------------------------- */

export type DisclosurePanelProps = AriaDisclosurePanelProps & {
  /** Drop the panel's own 16dp padding when the content brings its own. */
  isUnstyled?: boolean;
  contentClassName?: string;
  /**
   * Takes the content off the page while the section is closed: it is mounted
   * as the section opens, and unmounted once it has closed. For content that
   * is heavy, or that must not run unseen. What it held is lost with it: what
   * was typed there, its fields in a form, and the browser's find in page,
   * which opens the section that holds the words. Default `false`: closed
   * content stays, hidden.
   */
  unmountOnClose?: boolean;
};

/** Whether a panel that unmounts its content (`isOn`) draws it: while the
    section is open and, after that, until React Aria marks the panel `hidden`,
    as the closing ends. */
function useMountedContent(isOn: boolean) {
  const isExpanded = useContext(DisclosureStateContext)?.isExpanded ?? true;
  const [isDrawn, setDrawn] = useState(isExpanded);
  // In the render that opens the panel, which React Aria then measures.
  if (isExpanded && !isDrawn) setDrawn(true);
  const content = useRef<HTMLDivElement>(null);
  const isClosing = isOn && isDrawn && !isExpanded;
  useEffect(() => {
    const panel = content.current?.parentElement;
    if (!isClosing || !panel) return;
    const look = () => {
      if (panel.hasAttribute("hidden")) setDrawn(false);
    };
    const observer = new MutationObserver(look);
    observer.observe(panel, { attributeFilter: ["hidden"] });
    // It may have closed already, where nothing moves.
    look();
    return () => observer.disconnect();
  }, [isClosing]);
  return { content, isDrawn: !isOn || isDrawn };
}

/**
 * The content of a `Disclosure`, shown while it is expanded: React Aria's
 * `DisclosurePanel`, labelled by the section's trigger. It pads its content
 * 16dp at the sides and sets it in `body-medium`, `on-surface-variant`;
 * `isUnstyled` drops that for content that brings its own, and
 * `contentClassName` styles the box inside either way. Its height animates
 * open and closed only where the reader allows motion, and it clips its content
 * only meanwhile and while closed. Closed content stays on the page, hidden;
 * `unmountOnClose` takes it off.
 *
 * Material 3 does not describe this component; `Disclosure` says what it is
 * built from instead.
 */
export function DisclosurePanel({
  isUnstyled = false,
  className,
  contentClassName,
  unmountOnClose = false,
  children,
  ...props
}: DisclosurePanelProps) {
  const { s } = useDisclosure();
  const { content, isDrawn } = useMountedContent(unmountOnClose);

  return (
    <AriaDisclosurePanel
      data-slot="disclosure-panel"
      {...props}
      className={composeTailwindRenderProps(className, s.panel())}
    >
      <div
        ref={content}
        data-slot="disclosure-panel-content"
        // React Aria opens the panel to the height it can scroll, which leaves
        // out a last margin that is not held inside this box.
        className={cn(
          "flow-root",
          isUnstyled ? contentClassName : s.panelContent({ className: contentClassName }),
        )}
      >
        {isDrawn ? children : null}
      </div>
    </AriaDisclosurePanel>
  );
}

export default Disclosure;
