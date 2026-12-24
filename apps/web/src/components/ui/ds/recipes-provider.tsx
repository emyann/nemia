"use client";

import * as React from "react";

/**
 * The recipes a project may give, by component (`button`, `chip`, …). Empty
 * here, since this file imports no component: each component's own file adds
 * its key, as a type alone (`declare module "../recipes-provider"`), so that
 * providing one recipe brings no other component into a bundle.
 */
export interface Recipes {}

const RecipesContext = React.createContext<Partial<Recipes>>({});

/**
 * Gives a project's recipes to every component under it, all at once. Put it
 * at the root, beside React Aria's router provider. A component whose key is
 * not given is drawn with Material's recipe.
 *
 *   // identity.tsx, a client file: a recipe is a function, which a server
 *   // component cannot hand to a client one.
 *   "use client";
 *   const recipes = {
 *     button: extendButtonRecipe({ … }),
 *     iconButton: extendIconButtonRecipe({ … }),
 *   };
 *   export const Identity = ({ children }: { children: React.ReactNode }) => (
 *     <RecipesProvider recipes={recipes}>{children}</RecipesProvider>
 *   );
 *
 * Define the object once, outside the component: one made at each render
 * makes every component under it render again.
 *
 * Inside another provider it replaces the recipes it names and keeps the
 * others. A component's own context (`ButtonRecipeContext`) wins over it,
 * whichever of the two is nearer.
 */
export function RecipesProvider({
  recipes,
  children,
}: {
  recipes: Partial<Recipes>;
  children?: React.ReactNode;
}) {
  const outer = React.useContext(RecipesContext);
  const merged = React.useMemo(() => {
    // A key given `undefined` names nothing: the outer recipe is kept.
    const named = Object.entries(recipes).filter(([, recipe]) => recipe !== undefined);
    return { ...outer, ...Object.fromEntries(named) };
  }, [outer, recipes]);
  return <RecipesContext.Provider value={merged}>{children}</RecipesContext.Provider>;
}

/** The recipe a component is drawn with: the one its own context gives, else
    the provider's under `key`, else Material's. A component that must know
    whether the project gave one passes `null` for Material's, and gets it back
    where none is given. */
export function useRecipe<Recipe extends object, Material extends Recipe | null = Recipe>(
  key: keyof Recipes,
  own: React.Context<Recipe | null>,
  material: Material,
): Recipe | Material {
  const mine = React.useContext(own);
  // The recipe is typed by the component's own, and `Recipes` holds the same
  // type under its key. Typed as `Recipes[Key]`, each call compares every
  // recipe with every other, past what TypeScript holds as recipes are added.
  const shared = React.useContext(RecipesContext)[key] as unknown as Recipe | undefined;
  return mine ?? shared ?? material;
}
