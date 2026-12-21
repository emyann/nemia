import { LayoutGrid, List } from 'lucide-react';
import { Segment, SegmentedButton } from '@/components/ui/ds';
import { readStored } from '@/lib/stored';

/** How a page lays its cards out. */
export type Layout = 'grid' | 'list';

/**
 * The layout this browser kept under `key`: Grid until a person picks List.
 * @param key The key the browser keeps the page's layout under.
 */
export const keptLayout = (key: string) =>
  readStored<Layout>(key, (raw) => (raw === 'list' ? 'list' : raw === 'grid' ? 'grid' : undefined), 'grid');

/** The segments' look: the kit's check hidden, the icon beside the word, each segment at its content's width. */
const SEGMENT = { icon: 'hidden', label: 'flex items-center gap-2 whitespace-nowrap' } as const;

/**
 * The choice of layout, Grid or List, which the page keeps in this browser.
 * @param props.layout The layout now.
 * @param props.onLayout Called with the layout a person picks.
 */
export function LayoutChoice({ layout, onLayout }: { layout: Layout; onLayout: (layout: Layout) => void }) {
  return (
    <SegmentedButton
      aria-label="Layout"
      className="w-auto shrink-0"
      disallowEmptySelection
      selectedKeys={[layout]}
      onSelectionChange={(keys) => onLayout(keys.has('list') ? 'list' : 'grid')}
    >
      <Segment id="grid" classNames={SEGMENT} className="flex-none basis-auto">
        <LayoutGrid aria-hidden="true" size={16} />
        Grid
      </Segment>
      <Segment id="list" classNames={SEGMENT} className="flex-none basis-auto">
        <List aria-hidden="true" size={16} />
        List
      </Segment>
    </SegmentedButton>
  );
}
