import type { ReactNode } from 'react';
import { TextField, type TextFieldProps } from 'ui/ds';
import { cn } from 'ui/ds/utils';

/** The least height of a field of several lines, which grows with what it holds. */
const AREA = { small: 'min-h-16', medium: 'min-h-24', large: 'min-h-72' } as const;

/**
 * Where a control at the field's end stands: set in from the right by the cut and the room the row keeps around it, so its corner is
 * inside the cut, its focus ring drawn inside its own box, since the kit's own, outside it, would cross the field's edge.
 */
const END = 'mr-4 ml-2 flex py-1 **:outline-offset-[-3px]!';

/**
 * A form's text field, the kit's: a line, or with `area` a growing box of several, its `hint` beneath it. Read-only, it takes no words
 * and shows no placeholder. Every other prop is the kit's `TextField`'s, but those of its look, which is the board's one.
 * @param props.label What the field is, above it.
 * @param props.hideLabel Keeps the label for a screen reader alone, where the field's place or its placeholder says what it is.
 * @param props.hint A line beneath it, which its error takes the place of.
 * @param props.lead Text written ahead of the value, which the value does not hold, half the field at most.
 * @param props.end A control inside the field at its end, a small button.
 * @param props.mono Sets what is typed in the mono face: a name, a list, code.
 * @param props.area The least height of a field of several lines; none for one line.
 * @param props.wide Gives it the whole row among a `FormFields`' columns.
 * @param props.placeholder What an empty field shows.
 * @param props.className Classes for the field's own place.
 */
export function FormField({
  label,
  hideLabel = false,
  hint,
  lead,
  end,
  mono = false,
  area,
  wide = false,
  placeholder,
  className,
  ...field
}: Omit<
  TextFieldProps,
  | 'label'
  | 'aria-label'
  | 'supportingText'
  | 'prefix'
  | 'trailingIcon'
  | 'multiline'
  | 'inputClassName'
  | 'classNames'
  | 'variant'
  | 'shape'
> & {
  label: string;
  hideLabel?: boolean;
  hint?: ReactNode;
  lead?: string | undefined;
  end?: ReactNode;
  mono?: boolean;
  area?: keyof typeof AREA | undefined;
  wide?: boolean;
}) {
  return (
    <TextField
      {...field}
      {...(hideLabel ? { 'aria-label': label } : { label })}
      {...(lead === undefined ? {} : { prefix: lead })}
      {...(end === undefined ? {} : { trailingIcon: end, classNames: { trailingIcon: END } })}
      supportingText={hint || undefined}
      multiline={area !== undefined}
      placeholder={field.isReadOnly ? undefined : placeholder}
      inputClassName={cn(mono && 'font-mono', area && AREA[area])}
      className={cn(wide && 'col-span-full', className)}
    />
  );
}
