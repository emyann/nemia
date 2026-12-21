/**
 * A declared field of a step's output, drawn by the widget its schema picked once (`widgetOf`, `lib/fieldWidget.ts`), never by its value:
 * prose as markdown, a word of an `enum` as a tag, a list, a table, an object's rows, a yes or a no, a number, a link, a commit, and the
 * JSON of what no one widget draws; questions and budgets by the gate's own parts. A field not given yet is a dash.
 */
import type { ReactNode } from 'react';
import { Body, Label, Tag } from '@/components/ui/ds';
import { CopyId } from '@/components/look';
import type { FieldWidget } from '@/lib/fieldWidget';
import type { Question } from '@/lib/api/tries';
import type { Frozen } from '@/lib/frozen';
import { descriptionOf } from '@/lib/outcome';
import { Markdown } from '../../markdown/Markdown';
import { Json } from '../../step/Outcome';
import { Questions } from '../../gate/Questions';
import { GateBudgetRows, type GateBudgets } from '../../gate/GateBudgets';
import { isObject } from 'effect/Predicate';

/** A value as one line of text: a string as it is, anything else as its JSON. */
const textOf = (value: unknown) => (typeof value === 'string' ? value : JSON.stringify(value));

/** What says nothing was given: a dash, muted. */
const Dash = () => (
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
function List({ items }: { items: readonly unknown[] }) {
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
function Table({ rows }: { rows: readonly unknown[] }) {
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
function Rows({ value }: { value: Record<string, unknown> }) {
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
function Link({ value }: { value: string }) {
  const web = /^https?:\/\//.test(value);
  return web ? (
    <Body size="small" component="span" className="contents">
      <a href={value} target="_blank" rel="noreferrer" className="font-mono break-all underline underline-offset-2">
        {value}
      </a>
    </Body>
  ) : (
    <Body size="small" component="span" className="font-mono break-all">
      {value}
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
function Parts({ value }: { value: unknown }) {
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
function Changes({ value }: { value: unknown }) {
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

/** What a widget is handed: the field's name, its value (never null), its schema, and its questions and budgets where it has them. */
type Given = {
  name: string;
  value: unknown;
  schema: unknown;
  questions: readonly Frozen<Question>[] | null;
  budgets: Frozen<GateBudgets> | null;
  named: boolean;
};

/** A yes or a no, and what the schema says it means beside it. */
function YesNo({ value, schema }: { value: unknown; schema: unknown }) {
  const description = descriptionOf(schema);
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

/** Each widget's drawing of a value, or null where the value is not of the shape it draws, for JSON to draw it instead. */
const DRAWS: Record<FieldWidget, (given: Given) => ReactNode | null> = {
  prose: ({ value }) => (typeof value === 'string' ? <Markdown>{value}</Markdown> : null),
  words: ({ value }) => (
    <Tag color="neutral" variant="outlined" data-words className="font-mono">
      {textOf(value)}
    </Tag>
  ),
  list: ({ value }) => (Array.isArray(value) ? <List items={value} /> : null),
  table: ({ value }) => (Array.isArray(value) ? <Table rows={value} /> : null),
  record: ({ value }) => (isObject(value) ? <Rows value={value} /> : null),
  yesNo: ({ value, schema }) => <YesNo value={value} schema={schema} />,
  number: ({ value }) => (
    <Body size="large" component="span" className="font-mono">
      {textOf(value)}
    </Body>
  ),
  link: ({ value }) => (typeof value === 'string' ? <Link value={value} /> : null),
  commit: ({ value }) => (typeof value === 'string' ? <CopyId id={value} /> : null),
  questions: ({ name, questions, named }) =>
    questions && questions.length > 0 ? <Questions field={name} headed={named} questions={questions} /> : null,
  parts: ({ value }) => <Parts value={value} />,
  changes: ({ value }) => <Changes value={value} />,
  budgets: ({ name, budgets }) => (budgets ? <GateBudgetRows step={name} budgets={budgets} /> : null),
  json: () => null,
};

/** What a field holds, drawn by its widget; JSON where the value is not what the widget draws. */
function Drawn({ widget, ...given }: Given & { widget: FieldWidget }) {
  if (given.value === null || given.value === undefined) return <Dash />;
  return DRAWS[widget](given) ?? <Json value={given.value} />;
}

/**
 * A declared field under its name, drawn by `widget`: a dash while it is not `given`. `questions` are the ones the closeout parsed of a
 * questions field, `budgets` the gate's of a budgets field; each drawn by the gate's own part where the field is of that shape.
 */
export function FieldWidgetView({
  name,
  widget,
  value,
  given,
  schema = null,
  questions = null,
  budgets = null,
  named = true,
}: {
  name: string;
  widget: FieldWidget;
  value: unknown;
  given: boolean;
  schema?: unknown;
  questions?: readonly Frozen<Question>[] | null;
  budgets?: Frozen<GateBudgets> | null;
  named?: boolean;
}) {
  return (
    <section
      data-field={name}
      data-widget={widget}
      data-given={given || undefined}
      aria-label={named ? name : undefined}
      className="min-w-0 space-y-1"
    >
      {named && (
        <Body size="small" component="h4" colorRole="on-surface-variant" className="font-mono">
          {name}
        </Body>
      )}
      {given ? (
        <Drawn name={name} widget={widget} value={value} schema={schema} questions={questions} budgets={budgets} named={named} />
      ) : (
        <Dash />
      )}
    </section>
  );
}
