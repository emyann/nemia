"use client";

import {
  createContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  Autocomplete,
  Button as AriaButton,
  Collection,
  Dialog,
  DialogTrigger,
  Header,
  Input,
  type Key,
  ListBox,
  ListBoxItem,
  type ListBoxItemProps,
  ListBoxSection,
  type ListBoxSectionProps,
  Modal,
  ModalOverlay,
  Popover,
  SearchField,
  type SearchFieldProps,
  useFilter,
} from "react-aria-components";

import { ArrowBackIcon, renderIcon, SearchIcon, XIcon, type IconProp } from "../icons";
import { fadeMotion } from "../motion";
import { configOf, extendRecipe, type RecipeExtension, sayUnknownNames } from "../recipe";
import { useRecipe } from "../recipes-provider";
import { composeTailwindRenderProps } from "../render-props";
import { cn, focusRing, tv } from "../utils";

/**
 * Material's search bar, as a recipe: `SearchBar`, and the closed bar of a
 * `SearchView`. A project's own is `extendSearchBarRecipe`.
 */
export const searchBarRecipe = tv({
  slots: {
    base: [
      focusRing(),
      "group/search-bar relative isolate flex h-14 w-full max-w-180 min-w-0 items-center gap-1 rounded-shape-full bg-surface-container-high px-1 text-on-surface shadow-elevation-3",
      // Keyboard focus rings the whole bar: on its input, or on the button a
      // closed view's bar holds.
      "has-[input[data-focus-visible]]:outline-solid has-[[data-slot=search-view-trigger][data-focus-visible]]:outline-solid",
    ],
    // `md.comp.search-bar.{hover,pressed}.state-layer.*`.
    stateLayer:
      "pointer-events-none absolute inset-0 -z-10 rounded-[inherit] [corner-shape:inherit] bg-on-surface opacity-0 transition-opacity motion-reduce:transition-none duration-short-4 group-hover/search-bar:state-opacity-hover group-active/search-bar:state-opacity-pressed",
    // A 48dp box: the leading icon, or a 40dp icon button's target.
    leading: "flex size-12 shrink-0 items-center justify-center text-on-surface",
    /** The closed view's button: the leading icon and the hint. */
    trigger: "flex h-full min-w-0 flex-1 cursor-text items-center gap-1 outline-none",
    input: [
      "h-full min-w-0 flex-1 bg-transparent px-1 text-body-large font-body-large text-on-surface outline-none",
      "placeholder:text-on-surface-variant [&::-webkit-search-cancel-button]:hidden",
    ],
    /** The hint of a closed view, or the query it holds (`data-populated`). */
    hint: "min-w-0 flex-1 truncate px-1 text-start text-body-large font-body-large text-on-surface-variant data-populated:text-on-surface",
    trailing: "flex shrink-0 items-center text-on-surface-variant",
    clear: [
      focusRing(),
      "relative flex size-12 shrink-0 items-center justify-center rounded-shape-full text-on-surface-variant",
      "before:absolute before:inset-1 before:rounded-[inherit] before:[corner-shape:inherit] before:bg-on-surface-variant before:opacity-0 before:transition-opacity motion-reduce:before:transition-none before:content-['']",
      "hover:before:state-opacity-hover data-pressed:before:state-opacity-pressed",
      // Shown once there is text.
      "group-data-empty/search-bar:hidden",
    ],
  },
});

/**
 * Material's search view, as a recipe: what the bar opens. Its own bar is
 * `searchBarRecipe`, and so are the field and the clear button in its header.
 * A project's own is `extendSearchViewRecipe`.
 */
