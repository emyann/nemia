import { ArrowUpDown, LayoutGrid, List } from 'lucide-react';
import { Chip, ChipGroup } from '@/components/ui/ds';
import { CLOSED_PHASES, OPEN_PHASES, PHASE_WORDS, type InboxView } from '@/lib/inbox';
import type { InboxPage } from '@/lib/api/inbox';
import { Choice, ChoiceGroup, RollingCount } from '@/components/look';
import { InboxSearch } from './InboxSearch';

/** How the page lays its cards out: as a grid of frames or a list of rows. */
export type Layout = 'grid' | 'list';

/**
 * The Inbox's toolbar: the search bar, the sort (Newest or Oldest) and the layout (Grid or List), each a quick choice with an icon
 * beside its word. The sort lives in the address; the layout is the browser's (`onLayout`).
 */
export function InboxToolbar({
  view,
  labels,
  counts,
  layout,
  onLayout,
  onSearch,
}: {
  view: InboxView;
  labels: InboxPage['labels'];
  counts: InboxPage['counts'];
  layout: Layout;
  onLayout: (layout: Layout) => void;
  onSearch: (patch: Partial<InboxView>) => void;
}) {
  return (
    <div data-inbox-toolbar className="flex flex-wrap items-start gap-3 @3xl/page:flex-nowrap">
      <InboxSearch view={view} labels={labels} counts={counts} onSearch={onSearch} />
      <ChoiceGroup
        aria-label="Sort"
        className="shrink-0"
        value={view.sort ?? 'newest'}
        onChange={(sort) => onSearch({ sort: sort === 'oldest' ? 'oldest' : undefined, older: undefined })}
      >
        <Choice id="newest" icon={ArrowUpDown}>
          Newest
        </Choice>
        <Choice id="oldest" icon={ArrowUpDown}>
          Oldest
        </Choice>
      </ChoiceGroup>
      <ChoiceGroup aria-label="Layout" className="shrink-0" value={layout} onChange={onLayout}>
        <Choice id="grid" icon={LayoutGrid}>
          Grid
        </Choice>
        <Choice id="list" icon={List}>
          List
        </Choice>
      </ChoiceGroup>
    </div>
  );
}

/**
 * Open or Closed, each with how many cards it holds as the labels and words keep them, and under it the state chips of the side shown,
 * each with its count: All, then the phases. The counts are the list's own, never counted from the cards on the page.
 */
export function InboxSides({
  view,
  counts,
  onSearch,
}: {
  view: InboxView;
  counts: InboxPage['counts'];
  onSearch: (patch: Partial<InboxView>) => void;
}) {
  const closed = view.cards === 'closed';
  const phases = closed ? CLOSED_PHASES : OPEN_PHASES;
  const open = OPEN_PHASES.reduce((sum, phase) => sum + counts[phase], 0);
  const over = CLOSED_PHASES.reduce((sum, phase) => sum + counts[phase], 0);
  const side = closed ? over : open;
  return (
    <div className="flex flex-wrap items-center gap-3">
      <ChoiceGroup
        aria-label="Which cards"
        value={closed ? 'closed' : 'open'}
        onChange={(cards) => onSearch({ cards: cards === 'closed' ? 'closed' : undefined, phase: undefined, older: undefined })}
      >
        <Choice id="open">
          Open{' '}
          <span data-cards-count="open" className="font-mono">
            <RollingCount value={open} />
          </span>
        </Choice>
        <Choice id="closed">
          Closed{' '}
          <span data-cards-count="closed" className="font-mono">
            <RollingCount value={over} />
          </span>
        </Choice>
      </ChoiceGroup>
      <ChipGroup
        aria-label="State"
        selectionMode="single"
        disallowEmptySelection
        selectedKeys={[view.phase ?? 'all']}
        onSelectionChange={(keys) => {
          const [key] = [...keys];
          onSearch({ phase: phases.find((phase) => phase === key), older: undefined });
        }}
      >
        <Chip id="all" variant="filter">
          All{' '}
          <span className="font-mono">
            <RollingCount value={side} />
          </span>
        </Chip>
        {phases.map((phase) => (
          <Chip key={phase} id={phase} variant="filter">
            {PHASE_WORDS[phase]}{' '}
            <span className="font-mono">
              <RollingCount value={counts[phase]} />
            </span>
          </Chip>
        ))}
      </ChipGroup>
    </div>
  );
}
