"use client";

import {
  Children,
  cloneElement,
  createContext,
  type CSSProperties,
  type FieldsetHTMLAttributes,
  Fragment,
  type HTMLAttributes,
  isValidElement,
  type ReactNode,
  type Ref,
  useContext,
} from "react";
import {
  Form as AriaForm,
  type FormProps as AriaFormProps,
  HeadingContext,
} from "react-aria-components";

import { extendRecipe, type RecipeExtension } from "../recipe";
import { useRecipe } from "../recipes-provider";
import { tv } from "../utils";
import { InlineAlert } from "./InlineAlert";

/** What a form stands in: a page, or a surface that floats over it. */
export type FormSurface = "page" | "dialog";
/** Where a form's actions stand in their row: at its start (the left, in a
 *  page read from left to right) or at its end. */
export type FormActionsSide = "start" | "end";

const SURFACES: readonly string[] = ["page", "dialog"] satisfies FormSurface[];
const SIDES: readonly string[] = ["start", "end"] satisfies FormActionsSide[];

/** The classes of the kit's form: the field `look` of its recipe. */
const formLook = tv({
  slots: {
    base: "flex min-w-0 flex-col gap-5",
    section: "m-0 flex min-w-0 flex-col gap-5 border-0 p-0",
    // A legend is no part of the flow around it, so its space is its own.
    legend: "mb-4 p-0 text-title-small font-title-small",
    // As many columns as there is room for, up to `--form-columns`: a column
    // is never under `--form-column-min`, nor under its share of the row. Not
    // a container query, which would take its width from a dialog that is as
    // wide as its content.
    fields:
      "grid min-w-0 gap-[var(--form-gap)] [--form-gap:1.25rem] grid-cols-[repeat(auto-fill,minmax(max(min(100%,var(--form-column-min,15rem)),calc((100%-(var(--form-columns)-1)*var(--form-gap))/var(--form-columns))),1fr))]",
    errorMessage: "",
    actions: "flex flex-wrap items-center gap-2",
  },
  variants: {
    surface: { page: {}, dialog: {} },
    side: {
      start: { actions: "justify-start" },
      end: { actions: "justify-end" },
    },
  },
});

/**
 * What a project chooses of a form: `actionsSide`, where its actions stand on
 * each surface, which is data, since the form also writes them in the order
 * that side asks for; and `look`, its classes, a `tv` as another component's
 * recipe is. Made by `extendFormRecipe`.
 */
export type FormRecipe = {
  readonly actionsSide: Readonly<Record<FormSurface, FormActionsSide>>;
  readonly look: typeof formLook;
};

/**
 * The kit's form, as a recipe: the side of its actions (the start on a page,
 * the end in a dialog) and its parts. It is the one drawn where neither
 * `FormRecipeContext` nor `RecipesProvider` gives one; a project's own is
 * `extendFormRecipe`.
 */
export const formRecipe: FormRecipe = {
  actionsSide: { page: "start", dialog: "end" },
  look: formLook,
};

/** What a project puts in place of a side, or adds to a part's classes:
 *  `RecipeExtension` says what each part does. */
export type FormRecipeExtension = {
  actionsSide?: Partial<Record<FormSurface, FormActionsSide>>;
} & RecipeExtension<
  "base" | "section" | "legend" | "fields" | "errorMessage" | "actions",
  Record<never, never>,
  { surface?: FormSurface; side?: FormActionsSide }
>;

declare module "../recipes-provider" {
  interface Recipes {
    form: FormRecipe;
  }
}

/**
 * A project's form: a recipe (the kit's unless another is given) with the
 * project's sides in place of the kit's, and its classes added to the parts.
 * Given to `RecipesProvider` as `form`, every one under it is drawn with it.
 *
 *   const form = extendFormRecipe({
 *     actionsSide: { page: "end" },
 *     slots: { legend: "uppercase" },
 *   });
 *
 * `actionsSide` names one surface or both; the one it leaves out keeps its
 * side. A side is given once here and never on a form: the order of the
 * actions follows it, the main one first at the start, last at the end.
 *
 * A rule may name `surface` (`page`, `dialog`) and `side` (`start`, `end`):
 * `{ surface: "dialog", class: { actions: "pt-2" } }`. The narrowest a column of
 * `FormFields` may be is a measure, 15rem where none is given:
 * `slots: { fields: "[--form-column-min:20rem]" }`, and the space between two
 * fields another, `--form-gap`.
 *
 * What was refused is drawn by `InlineAlert`, and follows its recipe.
 */