export const searchViewRecipe = tv({
  slots: {
    // The docked popover holds the scrim behind the view: a fixed layer that
    // lets a click through to React Aria's own dismiss underlay.
    popover: [
      "w-(--trigger-width) outline-none",
      "before:pointer-events-none before:fixed before:inset-0 before:bg-scrim/32 before:content-['']",
      fadeMotion,
    ],
    overlay: [
      "fixed inset-0 z-50",
      fadeMotion,
    ],
    modal: "fixed inset-0 flex",
    dialog: "relative flex flex-col text-on-surface outline-none",
    header: "flex shrink-0 items-center gap-1 px-1",
    back: [
      focusRing(),
      "relative flex size-12 shrink-0 items-center justify-center rounded-shape-full text-on-surface",
      "before:absolute before:inset-1 before:rounded-[inherit] before:[corner-shape:inherit] before:bg-on-surface before:opacity-0 before:transition-opacity motion-reduce:before:transition-none before:content-['']",
      "hover:before:state-opacity-hover data-pressed:before:state-opacity-pressed",
    ],
    field: "group/search-bar flex h-full min-w-0 flex-1 items-center",
    results: "flex min-h-0 flex-1 flex-col",
    list: "min-h-0 flex-1 overflow-y-auto py-2 outline-none",
    empty:
      "flex min-h-14 items-center px-4 text-body-large font-body-large text-on-surface-variant",
  },
  variants: {
    // Where it opens, with the sizes a project's own variant keeps.
    layout: {
      docked: {
        // `md.comp.search-view.docked.*`; height 240dp to 2/3 of the window,
        // `…docked.header.container.height`.
        dialog: "max-h-[66vh] min-h-60",
        header: "h-14",
      },
      "full-screen": {
        dialog: "h-full w-full",
        header: "h-14",
      },
    },
    // Colours and lines. What a look is in one layout alone is a rule below.
    variant: {
      divided: {
        // One container; the header and the list split by an `outline` line.
        dialog: "bg-surface-container-high",
        header: "border-b border-outline",
      },
      contained: {
        header: "rounded-shape-full bg-surface-container-high",
      },
    },
  },
  compoundVariants: [
    {
      layout: "docked",
      variant: "divided",
      class: {
        dialog: "overflow-hidden rounded-shape-extra-large shadow-elevation-3",
      },
    },
    {
      layout: "full-screen",
      variant: "divided",
      // `…full-screen.header.container.height`, square corners.
      class: { header: "h-18" },
    },
    {
      layout: "docked",
      variant: "contained",
      class: {
        // `…contained.docked.bar-results.gap` 2dp, `…results.shape` medium.
        // The results hold the least height, not the dialog.
        dialog: "min-h-0 gap-0.5",
        header: "shadow-elevation-3",
        results:
          "min-h-44 overflow-hidden rounded-shape-medium bg-surface-container-high shadow-elevation-3",
      },
    },
    {
      layout: "full-screen",
      variant: "contained",
      class: {
        // `…contained.background.color`, the pill 12dp from the edges.
        dialog: "bg-surface-container-low pt-2",
        header: "mx-3",
      },
    },
  ],
  defaultVariants: { layout: "docked", variant: "divided" },
});

/**
 * One suggestion or result, and a group of them, as a recipe. A project's own
 * is `extendSearchViewItemRecipe`.
 */
export const searchViewItemRecipe = tv({
  slots: {
    base: [
      "group/search-item relative isolate flex min-h-14 cursor-pointer items-center gap-4 px-4 py-2 outline-none",
      "outline-3 -outline-offset-2 outline-ring data-focus-visible:outline-solid",
      "data-disabled:cursor-default",
    ],
    stateLayer:
      "pointer-events-none absolute inset-0 -z-10 rounded-[inherit] [corner-shape:inherit] bg-on-surface opacity-0 transition-opacity motion-reduce:transition-none duration-short-4 group-hover/search-item:state-opacity-hover group-data-focused/search-item:state-opacity-focus group-data-pressed/search-item:state-opacity-pressed",
    leading:
      "flex shrink-0 items-center justify-center text-on-surface-variant group-data-disabled/search-item:text-on-surface/38",
    content: "flex min-w-0 flex-1 flex-col",
    label:
      "truncate text-body-large font-body-large text-on-surface group-data-disabled/search-item:text-on-surface/38",
    supporting:
      "truncate text-body-medium font-body-medium text-on-surface-variant group-data-disabled/search-item:text-on-surface/38",
    trailing:
      "flex shrink-0 items-center text-on-surface-variant group-data-disabled/search-item:text-on-surface/38",
    section: "flex flex-col",
    sectionTitle:
      "px-4 pt-4 pb-2 text-title-small font-title-small text-on-surface-variant",
  },
});

