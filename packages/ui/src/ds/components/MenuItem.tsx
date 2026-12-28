import type { ReactNode } from "react";

import { type IconProp, renderIcon } from "../icons";
import { MenuItemView } from "./MenuItemView";

// The recipe is the client part's; a project imports it from here.
export {
  extendMenuItemRecipe,
  type MenuItemRecipe,
  MenuItemRecipeContext,
  type MenuItemRecipeExtension,
  menuItemRecipe,
} from "./MenuItemView";

export type { IconProp };

export type MenuItemProps = {
  label: ReactNode;
  supportingText?: ReactNode;
  shortcut?: ReactNode;
  leadingIcon?: IconProp;
  trailingIcon?: IconProp;
  isDisabled?: boolean;
  isSelected?: boolean;
  isPressed?: boolean;
  isHovered?: boolean;
  isFocused?: boolean;
  className?: string;
  /** Classes for the named parts. */
  classNames?: {
    stateLayer?: string;
    leadingIcon?: string;
    content?: string;
    label?: string;
    supportingText?: string;
    shortcut?: string;
    trailingIcon?: string;
  };
};

/**
 * MD3 (baseline) menu item: 48dp row, 12dp padding, 24dp icons in
 * on-surface-variant, text on-surface, selected container
 * surface-container-highest.
 * Spec: https://m3.material.io/components/menus/{overview,specs,guidelines,accessibility}
 * Deviation: the overview recommends the M3 Expressive *vertical menu*
 * (new shapes, standard / vibrant colour styles, gaps) for new designs and
 * keeps this baseline menu available; the kit follows the baseline token
 * set, and the vertical menu would be a new variant.
 *
 * It draws the row and holds no state of its own: hover is CSS, and the
 * focus and pressed state layers read `data-focus-visible` and
 * `data-pressed` from the nearest ancestor that carries the class `group`.
 * Render it inside a React Aria item (`MenuItem`, `ListBoxItem`) whose
 * `className` includes `group`, as `Menu` and `SelectItem` do. `isFocused`,
 * `isHovered` and `isPressed` are accepted and not read.
 *
 * **Its look is a recipe** (`menuItemRecipe`): a project gives its own classes
 * to a part, or its own `selected`, with `extendMenuItemRecipe` and
 * `RecipesProvider`, which reaches the rows of `Menu`, `ContextMenu`, `Select`
 * and `PhoneField`. The row is drawn by a client part (`MenuItemView.tsx`);
 * this file is server-safe, so a server page may pass an icon component.
 *
 * Parts, each with its `data-slot` and its key in `classNames`: `stateLayer`
 * (`state-layer`), `leadingIcon` (`menu-item-leading-icon`), `content`
 * (`menu-item-text`), `label` (`menu-item-label`), `supportingText`
 * (`menu-item-supporting-text`), `shortcut` (`menu-item-shortcut`),
 * `trailingIcon` (`menu-item-trailing-icon`). The root is
 * `data-slot="menu-item-content"` and takes `className`.
 */
export function MenuItem({ leadingIcon, trailingIcon, ...props }: MenuItemProps) {
  return (
    <MenuItemView
      {...props}
      leadingIcon={renderIcon(leadingIcon)}
      trailingIcon={renderIcon(trailingIcon)}
    />
  );
}

export default MenuItem;
