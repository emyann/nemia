/**
 * What draws plain data, whatever it is of: a list of scalars, a table of objects and an object's rows, each cell a string as the
 * markdown it may be and anything else as its JSON, a yes or a no, a number, the parts and the changes a step lists as it wrote them,
 * and the dash that says nothing was given. A closeout's view draws with them, through the catalog's door.
 */
import { Body, Label, Tag } from '@/components/ui/ds';
import { focusRing } from '@/components/ui/ds/utils';
import { cn } from '@/lib/utils';
import { isObject } from 'effect/Predicate';
import type { ViewPartProps } from 'objects';
import { Markdown } from '../markdown/Markdown';
import { Cut, CUT_AT, type OpensAll } from './Cut';

/** A value as one line of text: a string as it is, anything else as its JSON. */
const textOf = (value: unknown) => (typeof value === 'string' ? value : JSON.stringify(value));

/** What says nothing was given: a dash, muted. */
export const Dash = () => (
  <Body size="medium" component="span" colorRole="on-surface-variant" data-dash className="font-mono">
    —
  </Body>
);

/** A cell's value: a string as the markdown it may be, anything else as its JSON. */
export const Cell = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? (
    <Markdown>{value}</Markdown>
  ) : (
    <Body size="small" component="span" className="contents">
      <code className="font-mono">{textOf(value)}</code>
    </Body>
  );

/**
 * A list of scalars, a line each, a string as its markdown; each item cut where the room is small and there is a whole to open.
 * @param props.items The list.
 * @param props.all What opens the whole list; none where this is the whole.
 */
export function List({ items, all }: { items: readonly unknown[]; all?: OpensAll }) {
  if (items.length === 0) return <Dash />;
  return (
    <Cut all={all} of={items}>
      <ul className="list-disc space-y-1 pl-4 marker:text-on-surface-variant">
        {items.map((item, i) => (
          <li key={i}>
            <div data-cut-box className={all && CUT_AT.item}>
              <Cell value={item} />
            </div>
          </li>
        ))}
      </ul>
    </Cut>
  );
}

/** A table of objects: a column for each key any row has, in the order they first come, and a row for each object. */
export function Table({ rows }: { rows: readonly unknown[] }) {
  const records = rows.filter(isObject);
  if (records.length === 0) return <Dash />;
  const keys = [...new Set(records.flatMap((r) => Object.keys(r)))];
  return (
    // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- a box that scrolls is reached by the keyboard
    <div role="group" aria-label="Table" tabIndex={0} className={cn('max-w-full overflow-x-auto', focusRing())}>
      <Body size="small" component="div" className="contents">
        <table data-table className="w-full border-collapse text-left">
          <thead>
            <tr>
              {keys.map((key) => (
                <th key={key} scope="col" className="border-b border-outline-variant px-2 py-1 font-mono text-on-surface-variant">
                  {key}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {records.map((record, i) => (
              <tr key={i} className="border-b border-outline-variant last:border-b-0">
                {keys.map((key) => (
                  <td key={key} data-cell={key} className="min-w-24 px-2 py-1 align-top">
                    {key in record ? <Cell value={record[key]} /> : <Dash />}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </Body>
    </div>
  );
}

/** An object's rows: each key and its value. */
export function Rows({ value }: { value: Record<string, unknown> }) {
  return (
    <Body size="small" component="div" className="contents">
      <dl className="m-0 grid grid-cols-[minmax(6rem,max-content)_minmax(0,1fr)] gap-x-3 gap-y-1">
        {Object.entries(value).map(([key, one]) => (
          <div key={key} className="contents">
            <dt className="font-mono text-on-surface-variant">{key}</dt>
            <dd className="m-0 min-w-0 break-words">
              <Cell value={one} />
            </dd>
          </div>
        ))}
      </dl>
    </Body>
  );
}

/** An http(s) address, which opens in a new tab; any other text as it is. */
export function Link({ href }: ViewPartProps['Link']) {
  const web = /^https?:\/\//.test(href);
  return web ? (
    <Body size="small" component="span" className="contents">
      <a href={href} target="_blank" rel="noreferrer" className="font-mono break-all underline underline-offset-2">
        {href}
      </a>
    </Body>
  ) : (
    <Body size="small" component="span" className="font-mono break-all">
      {href}
    </Body>
  );
}

/** The parts a step cut its work into, in the order they start: each one's name and title, and the parts it waits on. */
export function Parts({ parts }: ViewPartProps['Parts']) {
  return (
    <ol data-parts className="list-decimal space-y-1 pl-5">
      {parts.map((p) => (
        <Body key={p.name} size="medium" component="li" data-part={p.name}>
          <span className="font-mono">{p.name}</span> — {p.title}
          {p.after.length > 0 && <span className="text-on-surface-variant"> (needs {p.after.join(', ')})</span>}
        </Body>
      ))}
    </ol>
  );
}

/** The changes a step lists for an applying node to carry out, in order: action, name, title and label edits, wrapping where narrow. */
export function ChangeList({ items }: { items: NonNullable<ViewPartProps['Changes']['items']> }) {
  return (
    <ol data-changes className="list-decimal space-y-1 pl-5">
      {items.map((c) => (
        <Body key={c.name} size="medium" component="li" data-card={c.name} className="min-w-0">
          <span className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <span className="font-medium">{c.action}</span>
            <span className="max-w-full min-w-0 truncate font-mono" title={c.name}>
              {c.name}
            </span>
            <span className="max-w-full min-w-0 truncate text-on-surface-variant" title={c.title}>
              — {c.title}
            </span>
          </span>
          {c.labels.length > 0 && (
            <span className="mt-0.5 flex flex-wrap gap-1">
              {c.labels.map((l) => (
                <Tag key={l} color="neutral" variant="outlined" className="max-w-full truncate font-mono" title={l}>
                  {l}
                </Tag>
              ))}
            </span>
          )}
        </Body>
      ))}
    </ol>
  );
}

/** A yes or a no, and what it means beside it. */
export function YesNo({ value, note }: ViewPartProps['YesNo']) {
  return (
    <p>
      <Label size="large" component="span" data-yesno={value ? 'yes' : 'no'} className="uppercase">
        {value ? 'yes' : 'no'}
      </Label>
      {note && (
        <Body size="small" component="span" colorRole="on-surface-variant">
          {' '}
          — {note}
        </Body>
      )}
    </p>
  );
}

/** A number alone, in the mono face. */
export function Figure({ value }: ViewPartProps['Figure']) {
  return (
    <Body size="large" component="span" className="font-mono">
      {value}
    </Body>
  );
}
