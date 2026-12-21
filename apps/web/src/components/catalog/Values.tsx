/**
 * What draws plain data, whatever it is of: a list of scalars, a table of objects and an object's rows, each cell a string as the
 * markdown it may be and anything else as its JSON, a yes or a no, a number, the parts and the changes a step lists as it wrote them,
 * and the dash that says nothing was given. A closeout's view draws with them, through the catalog's door.
 */
import { Body, Label, Tag } from '@/components/ui/ds';
import { isObject } from 'effect/Predicate';
import { Markdown } from '../markdown/Markdown';

/** A value as one line of text: a string as it is, anything else as its JSON. */
const textOf = (value: unknown) => (typeof value === 'string' ? value : JSON.stringify(value));

/** What says nothing was given: a dash, muted. */
export const Dash = () => (
  <Body size="medium" component="span" colorRole="on-surface-variant" data-dash className="font-mono">
    —
  </Body>
);

/** A cell's value: a string as the markdown it may be, anything else as its JSON. */
const Cell = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? (
    <Markdown>{value}</Markdown>
  ) : (
    <Body size="small" component="span" className="contents">
      <code className="font-mono">{textOf(value)}</code>
    </Body>
  );

/** A list of scalars, a line each, a string as its markdown. */
export function List({ items }: { items: readonly unknown[] }) {
  if (items.length === 0) return <Dash />;
  return (
    <ul className="list-disc space-y-1 pl-4 marker:text-on-surface-variant">
      {items.map((item, i) => (
        <li key={i}>
          <Cell value={item} />
        </li>
      ))}
    </ul>
  );
}

/** A table of objects: a column for each key any row has, in the order they first come, and a row for each object. */
export function Table({ rows }: { rows: readonly unknown[] }) {
  const records = rows.filter(isObject);
  if (records.length === 0) return <Dash />;
  const keys = [...new Set(records.flatMap((r) => Object.keys(r)))];
  return (
    <div className="max-w-full overflow-x-auto">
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

/** One part of a list of parts as the closeout gave it: its name, title and the names of the parts it needs; null where it is none. */
const partOf = (value: unknown) => {
  if (!isObject(value) || typeof value.name !== 'string' || typeof value.title !== 'string') return null;
  const after = Array.isArray(value.after) ? value.after.filter((n): n is string => typeof n === 'string') : [];
  return { name: value.name, title: value.title, after };
};

/** The parts a step cut its work into, in the order they start: each one's name and title, and the parts it waits on. */
export function Parts({ value }: { value: unknown }) {
  const parts = Array.isArray(value) ? value.map(partOf) : [];
  if (!Array.isArray(value) || parts.some((p) => p === null)) return null;
  return (
    <ol data-parts className="list-decimal space-y-1 pl-5">
      {parts.map((p) =>
        p ? (
          <Body key={p.name} size="medium" component="li" data-part={p.name}>
            <span className="font-mono">{p.name}</span> — {p.title}
            {p.after.length > 0 && <span className="text-on-surface-variant"> (needs {p.after.join(', ')})</span>}
          </Body>
        ) : null,
      )}
    </ol>
  );
}

/** One change of a closeout's list: its action, name, the first line of its body (or what it changes) and its label edits; else null. */
const cardOf = (value: unknown) => {
  if (!isObject(value) || typeof value.name !== 'string') return null;
  const labels = Array.isArray(value.labels) ? value.labels.filter((l): l is string => typeof l === 'string') : [];
  const line = typeof value.body === 'string' ? (value.body.trim().split('\n')[0] ?? '') : '';
  const action = typeof value.action === 'string' ? value.action : '';
  return { name: value.name, action, title: line || (labels.length ? 'labels only' : 'no change'), labels };
};

/** The changes a step lists for an applying node to carry out, in order: action, name, title and label edits, wrapping where narrow. */
export function ChangeList({ value }: { value: unknown }) {
  const cards = Array.isArray(value) ? value.map(cardOf) : [];
  if (!Array.isArray(value) || cards.some((c) => c === null)) return null;
  return (
    <ol data-changes className="list-decimal space-y-1 pl-5">
      {cards.map((c) =>
        c ? (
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
        ) : null,
      )}
    </ol>
  );
}

/** A yes or a no, and what it means beside it. */
export function YesNo({ value, note }: { value: unknown; note: string | null }) {
  const description = note;
  return (
    <p>
      <Label size="large" component="span" data-yesno={value ? 'yes' : 'no'} className="uppercase">
        {value ? 'yes' : 'no'}
      </Label>
      {description && (
        <Body size="small" component="span" colorRole="on-surface-variant">
          {' '}
          — {description}
        </Body>
      )}
    </p>
  );
}

/** A number alone, in the mono face. */
export function Figure({ value }: { value: unknown }) {
  return (
    <Body size="large" component="span" className="font-mono">
      {textOf(value)}
    </Body>
  );
}
