/**
 * What shows only some of a list a step gave, at its gate or in a view its author wrote: how many items it holds (`Count`), and its first
 * few (`First`) under its title and how many there are in all. The count's figure is bold and its word quiet; the items are parted by
 * dashes. Nothing here moves: a count is drawn at once.
 */
import { useId } from 'react';
import type { ViewPartProps } from 'objects';
import { Body, Pressable } from '@/components/ui/ds';
import { cn } from '@/lib/utils';
import { Cell } from './Values';

/**
 * How many items a list holds, and the word for them.
 * @param props.items The list.
 * @param props.one The word for one item.
 * @param props.many The word for any other number.
 */
export function Count({ items, one, many }: ViewPartProps['Count']) {
  return (
    <Body size="small" component="span" colorRole="on-surface-variant" data-count={items.length} className="wrap-anywhere">
      <strong className="font-semibold text-on-surface">{items.length}</strong> {items.length === 1 ? one : many}
    </Body>
  );
}

/**
 * The first items of a list, under its title and how many there are in all where some are left out.
 * @param props.title The list's title.
 * @param props.items The list, whole.
 * @param props.most The most items shown.
 * @param props.clamped Whether each item is cut at three lines, as at a gate.
 * @param props.onAll Opens the whole list; none where the list is whole already where this is drawn.
 */
export function First({
  title,
  items,
  most,
  clamped = false,
  onAll,
}: ViewPartProps['First'] & { clamped?: boolean; onAll?: (() => void) | undefined }) {
  const head = useId();
  const shown = items.slice(0, most);
  const cut = shown.length < items.length;
  return (
    <div className="min-w-0 space-y-1.5" data-first={shown.length}>
      <Body size="small" component="p" colorRole="on-surface-variant" id={head} className="wrap-anywhere">
        {title} · {cut ? `the first ${shown.length} of ${items.length}` : items.length}
      </Body>
      <ul aria-labelledby={head} className="space-y-1.5">
        {shown.map((item, i) => (
          <Body key={i} size="medium" component="li" className="flex min-w-0 gap-2">
            <span aria-hidden="true" className="text-on-surface-variant">
              –
            </span>
            <div className={cn('min-w-0 flex-1 wrap-anywhere', clamped && 'line-clamp-3')}>
              <Cell value={item} />
            </div>
          </Body>
        ))}
      </ul>
      {cut && onAll !== undefined && (
        <Pressable
          className="min-h-6 underline underline-offset-4"
          data-first-all
          aria-label={`All ${items.length}, ${title}`}
          onPress={onAll}
        >
          <Body size="medium" component="span">
            All {items.length}
          </Body>
        </Pressable>
      )}
    </div>
  );
}
