import { tv } from "./utils";

/**
 * How a component's recipe is extended by a project, and how a name it lacks
 * is said. Shared by every component that exports a recipe, and free of React
 * so that a server component may call it. How a project gives its recipes:
 * `recipes-provider.tsx`.
 */

/** A value's classes: for the root, or for the parts it names. */
export type SlotClasses<Slot extends string> = string | Partial<Record<Slot, string>>;
type OneOrMore<T> = T | T[];

/**
 * What a project adds to a recipe, or puts in place of a value of it.
 *
 * - `slots`: classes added to a part before its values, for what no value
 *   sets (`uppercase` on a label). A value that sets the same property
 *   wins: change the value instead.
 * - `variants`: values on an axis. A new name is added; **a name the recipe
 *   already has is replaced whole**, so a project's `round` has no corner of
 *   Material's left, nor its press. The recipe's rules for that name go with
 *   it: a project's `filled` says itself what it is selected, unselected or
 *   in another colour. A size's rules stay (`extendRecipe` says why).
 * - `compoundVariants`: rules for values together (`{ variant: "quiet",
 *   selection: "selected", class }`). They come after the recipe's own, and
 *   win where they set the same property.
 * - `defaultVariants`: which value a component takes where it names none.
 *
 * A name that is not the recipe's (a part, an axis, a value a rule or a
 * default names) is an error when the recipe is made.
 *
 * `Axes` holds the names each axis takes, `States` what only a rule may name,
 * and `Defaults` the names a default may be, where they are fewer.
 *
 * `Reach` names, by axis, the parts a value of it may give classes to, where
 * they are fewer: a part drawn once for several values (the row of a set of
 * segments, for `selection`) cannot follow one of them, and is left out rather
 * than accepted and never drawn. A rule that names such an axis has the same
 * parts. An axis `Reach` does not name reaches every part.
 */
export type RecipeExtension<
  Slot extends string,
  Axes extends object,
  States extends object,
  Defaults extends object = Axes,
  Reach extends { [Axis in keyof Axes]?: Slot } = Record<never, never>,
> = {
  slots?: Partial<Record<Slot, string>>;
  variants?: {
    [Axis in keyof Axes]?: Partial<
      Record<
        Axes[Axis] & string,
        Axis extends keyof Reach ? PartClasses<Reach[Axis] & string> : SlotClasses<Slot>
      >
    >;
  };
  compoundVariants?: Array<
    [keyof Reach] extends [never]
      ? RuleNames<Axes> & States & { class: SlotClasses<Slot> }
      :
          | (RuleNames<Omit<Axes, keyof Reach>> & { [Axis in keyof Reach]?: undefined } & States & {
                class: SlotClasses<Slot>;
              })
          | (RuleNames<Axes> & States & { class: PartClasses<Reach[keyof Reach] & string> })
  >;
  defaultVariants?: Partial<Defaults>;
};

type RuleNames<Axes extends object> = { [Axis in keyof Axes]?: OneOrMore<Axes[Axis]> };
/** Classes for some of the parts. A bare string is the root's, so it is taken
    only where the root is one of them. */
type PartClasses<Part extends string> = "base" extends Part
  ? SlotClasses<Part>
  : Partial<Record<Part, string>>;

type RecipeConfig = {
  slots: Record<string, unknown>;
  variants: Record<string, Record<string, unknown>>;
  compoundVariants: Array<Record<string, unknown>>;
  defaultVariants: Record<string, unknown>;
};

/** What a recipe was made from, which `tv` keeps on the function it returns. */
export const configOf = (recipe: unknown) => recipe as RecipeConfig;

const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : [value]);
const quoted = (names: string[]) => names.map((name) => `"${name}"`).join(", ");

/**
 * The recipe `from` with a project's values added, or put in place of those
 * of the same name. `component` names it in the errors. Each component wraps
 * it, typed, as `extend<Name>Recipe`.
 */
