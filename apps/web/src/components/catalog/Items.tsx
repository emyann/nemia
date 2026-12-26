/**
 * A list of objects read one at a time: the items in a list, each by its name and its tag, and the one picked read whole. It lays out by
 * its own container: the picked item's fields stand beside the list where there is room, and under its row where there is not, in one
 * markup, so nothing is drawn twice and no script measures. One item is always picked, the first as it is drawn. A press turns the row's
 * ground over and unfolds what it picked from it; where the two stand side by side the item left goes at once, since both have one place.
 */
import { useId, useState } from 'react';
import { isObject } from 'effect/Predicate';
import { holdsNothing, type ViewPartProps } from 'objects';
import { Moving, MovingGroup } from '@/components/look';
import { Body, Pressable } from '@/components/ui/ds';
import { itemNamesOf } from '@/lib/itemNames';
import { cn } from '@/lib/utils';
import { Markdown } from '../markdown/Markdown';
import { Json } from '../step/Outcome';
import { Dash, List, Rows } from './Values';

/** One of the items. */
type Item = ViewPartProps['Items']['items'][number];

/** What a field of an item holds, whole, by what it is. */
function Value({ value }: { value: unknown }) {
  if (holdsNothing(value)) return <Dash />;
  if (typeof value === 'string') return <Markdown>{value}</Markdown>;
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'number') return value;
  if (isObject(value)) return <Rows value={{ ...value }} />;
  if (!Array.isArray(value)) return <Json value={value} />;
  if (value.every(isObject))
    return (
      <div className="space-y-3">
        {value.map((one, i) => (
          <Rows key={i} value={{ ...one }} />
        ))}
      </div>
    );
  return value.some((one) => typeof one === 'object' && one !== null) ? <Json value={value} /> : <List items={value} />;
}

/** Every field an item has, its key beside its value, or over it where the container is narrow. */
const Detail = ({ item }: { item: Item }) => (
  <dl className="m-0 grid grid-cols-1 px-3 @md/items:grid-cols-[fit-content(9rem)_minmax(0,1fr)] @md/items:gap-x-4">
    {Object.entries(item).map(([key, value]) => (
      <div
        key={key}
        data-item-field={key}
        className="grid min-w-0 grid-cols-subgrid items-baseline gap-y-0.5 border-t border-outline-variant py-2 first:border-t-0 @md/items:col-span-2"
      >
        <Body size="small" component="dt" colorRole="on-surface-variant" className="wrap-anywhere">
          {key}
        </Body>
        <Body size="medium" component="dd" className="m-0 min-w-0 wrap-anywhere">
          <Value value={value} />
        </Body>
      </div>
    ))}
  </dl>
);

/**
 * The list and the item picked.
 * @param props.items The list, each an object.
 * @param props.name The keys whose values name an item.
 * @param props.tag The key whose value is its tag; null for none.
 */
export function Items({ items, name, tag }: ViewPartProps['Items']) {
  const id = useId();
  const [asked, pick] = useState(0);
  if (items.length === 0) return <Dash />;
  const picked = asked < items.length ? asked : 0;
  const names = itemNamesOf(items, name);
  const keepInView = () => document.getElementById(`${id}-row-${picked}`)?.scrollIntoView({ block: 'nearest' });
  return (
    <div data-items className="@container/items w-full min-w-0 border border-outline-variant">
      <ol
        className="m-0 list-none p-0 @xl/items:-mb-px @xl/items:grid @xl/items:grid-cols-[15.5rem_minmax(0,1fr)]"
        style={{ gridTemplateRows: `repeat(${items.length}, auto) 1fr` }}
      >
        {items.map((item, i) => {
          const word = tag === null ? undefined : item[tag];
          return (
            <li key={i} data-item={names[i]} className="@xl/items:contents">
              <Pressable
                id={`${id}-row-${i}`}
                aria-expanded={i === picked}
                aria-controls={`${id}-detail-${i}`}
                onPress={() => pick(i)}
                style={{ gridRow: i + 1 }}
                className={cn(
                  'flex w-full min-w-0 items-baseline gap-2 rounded-none px-3 py-2.5 transition-colors duration-short-4 ease-standard motion-reduce:transition-none @xl/items:col-start-1',
                  i > 0 && 'border-t border-outline-variant',
                  i === items.length - 1 && '@xl/items:border-b @xl/items:border-b-outline-variant',
                  i === picked && 'bg-surface-container-highest',
                )}
              >
                <Body size="medium" component="span" className="min-w-0 flex-1 truncate font-mono">
                  {names[i]}
                </Body>
                {typeof word === 'string' && (
                  <Body
                    size="small"
                    component="span"
                    data-item-tag
                    colorRole="on-surface-variant"
                    className="max-w-[45%] shrink-0 truncate"
                  >
                    {word}
                  </Body>
                )}
              </Pressable>
              <div
                id={`${id}-detail-${i}`}
                style={{ gridRow: '1 / -1' }}
                className={cn(
                  'min-w-0 @xl/items:col-start-2 @xl/items:border-l @xl/items:border-outline-variant',
                  i !== picked && '@xl/items:hidden motion-reduce:hidden',
                )}
              >
                <MovingGroup onExited={keepInView}>
                  {i === picked && (
                    <Moving
                      key={i}
                      moved="row"
                      data-item-detail
                      className="border-t border-outline-variant @xl/items:sticky @xl/items:top-0 @xl/items:border-t-0"
                    >
                      <Detail item={item} />
                    </Moving>
                  )}
                </MovingGroup>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
