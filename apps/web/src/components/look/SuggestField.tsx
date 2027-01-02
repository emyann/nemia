import { useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Collection, ListBoxItem, ListBoxLoadMoreItem } from 'react-aria-components';
import { Body, ComboBox, ComboBoxItem } from 'ui/ds';
import { Pending, useWaitSaid, WORKING } from 'ui/parts';
import { cn } from '@/lib/utils';
import { SuggestionsWait } from './CutSearchPanel';

/** A suggestion of a field: the key it is picked by, its words, and a note beside them (how many hold it). */
export type Suggestion = { id: string; label: string; hint?: string };

/** Where the wait stands while what was given is out: in the chevron's column, the chevron gone. */
const WAITS = { leadingIcon: 'col-start-5 mr-4 ml-0', trigger: 'hidden' };

/** What an open list holds ahead of its suggestions while the ones for what is typed are read. */
const READING_AGAIN = (
  <ListBoxLoadMoreItem isLoading>
    <SuggestionsWait held />
  </ListBoxLoadMoreItem>
);

/** What it holds while there are none yet: a line that is no choice, so the kit does not say the list is empty. */
const READING_FIRST = (
  <ListBoxItem isDisabled aria-label="Reading suggestions…" textValue="Reading suggestions…">
    <SuggestionsWait held={false} />
  </ListBoxItem>
);

/** Keeps every suggestion: the caller filters them, by what is typed. */
const keepsAll = () => true;

/**
 * A line of text with suggestions under it, the kit's `ComboBox` over free text: a value no suggestion holds can be given. A pick the
 * caller writes as the text folds the list, which opens again as the text changes. While what was given is `pending` the look's wait
 * stands at the field's end, and no pick and no submit is heard; typing stays open.
 * @param props.label What the field is, above it.
 * @param props.hint A line beneath it.
 * @param props.text What is typed.
 * @param props.onText Given the text at each change.
 * @param props.suggestions What is offered for `text`, which the caller filters.
 * @param props.onPick Given the id of the suggestion picked.
 * @param props.onSubmit Given the text at an Enter no suggestion is highlighted for; without it that Enter is the form's.
 * @param props.reading Whether the suggestions for `text` are still being read.
 * @param props.pending Whether what was given is still out.
 * @param props.placeholder What an empty field shows.
 * @param props.isDisabled Whether it is off.
 * @param props.menuTrigger What opens the list: the focus, or the first letter typed.
 * @param props.className Classes for the field's own place.
 */
export function SuggestField({
  label,
  hint,
  text,
  onText,
  suggestions,
  onPick,
  onSubmit,
  reading = false,
  pending = false,
  placeholder,
  isDisabled = false,
  menuTrigger = 'focus',
  className,
  ...marks
}: {
  label: string;
  hint?: ReactNode;
  text: string;
  onText: (text: string) => void;
  suggestions: readonly Suggestion[];
  onPick: (id: string) => void;
  onSubmit?: (text: string) => void;
  reading?: boolean;
  pending?: boolean;
  placeholder?: string;
  isDisabled?: boolean;
  menuTrigger?: 'focus' | 'input';
  className?: string;
  [mark: `data-${string}`]: string | boolean | undefined;
}) {
  const held = useRef<HTMLDivElement>(null);
  const [picked, setPicked] = useState<string | null>(null);
  useWaitSaid(held, pending, WORKING);
  const submits = (event: KeyboardEvent<HTMLElement>) => {
    const typed = text.trim();
    if (onSubmit === undefined || event.key !== 'Enter' || typed === '') return;
    if (!(event.target instanceof HTMLInputElement) || event.target.getAttribute('aria-activedescendant') !== null) return;
    event.preventDefault();
    if (!pending) onSubmit(typed);
  };
  return (
    <div {...marks} ref={held} onKeyDownCapture={submits} className={cn('min-w-0', className)}>
      <ComboBox
        label={label}
        supportingText={hint || undefined}
        {...(pending ? { leadingIcon: <Pending size={16} /> } : {})}
        classNames={pending ? WAITS : {}}
        allowsCustomValue
        defaultFilter={keepsAll}
        menuTrigger={menuTrigger}
        inputValue={text}
        onInputChange={onText}
        value={text === picked ? picked : null}
        onChange={(key) => {
          if (key === null || pending) return;
          setPicked(String(key));
          onPick(String(key));
        }}
        placeholder={placeholder}
        isDisabled={isDisabled}
      >
        {reading && (suggestions.length > 0 ? READING_AGAIN : READING_FIRST)}
        <Collection items={suggestions}>
          {(one) => (
            <ComboBoxItem
              id={one.id}
              textValue={one.id}
              label={one.label}
              trailingIcon={
                one.hint && (
                  <Body size="small" component="span" className="font-mono">
                    {one.hint}
                  </Body>
                )
              }
            />
          )}
        </Collection>
      </ComboBox>
    </div>
  );
}
