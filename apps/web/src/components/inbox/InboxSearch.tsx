import { useDeferredValue, useState, useSyncExternalStore } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { CutSearch, type CutSearchItem, type CutSearchSection } from '@/components/look';
import { searchQuery, type InboxEntry, type InboxPage, type InboxSearched } from '@/lib/api/inbox';
import { troubleLine } from '@/lib/api/read';
import { cardTag, PHASE_WORDS, type InboxView } from '@/lib/inbox';
import { filled } from 'ui/facts/meaning';
import { readStored, store } from '@/lib/stored';
import {
  barChips,
  barOffers,
  keptRecent,
  pickedPhase,
  recentOf,
  searchKeys,
  scopeOf,
  suggestedAsk,
  viewOfRecent,
  withoutFactory,
  withLabel,
  type Offer,
} from '@/lib/searchBar';
import { cn } from '@/lib/utils';

/** The key the browser keeps Recent under: the last filter sets used, newest first. */
const RECENT_KEY = 'nemia.inbox.recent';

/** The text Recent was last read from, and its sets: one a line, none empty and none twice. */
let kept: { raw: string; sets: readonly string[] } = { raw: '', sets: [] };

/** Whoever draws Recent, told when a filter set is kept. */
const told = new Set<() => void>();

/** The sets Recent holds in this browser, newest first: the same list while what is kept is the same text. */
function keptSets() {
  const raw = readStored(RECENT_KEY, (text) => text, '');
  if (raw !== kept.raw) kept = { raw, sets: [...new Set(raw.split('\n').filter((one) => one !== ''))] };
  return kept.sets;
}

/** Tells `redraw` each time a filter set is kept, until the function it gives back is called. */
const hearRecent = (redraw: () => void) => {
  told.add(redraw);
  return () => void told.delete(redraw);
};

/** Keeps the filters of `view` first in Recent, and tells whoever draws it; a view with no filter is not kept. */
function keepRecent(view: InboxView) {
  const used = recentOf(view);
  if (used === '') return;
  store(RECENT_KEY, keptRecent(keptSets(), used).join('\n'));
  for (const redraw of told) redraw();
}

/**
 * What picking a label in the search's "Filter by" does, for a part outside the search: the label joins the address's labels, once, the
 * page leaves the pages before it, and Recent keeps the filters.
 * @param view What the page reads of its address.
 * @param onSearch Writes the address's filters.
 */
export function useFilterBy(view: InboxView, onSearch: (patch: Partial<InboxView>) => void) {
  return (key: string, value: string) => {
    const l = withLabel(view.l, `${key}=${value}`);
    onSearch({ l, older: undefined });
    keepRecent({ ...view, l });
  };
}

/** How a filter is said in the panel: the key and its value, a state by its word. */
const wordOf = (key: string, value: string) =>
  key === 'state' ? (PHASE_WORDS[value as keyof typeof PHASE_WORDS] ?? value).toLowerCase() : value;

/** The rows of "Filter by": one a key, with a few of its values, most held first, and how many values it has. */
function keyRows(keys: ReturnType<typeof searchKeys>) {
  return keys.map((one) => {
    const top = [...one.values].sort((a, b) => b.cards - a.cards).slice(0, 3);
    const shown = top.map((value) => wordOf(one.key, value.value)).join(', ');
    return {
      id: `${one.key}:`,
      label: `${one.key}: ${shown}`,
      hint:
        one.key === 'state'
          ? undefined
          : one.values.length === 0
            ? undefined
            : `${one.values.length} ${one.values.length === 1 ? 'value' : 'values'}`,
      keeps: true,
      key: 'column',
    } satisfies CutSearchItem;
  });
}

/** The filter sets of Recent as rows: each its chips, said as the bar says them. */
function recentRows(sets: readonly string[]) {
  return sets.map(
    (set) =>
      ({
        id: `recent:${set}`,
        label: barChips(viewOfRecent(set))
          .map((chip) => chip.label)
          .join(' · '),
        chips: barChips(viewOfRecent(set)).map((chip) => chip.label),
      }) satisfies CutSearchItem,
  );
}

