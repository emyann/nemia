/**
 * The board's drawing of a resolved view (`lib/closeoutView.ts`): a part the catalog names by the component the registry holds for it
 * (`PARTS`), taken through the catalog's door (`components/catalog`), and a part that does not draw as a quiet line saying why, the
 * rest drawn around it. A closeout's view and a field alone are both drawn here.
 */
import { createContext, use, useState, type ReactNode } from 'react';
import { CircleXIcon, InfoIcon } from 'lucide-react';
import {
  fieldViewOf,
  resolvedViewOf,
  viewIssuesOf,
  type ViewField,
  type ViewNode as Resolved,
  type ViewPart,
  type ViewPartProps,
  type ViewStep,
  type viewStateOf,
} from '@/lib/closeoutView';
import { Body, Disclosure, DisclosurePanel, DisclosureTrigger, Label, Tag } from '@/components/ui/ds';
import {
  Budgets,
  ChangeList,
  Changes,
  CompareBars,
  CopyId,
  Dash,
  DiffCount,
  Figure,
  Frame,
  Json,
  List,
  Notice,
  ObjectChip,
  Parts,
  Prose,
  Questions,
  Rows,
  SplitBar,
  Stat,
  Table,
  YesNo,
} from '@/components/catalog';

/** What a view's `Field` parts read their field from: the step's fields, what the default view knows of the step, and the view's state. */
export const ViewFields = createContext<{
  fields: readonly (ViewField & { given: boolean })[];
  step: ViewStep;
  state: ReturnType<typeof viewStateOf>;
} | null>(null);

/** What the board's component of the part `K` takes: the part's props, each path read, and what the part holds. */
type Drawn<K extends ViewPart> = { props: ViewPartProps<K>; children: ReactNode };

/** The space a stack leaves between its children, by its `gap`. */
const GAP = { small: 'gap-2', medium: 'gap-4', large: 'gap-6' };

/** Children closed behind a title and a count, drawn once opened. */
function Closed({ props, children }: Drawn<'Disclosure'>) {
  const [open, setOpen] = useState(false);
  return (
    <Disclosure data-view-disclosure={props.title} isExpanded={open} onExpandedChange={setOpen}>
      <DisclosureTrigger>
        {props.title}
        {props.count === null ? '' : ` ${props.count}`}
      </DisclosureTrigger>
      <DisclosurePanel>{open && children}</DisclosurePanel>
    </Disclosure>
  );
}

/** A link out; an address that is not http(s) is said as text and opens nothing. */
function OutLink({ props }: Drawn<'Link'>) {
  const web = /^https?:\/\//.test(props.href);
  return (
    <Body size="small" component="p" className="break-all">
      {props.label !== null && (
        <>
          <Label size="small" component="span" colorRole="on-surface-variant" className="uppercase">
            {props.label}
          </Label>{' '}
        </>
      )}
      {web ? (
        <a
          href={props.href}
          target="_blank"
          rel="noreferrer"
          className="font-mono font-medium text-on-surface underline underline-offset-2"
        >
          {props.href}
        </a>
      ) : (
        <span className="font-mono">{props.href}</span>
      )}
    </Body>
  );
}

/**
 * A field of the step's output by its name, drawn by the part its schema picks, as the default view draws it; a dash while it is not
 * given, and a line saying so where the step declares no such field.
 */
function OwnField({ props }: Drawn<'Field'>) {
  const closeout = use(ViewFields);
  const field = closeout?.fields.find((f) => f.name === props.name);
  if (!closeout || field === undefined) return <Undrawn>The step declares no field `{props.name}`.</Undrawn>;
  if (!field.given || field.value === null || field.value === undefined) return <Dash />;
  const { root } = resolvedViewOf(fieldViewOf(field, closeout.step), closeout.state);
  return root === null ? <Dash /> : <ViewNode node={root} />;
}

/**
 * The board's registry: its component for each part the catalog names, taken through the catalog's door. Typed by the catalog's names
 * and props, so a part with no component here, or one handed props its part does not take, does not compile.
 */
