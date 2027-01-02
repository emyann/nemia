import { useRef, useState, type ReactNode } from 'react';
import { Select, SelectItem } from 'ui/ds';
import { Pending, useWaitSaid, WORKING } from 'ui/parts';
import { cn } from '@/lib/utils';

/** A choice of a select: the key it is picked by, its words, how they are drawn where not plain, and a note under them in the list. */
export type SelectChoice = { id: string; label: string; drawn?: ReactNode; note?: string | undefined };

/** Where the wait stands while a pick is out: in the chevron's column, the chevron gone. */
const WAITS = { leadingIcon: 'col-start-5 mr-4 ml-0', chevron: 'hidden' };

/**
 * One choice among a few, the kit's `Select` over a list of `choices`. While a pick is `pending` the look's wait stands in the chevron's
 * place, and the field keeps its look and the focus but opens nothing and takes no other pick, whatever `isDisabled` says.
 * @param props.label What is chosen, above the field.
 * @param props.hideLabel Keeps the label for a screen reader alone, where a column's heading already says it.
 * @param props.hint A line beneath it, which its error takes the place of.
 * @param props.choices What may be picked, in order.
 * @param props.value The id chosen, `''` for none.
 * @param props.onChange Given the id picked.
 * @param props.placeholder What it shows with none chosen.
 * @param props.isDisabled Whether it is off.
 * @param props.isInvalid Whether what is chosen is refused.
 * @param props.errorMessage Why it is refused.
 * @param props.pending Whether a pick is still out.
 * @param props.className Classes for the field's own place.
 */
export function SelectField({
  label,
  hideLabel = false,
  hint,
  choices,
  value,
  onChange,
  placeholder = 'Choose',
  isDisabled = false,
  isInvalid = false,
  errorMessage,
  pending = false,
  className,
  ...marks
}: {
  label: string;
  hideLabel?: boolean;
  hint?: ReactNode;
  choices: readonly SelectChoice[];
  value: string;
  onChange: (id: string) => void;
  placeholder?: string | undefined;
  isDisabled?: boolean;
  isInvalid?: boolean;
  errorMessage?: string;
  pending?: boolean;
  className?: string;
  [mark: `data-${string}`]: string | boolean | undefined;
}) {
  const held = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  useWaitSaid(held, pending, WORKING);
  return (
    <div {...marks} ref={held} className={cn('min-w-0', className)}>
      <Select
        {...(hideLabel ? { 'aria-label': label } : { label })}
        {...(pending ? { leadingIcon: <Pending size={16} />, classNames: WAITS } : {})}
        supportingText={hint || undefined}
        errorMessage={errorMessage}
        value={value === '' ? null : value}
        onChange={(key) => {
          if (!pending) onChange(key === null ? '' : String(key));
        }}
        isOpen={open && !pending}
        onOpenChange={(next) => setOpen(next && !pending)}
        placeholder={placeholder}
        isDisabled={isDisabled && !pending}
        isInvalid={isInvalid}
      >
        {choices.map(({ id, label: words, drawn, note }) => (
          <SelectItem key={id} id={id} textValue={words} label={drawn ?? words} supportingText={note || undefined} />
        ))}
      </Select>
    </div>
  );
}
