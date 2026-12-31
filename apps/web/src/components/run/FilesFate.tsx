/**
 * What becomes of the files a run's or a factory's steps produced, asked in the dialog that deletes it: two choices one under the other,
 * the one taken where nobody says first (`productsFateOf`), with how many files that is and their size.
 */
import { filesWords, type ProductsFate, type Storage } from 'objects';
import { CHOICE } from '@/lib/classes';
import { Body, Radio, RadioGroup } from 'ui/ds';

/** What each choice does with the files, by what is deleted, the default first. */
const CHOICES = {
  Run: [
    { fate: 'delete', label: 'Remove', says: 'They go with the run.' },
    { fate: 'keep', label: 'Keep', says: 'They stay, still listed.' },
  ],
  Factory: [
    { fate: 'keep', label: 'Keep', says: 'They stay, listed in default. Whoever may read files there may read these.' },
    { fate: 'delete', label: 'Remove', says: 'They go with the runs.' },
  ],
} as const satisfies Record<string, readonly { fate: ProductsFate; label: string; says: string }[]>;

/**
 * The choice, in its group `Files`.
 * @param props.of What is deleted.
 * @param props.held What the files come to, off the store's rows; undefined until it is read.
 * @param props.fate The choice taken.
 * @param props.onChange Told the choice pressed.
 * @param props.isDisabled Whether the delete is out, which takes no other choice.
 */
export function FilesFate({
  of,
  held,
  fate,
  onChange,
  isDisabled,
}: {
  of: keyof typeof CHOICES;
  held: Storage['products'] | undefined;
  fate: ProductsFate;
  onChange: (fate: ProductsFate) => void;
  isDisabled: boolean;
}) {
  return (
    <RadioGroup
      label="Files"
      supportingText={held === undefined ? 'Reading…' : filesWords(held)}
      value={fate}
      onChange={(value) => onChange(value === 'keep' ? 'keep' : 'delete')}
      isDisabled={isDisabled}
      className="gap-2"
    >
      {CHOICES[of].map((choice) => (
        <Radio key={choice.fate} value={choice.fate} data-files-fate={choice.fate} className={CHOICE}>
          <span className="min-w-0 space-y-0.5">
            <Body component="span" size="small" className="block font-medium">
              {choice.label}
            </Body>
            <Body component="span" size="small" colorRole="on-surface-variant" className="block leading-snug">
              {choice.says}
            </Body>
          </span>
        </Radio>
      ))}
    </RadioGroup>
  );
}
