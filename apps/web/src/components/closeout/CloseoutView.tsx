/**
 * A step's closeout drawn by a view (`lib/closeoutView.ts`): what its author chose a person reads of it, laid out with the board's own
 * parts. The view is resolved first, off the closeout, and the board draws the tree it is given: a part the catalog names by the
 * component its registry holds for it (`PARTS`), taken through the catalog's door (`components/catalog`), and a part that does not
 * draw as a quiet line saying why, the rest drawn around it. A step with no view is drawn by the default one, each field that holds
 * something under its title by the part its schema picks, so no path draws a closeout but a view. A prototype: nothing serves a
 * view yet, so only the stories draw this.
 */
import { createContext, use, useState, type ReactNode } from 'react';
import { CircleXIcon, InfoIcon } from 'lucide-react';
import {
  defaultViewOf,
  fieldViewOf,
  resolvedViewOf,
  viewIssuesOf,
  viewStateOf,
  type CloseoutViewSpec,
  type ViewField,
  type ViewNode,
  type ViewPart,
  type ViewPartProps,
  type ViewStep,
} from '@/lib/closeoutView';
import { digestFieldOf, partTitle } from '@/lib/closeoutDigest';
import { descriptionOf } from '@/lib/outcome';
import type { StepView } from '@/lib/runView';
import { Body, Disclosure, DisclosurePanel, DisclosureTrigger, Label, Tag } from '@/components/ui/ds';
import {
  Budgets,
  ChangeList,
  Changes,
  CompareBars,
  CopyId,
  CutTag,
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
import type { Gave } from './CloseoutReader';

/** What a view's `Field` parts read their field from: the step's fields, what the default view knows of the step, and the view's state. */
const Closeout = createContext<{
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
  const closeout = use(Closeout);
  const field = closeout?.fields.find((f) => f.name === props.name);
  if (!closeout || field === undefined) return <Undrawn>The step declares no field `{props.name}`.</Undrawn>;
  if (!field.given || field.value === null || field.value === undefined) return <Dash />;
  const { root } = resolvedViewOf(fieldViewOf(field, closeout.step), closeout.state);
  return root === null ? <Dash /> : <Node node={root} />;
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
    <CutTag edge>
      <Tag color="neutral" variant="outlined" className="font-mono">
        {props.word}
      </Tag>
    </CutTag>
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
const Undrawn = ({ children }: { children: ReactNode }) => (
  <Body size="small" component="p" colorRole="on-surface-variant" data-view-undrawn>
    {children}
  </Body>
);

/**
 * One resolved part and what it holds, drawn; an error node as the line that says why. A part's props were checked against the
 * catalog as the view was resolved, so its component is handed them as its own.
 */
function Node({ node }: { node: ViewNode }) {
  if (node.status === 'error') return <Undrawn>{viewIssuesOf(node)[0]}</Undrawn>;
  if (!drawable(node.type)) return <Undrawn>The board draws no `{node.type}` yet.</Undrawn>;
  const Part = PARTS[node.type] as (drawn: { props: unknown; children: ReactNode }) => ReactNode;
  return (
    <Part props={node.props}>
      {(node.children ?? []).map((child) => (
        <Node key={child.key} node={child} />
      ))}
    </Part>
  );
}

/**
 * The closeout of `step` drawn by `view`, or by the default view where the step has none or its own is no view at all.
 * @param props.step The step whose closeout is read.
 * @param props.gave What the step gave, as its part's model has it.
 * @param props.view The view the step's author wrote, or null for none.
 */
export function CloseoutView({ step, gave, view }: { step: StepView; gave: Gave; view: CloseoutViewSpec | null }) {
  const state = viewStateOf(step.closeout?.output ?? {}, gave.values, { questions: step.closeout?.questions, gate: step.gate });
  const fields = gave.fields.map((f) => ({
    name: f.name,
    widget: f.widget,
    value: f.value,
    given: f.given,
    note: descriptionOf(step.closeout?.schema[f.name]) ?? null,
    title: partTitle(f.name),
    empty: digestFieldOf(f).empty,
  }));
  const about: ViewStep = {
    name: step.name,
    awaiting: step.gate?.awaiting ?? false,
    changes: (step.gate?.changes?.length ?? 0) > 0,
    budgets: step.gate?.budgets !== undefined,
    questions: (step.closeout?.questions ?? []).filter((q) => q.questions.length > 0).map((q) => q.field),
  };
  const held = fields.filter((f) => !f.empty && f.given);
  const own = view === null ? null : resolvedViewOf(view, state);
  const root = own?.root ?? resolvedViewOf(defaultViewOf(held, about), state).root;
  return (
    <Closeout value={{ fields, step: about, state }}>
      <div data-closeout-view={own?.root ? 'own' : 'default'} className="flex min-w-0 flex-col gap-4">
        {own?.refused && <Undrawn>The step's view is not drawn: {own.refused}</Undrawn>}
        {root === null ? <Undrawn>Nothing was given.</Undrawn> : <Node node={root} />}
      </div>
    </Closeout>
  );
}