export function extendFormRecipe(
  { actionsSide, ...look }: FormRecipeExtension,
  from: FormRecipe = formRecipe,
): FormRecipe {
  const given = Object.entries(actionsSide ?? {}).filter(([, side]) => side !== undefined);
  for (const [surface, side] of given) {
    if (!SURFACES.includes(surface))
      throw new Error(`Form recipe: the surface "${surface}" is not one of ${SURFACES.join(", ")}.`);
    if (!SIDES.includes(side))
      throw new Error(`Form recipe: the side "${side}" is not one of ${SIDES.join(", ")}.`);
  }
  return {
    actionsSide: { ...from.actionsSide, ...Object.fromEntries(given) },
    look: extendRecipe("Form", from.look, look),
  };
}

/** A recipe for the forms under it alone. It wins over `RecipesProvider`, the
    usual way; empty where none is given. */
export const FormRecipeContext = createContext<FormRecipe | null>(null);

const useFormRecipe = () => useRecipe("form", FormRecipeContext, formRecipe);

/** Whether this stands in a React Aria dialog, which alone hands a title's
    slot down: a dialog, a popover, a modal sheet, a surface that grows. */
function useInDialog() {
  const heading = useContext(HeadingContext);
  return !!heading && "slots" in heading && heading.slots?.title !== undefined;
}

/** The actions one by one, a fragment's own among them, each with a key that
    stays its own when their order turns. */
function each(actions: ReactNode, within = ""): ReactNode[] {
  return Children.toArray(actions).flatMap((action) => {
    if (!isValidElement<{ children?: ReactNode }>(action)) return [action];
    const key = `${within}${action.key}`;
    return action.type === Fragment
      ? each(action.props.children, `${key}/`)
      : [cloneElement(action, { key })];
  });
}

export type FormProps = Omit<AriaFormProps, "className"> & {
  ref?: Ref<HTMLFormElement>;
  /** What the last send was refused for, one line between the fields and the
   *  actions, announced when it arrives. Clear it as the form is sent again:
   *  the same words left in place are not announced twice. */
  errorMessage?: ReactNode;
  /** The form's buttons, **the main one first**, side by side or in a
   *  fragment. The form draws them in this order where its row stands at the
   *  start, and the other way round, the main one last, where it stands at the
   *  end. */
  actions?: ReactNode;
  /** What the form stands in. Left out, the form finds it: `dialog` in a
   *  dialog, a popover, a modal sheet or a surface that grows, else `page`. Say
   *  it for a surface that is no dialog (a side sheet docked beside the page). */
  surface?: FormSurface;
  className?: string;
  /** Classes for the named parts. */
  classNames?: { errorMessage?: string; actions?: string };
};

/**
 * A form: its fields, one line for what was refused, and its actions.
 *
 *   <Form
 *     onSubmit={save}
 *     errorMessage={refusal}
 *     actions={
 *       <>
 *         <Button type="submit" isLoading={saving}>Save</Button>
 *         <Button variant="text" onPress={discard}>Discard</Button>
 *       </>
 *     }
 *   >
 *     <FormFields columns={2}>
 *       <TextField label="First name" />
 *       <TextField label="Last name" />
 *     </FormFields>
 *     <FormSection legend="Address">…</FormSection>
 *   </Form>
 *
 * It is React Aria's `Form`, with its props and its defaults: `onSubmit` or
 * `action`, `validationErrors` by field name, and `validationBehavior`,
 * `native` by default: where the page alone decides what is valid, give
 * `aria`. Write `event.preventDefault()` in `onSubmit`, as on any form.
 *
 * **The actions are written once, the main one first**, and the form places
 * them by what it stands in: at the start on a page, the main one first; at
 * the end in a dialog, a popover or another floating surface, the main one
 * last, nearest the edge. Their order on the page is the real one, so Tab
 * goes through them as they are seen. Each child of `actions` is one action: a
 * component that draws two buttons is turned as one. A project sets each side
 * once, with `extendFormRecipe`.
 *
 * In a dialog, either way holds:
 *
 * - the form's own `actions`, in a `Dialog`, a `Popover` or a `GrowSurface`;
 * - `ModalDialog`'s `actions`, the confirm with `type: "submit"` and the
 *   form's `id` as its `form`, and no `actions` here. The kit then holds the
 *   dialog open while the confirm is loading.
 *
 * **A refused form keeps the focus where it was**: the form moves none. Its
 * submit button takes `isLoading` while it is sent, never `isDisabled`, which
 * drops the focus. `errorMessage` is for the form as a whole; an error of one
 * field is that field's.
 *
 * `FormFields` lays fields in columns, and `FormSection` groups them under a
 * legend. With react-hook-form, `onSubmit={form.handleSubmit(save)}` and
 * `validationBehavior="aria"`.
 *
 * Its look is a recipe (`formRecipe`): `extendFormRecipe` and
 * `RecipesProvider`. The root is `data-slot="form"` with `data-surface`, and
 * takes `className`. Its parts are `errorMessage` (`form-error-message`) and
 * `actions` (`form-actions`, with `data-side`), the keys of `classNames`.
 *
 * Material 3 does not describe this component. What it borrows:
 *
 * - **The space between fields**:
 *   https://m3.material.io/components/text-fields/guidelines — 20dp, the
 *   least that holds an error without moving what is under it.
 * - **The actions in a dialog**:
 *   https://m3.material.io/components/dialogs/guidelines — at the trailing
 *   edge, the confirming one nearest to it; 8dp apart
 *   (https://m3.material.io/components/dialogs/specs).
 * - **The refusal's colour**: https://m3.material.io/styles/color/roles —
 *   `error`, through `InlineAlert`.
 */
