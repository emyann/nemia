"use client";

import {
  Children,
  createContext,
  Fragment,
  isValidElement,
  useContext,
  type ComponentProps,
  type ReactNode,
} from "react";
import {
  Button as AriaButton,
  CollectionRendererContext,
  DefaultCollectionRenderer,
  Tree as AriaTree,
  TreeItem as AriaTreeItem,
  TreeItemContent as AriaTreeItemContent,
  type TreeItemProps as AriaTreeItemProps,
  type TreeProps as AriaTreeProps,
} from "react-aria-components";

import { GlideChildren, GlideRow, GlideRows, glideRows } from "../glide";
import { ChevronRightIcon, renderIcon, type IconProp } from "../icons";
import { configOf, extendRecipe, type RecipeExtension, sayUnknownNames } from "../recipe";
import { useRecipe } from "../recipes-provider";
import { composeTailwindRenderProps } from "../render-props";
import { focusRing, tv } from "../utils";
import { Checkbox } from "./Checkbox";

// What a drag shows, as in `GridList`: a 2dp `primary` line where a drop
// will land between two rows, and the drop zone's outline and tint on a row
// or a tree that is dropped onto.
const dropLine =
  "[&_.react-aria-DropIndicator[data-drop-target]]:outline-1 [&_.react-aria-DropIndicator[data-drop-target]]:outline-solid [&_.react-aria-DropIndicator[data-drop-target]]:outline-primary";
const droppedOnto =
  "data-drop-target:outline-2 data-drop-target:-outline-offset-2 data-drop-target:outline-solid data-drop-target:outline-primary data-drop-target:bg-primary/8";

/**
 * The kit's tree, as one recipe: the parts of the tree and of its rows (`slots`),
 * and the values of `density`. It is the one drawn where neither
 * `TreeRecipeContext` nor `RecipesProvider` gives one; a project's own is
 * `extendTreeRecipe`.
 */
export const treeRecipe = tv({
  slots: {
    base: [
      "relative flex flex-col overflow-auto outline-none",
      dropLine,
      droppedOnto,
      glideRows,
    ],
    item: [
      focusRing(),
      droppedOnto,
      "group/tree-item relative flex cursor-default items-center text-on-surface -outline-offset-2",
      "data-[href]:cursor-pointer data-selected:bg-secondary-container data-selected:text-on-secondary-container",
      "data-disabled:text-on-surface/38",
      // React Aria's cell stands between this and the row: it hands the shape on.
      "[&>[role=gridcell]]:rounded-[inherit] [&>[role=gridcell]]:[corner-shape:inherit]",
    ],
    // The row: 16dp at each side, and 24dp more at the start for each level
    // below the first.
    row: "relative flex min-h-14 w-full rounded-[inherit] [corner-shape:inherit] items-center gap-2 pe-4 ps-[calc(1rem+(var(--tree-item-level)-1)*1.5rem)]",
    stateLayer: [
      "pointer-events-none absolute inset-0 rounded-[inherit] [corner-shape:inherit] bg-on-surface opacity-0 transition-opacity motion-reduce:transition-none duration-short-4",
      "group-data-hovered/tree-item:state-opacity-hover group-data-focus-visible/tree-item:state-opacity-focus group-data-pressed/tree-item:state-opacity-pressed",
      "group-data-disabled/tree-item:hidden",
    ],
    // The control that opens and closes a level: 24dp drawn, and the row is
    // its target for the pointer (a press on the row's arrow keys open it).
    chevron: [
      focusRing(),
      "relative flex size-6 shrink-0 items-center justify-center rounded-shape-full text-on-surface-variant",
      "group-data-disabled/tree-item:text-on-surface/38",
    ],
    chevronIcon:
      "transition-transform motion-reduce:transition-none duration-short-4 group-data-expanded/tree-item:rotate-90 rtl:-scale-x-100 rtl:group-data-expanded/tree-item:-rotate-90",
    spacer: "size-6 shrink-0",
    icon: "relative flex shrink-0 text-on-surface-variant group-data-selected/tree-item:text-on-secondary-container group-data-disabled/tree-item:text-on-surface/38",
    title: "relative min-w-0 flex-1 truncate text-body-large font-body-large",
    trailing: "relative flex shrink-0 items-center",
  },
  variants: {
    density: {
      default: {},
      dense: { row: "min-h-10" },
    },
  },
  defaultVariants: { density: "default" },
});

