import type { ReactNode } from 'react';
import { TextField, type TextFieldProps } from '../ui/ds';
import { cn } from '../ui/ds/utils';

/** The least height of a field of several lines, which grows with what it holds. */
const AREA = { small: 'min-h-16', medium: 'min-h-24', large: 'min-h-72' } as const;

/**
 * A form's text field, the kit's: a line, or with `area` a growing box of several, its `hint` beneath it. `mono` sets what is typed in the
 * mono face (a name, a list, code), and `wide` gives it the whole row among a `FormFields`' columns. Read-only, it takes no words and
 * shows no placeholder. Every other prop is the kit's `TextField`'s.
 */
export function FormField({
  hint,
  mono = false,
  area,
  wide = false,
  placeholder,
  ...field
}: Omit<TextFieldProps, 'supportingText' | 'multiline' | 'className' | 'inputClassName'> & {
  hint?: ReactNode;
  mono?: boolean;
  area?: keyof typeof AREA;
  wide?: boolean;
}) {
  return (
    <TextField
      {...field}
      supportingText={hint || undefined}
      multiline={area !== undefined}
      placeholder={field.isReadOnly ? undefined : placeholder}
      inputClassName={cn(mono && 'font-mono', area && AREA[area])}
      className={wide ? 'col-span-full' : undefined}
    />
  );
}
