import React, { type JSX } from "react";
import { type IconProp, renderIcon } from "../icons";
import Button from "./Button";
import { DialogContentView } from "./DialogContentView";

// The recipe is the client part's; a project imports it from here.
export {
  DialogActions,
  type DialogActionsProps,
  type DialogContentRecipe,
  DialogContentRecipeContext,
  type DialogContentRecipeExtension,
  dialogContentRecipe,
  extendDialogContentRecipe,
} from "./DialogContentView";

export type { IconProp };

type ActionConfig = {
  label: string;
  onPress?: () => void;
  /** The request this action started is running: it draws a spinner and
   *  takes no second press. While `confirm` is loading, `cancel` is
   *  disabled, and `ModalDialog` is not dismissed. */
  isLoading?: boolean;
  isDisabled?: boolean;
  /** `"error"` for an action that destroys something: "Delete", "Discard". */
  color?: "primary" | "error";
  /** `"submit"` with `form`, the `id` of a form among the dialog's
   *  `children`: the action then submits that form, as Enter in a field
   *  of it does. */
  type?: "button" | "submit";
  form?: string;
  /** What a screen reader hears when the action starts loading: the
   *  project's words (`extendLoadingButtonRecipe`), or "Loading". */
  loadingLabel?: string;
};

type Actions = {
  confirm: ActionConfig;
  cancel: ActionConfig;
};

type BaseDialogContentProps = {
  title: string;
  className?: string;
  /** Classes for the named parts. */
  classNames?: {
    header?: string;
    icon?: string;
    title?: string;
    supportingText?: string;
    body?: string;
    actions?: string;
  };
  isHovered?: boolean;
  isFocused?: boolean;
};

type StructuredDialogContentProps = BaseDialogContentProps & {
  icon?: IconProp;
  supportingText?: string | React.ReactNode;
  actions?: JSX.Element | Actions;
  children?: never;
};

type ChildrenDialogContentProps = BaseDialogContentProps & {
  icon?: never;
  supportingText?: never;
  actions?: never;
  children: React.ReactNode;
};

/** Content of your own between the headline and the actions. */
type ContentDialogContentProps = BaseDialogContentProps & {
  icon?: IconProp;
  supportingText?: string | React.ReactNode;
  /** Two buttons, an element, or `"content"`: the children fill the foot
   *  themselves, with `DialogActions`. */
  actions: JSX.Element | Actions | "content";
  children: React.ReactNode;
};

export type DialogContentProps =
  | StructuredDialogContentProps
  | ChildrenDialogContentProps
  | ContentDialogContentProps;

/**
 * What an MD3 dialog holds: an optional icon, the headline, supporting text
 * and the actions, or children of your own in their place. With `children`
 * alone nothing else is drawn, the `title` included: write the headline
 * yourself (`<Headline size="medium">`).
 *
 * With `children` and `actions` together, the children are the dialog's
 * content, between the headline and the actions: a form, a list, a tree.
 * The kit still draws the headline and the two buttons, and `ModalDialog`
 * still holds the dialog open while one of them is loading:
 *
 *   <ModalDialog
 *     title="Rename"
 *     actions={{
 *       cancel: { label: "Cancel", onPress: close },
 *       confirm: { label: "Rename", type: "submit", form: "rename", isLoading: saving },
 *     }}
 *   >
 *     <form id="rename" onSubmit={save}>
 *       <TextField label="Name" autoFocus />
 *     </form>
 *   </ModalDialog>
 *
 * `actions` is two buttons, `{ confirm, cancel }`, each a `label`, an
 * `onPress`, and `isLoading`, `isDisabled` and `color` where needed, or an
 * element of your own:
 *
 *   actions={{
 *     cancel: { label: "Cancel", onPress: close },
 *     confirm: { label: "Delete", color: "error", isLoading: deleting, onPress: remove },
 *   }}
 *
 * Where the content knows its own actions (a form that is a component, a deck
 * whose buttons change from card to card), `actions="content"` leaves the foot
 * to it: it writes its buttons in a `DialogActions`, and they are drawn in the
 * foot, after the content. A submit button there is outside the form in the
 * page, and so names it (`type="submit" form="rename"`). The foot is not drawn
 * while nothing fills it. `ModalDialog` cannot see those buttons: while one
 * is loading, give it `isPending`.
 *
 * The dialog is between 280dp and 560dp wide, Material's measures: it takes
 * the width its content asks for up to 560dp, and text wraps there. Another
 * maximum is a `className` (`max-w-sm`, `max-w-none`).
 *
 * **Its look is a recipe** (`dialogContentRecipe`): a project gives its own
 * classes to a part with `extendDialogContentRecipe` and `RecipesProvider`,
 * which reaches every `Dialog` and `ModalDialog`. It is drawn by a client part
 * (`DialogContentView.tsx`); this file is server-safe, so a server page may
 * pass an icon component.
 *
 * Parts, each with its `data-slot` and its key in `classNames`: `header`
 * (`dialog-content-header`), `icon` (`dialog-content-icon`), `title`
 * (`dialog-content-title`), `supportingText`
 * (`dialog-content-supporting-text`), `body`, your children (`dialog-body`),
 * and `actions` (`dialog-content-actions`). The root is
 * `data-slot="dialog-content"` and takes `className`.
 *
 * Spec: https://m3.material.io/components/dialogs/{overview,specs,guidelines,accessibility}
 */
export function DialogContent({
  title,
  icon,
  supportingText,
  actions,
  children,
  className,
  classNames,
}: DialogContentProps) {
  return (
    <DialogContentView
      title={title}
      icon={renderIcon(icon)}
      supportingText={supportingText}
      actions={actions && actions !== "content" && drawnActions(actions)}
      isFootOpen={actions === "content"}
      className={className}
      classNames={classNames}
    >
      {children}
    </DialogContentView>
  );
}

/** The element given, or the two buttons `actions` describes. */
function drawnActions(actions: JSX.Element | Actions) {
  if (React.isValidElement(actions)) return actions;

  const { confirm, cancel } = actions as Actions;
  return (
    <>
      <Button
        variant="text"
        color={cancel.color}
        onPress={cancel.onPress}
        isLoading={cancel.isLoading}
        loadingLabel={cancel.loadingLabel}
        isDisabled={cancel.isDisabled || confirm.isLoading}
        type={cancel.type}
        form={cancel.form}
      >
        {cancel.label}
      </Button>
      <Button
        color={confirm.color}
        onPress={confirm.onPress}
        isLoading={confirm.isLoading}
        loadingLabel={confirm.loadingLabel}
        isDisabled={confirm.isDisabled || cancel.isLoading}
        type={confirm.type}
        form={confirm.form}
      >
        {confirm.label}
      </Button>
    </>
  );
}

export default DialogContent;