/** The type of a tree's recipe: the kit's, or a project's extension of it. */
export type TreeRecipe = typeof treeRecipe;

/** The names `density` takes: the kit's two. A project that adds one to its
 *  recipe adds its name here (`extendTreeRecipe` shows how). */
export interface TreeDensities {
  default: true;
  dense: true;
}

type TreeDensity = keyof TreeDensities;
type TreeItemPart =
  | "row"
  | "stateLayer"
  | "chevron"
  | "chevronIcon"
  | "spacer"
  | "icon"
  | "title"
  | "trailing";

/** What a project adds to a tree's recipe, or puts in place of a value of it:
 *  `RecipeExtension` says what each part does. */
export type TreeRecipeExtension = RecipeExtension<
  "base" | "item" | TreeItemPart,
  { density: TreeDensity },
  object
>;

declare module "../recipes-provider" {
  interface Recipes {
    tree: TreeRecipe;
  }
}

/**
 * A project's tree: a recipe (the kit's unless another is given) with the
 * project's values added, or put in place of those of the same name. Given to
 * `RecipesProvider` as `tree`, every tree under it is drawn with it.
 *
 *   const tree = extendTreeRecipe({
 *     slots: {
 *       item: "data-selected:bg-tertiary-container",
 *       stateLayer: "group-data-hovered/tree-item:opacity-0",
 *     },
 *     variants: { density: { compact: { row: "min-h-8", title: "text-body-medium font-body-medium" } } },
 *     defaultVariants: { density: "compact" },
 *   });
 *
 * A new name is said to TypeScript once, where the project keeps its types:
 *
 *   declare module "@/components/ui/ds/components/Tree" {
 *     interface TreeDensities { compact: true }
 *   }
 *
 * A density says a row's height: one that leaves it out is `default`'s, 56dp. A
 * row is `item`, which holds the keyboard's ring, drawn inside, and `row` in
 * it, which is indented by its level (`--tree-item-level`). A state's effect is
 * left out by the class that undoes it on the part `stateLayer`:
 * `group-data-hovered/tree-item:`, `group-data-focus-visible/tree-item:` and
 * `group-data-pressed/tree-item:`. A selected row's colours are the classes of
 * `item` and `icon` under `data-selected:` and
 * `group-data-selected/tree-item:`. How the rows glide is the kit's.
 */
export function extendTreeRecipe(
  extension: TreeRecipeExtension,
  from: TreeRecipe = treeRecipe,
): TreeRecipe {
  return extendRecipe("Tree", from, extension);
}

/** A recipe for what is under it alone. It wins over `RecipesProvider`, the
    usual way; empty where none is given. */
export const TreeRecipeContext = createContext<TreeRecipe | null>(null);

type RowsProps = ComponentProps<
  typeof DefaultCollectionRenderer.CollectionRoot
>;

const isDrawn = (child: ReactNode) =>
  !isValidElement<{ children?: ReactNode }>(child) ||
  child.type !== Fragment ||
  child.props.children !== undefined;

/** The tree's rows as React Aria draws them, and a closed level's until they
    have faded: its collection still knows those. Called and not rendered, since
    `GlideChildren` keeps what is its own child. What React Aria gives for a
    row's content, which the row draws itself, is an empty fragment. */
function TreeRows(props: RowsProps) {
  const rows = (
    DefaultCollectionRenderer.CollectionRoot as (props: RowsProps) => ReactNode
  )(props);
  return (
    <GlideChildren>{Children.toArray(rows).filter(isDrawn)}</GlideChildren>
  );
}

const treeRenderer = { ...DefaultCollectionRenderer, CollectionRoot: TreeRows };

/** The tree's density, for the rows under it. Empty outside a tree. */
const TreeDensityContext = createContext<TreeDensity | undefined>(undefined);

/** The recipe drawn here, asked with `own`, else with the density of the tree
    around, else with its default. The tree itself (`isRoot`) does not read what
    is around it: one inside another takes the default. */