/* ---- the recipes ------------------------------------------------------ */

/** The types of the three recipes: Material's, or a project's extensions. */
export type SearchBarRecipe = typeof searchBarRecipe;
export type SearchViewRecipe = typeof searchViewRecipe;
export type SearchViewItemRecipe = typeof searchViewItemRecipe;

type SearchBarPart = Exclude<keyof ReturnType<SearchBarRecipe>, "base">;
type SearchViewPart = keyof ReturnType<SearchViewRecipe>;
type SearchViewItemPart = Exclude<keyof ReturnType<SearchViewItemRecipe>, "base">;

/** The names a search view's `variant` takes: Material's two. A project that
 *  adds one adds its name here (`extendSearchViewRecipe` shows how). */
export interface SearchViewVariants {
  divided: true;
  contained: true;
}

type SearchViewVariant = keyof SearchViewVariants;
type SearchViewLayout = "docked" | "full-screen";

/** What a project adds to the bar. It has no axis: a part is changed through
 *  `slots`, whose classes come after the kit's. */
export type SearchBarRecipeExtension = RecipeExtension<
  "base" | SearchBarPart,
  Record<never, never>,
  Record<never, never>
>;

/** What a project adds to the view, or puts in place of a value of it. */
export type SearchViewRecipeExtension = RecipeExtension<
  SearchViewPart,
  { variant: SearchViewVariant; layout: SearchViewLayout },
  Record<never, never>
>;

/** What a project adds to a suggestion or result, through `slots`. */
export type SearchViewItemRecipeExtension = RecipeExtension<
  "base" | SearchViewItemPart,
  Record<never, never>,
  Record<never, never>
>;

declare module "../recipes-provider" {
  interface Recipes {
    /** `SearchBar`, and a search view's closed bar. */
    searchBar: SearchBarRecipe;
    /** What a search view opens. */
    searchView: SearchViewRecipe;
    /** A suggestion or result, and a group's title. */
    searchViewItem: SearchViewItemRecipe;
  }
}

/**
 * A project's search bar: a recipe (Material's unless another is given) with
 * the project's classes after the kit's. Given to `RecipesProvider` as
 * `searchBar`: `SearchBar` and the closed bar of a `SearchView` are drawn with
 * it, and so are the text field and the clear button of the open view.
 *
 *   const searchBar = extendSearchBarRecipe({
 *     slots: { base: "rounded-none rounded-tr-[12px] rounded-bl-[12px] [corner-shape:bevel] shadow-none" },
 *   });
 *
 * The state layer and the keyboard's ring follow the bar's corners. A closed
 * view's bar is `data-open` while the view is open (`data-open:` on `base`);
 * a press on it is `active:`.
 */
export function extendSearchBarRecipe(
  extension: SearchBarRecipeExtension,
  from: SearchBarRecipe = searchBarRecipe,
): SearchBarRecipe {
  return extendRecipe("SearchBar", from, extension);
}

/**
 * A project's search view: a recipe (Material's unless another is given) with
 * the project's values added, or put in place of those of the same name. Given
 * to `RecipesProvider` as `searchView`.
 *
 *   const searchView = extendSearchViewRecipe({
 *     variants: {
 *       variant: {
 *         flat: { dialog: "bg-surface-container-lowest", header: "border-b border-outline-variant" },
 *       },
 *     },
 *     compoundVariants: [
 *       { variant: "flat", layout: "docked", class: { dialog: "border border-outline-variant" } },
 *     ],
 *     defaultVariants: { variant: "flat" },
 *   });
 *
 *   declare module "@/components/ui/ds/components/Search" {
 *     interface SearchViewVariants { flat: true }
 *   }
 *
 * The heights are the layout's, and stay under a variant of the project's. It
 * says its colours, its lines and, with a rule for `layout: "docked"`, its
 * corners and its shadow, which only a view over the page has.
 */
