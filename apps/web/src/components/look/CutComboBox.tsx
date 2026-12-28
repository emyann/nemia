import { useRef, useState } from 'react';
import { ComboBox, Input, Label as FieldLabel, ListBox, ListBoxItem, Popover } from 'react-aria-components';
import { Body, Label } from '@/components/ui/ds';
import { cn } from '@/lib/utils';
import { CutField } from './CutField';
import { SuggestionsWait } from './CutSearchPanel';
import { CHOICE, CHOICES } from './CutSelect';
import { FIELD_LABEL } from './CutTextField';
import { Pending } from './Pending';
import { useWaitSaid, WORKING } from './pressOut';

/** A suggestion of a combo box: the key it is picked by, its words, and a note beside them (how many hold it). */
export type CutSuggestion = { id: string; label: string; hint?: string };

/** One suggestion's row in the list: its words, and its note beside them. */
const suggested = (suggestion: CutSuggestion) => (
  <ListBoxItem id={suggestion.id} textValue={suggestion.label} className={CHOICE}>
    <Body size="medium" component="span" className="flex-1">
      {suggestion.label}
    </Body>
    {suggestion.hint && (
      <Body size="small" component="span" colorRole="on-surface-variant" className="font-mono">
        {suggestion.hint}
      </Body>
    )}
  </ListBoxItem>
);

/**
 * A line of text with suggestions under it, in the look's one field, the cut field: the label above, the suggestions in a list beside the
 * field as the text is typed. `suggestions` is what the caller offers for `text` (it filters), and `reading` says those for it are still
 * being read; picking one is `onPick`, and Enter on text no suggestion is highlighted for is `onSubmit`, so a value no suggestion holds
 * can be given. A pick the caller writes as the text folds the list, which opens again as the text changes. While what was given is
 * `pending` the look's wait stands at the field's end, and no pick and no submit is heard; typing stays open.
 */
export function CutComboBox({
  label,
  text,
  onText,
  suggestions,
  reading = false,
  onPick,
  onSubmit,
  pending = false,
  placeholder,
  className,
}: {
  label: string;
  text: string;
  onText: (text: string) => void;
  suggestions: readonly CutSuggestion[];
  reading?: boolean;
  onPick: (id: string) => void;
  onSubmit: (text: string) => void;
  pending?: boolean;
  placeholder?: string;
  className?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [picked, setPicked] = useState<string | null>(null);
  useWaitSaid(input, pending, WORKING);
  return (
    <ComboBox
      allowsCustomValue
      allowsEmptyCollection
      menuTrigger="focus"
      inputValue={text}
      onInputChange={onText}
      selectedKey={text === picked ? picked : null}
      onSelectionChange={(key) => {
        if (key === null || pending) return;
        setPicked(String(key));
        onPick(String(key));
      }}
      items={suggestions}
      className={cn('flex flex-col gap-1.5', className)}
    >
      <FieldLabel className={FIELD_LABEL}>
        <Label size="large" component="span">
          {label}
        </Label>
      </FieldLabel>
      <CutField>
        <Body size="medium" component="span" className="contents">
          <div className="flex items-center">
            <Input
              ref={input}
              placeholder={placeholder}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && event.currentTarget.getAttribute('aria-activedescendant') === null && text.trim() !== '') {
                  event.preventDefault();
                  if (!pending) onSubmit(text.trim());
                }
              }}
              className="block w-full min-w-0 bg-transparent py-2 pl-3.5 text-on-surface outline-none placeholder:text-on-surface-variant"
            />
            {pending && <Pending size={16} className="mr-4 ml-2 text-on-surface" />}
          </div>
        </Body>
      </CutField>
      <Popover className={CHOICES}>
        {reading && <SuggestionsWait held={suggestions.length > 0} />}
        <ListBox className="max-h-72 overflow-auto outline-none">{suggested}</ListBox>
      </Popover>
    </ComboBox>
  );
}