function useTree(own?: TreeDensity, isRoot = false) {
  const recipe = useRecipe("tree", TreeRecipeContext, treeRecipe);
  const around = useContext(TreeDensityContext);
  sayUnknownNames("Tree", recipe, { density: own });
  const density =
    own ??
    (isRoot ? undefined : around) ??
    (configOf(recipe).defaultVariants.density as TreeDensity);
  return { density, s: recipe({ density } as Parameters<TreeRecipe>[0]) };
}

export type TreeProps<T extends object> = Omit<AriaTreeProps<T>, "className"> & {
  /** `dense` draws 40dp rows, the kit's own measure, for a tree of many
   *  levels beside other content, `default` Material's 56dp, or it is a name
   *  the project gave its recipe. Left out, it is the recipe's default:
   *  `default` in the kit's. */
  density?: TreeDensity;
  className?: string;
};

/**
 * A hierarchy a person opens level by level: folders and files, sections
 * and pages, categories. On React Aria `Tree`.
 *
 *   <Tree aria-label="Files" selectionMode="single">
 *     <TreeItem id="finance" title="Finance" icon={FolderIcon}>
 *       <TreeItem id="invoices" title="Invoices" icon={FolderIcon}>
 *         <TreeItem id="nov" title="November.pdf" />
 *       </TreeItem>
 *     </TreeItem>
 *     <TreeItem id="design" title="Design" icon={FolderIcon} />
 *   </Tree>
 *
 * It needs a name (`aria-label`). The arrow keys move between rows; Right
 * opens a level and Left closes it, or goes to its parent; typing a name's
 * first letters goes to it. `selectionMode` (`"single"`, `"multiple"`) makes
 * rows selected, with `selectedKeys` and `onSelectionChange`; `onAction`
 * is the row's own action (open a file). `expandedKeys`, `defaultExpandedKeys`
 * and `onExpandedChange` hold what is open. With `items` and a function it
 * renders a tree that is data: give each `TreeItem` its children with React
 * Aria's `Collection` (`<Collection items={item.children}>`).
 * `dragAndDropHooks` is React Aria's, as on `GridList`.
 *
 * When a level opens or closes, the rows below it glide to their new place,
 * and a closed level's rows fade out: they stay on the page for 200 ms,
 * `inert`. Rows that are only given another order glide too, and any other
 * change is drawn at once. So is every change of a tree that shows more than
 * 50 rows, before or after it, of one in React Aria's `Virtualizer`, and of
 * one given a `render` of its own.
 *
 * Escape clears the selection, React Aria's default, and the key goes no
 * further. Where the selection is where the app is (the folder that is
 * open, the row a pane shows) and is never cleared, pass
 * `escapeKeyBehavior="none"`: left as it is, Escape would never reach the
 * dialog or the sheet around the list, and never close it.
 *
 * Material 3 does not describe this component. What it borrows:
 *
 * - **The row**: https://m3.material.io/components/lists/specs — a list
 *   item's: 56dp, body-large on `on-surface`, a 24dp leading icon in
 *   `on-surface-variant`, 16dp at each side, selected on
 *   `secondary-container`, disabled at 38%, the `on-surface` state layer.
 * - **The levels**: 24dp of indent a level, an icon's width, so a level's
 *   text starts under its parent's icon.
 * - **Right to left**: https://m3.material.io/foundations/layout/bidirectionality-rtl
 *   — the indent and the chevron are mirrored.
 *
 * **Its look is a recipe** (`treeRecipe`), one for the tree and its rows: a
 * project adds a density of its own, gives its classes to a part, or changes the
 * default, with `extendTreeRecipe` and `RecipesProvider`. The root, `base`, is
 * `data-slot="tree"` with `data-density`, and takes `className`; `TreeItem`
 * lists the parts of a row.
 */
export function Tree<T extends object>({
  density: densityProp,
  className,
  ...props
}: TreeProps<T>) {
  const { density, s } = useTree(densityProp, true);
  const renderer = useContext(CollectionRendererContext);
  const { isVirtualized } = renderer;
  return (
    <TreeDensityContext.Provider value={density}>
      <CollectionRendererContext.Provider
        value={isVirtualized ? renderer : treeRenderer}
      >
        <AriaTree
          data-slot="tree"
          data-density={density}
          render={
            isVirtualized
              ? undefined
              : (dom, { state }) => (
                  <GlideRows
                    {...dom}
                    tag="div"
                    rows={[...state.collection]
                      .filter((node) => node.type === "item")
                      .map((node) => node.key)}
                    expanded={JSON.stringify([...state.expandedKeys].sort())}
                  />
                )
          }
          {...props}
          className={composeTailwindRenderProps(className, s.base())}
        />
      </CollectionRendererContext.Provider>
    </TreeDensityContext.Provider>
  );
}