export function extendSearchViewRecipe(
  extension: SearchViewRecipeExtension,
  from: SearchViewRecipe = searchViewRecipe,
): SearchViewRecipe {
  return extendRecipe("SearchView", from, extension);
}

/** A project's suggestions and results: `extendSearchBarRecipe`'s twin, given
 *  to `RecipesProvider` as `searchViewItem`. */
export function extendSearchViewItemRecipe(
  extension: SearchViewItemRecipeExtension,
  from: SearchViewItemRecipe = searchViewItemRecipe,
): SearchViewItemRecipe {
  return extendRecipe("SearchViewItem", from, extension);
}

/** Recipes for what is under them alone. Each wins over `RecipesProvider`;
    empty where none is given. */
export const SearchBarRecipeContext = createContext<SearchBarRecipe | null>(null);
export const SearchViewRecipeContext = createContext<SearchViewRecipe | null>(null);
export const SearchViewItemRecipeContext = createContext<SearchViewItemRecipe | null>(null);

const useBarStyles = () =>
  useRecipe("searchBar", SearchBarRecipeContext, searchBarRecipe)();
const useItemStyles = () =>
  useRecipe("searchViewItem", SearchViewItemRecipeContext, searchViewItemRecipe)();

/* ---------------------------------------------------------------------- */

export type SearchBarProps = Omit<SearchFieldProps, "children" | "className"> & {
  /** The hinted text ("Search messages"), which is also the field's name. */
  placeholder?: string;
  /** Before the text: a menu or back `IconButton`. Default: a search icon. */
  leading?: ReactNode;
  /** After the text: one or two icon buttons, or a 30dp avatar. */
  trailing?: ReactNode;
  className?: string;
  /** Classes for the named parts. */
  classNames?: Partial<Record<Exclude<SearchBarPart, "trigger" | "hint">, string>>;
};

/**
 * Material 3 search: the search bar, and the search view it opens, where
 * suggestions and results are listed as one types.
 *
 *   <SearchBar placeholder="Search messages" onSubmit={run} />
 *
 *   <SearchView placeholder="Search messages" onAction={open}>
 *     <SearchViewSection title="Recent">
 *       <SearchViewItem id="plants" label="Plants" leadingIcon={History} />
 *     </SearchViewSection>
 *   </SearchView>
 *
 * Spec: https://m3.material.io/components/search/overview · .../specs ·
 * .../guidelines · .../accessibility
 *
 * **`SearchBar`** is React Aria's `SearchField` drawn as Material's bar
 * (`md.comp.search-bar.*`): 56dp, fully rounded, `surface-container-high` at
 * elevation 3, `body-large` text in `on-surface` over an `on-surface-variant`
 * hint, a leading search icon in `on-surface` (or the caller's `leading`, a
 * menu or back `IconButton`), and `trailing` for one or two icon buttons or a
 * 30dp avatar. Hover and press lay `on-surface` over it at the state
 * opacities, and keyboard focus draws the kit's `focusRing()`. It is the
 * `searchbox` role, named by its hint ("Search messages"), as the
 * accessibility page asks; Enter calls `onSubmit`, and Escape, or the clear
 * button that appears once there is text, empties it.
 *
 * Deviations:
 * - **Width.** The bar takes its container's width up to Material's 720dp;
 *   the 360dp minimum is the layout's to keep, so a bar in a narrow pane
 *   still fits.
 *
 * Parts, each with its `data-slot` and its key in `classNames`: `stateLayer`
 * (`state-layer`), `leading` (`search-bar-leading`), `input`
 * (`search-bar-input`), `clear` (`search-bar-clear`) and `trailing`
 * (`search-bar-trailing`). The root is `data-slot="search-bar"` and takes
 * `className`. A project gives every bar its look with
 * `extendSearchBarRecipe`.
 */
