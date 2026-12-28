import React from "react";

import { EmptyStateView } from "./EmptyStateView";

// The recipe is the client part's; a project imports it from here.
export {
  type EmptyStateRecipe,
  EmptyStateRecipeContext,
  type EmptyStateRecipeExtension,
  emptyStateRecipe,
  extendEmptyStateRecipe,
} from "./EmptyStateView";

/**
 * The names `size` takes: the kit's three. A project that adds one to its
 * recipe adds its name here (`extendEmptyStateRecipe` shows how).
 */
export interface EmptyStateSizes {
  sm: true;
  md: true;
  lg: true;
}

export type EmptyStateProps = {
  title: string;
  description?: string;
  /** Any SVG component: it is given a `className` that makes it fill the box
   *  the size draws. */
  media?: React.ComponentType<React.SVGProps<SVGSVGElement>>;
  action?: React.ReactNode;
  secondaryAction?: React.ReactNode;
  /** `sm`, `md`, `lg`, or one the project named in its recipe. Left out, it is
   *  the recipe's default: `md` in the kit's. */
  size?: keyof EmptyStateSizes;
  className?: string;
  /** Classes for the named parts. */
  classNames?: {
    content?: string;
    mediaContainer?: string;
    media?: string;
    textContainer?: string;
    title?: string;
    description?: string;
    actionsContainer?: string;
  };
};

/**
 * What a list, a table or a page shows when it has nothing to show: optional
 * media, a title, a description and up to two actions, centred.
 *
 * It draws a box of its own: `surface-container-highest` with an `outline`
 * border and the medium corner, centred in what holds it (`m-auto`) and at
 * most `max-w-lg` wide. `size` (`sm`, `md` the default, `lg`) sets its
 * padding and its media together: 64dp, 128dp or 192dp, the same at every
 * window width, so `sm` suits a panel or a phone and `lg` an empty page. The
 * media is any SVG component, drawn on `primary`. The two actions sit 8dp
 * apart and stack where they do not fit. To draw
 * it bare inside a card or a table, pass
 * `className="border-0 bg-transparent"`.
 *
 * **Its look is a recipe** (`emptyStateRecipe`): a project adds a size, or
 * changes the default, with `extendEmptyStateRecipe` and `RecipesProvider`. It
 * is drawn by a client part (`EmptyStateView.tsx`); this file is server-safe,
 * so a server page may pass an icon component as `media`.
 *
 * Parts, each with its `data-slot` and its key in `classNames`: `content`
 * (`empty-state-content`), `mediaContainer` (`empty-state-media-container`),
 * `media` (`empty-state-media`), `textContainer`
 * (`empty-state-text-container`), `title` (`empty-state-title`),
 * `description` (`empty-state-description`), `actionsContainer`
 * (`empty-state-actions-container`). The root is `data-slot="empty-state"`
 * with `data-size`, and takes `className`.
 *
 * Material 3 does not describe this component. The title and the description
 * take MD3's type scale; the box takes a card's corner
 * (https://m3.material.io/components/cards/specs: the medium shape); the
 * actions are whatever the caller passes.
 */
export default function EmptyState({ media: Media, ...props }: EmptyStateProps) {
  return <EmptyStateView {...props} media={Media && <Media className="size-full" />} />;
}