const PARTS: { [K in ViewPart]: (drawn: Drawn<K>) => ReactNode } = {
  Stack: ({ props, children }) => <div className={`flex min-w-0 flex-col ${GAP[props.gap ?? 'medium']}`}>{children}</div>,
  Row: ({ children }) => <div className="flex min-w-0 flex-wrap items-start gap-2">{children}</div>,
  Section: ({ props, children }) => (
    <section data-view-section={props.title} className="min-w-0 space-y-2">
      <Label size="medium" component="h3" colorRole="on-surface-variant" className="uppercase">
        {props.title}
      </Label>
      {children}
    </section>
  ),
  Disclosure: Closed,
  Frame: ({ props, children }) => (
    <Frame hue={props.hue ?? 'none'}>
      <div className="p-4">{children}</div>
    </Frame>
  ),
  Prose: ({ props }) => <Prose>{props.text}</Prose>,
  Stat: ({ props }) => <Stat hue={props.hue ?? 'ink'} label={props.label} value={String(props.value)} breakdown={props.breakdown} />,
  Table: ({ props }) => <Table rows={props.rows} />,
  List: ({ props }) => <List items={props.items} />,
  Rows: ({ props }) => <Rows value={props.value} />,
  DiffCount: ({ props }) => <DiffCount added={props.added} removed={props.removed} />,
  SplitBar: ({ props }) => <SplitBar label={props.label} parts={props.parts} />,
  CompareBars: ({ props }) => <CompareBars label={props.label} rows={props.rows} />,
  ObjectChip: ({ props }) => (
    <ObjectChip
      kind={props.kind}
      name={props.name}
      phase={props.phase ?? 'waiting'}
      verb={props.verb ?? 'update'}
      access={props.access ?? 'same'}
      counts={props.added === null || props.removed === null ? undefined : { added: props.added, removed: props.removed }}
    />
  ),
  Tag: ({ props }) => (
    <Tag color="neutral" variant="outlined" data-words className="font-mono">
      {props.word}
    </Tag>
  ),
  CopyId: ({ props }) => <CopyId id={props.id} of={props.of ?? undefined} />,
  Notice: ({ props }) => {
    const failed = props.tone === 'failure';
    return (
      <Notice role={failed ? 'alert' : 'status'} what="view" icon={failed ? <CircleXIcon /> : <InfoIcon />} title={props.title}>
        {props.text}
      </Notice>
    );
  },
  Link: OutLink,
  YesNo: ({ props }) => <YesNo value={props.value} note={props.note} />,
  Figure: ({ props }) => <Figure value={props.value} />,
  Json: ({ props }) => <Json value={props.value} />,
  Parts: ({ props }) => <Parts value={props.parts} />,
  ChangeList: ({ props }) => <ChangeList value={props.items} />,
  Changes: ({ props }) => <Changes step={props.step} changes={props.changes} proposed={props.awaiting} />,
  Questions: ({ props }) => <Questions field={props.field} headed={false} questions={props.questions} />,
  Budgets: ({ props }) => <Budgets step={props.step} budgets={props.budgets} />,
  Field: OwnField,
};

/** Whether the board has a component for the part named `type`. */
const drawable = (type: string): type is ViewPart => Object.hasOwn(PARTS, type);

/** What stands where a part does not draw: a quiet line saying why. */
export const Undrawn = ({ children }: { children: ReactNode }) => (
  <Body size="small" component="p" colorRole="on-surface-variant" data-view-undrawn>
    {children}
  </Body>
);

/**
 * One resolved part and what it holds, drawn; an error node as the line that says why. A part's props were checked against the
 * catalog as the view was resolved, so its component is handed them as its own.
 */
export function ViewNode({ node }: { node: Resolved }) {
  if (node.status === 'error') return <Undrawn>{viewIssuesOf(node)[0]}</Undrawn>;
  if (!drawable(node.type)) return <Undrawn>The board draws no `{node.type}` yet.</Undrawn>;
  const Part = PARTS[node.type] as (drawn: { props: unknown; children: ReactNode }) => ReactNode;
  return (
    <Part props={node.props}>
      {(node.children ?? []).map((child) => (
        <ViewNode key={child.key} node={child} />
      ))}
    </Part>
  );
}
