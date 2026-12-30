import type { ReactNode } from 'react';
import { Form as AriaForm } from 'react-aria-components';
import { Body, Button, Label } from 'ui/ds';
import { CutPress } from './CutButton';

/**
 * A form's one action, the press at its foot that sends it: its word, what it does, and whether it is out or off. `onDiscard`, given once
 * there is something to throw away, draws Discard changes after it; `onCancel`, given where the form stands in what closes, draws Cancel
 * after both, off while the send is out alone. `note` is a quiet line on what a send does, and `beside` what else the row holds. `quiet`
 * draws it outlined, for a send that writes nothing yet (a preview, whose answer holds the filled press), or for a form on a page whose
 * filled press is another's.
 */
export interface FormAction {
  readonly label: string;
  readonly onSend: () => void;
  readonly pending: boolean;
  /** Whether it is off for a reason other than its own send being out, which `pending` says. */
  readonly isDisabled: boolean;
  readonly onDiscard?: (() => void) | undefined;
  readonly onCancel?: () => void;
  readonly note?: string;
  readonly beside?: ReactNode;
  readonly quiet?: boolean;
}

/** The row at a form's foot: the press that sends it, filled unless quiet, Discard changes, Cancel, the note, and what stands beside them. */
function ActionRow({ action: { label, pending, isDisabled, onDiscard, onCancel, note, beside, quiet = false } }: { action: FormAction }) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <CutPress type="submit" pending={pending} isDisabled={isDisabled} quiet={quiet} beside={quiet}>
        {label}
      </CutPress>
      {onDiscard && (
        <Button variant="outlined" onPress={onDiscard} isDisabled={pending || isDisabled}>
          Discard changes
        </Button>
      )}
      {onCancel && (
        <Button variant="outlined" onPress={onCancel} isDisabled={pending}>
          Cancel
        </Button>
      )}
      {note !== undefined && (
        <Body component="p" size="small" colorRole="on-surface-variant" className="m-0">
          {note}
        </Body>
      )}
      {beside}
    </div>
  );
}

/**
 * A form, on React Aria's `Form`: its fields (`children`), what the last send was refused for, then its one action, in that order in
 * every form. Its action's press and Enter in a field send it, and the browser never does. With no `action` it draws no press and sends
 * nothing: its fields write as they are typed. Every field in it is marked invalid by its own props, never by the browser.
 *
 * It lays out by its own room, the container `@container/form`. React Aria hands a form's props to any form under it, through a dialog
 * too, so a dialog that holds a form of its own is opened from outside this one.
 */
export function Form({
  label,
  refusal,
  action,
  children,
  ...marks
}: {
  label?: string;
  refusal?: ReactNode;
  action?: FormAction;
  children: ReactNode;
  [mark: `data-${string}`]: string | boolean | undefined;
}) {
  return (
    <AriaForm
      {...marks}
      aria-label={label}
      validationBehavior="aria"
      className="@container/form flex min-w-0 flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        action?.onSend();
      }}
    >
      {children}
      {refusal}
      {action && <ActionRow action={action} />}
    </AriaForm>
  );
}

/** A part of a form under its legend, for fields that belong together. */
export function FormSection({ legend, children }: { legend: string; children: ReactNode }) {
  return (
    <fieldset className="m-0 flex min-w-0 flex-col gap-4">
      <Label component="legend" size="medium" colorRole="on-surface-variant" className="mb-2 uppercase">
        {legend}
      </Label>
      {children}
    </fieldset>
  );
}

/** How many columns a form's fields take as the form has the room: one where it is narrow, whatever is asked. */
const COLUMNS = {
  1: '',
  2: '@md/form:grid-cols-2',
  3: '@md/form:grid-cols-2 @3xl/form:grid-cols-3',
} as const;

/** The fields of a form, evenly apart, in one column or, where the form has the room, in up to `columns` of them. */
export function FormFields({ columns = 1, children }: { columns?: keyof typeof COLUMNS; children: ReactNode }) {
  return <div className={`grid grid-cols-1 gap-4 ${COLUMNS[columns]}`}>{children}</div>;
}