export function Form({
  children,
  errorMessage,
  actions,
  surface: surfaceProp,
  className,
  classNames,
  ...rest
}: FormProps) {
  const recipe = useFormRecipe();
  const inDialog = useInDialog();
  const surface = surfaceProp ?? (inDialog ? "dialog" : "page");
  const side = recipe.actionsSide[surface];
  const s = recipe.look({ surface, side });
  const written = each(actions);
  const buttons = side === "end" ? [...written].reverse() : written;

  return (
    <AriaForm
      data-slot="form"
      data-surface={surface}
      {...rest}
      className={s.base({ className })}
    >
      {children}
      {errorMessage && (
        <InlineAlert
          variant="text"
          color="error"
          data-slot="form-error-message"
          className={s.errorMessage({ className: classNames?.errorMessage })}
        >
          {errorMessage}
        </InlineAlert>
      )}
      {buttons.length > 0 && (
        <div
          data-slot="form-actions"
          data-side={side}
          className={s.actions({ className: classNames?.actions })}
        >
          {buttons}
        </div>
      )}
    </AriaForm>
  );
}

export type FormSectionProps = FieldsetHTMLAttributes<HTMLFieldSetElement> & {
  /** What the fields have in common: the group's name, drawn over them. */
  legend: ReactNode;
  children: ReactNode;
  className?: string;
  /** Classes for the named parts. */
  classNames?: { legend?: string };
};

/**
 * Fields of a form that belong together, under a legend: a `fieldset`, so a
 * screen reader says the legend as the person enters it.
 *
 *   <FormSection legend="Delivery">
 *     <FormFields columns={2}>…</FormFields>
 *     <Switch>Leave it at the door</Switch>
 *   </FormSection>
 *
 * It reads `Form`'s recipe, as its parts `section` (the root,
 * `data-slot="form-section"`) and `legend` (`form-legend`, a key of
 * `classNames`). The legend is title-small
 * (https://m3.material.io/styles/typography), 16dp over its fields, which are
 * 20dp apart.
 */
export function FormSection({
  legend,
  children,
  className,
  classNames,
  ...rest
}: FormSectionProps) {
  const s = useFormRecipe().look();
  return (
    <fieldset data-slot="form-section" {...rest} className={s.section({ className })}>
      <legend data-slot="form-legend" className={s.legend({ className: classNames?.legend })}>
        {legend}
      </legend>
      {children}
    </fieldset>
  );
}

export type FormFieldsProps = HTMLAttributes<HTMLDivElement> & {
  /** The most columns the fields take. They take fewer where a column would
   *  be under 15rem, and one where there is room for no more.
   *  @default 1 */
  columns?: 1 | 2 | 3;
  children: ReactNode;
  className?: string;
};

/**
 * The fields of a form, 20dp apart, in up to `columns` columns as there is
 * room: the room of the form itself, not of the window. A field that takes
 * the whole row takes the class `col-span-full`, where it has one of its own
 * or in a `div` around it.
 *
 *   <FormFields columns={2}>
 *     <TextField label="First name" />
 *     <TextField label="Last name" />
 *     <TextField label="Email" className="col-span-full" />
 *   </FormFields>
 *
 * It reads `Form`'s recipe, as its part `fields` (`data-slot="form-fields"`).
 * The 20dp are Material's least between text fields
 * (https://m3.material.io/components/text-fields/guidelines).
 */
export function FormFields({
  columns = 1,
  children,
  className,
  style,
  ...rest
}: FormFieldsProps) {
  const s = useFormRecipe().look();
  return (
    <div
      data-slot="form-fields"
      {...rest}
      className={s.fields({ className })}
      style={{ "--form-columns": columns, ...style } as CSSProperties}
    >
      {children}
    </div>
  );
}

export default Form;