/** The offers a typed word brings, as rows: the key and the value, the typed letters in bold, and how many cards hold it. */
const offerRows = (offers: readonly Offer[], text: string) =>
  offers.map(
    (offer) =>
      ({
        id: `${offer.key}=${offer.value}`,
        label: `${offer.key}: ${wordOf(offer.key, offer.value)}`,
        words: text.trim().includes(':') ? text.trim().split(':').slice(1).join(':').trim() : text.trim(),
        hint: `${offer.cards} ${offer.cards === 1 ? 'card' : 'cards'}`,
        key: 'chip',
      }) satisfies CutSearchItem,
  );

/** A card's mark in the panel: a dot in its state's meaning, hollow where its state has none. */
function Dot({ entry }: { entry: InboxEntry }) {
  const tag = cardTag(entry);
  return (
    <span aria-hidden="true" className={cn('size-2 shrink-0 rounded-full', tag === null ? 'border border-outline' : filled[tag.hue])} />
  );
}

/** The cards the words match, as rows: its dot, its title with the typed letters in bold, and the short tail of its name. */
const cardRows = (entries: readonly InboxEntry[], text: string) =>
  entries.map(
    (entry) =>
      ({
        id: `card:${entry.name}`,
        label: entry.title ?? entry.name,
        words: text.trim(),
        tail: entry.name.split('-').at(-1),
        lead: <Dot entry={entry} />,
      }) satisfies CutSearchItem,
  );

/** Whether `text` is a key and its colon, and perhaps the start of a value (`area:`, `state:wa`): it filters, it does not search. */
const keyed = (text: string, keys: ReturnType<typeof searchKeys>) => {
  const [key] = text.trim().split(':');
  return text.includes(':') && keys.some((one) => one.key === key?.toLowerCase());
};

/** The ways out of words that find nothing: the other side of the inbox, and every factory where a factory kept the search. */
const waysOut = (side: 'open' | 'closed', scoped: boolean) =>
  [
    { id: 'out:side', label: side === 'open' ? 'Search closed cards' : 'Search open cards', look: 'button' as const },
    ...(scoped ? [{ id: 'out:every', label: 'Every factory', look: 'button' as const }] : []),
  ] satisfies CutSearchItem[];

/**
 * What the panel holds: with nothing typed the keys and Recent; with words, the filters they match and the cards they find, or why those
 * could not be read. A count and that nothing is found are said only where `found` is of the words typed now, not while theirs is
 * still `reading`.
 */
function panelOf({
  typed,
  keys,
  picked,
  recent,
  found,
  reading,
  error,
  side,
  scoped,
}: {
  typed: string;
  keys: ReturnType<typeof searchKeys>;
  picked: readonly string[];
  recent: readonly string[];
  found: InboxSearched | undefined;
  reading: boolean;
  error: unknown;
  side: 'open' | 'closed';
  scoped: boolean;
}) {
  if (typed === '') {
    return [
      { id: 'keys', title: 'Filter by', items: keyRows(keys) },
      ...(recent.length === 0 ? [] : [{ id: 'recent', title: 'Recent', items: recentRows(recent) }]),
    ] satisfies CutSearchSection[];
  }
  const offers = barOffers(keys, typed, picked);
  const shown =
    found === undefined || found.entries.length === 0
      ? []
      : [
          {
            id: 'cards',
            title: 'Cards',
            items: [
              ...cardRows(found.entries, typed),
              {
                id: 'all',
                label: `Show all ${reading ? '' : `${found.total} `}${!reading && found.total === 1 ? 'card' : 'cards'} matching “${typed}”`,
                quiet: true,
              },
            ],
          },
        ];
  const nothing =
    !reading && found !== undefined && found.total === 0 && offers.length === 0
      ? [{ id: 'out', title: 'Nothing found', note: `No ${side} card matches “${typed}”.`, items: waysOut(side, scoped) }]
      : [];
  return [
    ...(offers.length === 0 ? [] : [{ id: 'filter', title: 'Filter', items: offerRows(offers, typed) }]),
    ...shown,
    ...nothing,
    ...(error === null ? [] : [{ id: 'unread', title: 'Cards not read', note: troubleLine('the cards', error), items: [] }]),
  ] satisfies CutSearchSection[];
}

