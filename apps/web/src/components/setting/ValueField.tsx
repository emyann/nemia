import { useId } from 'react';
import { Body, Switch } from 'ui/ds';
import type { SettingChoice, SettingType } from 'objects';
import type { EditedValue } from '@/lib/settingEdit';
import { AmountField, RadioTile, RadioTileGroup } from 'ui/parts';
import { FormField } from '@/components/look';

/** The text past which a value is typed in a field that grows. */
const SHORT = 60;

/**
 * Whether a value is drawn on lines of its own: a text of several lines, or a long one.
 * @param value The value; null for none.
 */
export const isLong = (value: EditedValue | null) => typeof value === 'string' && (value.length > SHORT || value.includes('\n'));

/**
 * The field of a value by its type: a switch for a boolean, a number field for a number, a text field for a string, which grows where
 * the value in use is long; or, where the setting lists the values it takes, a tile for each, stacked. It says each change as it is made,
 * null for a number emptied, and judges none: `error` is the api's.
 * @param props.type The type the value takes.
 * @param props.choices The values it takes, each with what it means, in the order they are drawn; none where it takes any.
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
  choices,
  label,
  description,
  value,
  long = false,
  onChange,
  error,
  isDisabled,
}: {
  type: SettingType;
  choices?: readonly SettingChoice[] | null;
  label: string;
  description?: string;
  value: EditedValue | null;
  long?: boolean;
  onChange: (value: EditedValue | null) => void;
  error?: string;
  isDisabled?: boolean;
}) {
  const refused = useId();
  const judged = { label, isInvalid: error !== undefined, errorMessage: error, isDisabled };
  const field = { ...judged, supportingText: description };
  if (choices)
    return (
      <RadioTileGroup
        {...field}
        layout="column"
        validationBehavior="aria"
        value={value === null ? null : String(value)}
        onChange={onChange}
      >
        {choices.map((one) => (
          <RadioTile key={one.const} value={one.const} title={one.const} description={one.description} />
        ))}
      </RadioTileGroup>
    );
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
      <FormField
        {...judged}
        hint={description}
        validationBehavior="aria"
        area={long ? 'medium' : undefined}
        value={value === null ? '' : String(value)}
        onChange={onChange}
      />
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
