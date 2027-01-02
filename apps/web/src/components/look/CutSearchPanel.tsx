import { useContext, type ReactNode } from 'react';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { Collection, ComboBoxStateContext, Header, ListBox, ListBoxItem, ListBoxSection } from 'react-aria-components';
import { Body } from 'ui/ds';
import { cn } from '@/lib/utils';
import { ProgressLine } from './ProgressLine';
import { Reading, ReadingLines } from 'ui/parts';

/** The surface the search bar opens its lines on, and a line in it. */
export const CHOICES = 'min-w-(--trigger-width) overflow-auto bg-surface-container py-2 shadow-elevation-2';
const CHOICE =
  'flex min-h-10 cursor-default items-center gap-2 px-3 py-1.5 text-on-surface outline-none data-focused:bg-on-surface/8 data-selected:bg-secondary-container';

/**
 * One line the search panel offers: the key it is picked by, its words, and what goes with them. `lead` is a mark before the words (a
 * state's dot); `words` are the typed letters its label shows in bold; `tail` is a short note after it in the mono face; `hint` is a
 * quiet count; `look: 'button'` draws it as a button; `keeps` leaves the panel open once it is picked. `key` says the label opens with
 * a key and its colon, drawn quiet in the mono face (`chip` boxes it with its value); `chips` draw a set of such labels, each as a chip;
 * `quiet` draws the line in the quiet ink.
 */
export type CutSearchItem = {
  id: string;
  label: string;
  hint?: string;
  lead?: ReactNode;
  words?: string;
  tail?: string;
  look?: 'button';
  keeps?: boolean;
  key?: 'column' | 'chip';
  chips?: readonly string[];
  quiet?: boolean;
};

/** A group of the search panel: its title, a note under the title, and its lines. */
export type CutSearchSection = { id: string; title?: string; note?: string; items: readonly CutSearchItem[] };

/**
 * `label` with the first place `words` occurs, whatever its case, in bold.
 */
function Marked({ label, words }: { label: string; words: string | undefined }) {
  const at = words === undefined || words === '' ? -1 : label.toLowerCase().indexOf(words.toLowerCase());
  if (words === undefined || at < 0) return label;
  return (
    <>
      {label.slice(0, at)}
      <b className="font-bold">{label.slice(at, at + words.length)}</b>
      {label.slice(at + words.length)}
    </>
  );
}

/** A label that opens with a key and its colon, as the key and the rest. */
const keyOf = (label: string) => {
  const at = label.indexOf(': ');
  return at < 0 ? { key: '', rest: label } : { key: label.slice(0, at + 1), rest: label.slice(at + 2) };
};

/** The mono, quiet face a key is drawn in. */
function Key({ children }: { children: string }) {
  return (
    <Body size="small" component="span" colorRole="on-surface-variant" className="shrink-0 font-mono">
      {children}
    </Body>
  );
}

/** A label with a key, as the board draws it: the key in its own quiet column, or boxed with its value as a chip. */
function Keyed({ item, label }: { item: CutSearchItem; label: string }) {
  const { key, rest } = keyOf(label);
  const value = (
    <span>
      <Marked label={rest} words={item.words} />
    </span>
  );
  if (key === '') return <Marked label={label} words={item.words} />;
  if (item.key === 'chip') {
    return (
      <span className="inline-flex items-center gap-1 border border-outline-variant px-2">
        <Key>{key}</Key> {value}
      </span>
    );
  }
  return (
    <>
      <span className="inline-block w-28 shrink-0">
        <Key>{key}</Key>
      </span>
      {value}
    </>
  );
}

/** A line of the panel as a person reads it: its mark, its words with the typed letters in bold, its tail and its hint. */
function Line({ item }: { item: CutSearchItem }) {
  const words = item.chips ? (
    <span className="inline-flex flex-wrap gap-1">
      {item.chips.map((chip) => (
        <Keyed key={chip} item={{ ...item, key: 'chip' }} label={chip} />
      ))}
    </span>
  ) : item.key ? (
    <Keyed item={item} label={item.label} />
  ) : (
    <Marked label={item.label} words={item.words} />
  );
  return (
    <>
      {item.lead}
      <Body
        size="medium"
        component="span"
        colorRole={item.quiet ? 'on-surface-variant' : undefined}
        className={cn('min-w-0 flex-1', item.look === 'button' ? 'text-center' : item.chips ? '' : 'truncate')}
      >
        {words}
      </Body>
      {item.tail && (
        <Body size="small" component="span" colorRole="on-surface-variant" className="font-mono">
          {item.tail}
        </Body>
      )}
      {item.hint && (
        <Body size="small" component="span" colorRole="on-surface-variant" className="font-mono">
          {item.hint}
        </Body>
      )}
    </>
  );
}

/** The keys the panel says it answers to, drawn at its foot while the panel is open. */
function Foot() {
  const open = useContext(ComboBoxStateContext)?.isOpen ?? false;
  if (!open) return null;
  return (
    <Body size="small" component="div" colorRole="on-surface-variant" className="flex gap-4 border-t border-outline-variant px-3 pt-2 pb-1">
      <span className="inline-flex items-center gap-1">
        <ArrowUp aria-hidden="true" size={12} />
        <ArrowDown aria-hidden="true" size={12} />
        <span className="sr-only">Arrow keys</span> to move
      </span>
      <span>Enter to pick</span>
      <span>Esc to close</span>
    </Body>
  );
}

/**
 * What an open list of suggestions draws while the ones for what is typed are read: the thin line over the ones it still holds, or the
 * shape of a few where it holds none.
 */
export function SuggestionsWait({ held }: { held: boolean }) {
  const open = useContext(ComboBoxStateContext)?.isOpen ?? false;
  if (!open) return null;
  if (held) return <ProgressLine label="Reading suggestions…" />;
  return (
    <Reading label="Reading suggestions…">
      <Body size="medium" component="div" className="px-3 py-2">
        <ReadingLines widths={['w-2/3', 'w-1/2', 'w-3/5']} className="gap-3" />
      </Body>
    </Reading>
  );
}

/**
 * The panel of the search bar: its groups, each with its title and lines, and the keys it answers to at its foot. It is the
 * ComboBox's list, so ↑ ↓ move between the lines and Enter picks one. `reading` says the groups are of what was typed before, the ones
 * for what is typed now still being read.
 */
export function CutSearchPanel({ sections, reading = false }: { sections: readonly CutSearchSection[]; reading?: boolean }) {
  return (
    <div className="flex flex-col">
      {reading && <SuggestionsWait held={sections.length > 0} />}
      <ListBox items={sections} aria-label="Suggestions" className="max-h-[28rem] overflow-auto outline-none">
        {(section: CutSearchSection) => (
          <ListBoxSection id={section.id} className="pb-1 not-first:border-t not-first:border-outline-variant">
            {section.title && (
              <Header className="px-3 pt-2 pb-1">
                <Body size="small" component="span" colorRole="on-surface-variant" className="block uppercase tracking-wide">
                  {section.title}
                </Body>
                {section.note && (
                  <Body size="small" component="span" colorRole="on-surface-variant" className="block normal-case tracking-normal">
                    {section.note}
                  </Body>
                )}
              </Header>
            )}
            <Collection items={section.items}>
              {(item: CutSearchItem) => (
                <ListBoxItem
                  id={item.id}
                  textValue={item.label}
                  className={cn(CHOICE, item.look === 'button' && 'mx-3 my-1 border border-outline')}
                >
                  <Line item={item} />
                </ListBoxItem>
              )}
            </Collection>
          </ListBoxSection>
        )}
      </ListBox>
      <Foot />
    </div>
  );
}