/**
 * The cards the words `typed` find, with the filters of `view`: those held, `reading` while they are of the words before or none is in
 * yet, and why they could not be read. A key and its colon asks for none.
 */
function useFound(view: InboxView, typed: string, keys: ReturnType<typeof searchKeys>) {
  const asking = typed !== '' && !keyed(typed, keys);
  const { data, error, isPending, isPlaceholderData } = useQuery({
    ...searchQuery(suggestedAsk(view, typed), view.factory),
    enabled: asking,
  });
  return asking ? { found: data, error, reading: isPending || isPlaceholderData } : { found: undefined, error: null, reading: false };
}

/**
 * The search bar of the Inbox: the chips of what was picked, the words being typed, and a panel that offers by what is typed. With
 * nothing typed it offers each key the cards in view hold, then `factory:`, `workflow:` and `state:`, and the filters last used. A key and
 * its colon (`area:`) offers that key's values; words offer the filters they match and a few cards, with a line that keeps them as the
 * search. Picking a state sets the state chips' own address key (`?phase=`); picking a card opens it. Enter keeps the words; the clear key
 * takes every filter off. Recent is this browser's.
 */
export function InboxSearch({
  view,
  labels,
  counts,
  onSearch,
}: {
  view: InboxView;
  labels: InboxPage['labels'];
  counts: InboxPage['counts'];
  onSearch: (patch: Partial<InboxView>) => void;
}) {
  const navigate = useNavigate();
  const [text, setText] = useState('');
  const recent = useSyncExternalStore(hearRecent, keptSets);
  const typed = useDeferredValue(text.trim());
  const keys = searchKeys(labels, counts);
  const chips = barChips(view);
  const picked = chips.map((chip) => chip.id).filter((id) => id !== 'q');
  const search = useFound(view, typed, keys);
  const filters = (patch: Partial<InboxView>) => {
    setText('');
    onSearch({ ...patch, older: undefined });
    keepRecent({ ...view, ...patch });
  };
  const wordsWith = (words: string) => [view.search, words].filter(Boolean).join(' ');
  const submit = (words: string) => filters({ search: wordsWith(words) });
  const side = view.cards === 'closed' ? 'closed' : 'open';
  const sections = panelOf({ typed, keys, picked, recent, ...search, side, scoped: scopeOf(view) !== undefined });
  const pick = (id: string) => {
    if (id.endsWith(':')) return setText(id);
    if (id === 'all') return submit(typed);
    if (id === 'out:side') return filters({ search: wordsWith(typed), cards: side === 'open' ? 'closed' : undefined, phase: undefined });
    if (id === 'out:every') {
      setText('');
      return void navigate({
        to: '/inbox',
        search: { search: wordsWith(typed), l: withoutFactory(view.l), cards: view.cards, phase: view.phase },
      });
    }
    if (id.startsWith('card:')) return void navigate({ to: '/inbox/$name', params: { name: id.slice('card:'.length) } });
    if (id.startsWith('recent:')) {
      const set = viewOfRecent(id.slice('recent:'.length));
      return filters({ search: set.search, l: set.l, cards: set.cards, phase: set.phase });
    }
    if (id.startsWith('state=')) return filters(pickedPhase(id.slice('state='.length) as NonNullable<InboxView['phase']>));
    return filters({ l: withLabel(view.l, id) });
  };
  const remove = (id: string) => {
    if (id === 'q') return onSearch({ search: undefined, older: undefined });
    if (id.startsWith('state=')) return onSearch({ phase: undefined, older: undefined });
    const left = (view.l ?? '').split(',').filter((term) => term !== id);
    onSearch({ l: left.length === 0 ? undefined : left.join(','), older: undefined });
  };
  return (
    <CutSearch
      label="Search the cards"
      placeholder="Search cards, or filter by label, factory, workflow or state"
      chips={chips}
      onRemove={remove}
      text={text}
      onText={setText}
      sections={sections}
      reading={search.reading}
      onPick={pick}
      onSubmit={submit}
      onClear={() => {
        setText('');
        onSearch({ search: undefined, l: undefined, phase: undefined, older: undefined });
      }}
      className="min-w-48 flex-1"
    />
  );
}