export function SearchBar({
  placeholder,
  leading,
  trailing,
  className,
  classNames,
  "aria-label": ariaLabel,
  ...props
}: SearchBarProps) {
  const s = useBarStyles();

  return (
    <SearchField
      data-slot="search-bar"
      aria-label={ariaLabel ?? (props["aria-labelledby"] ? undefined : placeholder)}
      {...props}
      className={composeTailwindRenderProps(className, s.base())}
    >
      <span data-slot="state-layer" className={s.stateLayer({ className: classNames?.stateLayer })} />
      <span data-slot="search-bar-leading" className={s.leading({ className: classNames?.leading })}>
        {leading ?? <SearchIcon size={24} />}
      </span>
      <Input
        data-slot="search-bar-input"
        placeholder={placeholder}
        className={s.input({ className: classNames?.input })}
      />
      <ClearButton className={s.clear({ className: classNames?.clear })} />
      {trailing ? (
        <span data-slot="search-bar-trailing" className={s.trailing({ className: classNames?.trailing })}>
          {trailing}
        </span>
      ) : null}
    </SearchField>
  );
}

/** The field's own clear button, shown once there is text. Inside a
    `SearchField`, React Aria wires its press to clearing the field. */
function ClearButton({ className }: { className: string }) {
  return (
    <AriaButton
      data-slot="search-bar-clear"
      aria-label="Clear search"
      className={className}
    >
      <XIcon size={24} className="relative" />
    </AriaButton>
  );
}

/* ---------------------------------------------------------------------- */

export type SearchViewProps<T extends object> = {
  /** The hinted text ("Search messages"): the bar's and the field's name. */
  placeholder: string;
  /** `docked` opens over the bar; `full-screen` fills the window. Left out,
      it is the recipe's default: `docked` in Material's. */
  layout?: SearchViewLayout;
  /** `divided` (baseline), `contained` (expressive), or one the project named
      in its recipe. Left out, it is the recipe's default: `divided` in
      Material's. */
  variant?: SearchViewVariant;
  /** The suggestions or results, for a `children` function. */
  items?: Iterable<T>;
  /** `SearchViewItem`s and `SearchViewSection`s, or a function of an item. */
  children: ReactNode | ((item: T) => ReactNode);
  /** An item was chosen, by Enter or a press. The view closes. */
  onAction?: (key: Key) => void;
  /** Enter with no item highlighted: run the query. The view closes. */
  onSubmit?: (value: string) => void;
  /** Controlled query. */
  inputValue?: string;
  /** Uncontrolled starting query. */
  defaultInputValue?: string;
  onInputChange?: (value: string) => void;
  /** Which items match the query. Default: the item's text contains it,
      ignoring case and accents. Pass `() => true` for results the app has
      already filtered. */
  filter?: (textValue: string, inputValue: string) => boolean;
  /** Controlled: whether the view is open. */
  isOpen?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (isOpen: boolean) => void;
  /** The closed bar's leading icon. Default: a search icon. */
  leading?: ReactNode;
  /** The closed bar's trailing icon buttons or avatar. */
  trailing?: ReactNode;
  /** The list's name. Default "Results". */
  resultsLabel?: string;
  /** What the list says when nothing matches. Default "No results". */
  emptyState?: ReactNode;
  className?: string;
  /** Classes for the named parts, the closed bar's and the view's. */
  classNames?: Partial<Record<SearchBarPart | SearchViewPart, string>>;
};

