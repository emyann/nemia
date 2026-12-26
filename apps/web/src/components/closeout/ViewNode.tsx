/**
 * The board's drawing of a node of a view (`lib/viewParts.ts`): the component its registry holds for the node's part (`PARTS`), taken
 * through the catalog's door (`components/catalog`). A node names its field and holds no value: its props are read from the closeout's
 * output (objects' `partPropsOf`), and where the output holds none for them the field's JSON is drawn. A part of a shaped field is drawn
 * from what the machinery made of the field, which the board reads where it is served: the questions of the closeout, the gate's budgets,
 * the step's asks with their state, the gate's changes with each definition's diff; where there is none, the step's own list, or the
 * field's JSON. The files the step handed on are in no field: they are read where the closeout serves them, and a node of them draws
 * nothing where there is none. A view names no part the board lacks: one another version froze is given its field's own part before it is
 * served (objects' `knownViewOf`). Counts that stand next to one another share a line that wraps; at a gate a text and a list's items are
 * cut to a few lines, the whole one press away.
 */
import type { ReactNode } from 'react';
import { unescapeToken } from 'effect/JsonPointer';
import { isObject } from 'effect/Predicate';
import type { Question, StepArtifact } from '@/lib/api/tries';
import type { Frozen } from '@/lib/frozen';
import { partPropsOf, type ViewPartProps } from 'objects';
import type { View, ViewAsks, ViewBudgets, ViewChanges, ViewPart } from '@/lib/viewParts';
import { Body, Label, Tag } from '@/components/ui/ds';
import { partTitle } from '@/lib/closeoutDigest';
import { cn } from '@/lib/utils';
import {
  Asks,
  Budgets,
  ChangeList,
  Changes,
  CopyId,
  Count,
  Figure,
  Files,
  First,
  Items,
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
 * What a view is drawn from beside its nodes: the step's name, whether its gate waits, the questions read of each field, the gate's
 * budgets and changes, the step's asks, the files it handed on, the closeout's output, which every node reads its field from, whether a
 * part of questions is headed, and what the view is drawn as.
 */
export type Made = {
  step: string;
  awaiting: boolean;
  questions: (field: string) => readonly Frozen<Question>[] | null;
  budgets: ViewBudgets | null;
  changes: ViewChanges | null;
  asks: ViewAsks | null;
  /** The files the closeout named, and the run they are read from; null where one field is drawn alone, which no file is of. */
  files: { run: string; named: readonly StepArtifact[] } | null;
  output: Readonly<Record<string, unknown>>;
  headed: boolean;
  /** One field's node alone (`part`), a closeout's view whole (`whole`), or a gate's (`gate`): the last two head a field by its title. */
  drawn: 'part' | 'whole' | 'gate';
  /** Opens the closeout at a field, from a gate's list that is cut; none where the closeout is already open. */
  openField?: (field: string) => void;
};

/**
 * What a part's component is handed: its props, its field's value, the field its list is read from, what the machinery made of the
 * step, and the nodes it holds, drawn.
 */
type Drawn<K extends ViewPart> = { props: ViewPartProps[K]; value: unknown; listed: string | null; made: Made; children: ReactNode };

/** The first items of a list; at a gate each is cut short, and a list cut there is pressed open at its field. */
function FirstPart({ props, listed, made }: Drawn<'First'>) {
  const { openField } = made;
  const onAll = openField === undefined || listed === null ? undefined : () => openField(listed);
  return <First {...props} clamped={made.drawn === 'gate'} onAll={onAll} />;
}

/** The title over a part of a view, a level lower at a gate, where the section's own heading stands over it. */
const Titled = ({ made, children }: { made: Made; children: ReactNode }) => (
  <Label size="medium" component={made.drawn === 'gate' ? 'h4' : 'h3'} colorRole="on-surface-variant" className="uppercase">
    {children}
  </Label>
);

/** A group's nodes under its title, nearer one another at a gate. */
function GroupPart({ props, made, children }: Drawn<'Group'>) {
  const gate = made.drawn === 'gate';
  return (
    <section className={cn('flex min-w-0 flex-col', gate ? 'gap-1.5' : 'gap-3')} data-view-group={props.title}>
      <Titled made={made}>{props.title}</Titled>
      <div className={cn('flex min-w-0 flex-col', gate ? 'gap-3' : 'gap-4')}>{children}</div>
    </section>
  );
}

/** A text as its markdown, cut at four lines at a gate. */
const ProsePart = ({ props, made }: Drawn<'Prose'>) =>
  made.drawn === 'gate' ? (
    <Body size="medium" component="div" data-gate-text className="line-clamp-4 break-words">
      <Prose>{props.text}</Prose>
    </Body>
  ) : (
    <Prose>{props.text}</Prose>
  );

/** The changes of a step: as its gate judged them where it lists any, read only; else the step's own list, or the field's JSON. */
function ChangesPart({ props, value, made }: Drawn<'Changes'>) {
  if (made.changes !== null && made.changes.length > 0) return <Changes step={made.step} changes={made.changes} proposed={made.awaiting} />;
  return props.items === null ? <Json value={value} /> : <ChangeList items={props.items} />;
}

/** The questions read of a field, each with its options; the field's JSON where none was read. */
function QuestionsPart({ props, value, made }: Drawn<'Questions'>) {
  const questions = made.questions(props.field);
  if (questions === null || questions.length === 0) return <Json value={value} />;
  return <Questions field={props.field} headed={made.headed} questions={questions} />;
}

/** The files the step handed on, in the frame its panel draws, under the title the view gives them. */
function FilesPart({ props, made }: Drawn<'Files'>) {
  if (made.files === null) return null;
  return (
    <section className={cn('flex min-w-0 flex-col', made.drawn === 'gate' ? 'gap-1.5' : 'gap-3')} data-view-files={props.title}>
      <Titled made={made}>{props.title}</Titled>
      <Files artifacts={made.files.named} run={made.files.run} step={made.step} />
    </section>
  );
}

/**
 * The board's registry: its component for each part the catalog names. Typed by the catalog's names and props, so a part with no
 * component here, or one handed props its part does not take, does not compile.
 */
const PARTS: { [K in ViewPart]: (drawn: Drawn<K>) => ReactNode } = {
  Stack: ({ made, children }) => <div className={cn('flex min-w-0 flex-col', made.drawn === 'gate' ? 'gap-3' : 'gap-6')}>{children}</div>,
  Group: GroupPart,
  Prose: ProsePart,
  Tag: ({ props }) => (
    <Tag color="neutral" variant="outlined" data-words className="font-mono">
      {props.word}
    </Tag>
  ),
  Figure: ({ props }) => <Figure {...props} />,
  YesNo: ({ props }) => <YesNo {...props} />,
  List: ({ props, made }) => <List items={props.items} clamped={made.drawn === 'gate'} />,
  Count: ({ props }) => <Count {...props} />,
  First: FirstPart,
  Items: ({ props }) => <Items {...props} />,
  Table: ({ props }) => <Table rows={props.rows} />,
  Rows: ({ props }) => <Rows value={props.value} />,
  Link: ({ props }) => <Link {...props} />,
  CopyId: ({ props }) => <CopyId id={props.id} />,
  Parts: ({ props }) => <Parts {...props} />,
  Changes: ChangesPart,
  Questions: QuestionsPart,
  Budgets: ({ value, made }) => (made.budgets === null ? <Json value={value} /> : <Budgets step={made.step} budgets={made.budgets} />),
  Asks: ({ props, value, made }) =>
    made.asks === null ? <Json value={value} /> : <Asks asks={made.asks.filter((ask) => ask.field === props.field)} />,
  Files: FilesPart,
  Json: ({ props }) => <Json value={props.value} />,
};

/** The parts of a word or two, which keep their own width in a column that would stretch them. */
const INLINE: ReadonlySet<string> = new Set<ViewPart>(['Tag', 'Link', 'CopyId']);

/** The parts drawn as wide as the column, each scrolling in a box of its own: rows, columns and a change's diff. */
const WIDE: ReadonlySet<string> = new Set<ViewPart>(['Table', 'Rows', 'Json', 'Changes']);

/** The parts that lay themselves out by the room they have, and so take the column's whole width. */
const FLUID: ReadonlySet<string> = new Set<ViewPart>(['Files', 'Items']);

/** The parts that hold others, each of which has a width of its own. */
const HOLDERS: ReadonlySet<string> = new Set<ViewPart>(['Stack', 'Group']);

/** The parts that say in words of their own what they show, so no field's title heads them. */
const WORDED: ReadonlySet<string> = new Set<ViewPart>(['Count', 'First']);

/**
 * The box a held node of the part `type` is drawn in, null for none: an inline part's own width; and in a view drawn whole or at a gate, a
 * wide part's scroll, the whole width of the files and the items, and any other part's reading column, as the reader gives a part drawn
 * alone, or the gate's whole width.
 */
function boxOf(type: string, drawn: Made['drawn']) {
  if (INLINE.has(type)) return 'flex min-w-0 max-w-full';
  if (drawn === 'part' || HOLDERS.has(type)) return null;
  if (WIDE.has(type)) return 'min-w-0 max-w-full overflow-x-auto';
  return drawn === 'whole' && !FLUID.has(type) ? 'min-w-0 w-full max-w-lg' : 'min-w-0 w-full';
}

/** The output's field a node's list (`items`) is bound to, null where it has none or its author wrote it out. */
function listedOf(node: View['elements'][string]) {
  const items: unknown = 'items' in node.props ? node.props.items : undefined;
  const token = isObject(items) && typeof items.$state === 'string' ? items.$state.split('/')[2] : undefined;
  return token === undefined ? null : unescapeToken(token);
}

/** The keys a node holds, each run of counts that stand next to one another together, and any other key alone. */
function runsOf(view: View, keys: readonly string[]) {
  const runs: { counts: boolean; keys: string[] }[] = [];
  for (const key of keys) {
    const counts = view.elements[key]?.type === 'Count';
    const last = runs.at(-1);
    if (counts && last?.counts) last.keys.push(key);
    else runs.push({ counts, keys: [key] });
  }
  return runs;
}

/** The nodes `keys` of a view, drawn in order under the node that holds them: a run of counts as one list, on a line that wraps. */
function Held({ view, keys, made }: { view: View; keys: readonly string[]; made: Made }) {
  return runsOf(view, keys).map((run) =>
    run.counts ? (
      <ul key={run.keys[0]} data-view-counts className="flex min-w-0 flex-wrap gap-x-5 gap-y-1">
        {run.keys.map((key) => (
          <li key={key} className="min-w-0">
            <ViewNode view={view} at={key} made={made} />
          </li>
        ))}
      </ul>
    ) : (
      <ViewNode key={run.keys[0]} view={view} at={run.keys[0] ?? ''} made={made} held />
    ),
  );
}

/**
 * What `node` is drawn by, its props read from `output`: its own part, or, where the output holds nothing its part takes, the JSON of
 * its field's `value`; a node that holds others is then a plain column of them, so none is lost with it.
 */
function drawnBy(node: View['elements'][string], output: Made['output'], value: unknown) {
  const props = partPropsOf(node, output);
  if (props !== null) return { type: node.type, props };
  return node.children.length > 0 ? { type: 'Stack' as const, props: {} } : { type: 'Json' as const, props: { value } };
}

/**
 * The node of `view` at the key `at`, and the nodes it holds, drawn; nothing where the view holds no such node, or it is of the
 * files and there is none.
 * @param props.view The view.
 * @param props.at The node's key.
 * @param props.made What the view is drawn from: the closeout's output, and what the machinery made of the step's shaped fields.
 * @param props.held Whether another node holds this one, which then keeps the width its part reads at (`boxOf`).
 */
export function ViewNode({ view, at, made, held = false }: { view: View; at: string; made: Made; held?: boolean }) {
  const node = view.elements[at];
  if (node === undefined || (node.type === 'Files' && !made.files?.named.length)) return null;
  const field = at.startsWith('field:') ? at.slice('field:'.length) : null;
  const value = field === null ? undefined : made.output[field];
  const { type, props } = drawnBy(node, made.output, value);
  const Part = PARTS[type] as (drawn: {
    props: unknown;
    value: unknown;
    listed: string | null;
    made: Made;
    children: ReactNode;
  }) => ReactNode;
  const part = (
    <Part props={props} value={value} listed={listedOf(node)} made={made}>
      <Held view={view} keys={node.children} made={made} />
    </Part>
  );
  const box = held ? boxOf(type, made.drawn) : null;
  const drawn = box === null ? part : <div className={box}>{part}</div>;
  if (field === null || made.drawn === 'part' || WORDED.has(type)) return drawn;
  return (
    <div className="flex min-w-0 max-w-full flex-col gap-2" data-view-field={field}>
      <Titled made={made}>{partTitle(field)}</Titled>
      {drawn}
    </div>
  );
}
