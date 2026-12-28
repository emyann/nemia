/**
 * What shows only some of a list a step gave, at its gate or in a view its author wrote: how many items it holds (`Count`), and its first
 * few (`First`) under its title and how many there are in all. The count's figure is bold and its word quiet; the items are parted by
 * dashes. Nothing here moves: a count is drawn at once.
 */
'use client';

import { useId } from 'react';
import type { ViewPartProps } from 'objects';
import { Body } from '../ds/index.ts';
import { cn } from '../ds/utils.ts';
import { Cut, CUT_AT } from './Cut.tsx';
import { Cell } from './Values.tsx';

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
 * The first items of a list, under its title and how many there are in all where some are left out, with one way to the whole list: where
 * some are left out, or one of those shown is cut for want of room.
 * @param props.title The list's title.
 * @param props.items The list, whole.
 * @param props.most The most items shown.
 * @param props.onAll Opens the whole list; none where there is no other whole to open.
 */
export function First({ title, items, most, onAll }: ViewPartProps['First'] & { onAll?: (() => void) | undefined }) {
  const head = useId();
  const shown = items.slice(0, most);
  const leftOut = shown.length < items.length;
  const all = onAll && { face: `All ${items.length}`, name: `All ${items.length}, ${title}`, open: onAll };
  return (
    <div className="min-w-0 space-y-1.5" data-first={shown.length}>
      <Body size="small" component="p" colorRole="on-surface-variant" id={head} className="wrap-anywhere">
        {title} · {leftOut ? `the first ${shown.length} of ${items.length}` : items.length}
      </Body>
      <Cut all={all} of={items} leftOut={leftOut}>
        <ul aria-labelledby={head} className="space-y-1.5">
          {shown.map((item, i) => (
            <Body key={i} size="medium" component="li" className="flex min-w-0 gap-2">
              <span aria-hidden="true" className="text-on-surface-variant">
                –
              </span>
              <div data-cut-box className={cn('min-w-0 flex-1 wrap-anywhere', all && CUT_AT.item)}>
                <Cell value={item} />
              </div>
            </Body>
          ))}
        </ul>
      </Cut>
    </div>
  );
}