/**
 * **`SearchView`** is the bar a person opens to search: a `DialogTrigger`
 * whose trigger is drawn as the bar, opening a `Dialog` that holds React
 * Aria's `Autocomplete` (a `SearchField` and a `ListBox` of `SearchViewItem`
 * and `SearchViewSection`). Typing filters the list (`filter`, by default a
 * case- and accent-blind "contains"), the arrow keys move through it while
 * the caret stays in the field, Enter on a highlighted item calls `onAction`
 * and on none calls `onSubmit` with the query; both close the view. Escape
 * empties the field, a second Escape closes the view, as does the back
 * button, and the focus returns to the bar. A polite live region says how
 * many results the list holds as it changes ("3 results", "No results"),
 * which is the accessibility page's "the screen reader must announce the
 * change".
 *
 * `layout` is Material's two layouts. `"docked"` (default) opens over the bar
 * in a popover as wide as it, at least 240dp and at most two thirds of the
 * window high, over a scrim. `"full-screen"` fills the window. Material
 * swaps from full screen in a compact window to docked from a medium one;
 * the app chooses, by the window it knows.
 *
 * `variant` is Material's two styles. `"divided"` (default) is the baseline
 * view: one container, `surface-container-high` with extra-large corners
 * docked and none full screen, its header 56dp docked and 72dp full screen,
 * and an `outline` divider between the header and the list. `"contained"`
 * is the expressive one: the header stays a 56dp pill, and the list is a
 * container of its own 2dp below it, medium corners, docked; full screen, the
 * pill sits 12dp from the edges on `surface-container-low`.
 *
 * Parts, each with its `data-slot` and its key in `classNames`: the closed
 * bar's, `stateLayer`, `trigger` (`search-view-trigger`), `leading`, `hint`
 * (`search-view-hint`) and `trailing`, as `SearchBar`'s; and the view's,
 * `popover` or `overlay` and `modal`, `dialog`, `header`, `back`, `field`
 * (whose `input` and `clear` are the bar's), `results`, `list` and `empty`,
 * each `search-view-<key>`. The root is the closed bar,
 * `data-slot="search-view"` with `data-layout`, `data-variant` and
 * `data-open`, and takes `className`. A project gives every view its look with
 * `extendSearchViewRecipe`, its bar with `extendSearchBarRecipe`, and its
 * results with `extendSearchViewItemRecipe`.
 *
 * Deviations:
 * - **Motion.** The expressive bar's widening on focus and the view's spring
 *   are not drawn: the view fades in, as the kit's other overlays do.
 * - **Predictive back** is Android's gesture and is not the web's.
 */
