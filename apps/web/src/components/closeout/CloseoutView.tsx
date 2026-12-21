/**
 * A step's closeout drawn by a view (`lib/closeoutView.ts`): what its author chose a person reads of it, laid out with the board's own
 * parts. The view is resolved first, off the closeout, and the board draws the tree it is given: a part the catalog names by the
 * component here that bears its name (`PARTS`), and a part that does not draw as a quiet line saying why, the rest drawn around it.
 * A step with no view is drawn by the default one, each field that holds something under its title. A prototype: nothing serves
 * a view yet, so only the stories draw this.
 */
import { createContext, use, useState, type ReactNode } from 'react';
import { defaultViewOf, resolvedViewOf, viewIssuesOf, viewStateOf, type CloseoutViewSpec, type ViewNode } from '@/lib/closeoutView';
import { digestFieldOf, partTitle } from '@/lib/closeoutDigest';
import type { StepView } from '@/lib/runView';
import { Body, Disclosure, DisclosurePanel, DisclosureTrigger, Label } from '@/components/ui/ds';
import { Sticker } from '@/components/look';
import { FieldWidgetView } from '../field/widgets/FieldWidgetView';
import { Markdown } from '../markdown/Markdown';
import type { Gave } from './CloseoutReader';

/** The closeout a view's `Field` parts read their field from. */
const Closeout = createContext<{ step: StepView; gave: Gave } | null>(null);

/** A resolved part's props and what it holds, as its component takes them. */
type PartProps = { props: Record<string, unknown>; children: ReactNode };

/** A prop as text: a string as it is, a number in digits, nothing for anything else. */
const textOf = (value: unknown) => (typeof value === 'string' ? value : typeof value === 'number' ? String(value) : '');

/** The space a stack leaves between its children, by its `gap`. */
const GAP: Record<string, string> = { small: 'gap-2', medium: 'gap-4', large: 'gap-6' };

/** Children in a column. */
const Stack = ({ props, children }: PartProps) => (
  <div className={`flex min-w-0 flex-col ${GAP[textOf(props.gap)] ?? 'gap-4'}`}>{children}</div>
);

/** Children side by side, wrapping. */
const Row = ({ children }: PartProps) => <div className="flex min-w-0 flex-wrap items-start gap-2">{children}</div>;

/** Children under a title. */
const Section = ({ props, children }: PartProps) => (
  <section data-view-section={textOf(props.title)} className="min-w-0 space-y-2">
    <Label size="medium" component="h3" colorRole="on-surface-variant" className="uppercase">
      {textOf(props.title)}
    </Label>
    {children}
  </section>
);

/** Children closed behind a title and a count, drawn once opened. */
function Closed({ props, children }: PartProps) {
  const [open, setOpen] = useState(false);
  const count = typeof props.count === 'number' ? ` ${props.count}` : '';
  return (
    <Disclosure data-view-disclosure={textOf(props.title)} isExpanded={open} onExpandedChange={setOpen}>
      <DisclosureTrigger>
        {textOf(props.title)}
        {count}
      </DisclosureTrigger>
      <DisclosurePanel>{open && children}</DisclosurePanel>
    </Disclosure>
  );
}

/** A text, as markdown. */
const Prose = ({ props }: PartProps) => <Markdown>{textOf(props.text)}</Markdown>;

/** A figure under its label, on the look's sticker in plain ink. */
const Stat = ({ props }: PartProps) => (
  <Sticker hue="ink" label={textOf(props.label)}>
    {textOf(props.value)}
  </Sticker>
);

/** A link out; an address that is not http(s) is said as text and opens nothing. */
function Link({ props }: PartProps) {
  const href = textOf(props.href);
  const web = /^https?:\/\//.test(href);
  return (
    <Body size="small" component="p" className="break-all">
      <Label size="small" component="span" colorRole="on-surface-variant" className="uppercase">
        {textOf(props.label)}
      </Label>{' '}
      {web ? (
        <a href={href} target="_blank" rel="noreferrer" className="font-mono font-medium text-on-surface underline underline-offset-2">
          {href}
        </a>
      ) : (
        <span className="font-mono">{href}</span>
      )}
    </Body>
  );
}

/** A field of the step's output by its name, drawn by its own widget; a line saying so where the step declares no such field. */
function Field({ props }: PartProps) {
  const closeout = use(Closeout);
  const name = textOf(props.name);
  const field = closeout?.gave.fields.find((f) => f.name === name);
  if (!closeout || field === undefined) return <Undrawn>The step declares no field `{name}`.</Undrawn>;
  const { step } = closeout;
  return (
    <FieldWidgetView
      named={false}
      name={field.name}
      widget={field.widget}
      value={field.value}
      given={field.given}
      schema={step.closeout?.schema[field.name] ?? null}
      questions={step.closeout?.questions.find((q) => q.field === field.name)?.questions ?? null}
      budgets={step.gate?.budgets ?? null}
    />
  );
}

/** The board's component for each part the catalog names: its registry. */
const PARTS: Record<string, (props: PartProps) => ReactNode> = {
  Stack,
  Row,
  Section,
  Disclosure: Closed,
  Prose,
  Stat,
  Link,
  Field,
};

/** What stands where a part does not draw: a quiet line saying why. */
const Undrawn = ({ children }: { children: ReactNode }) => (
  <Body size="small" component="p" colorRole="on-surface-variant" data-view-undrawn>
    {children}
  </Body>
);

/** One resolved part and what it holds, drawn; an error node as the line that says why. */
function Node({ node }: { node: ViewNode }) {
  if (node.status === 'error') return <Undrawn>{viewIssuesOf(node)[0]}</Undrawn>;
  const Part = PARTS[node.type];
  if (Part === undefined) return <Undrawn>The board draws no `{node.type}` yet.</Undrawn>;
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
  const state = viewStateOf(step.closeout?.output ?? {}, gave.values);
  const held = gave.fields.filter((f) => !digestFieldOf(f).empty && f.given).map((f) => ({ name: f.name, title: partTitle(f.name) }));
  const own = view === null ? null : resolvedViewOf(view, state);
  const root = own?.root ?? resolvedViewOf(defaultViewOf(held), state).root;
  return (
    <Closeout value={{ step, gave }}>
      <div data-closeout-view={own?.root ? 'own' : 'default'} className="flex min-w-0 flex-col gap-4">
        {own?.refused && <Undrawn>The step's view is not drawn: {own.refused}</Undrawn>}
        {root === null ? <Undrawn>Nothing was given.</Undrawn> : <Node node={root} />}
      </div>
    </Closeout>
  );
}
