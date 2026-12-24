import { useId } from 'react';
import { Body, Switch, TextField } from '@/components/ui/ds';
import type { SettingType } from 'objects';
import type { EditedValue } from '@/lib/settingEdit';
import { AmountField } from '../field/AmountField';

/** The text past which a value is typed in a field that grows. */
const SHORT = 60;

/**
 * Whether a value is drawn on lines of its own: a text of several lines, or a long one.
 * @param value The value; null for none.
 */
export const isLong = (value: EditedValue | null) => typeof value === 'string' && (value.length > SHORT || value.includes('\n'));

/**
 * The field of a value by its type: a switch for a boolean, a number field for a number, a text field for a string, which grows where
 * the value in use is long. It says each change as it is typed, null for a number emptied, and judges none: `error` is the api's.
 * @param props.type The type the value takes.
 * @param props.label The field's name.
 * @param props.description A line under it: what the value is for.
 * @param props.value The value it holds; null for none.
 * @param props.long Whether a text's field grows (`isLong`), said by the value in use so the field stays the same while it is typed.
 * @param props.onChange Hears each change.
 * @param props.error Why the api refused the value; none where it did not.
 * @param props.isDisabled Whether it takes no input.
 */
export function ValueField({
  type,
  label,
  description,
  value,
  long = false,
  onChange,
  error,
  isDisabled,
}: {
  type: SettingType;
  label: string;
  description?: string;
  value: EditedValue | null;
  long?: boolean;
  onChange: (value: EditedValue | null) => void;
  error?: string;
  isDisabled?: boolean;
}) {
  const refused = useId();
  const field = { label, supportingText: description, isInvalid: error !== undefined, errorMessage: error, isDisabled };
  if (type === 'number')
    return (
      <AmountField
        {...field}
        kind="number"
        validationBehavior="aria"
        value={typeof value === 'number' ? value : null}
        onAmount={onChange}
      />
    );
  if (type === 'string')
    return (
      <TextField {...field} validationBehavior="aria" multiline={long} value={value === null ? '' : String(value)} onChange={onChange} />
    );
  return (
    <>
      <Switch
        labelPosition="start"
        supportingText={description}
        isSelected={value === true}
        onChange={onChange}
        isDisabled={isDisabled}
        aria-describedby={error === undefined ? undefined : refused}
      >
        {label}
      </Switch>
      {error !== undefined && (
        <Body id={refused} size="small" component="p" role="alert" className="text-failure">
          {error}
        </Body>
      )}
    </>
  );
}
