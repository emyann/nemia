/**
 * What draws plain data, whatever it is of: a list of scalars, a table of objects and an object's rows, each cell a string as the
 * markdown it may be and anything else as its JSON, and the dash that says nothing was given. A field's widgets draw with them
 * (`field/widgets/FieldWidgetView`), and so does a closeout's view.
 */
import { Body } from '@/components/ui/ds';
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
