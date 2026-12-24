"use client";

import { createContext, useEffect, useState, type ReactNode } from "react";

import { UserIcon } from "../icons";
import { extendRecipe, type RecipeExtension } from "../recipe";
import { useRecipe } from "../recipes-provider";
import { tv } from "../utils";

/**
 * The kit's avatar, as a recipe: its parts (`slots`), and no axis. It is the
 * one drawn where neither `AvatarRecipeContext` nor `RecipesProvider` gives
 * one; a project's own is `extendAvatarRecipe`.
 */
export const avatarRecipe = tv({
  slots: {
    base: "rounded-shape-full bg-primary-container text-on-primary-container relative inline-flex shrink-0 items-center justify-center overflow-hidden font-medium select-none",
    image: "size-full object-cover",
    fallback: "leading-none uppercase",
  },
});

/** The type of an avatar's recipe: the kit's, or a project's extension of it. */
export type AvatarRecipe = typeof avatarRecipe;

/** What a project adds to an avatar's recipe, or puts in place of a value of it:
 *  `RecipeExtension` says what each part does. */
export type AvatarRecipeExtension = RecipeExtension<
  "base" | "image" | "fallback",
  Record<never, never>,
  object
>;

declare module "../recipes-provider" {
  interface Recipes {
    avatar: AvatarRecipe;
  }
}

/**
 * A project's avatar: a recipe (the kit's unless another is given) with the
 * project's classes added to its parts. Given to `RecipesProvider` as
 * `avatar`, every avatar under it is drawn with it.
 *
 *   const avatar = extendAvatarRecipe({
 *     slots: {
 *       base: "rounded-shape-small bg-tertiary-container text-on-tertiary-container",
 *       fallback: "normal-case",
 *     },
 *   });
 *
 * It has no axis. A class added to a part wins over the kit's of the same
 * property. The diameter is the prop `size`, which also sets the size of the
 * initials: neither is the recipe's.
 */
export function extendAvatarRecipe(
  extension: AvatarRecipeExtension,
  from: AvatarRecipe = avatarRecipe,
): AvatarRecipe {
  return extendRecipe("Avatar", from, extension);
}

/** A recipe for what is under it alone. It wins over `RecipesProvider`, the
    usual way; empty where none is given. */
export const AvatarRecipeContext = createContext<AvatarRecipe | null>(null);

export type AvatarProps = {
  /** Image URL; the fallback shows while it is missing or fails to load. */
  src?: string | null;
  /** Accessible name of the person (also the image `alt`). Leave it out
   *  where the name is written beside the avatar: the avatar is then
   *  decorative, hidden from a screen reader, and the name is said once. */
  alt?: string;
  /** What to show without an image — typically initials. Defaults to a person glyph. */
  fallback?: ReactNode;
  /** Diameter in px. 40 is the list-item avatar; 24–32 suit inline bylines. */
  size?: number;
  className?: string;
  /** Classes for the named parts. */
  classNames?: { image?: string; fallback?: string };
};

/**
 * A round picture of a person with an initials fallback. Plain markup — no
 * React Aria, just an `<img>` that swaps to the fallback when the request
 * fails — sized by `size` so the same component serves a 24dp byline and a
 * 40dp list-item avatar.
 *
 *   <Avatar src={user.image} alt={user.name} fallback="YR" />
 *   <Avatar size={24} fallback={initials(author)} alt={author} />
 *
 * Material 3 does not describe this component. MD3 draws avatars inside list
 * items, chips and the top app bar at 40dp (lists) and 24dp (chips) on
 * `primary-container` with `on-primary-container` initials — those are the
 * colours used here.
 *
 * `alt` decides what a screen reader hears. With it, the avatar is an image
 * named for the person, picture or initials alike. Without it the avatar is
 * decorative and hidden: the form for an avatar beside the person's visible
 * name, in a list row, a table cell or a byline.
 *
 *   <Avatar fallback="AM" /> <span>Ada Martin</span>
 *
 * Its look is a recipe (`avatarRecipe`): a project gives its own classes to a
 * part with `extendAvatarRecipe` and `RecipesProvider`. Parts, each with its
 * `data-slot` and its key in `classNames`: `image` (`avatar-image`) and
 * `fallback` (`avatar-fallback`). The root is `data-slot="avatar"` and takes
 * `className`.
 */
export function Avatar({
  src,
  alt,
  fallback,
  size = 40,
  className,
  classNames,
}: AvatarProps) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);

  const s = useRecipe("avatar", AvatarRecipeContext, avatarRecipe)();
  const showImage = Boolean(src) && !failed;
  const px = { width: size, height: size };

  return (
    <span
      data-slot="avatar"
      // With a name the fallback is an image of that name. With none the
      // avatar is decorative: an image role with no name says nothing useful.
      role={showImage || !alt ? undefined : "img"}
      aria-label={showImage || !alt ? undefined : alt}
      aria-hidden={alt ? undefined : true}
      className={s.base({ className })}
      style={{ ...px, fontSize: Math.round(size * 0.4) }}
    >
      {showImage ? (
        <img
          data-slot="avatar-image"
          src={src ?? undefined}
          alt={alt ?? ""}
          width={size}
          height={size}
          className={s.image({ className: classNames?.image })}
          onError={() => setFailed(true)}
        />
      ) : (
        <span
          data-slot="avatar-fallback"
          aria-hidden="true"
          className={s.fallback({ className: classNames?.fallback })}
        >
          {fallback ?? <UserIcon size={Math.round(size * 0.6)} />}
        </span>
      )}
    </span>
  );
}

export default Avatar;
