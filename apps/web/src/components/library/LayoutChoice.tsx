import { LayoutGrid, List } from 'lucide-react';
import { Choice, ChoiceGroup } from '@/components/look';
import { readStored } from '@/lib/stored';

/** How a page lays its cards out. */
export type Layout = 'grid' | 'list';

/**
 * The layout this browser kept under `key`: Grid until a person picks List.
 * @param key The key the browser keeps the page's layout under.
 */
export const keptLayout = (key: string) =>
  readStored<Layout>(key, (raw) => (raw === 'list' ? 'list' : raw === 'grid' ? 'grid' : undefined), 'grid');

/**
 * The choice of layout, Grid or List, which the page keeps in this browser.
 * @param props.layout The layout now.
 * @param props.onLayout Called with the layout a person picks.
 */
export function LayoutChoice({ layout, onLayout }: { layout: Layout; onLayout: (layout: Layout) => void }) {
  return (
    <ChoiceGroup aria-label="Layout" className="shrink-0" value={layout} onChange={onLayout}>
      <Choice id="grid" icon={LayoutGrid}>
        Grid
      </Choice>
      <Choice id="list" icon={List}>
        List
      </Choice>
    </ChoiceGroup>
  );
}