export function SearchView<T extends object>({
  placeholder,
  layout: layoutProp,
  variant: variantProp,
  items,
  children,
  onAction,
  onSubmit,
  inputValue,
  defaultInputValue = "",
  onInputChange,
  filter,
  isOpen,
  defaultOpen = false,
  onOpenChange,
  leading,
  trailing,
  resultsLabel = "Results",
  emptyState = "No results",
  className,
  classNames,
}: SearchViewProps<T>) {
  const [ownOpen, setOwnOpen] = useState(defaultOpen);
  const open = isOpen ?? ownOpen;
  const setOpen = (next: boolean) => {
    if (isOpen === undefined) setOwnOpen(next);
    onOpenChange?.(next);
  };

  const [ownValue, setOwnValue] = useState(defaultInputValue);
  const value = inputValue ?? ownValue;
  const setValue = (next: string) => {
    if (inputValue === undefined) setOwnValue(next);
    onInputChange?.(next);
  };

  const { contains } = useFilter({ sensitivity: "base" });
  const barRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const bar = useBarStyles();
  const recipe = useRecipe("searchView", SearchViewRecipeContext, searchViewRecipe);
  const defaults = configOf(recipe).defaultVariants as {
    layout: SearchViewLayout;
    variant: SearchViewVariant;
  };
  const layout = layoutProp ?? defaults.layout;
  const variant = variantProp ?? defaults.variant;
  sayUnknownNames("SearchView", recipe, { layout, variant });
  const s = recipe({ layout, variant } as Parameters<SearchViewRecipe>[0]);

  const view = (
    <Dialog
      data-slot="search-view-dialog"
      aria-label={placeholder}
      className={s.dialog({ className: classNames?.dialog })}
    >
      <Autocomplete
        inputValue={value}
        onInputChange={setValue}
        filter={filter ?? contains}
        // Enter runs the query unless an item was highlighted with the arrows.
        disableAutoFocusFirst
      >
        <div data-slot="search-view-header" className={s.header({ className: classNames?.header })}>
          {/* Outside the field: inside it, the field's own button context
              would make this a second clear button. */}
          <AriaButton
            data-slot="search-view-back"
            aria-label="Back"
            onPress={() => setOpen(false)}
            className={s.back({ className: classNames?.back })}
          >
            <ArrowBackIcon size={24} className="relative rtl:-scale-x-100" />
          </AriaButton>
          <SearchField
            data-slot="search-view-field"
            aria-label={placeholder}
            autoFocus
            onSubmit={(query) => {
              // Enter on a highlighted item is that item's: Autocomplete
              // presses it, and the query is not run as well.
              if (inputRef.current?.getAttribute("aria-activedescendant"))
                return;
              onSubmit?.(query);
              setOpen(false);
            }}
            className={s.field({ className: classNames?.field })}
          >
            <Input
              ref={inputRef}
              data-slot="search-bar-input"
              placeholder={placeholder}
              className={bar.input({ className: classNames?.input })}
            />
            <ClearButton className={bar.clear({ className: classNames?.clear })} />
          </SearchField>
        </div>
        <Results
          className={s.results({ className: classNames?.results })}
          listClassName={s.list({ className: classNames?.list })}
          emptyClassName={s.empty({ className: classNames?.empty })}
          label={resultsLabel}
          emptyState={emptyState}
          query={value}
          items={items}
          onAction={(key) => {
            onAction?.(key);
            setOpen(false);
          }}
        >
          {children}
        </Results>
      </Autocomplete>
    </Dialog>
  );

  return (
    <DialogTrigger isOpen={open} onOpenChange={setOpen}>
      <div
        ref={barRef}
        data-slot="search-view"
        data-layout={layout}
        data-variant={variant}
        // A press on the bar is `:active`; this is the view left open.
        data-open={open || undefined}
        className={cn(bar.base(), className)}
      >
        <span data-slot="state-layer" className={bar.stateLayer({ className: classNames?.stateLayer })} />
        <AriaButton
          data-slot="search-view-trigger"
          // The visible query is in the name, after the hint it answers.
          aria-label={value ? `${placeholder}: ${value}` : placeholder}
          className={bar.trigger({ className: classNames?.trigger })}
        >
          <span
            data-slot="search-bar-leading"
            className={bar.leading({ className: classNames?.leading })}
          >
            {leading ?? <SearchIcon size={24} />}
          </span>
          <span
            data-slot="search-view-hint"
            data-populated={value ? true : undefined}
            className={bar.hint({ className: classNames?.hint })}
          >
            {value || placeholder}
          </span>
        </AriaButton>
        {trailing ? (
          <span
            data-slot="search-bar-trailing"
            className={bar.trailing({ className: classNames?.trailing })}
          >
            {trailing}
          </span>
        ) : null}
      </div>
      {layout === "docked" ? (
        <Popover
          data-slot="search-view-popover"
          triggerRef={barRef}
          placement="bottom start"
          // Over the bar: the header takes the bar's place.
          offset={-56}
          shouldFlip={false}
          className={s.popover({ className: classNames?.popover })}
        >
          {view}
        </Popover>
      ) : (
        <ModalOverlay
          data-slot="search-view-overlay"
          isDismissable
          className={s.overlay({ className: classNames?.overlay })}
        >
          <Modal
            data-slot="search-view-modal"
            className={s.modal({ className: classNames?.modal })}
          >
            {view}
          </Modal>
        </ModalOverlay>
      )}
    </DialogTrigger>
  );
}

