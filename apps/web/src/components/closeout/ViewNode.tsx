/**
 * The board's drawing of a node of a view (`lib/viewParts.ts`): the component its registry holds for the node's part (`PARTS`), taken
 * through the catalog's door (`components/catalog`). A part of a shaped field is drawn from what the machinery made of the field,
 * which the board reads where it is served: the questions of the closeout, the gate's budgets, the gate's changes with each
 * definition's diff; where there is none, the step's own list, or the field's JSON. A part the board has no component for is a
 * quiet line saying so.
 */
import type { ReactNode } from 'react';
import type { Question } from '@/lib/api/tries';
import type { Frozen } from '@/lib/frozen';
import type { ViewElement } from 'objects';
import type { View, ViewBudgets, ViewChanges, ViewPart } from '@/lib/viewParts';
import { Body, Label, Tag } from '@/components/ui/ds';
import { partTitle } from '@/lib/closeoutDigest';
import {
  Budgets,
  ChangeList,
  Changes,
  CopyId,
  Figure,
  Json,
  Link,
  List,
  Parts,
  Prose,
  Questions,
  Rows,
  Table,
  YesNo,
} from '@/components/catalog';

/**
 * What the machinery made of a step's shaped fields, and what the field holds: the step's name, whether its gate waits, the
 * questions read of each field, the gate's budgets and changes, the field's value, and whether its part is headed.
 */
export type Made = {
  step: string;
  awaiting: boolean;
  questions: (field: string) => readonly Frozen<Question>[] | null;
  budgets: ViewBudgets | null;
  changes: ViewChanges | null;
  value: unknown;
  headed: boolean;
  /** Each field's value by its name, for a view that draws several fields: a node `field:<name>` reads its own field's value. */
  values?: Readonly<Record<string, unknown>>;
  /** Whether a node `field:<name>` is headed by its field's title, as in a view drawn whole. */
  titled?: boolean;
};

/** What a part's component is handed: its props, what the machinery made of the step, and the nodes it holds, drawn. */
type Drawn<K extends ViewPart> = { props: Extract<ViewElement, { type: K }>['props']; made: Made; children: ReactNode };

/** The changes of a step: as its gate judged them where it lists any, read only; else the step's own list, or the field's JSON. */
function ChangesPart({ props, made }: Drawn<'Changes'>) {
  if (made.changes !== null && made.changes.length > 0) return <Changes step={made.step} changes={made.changes} proposed={made.awaiting} />;
  return props.items === null ? <Json value={made.value} /> : <ChangeList items={props.items} />;
}

/** The questions read of a field, each with its options; the field's JSON where none was read. */
function QuestionsPart({ props, made }: Drawn<'Questions'>) {
  const questions = made.questions(props.field);
  if (questions === null || questions.length === 0) return <Json value={made.value} />;
  return <Questions field={props.field} headed={made.headed} questions={questions} />;
}

/**
 * The board's registry: its component for each part the catalog names. Typed by the catalog's names and props, so a part with no
 * component here, or one handed props its part does not take, does not compile.
 */
const PARTS: { [K in ViewPart]: (drawn: Drawn<K>) => ReactNode } = {
  Stack: ({ children }) => <div className="flex min-w-0 flex-col gap-6">{children}</div>,
  Group: ({ props, children }) => (
    <section className="flex min-w-0 flex-col gap-3" data-view-group={props.title}>
      <Label size="medium" component="h3" colorRole="on-surface-variant" className="uppercase">
        {props.title}
      </Label>
      <div className="flex min-w-0 flex-col gap-4">{children}</div>
    </section>
  ),
  Prose: ({ props }) => <Prose>{props.text}</Prose>,
  Tag: ({ props }) => (
    <Tag color="neutral" variant="outlined" data-words className="font-mono">
      {props.word}
    </Tag>
  ),
  Figure: ({ props }) => <Figure {...props} />,
  YesNo: ({ props }) => <YesNo {...props} />,
  List: ({ props }) => <List items={props.items} />,
  Table: ({ props }) => <Table rows={props.rows} />,
  Rows: ({ props }) => <Rows value={props.value} />,
  Link: ({ props }) => <Link {...props} />,
  CopyId: ({ props }) => <CopyId id={props.id} />,
  Parts: ({ props }) => <Parts {...props} />,
  Changes: ChangesPart,
  Questions: QuestionsPart,
  Budgets: ({ made }) => (made.budgets === null ? <Json value={made.value} /> : <Budgets step={made.step} budgets={made.budgets} />),
  Json: ({ props }) => <Json value={props.value} />,
};

/**
 * The node of `view` at the key `at`, and the nodes it holds, drawn; a line saying so where the board has no component for its
 * part, as a part a newer Nemia names would be, and nothing where the view holds no such node.
 * @param props.view The view.
 * @param props.at The node's key.
 * @param props.made What the machinery made of the step's shaped fields.
 */
export function ViewNode({ view, at, made }: { view: View; at: string; made: Made }) {
  const node = view.elements[at];
  if (node === undefined) return null;
  if (!Object.hasOwn(PARTS, node.type))
    return (
      <Body size="small" component="p" colorRole="on-surface-variant" data-view-undrawn>
        The board draws no `{node.type}` yet.
      </Body>
    );
  const Part = PARTS[node.type] as (drawn: { props: unknown; made: Made; children: ReactNode }) => ReactNode;
  const field = at.startsWith('field:') ? at.slice('field:'.length) : null;
  const mine = field !== null && made.values !== undefined ? { ...made, value: made.values[field] } : made;
  const drawn = (
    <Part props={node.props} made={mine}>
      {node.children.map((key) => (
        <ViewNode key={key} view={view} at={key} made={made} />
      ))}
    </Part>
  );
  if (field === null || !made.titled) return drawn;
  return (
    <div className="flex min-w-0 max-w-full flex-col gap-2" data-view-field={field}>
      <Label size="medium" component="h3" colorRole="on-surface-variant" className="uppercase">
        {partTitle(field)}
      </Label>
      <div className="min-w-0 max-w-full overflow-x-auto">{drawn}</div>
    </div>
  );
}