export function extendRecipe<Recipe>(component: string, from: Recipe, given: object): Recipe {
  const extension = given as Partial<RecipeConfig>;
  const base = configOf(from);
  const slots = Object.keys(base.slots);
  const axes = Object.keys(base.variants);

  /** Refuses a name the recipe does not have, saying which it has. */
  const known = (what: string, name: string, names: string[]) => {
    if (!names.includes(name)) {
      throw new Error(`${component} recipe: ${what} "${name}" is not one of ${quoted(names)}.`);
    }
  };
  const classes = (value: unknown, where: string) => {
    if (value && typeof value === "object" && !Array.isArray(value)) {
      for (const slot of Object.keys(value)) known(`the part of ${where}`, slot, slots);
    }
  };

  for (const slot of Object.keys(extension.slots ?? {})) known("the part", slot, slots);
  const variants: RecipeConfig["variants"] = { ...base.variants };
  /** The names the extension gives a value to, by axis. */
  const replaced: Record<string, string[]> = {};
  for (const [axis, values] of Object.entries(extension.variants ?? {})) {
    known("the axis", axis, axes);
    // A name given `undefined` is not given: the recipe's value is kept.
    const own = Object.entries(values ?? {}).filter(([, value]) => value !== undefined);
    for (const [name, value] of own) classes(value, `${axis} "${name}"`);
    variants[axis] = { ...base.variants[axis], ...Object.fromEntries(own) };
    replaced[axis] = own.map(([name]) => name);
  }
  const named = (axis: string, name: unknown, where: string) => {
    known(`the axis of ${where}`, axis, axes);
    for (const one of list(name)) {
      known(`the ${axis} of ${where}`, String(one), Object.keys(variants[axis] ?? {}));
    }
  };
  for (const rule of extension.compoundVariants ?? []) {
    for (const [axis, name] of Object.entries(rule)) {
      if (axis === "class" || axis === "className") classes(name, "a rule");
      else named(axis, name, "a rule");
    }
  }
  for (const [axis, name] of Object.entries(extension.defaultVariants ?? {})) {
    if (name !== undefined) named(axis, name, "the defaults");
  }

  // A replaced value takes the recipe's rules for it along, or Material's
  // colours come back on a project's `filled` once it is selected. All but a
  // size's: those hold what must outlive a height and a padding of the
  // project's own (the 48dp target, the corner measures a shape reads).
  const kept = base.compoundVariants.flatMap((rule) => {
    let left = rule;
    for (const [axis, own] of Object.entries(replaced)) {
      if (axis === "size" || left[axis] === undefined) continue;
      const names = list(left[axis]);
      const still = names.filter((name) => !own.includes(String(name)));
      if (!still.length) return [];
      if (still.length < names.length) left = { ...left, [axis]: still };
    }
    return [left];
  });

  // Not `tv({ extend })`: that merges a value into the one of the same name,
  // which leaves Material's pressed corners on a project's `round`.
  return tv({
    slots: Object.fromEntries(
      slots.map((slot) => [slot, [base.slots[slot], extension.slots?.[slot]]]),
    ),
    variants,
    compoundVariants: [...kept, ...(extension.compoundVariants ?? [])],
    defaultVariants: { ...base.defaultVariants, ...extension.defaultVariants },
  } as never) as unknown as Recipe;
}

const said = new Set<string>();

/** Says `message` as an error in the console, once however often it is asked. */
export function sayOnce(message: string) {
  if (said.has(message)) return;
  said.add(message);
  console.error(message);
}

/**
 * Says each name `look` gives that the recipe does not have: it draws a
 * component with classes missing, in silence otherwise. It does not throw: a
 * page already live is not taken down by a name.
 */
export function sayUnknownNames(
  component: string,
  recipe: unknown,
  look: Record<string, string | undefined>,
) {
  for (const [axis, name] of Object.entries(look)) {
    const names = Object.keys(configOf(recipe).variants[axis] ?? {});
    if (name !== undefined && !names.includes(name)) {
      sayOnce(`${component}: ${axis} "${name}" is not in the recipe, which has ${quoted(names)}.`);
    }
  }
}