/** The list, and the live region that says how many results it holds. */
function Results<T extends object>({
  className,
  listClassName,
  emptyClassName,
  label,
  emptyState,
  query,
  items,
  onAction,
  children,
}: {
  className: string;
  listClassName: string;
  emptyClassName: string;
  label: string;
  emptyState: ReactNode;
  query: string;
  items?: Iterable<T>;
  onAction: (key: Key) => void;
  children: ReactNode | ((item: T) => ReactNode);
}) {
  const listRef = useRef<HTMLDivElement>(null);
  const [message, setMessage] = useState("");

  // Counted from the rendered options once the filter has run, so it is
  // right whatever `filter` and `children` are.
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      // An empty list holds its empty state, in an option of its own.
      const list = listRef.current;
      const count =
        !list || list.hasAttribute("data-empty")
          ? 0
          : list.querySelectorAll('[role="option"]').length;
      setMessage(
        count === 0 ? "No results" : `${count} ${count === 1 ? "result" : "results"}`,
      );
    });
    return () => cancelAnimationFrame(frame);
  }, [query, items]);

  return (
    <div data-slot="search-view-results" className={className}>
      <ListBox
        ref={listRef}
        data-slot="search-view-list"
        aria-label={label}
        items={items}
        selectionMode="none"
        onAction={onAction}
        renderEmptyState={() => (
          <div data-slot="search-view-empty" className={emptyClassName}>
            {emptyState}
          </div>
        )}
        className={listClassName}
      >
        {children}
      </ListBox>
      <div role="status" aria-live="polite" className="sr-only">
        {message}
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------------- */

export type SearchViewItemProps = Omit<ListBoxItemProps, "children" | "className"> & {
  /** The suggestion or result. */
  label: ReactNode;
  /** A second line under it. */
  supportingText?: ReactNode;
  /** A 24dp icon (a clock for a recent search) or an avatar. */
  leadingIcon?: IconProp;
  /** At the end: an icon, a count, an action's glyph. */
  trailing?: ReactNode;
  className?: string;
  /** Classes for the named parts, each `data-slot="search-view-item-<key>"`. */
  classNames?: Partial<
    Record<Exclude<SearchViewItemPart, "section" | "sectionTitle">, string>
  >;
};

/** One suggestion or result: Material's list item, 56dp, in the view. */
export function SearchViewItem({
  label,
  supportingText,
  leadingIcon,
  trailing,
  className,
  classNames,
  textValue,
  ...props
}: SearchViewItemProps) {
  const s = useItemStyles();

  return (
    <ListBoxItem
      data-slot="search-view-item"
      textValue={textValue ?? (typeof label === "string" ? label : undefined)}
      {...props}
      className={cn(s.base(), className)}
    >
      <span
        data-slot="state-layer"
        className={s.stateLayer({ className: classNames?.stateLayer })}
      />
      {leadingIcon ? (
        <span
          data-slot="search-view-item-leading"
          className={s.leading({ className: classNames?.leading })}
        >
          {renderIcon(leadingIcon, 24)}
        </span>
      ) : null}
      <span
        data-slot="search-view-item-content"
        className={s.content({ className: classNames?.content })}
      >
        <span
          data-slot="search-view-item-label"
          className={s.label({ className: classNames?.label })}
        >
          {label}
        </span>
        {supportingText ? (
          <span
            data-slot="search-view-item-supporting"
            className={s.supporting({ className: classNames?.supporting })}
          >
            {supportingText}
          </span>
        ) : null}
      </span>
      {trailing ? (
        <span
          data-slot="search-view-item-trailing"
          className={s.trailing({ className: classNames?.trailing })}
        >
          {trailing}
        </span>
      ) : null}
    </ListBoxItem>
  );
}

export type SearchViewSectionProps<T extends object> = Omit<
  ListBoxSectionProps<T>,
  "className"
> & {
  /** The group's label: "Recent", "Contacts", "Suggestions". */
  title?: ReactNode;
  className?: string;
  /** Classes for the title (`search-view-section-title`). */
  classNames?: { sectionTitle?: string };
};

/** A group of suggestions under a label; groups are Material's gaps. */
export function SearchViewSection<T extends object>({
  title,
  children,
  items,
  className,
  classNames,
  ...props
}: SearchViewSectionProps<T>) {
  const s = useItemStyles();

  return (
    <ListBoxSection
      data-slot="search-view-section"
      {...props}
      className={cn(s.section(), className)}
    >
      {title ? (
        <Header
          data-slot="search-view-section-title"
          className={s.sectionTitle({ className: classNames?.sectionTitle })}
        >
          {title}
        </Header>
      ) : null}
      <Collection items={items}>{children}</Collection>
    </ListBoxSection>
  );
}

export default SearchView;
