import type { ReactNode } from 'react';
import { Input, Label as FieldLabel, Text, TextField, type TextFieldProps } from 'react-aria-components';
import { Body, Label } from '@/components/ui/ds';
import { cn } from '@/lib/utils';
import { CutField } from './CutField';

/** How a field's label is drawn: quiet, above the field, in the label face. */
export const FIELD_LABEL = 'text-on-surface-variant';

/** The control inside the cut field, but for the room at its left, which text ahead of it takes. */
const INPUT = 'block w-full min-w-0 flex-1 bg-transparent py-2 text-on-surface outline-none placeholder:text-on-surface-variant';

/**
 * A line of text in the look's one field, the cut field: its label above it, never floating, the control in the cut frame, and under
 * it a line of help where `description` is given. The value, its change, its name, `isRequired` and the rest are React Aria's
 * `TextField`'s. `lead` is text written ahead of what is typed, fixed; `end` is a control at the field's right end (`CutField`).
 */
export function CutTextField({
  label,
  hideLabel = false,
  description,
  placeholder,
  lead,
  end,
  className,
  ...props
}: Omit<TextFieldProps, 'children' | 'className'> & {
  label: string;
  /** Whether the label is for a screen reader alone, where the field's place or its placeholder says what it is. */
  hideLabel?: boolean;
  description?: string;
  placeholder?: string;
  /** What is written ahead of the value, which the value does not hold; its words are in `label` too, for a screen reader. */
  lead?: string | undefined;
  end?: ReactNode;
  className?: string;
}) {
  return (
    <TextField {...props} className={cn('flex flex-col gap-1.5', className)}>
      <FieldLabel className={hideLabel ? 'sr-only' : FIELD_LABEL}>
        <Label size="large" component="span">
          {label}
        </Label>
      </FieldLabel>
      <CutField end={end}>
        <Body size="medium" component="span" className="contents">
          {lead === undefined ? (
            <Input placeholder={placeholder} className={cn(INPUT, 'pl-3.5')} />
          ) : (
            <span className="flex w-full min-w-0 items-center">
              <span aria-hidden data-field-lead className="max-w-1/2 shrink-0 truncate pl-3.5 text-on-surface-variant">
                {lead}
              </span>
              <Input placeholder={placeholder} className={cn(INPUT, 'pl-0.5')} />
            </span>
          )}
        </Body>
      </CutField>
      {description && (
        <Text slot="description" className={FIELD_LABEL}>
          <Body size="small" component="span">
            {description}
          </Body>
        </Text>
      )}
    </TextField>
  );
}