export type TreeItemProps = Omit<
  AriaTreeItemProps,
  "className" | "children" | "textValue"
> & {
  /** The row's name. A string is also what typing looks for; give
   *  `textValue` with any other node. */
  title: ReactNode;
  textValue?: string;
  /** A 24dp icon before the name. */
  icon?: IconProp;
  /** Anything after the name: a count, a tag, an icon button. */
  trailingElement?: ReactNode;
  /** The level under this row: more `TreeItem`s, or a `Collection`. */
  children?: ReactNode;
  className?: string;
  /** Classes for the named parts. */
  classNames?: Partial<Record<TreeItemPart, string>>;
};

/**
 * One row of a `Tree`, and the level under it. A row with children draws
 * the control that opens it; `hasChildItems` draws it for a level that is
 * loaded when it is opened. A row that is a link takes `href`; inside a
 * client-side router, navigate from the tree's `onAction` instead.
 *
 * In a tree where several rows are selected (`selectionMode="multiple"`,
 * with React Aria's default `selectionBehavior="toggle"`), each row draws the
 * kit's `Checkbox`. A single selection is shown by the row alone, on
 * `secondary-container`; so is a multiple one with
 * `selectionBehavior="replace"`, where a press selects and Shift or Ctrl
 * extends.
 *
 * Parts, each with its `data-slot` and its key in `classNames`: `row`
 * (`tree-item-row`), `stateLayer` (`state-layer`), `chevron`
 * (`tree-item-chevron`), `chevronIcon` (the icon itself, which carries no
 * `data-slot`), `spacer` (`tree-item-spacer`, in the chevron's place where there
 * is none), `icon` (`tree-item-icon`), `title` (`tree-item-title`) and
 * `trailing` (`tree-item-trailing`). The root is `data-slot="tree-item"`, the
 * recipe's `item`, and takes `className`.
 *
 * Material 3 does not describe this component; `Tree` says what it is built
 * from instead.
 */
export function TreeItem({
  title,
  textValue,
  icon,
  trailingElement,
  children,
  className,
  classNames,
  ...props
}: TreeItemProps) {
  const { s } = useTree();
  return (
    <AriaTreeItem
      data-slot="tree-item"
      textValue={textValue ?? (typeof title === "string" ? title : "")}
      render={(dom) => <GlideRow {...dom} tag="div" />}
      {...props}
      className={composeTailwindRenderProps(className, s.item())}
    >
      <AriaTreeItemContent>
        {({ hasChildItems, selectionMode, selectionBehavior }) => (
          <div data-slot="tree-item-row" className={s.row({ className: classNames?.row })}>
            <div data-slot="state-layer" className={s.stateLayer({ className: classNames?.stateLayer })} />
            {hasChildItems ? (
              <AriaButton
                slot="chevron"
                data-slot="tree-item-chevron"
                className={s.chevron({ className: classNames?.chevron })}
              >
                <ChevronRightIcon size={20} className={s.chevronIcon({ className: classNames?.chevronIcon })} />
              </AriaButton>
            ) : (
              <span
                data-slot="tree-item-spacer"
                className={s.spacer({ className: classNames?.spacer })}
              />
            )}
            {selectionMode === "multiple" && selectionBehavior === "toggle" && (
              <Checkbox slot="selection" />
            )}
            {icon && (
              <span data-slot="tree-item-icon" className={s.icon({ className: classNames?.icon })}>
                {renderIcon(icon, 24)}
              </span>
            )}
            <span data-slot="tree-item-title" className={s.title({ className: classNames?.title })}>
              {title}
            </span>
            {trailingElement && (
              <span data-slot="tree-item-trailing" className={s.trailing({ className: classNames?.trailing })}>
                {trailingElement}
              </span>
            )}
          </div>
        )}
      </AriaTreeItemContent>
      {children}
    </AriaTreeItem>
  );
}
