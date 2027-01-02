/**
 * The drawing of a node of a view (`facts/viewParts.ts`): the component the registry holds for the node's part (`PARTS`). A node names its
 * field and holds no value: its props are read from the closeout's output (objects' `partPropsOf`), and where the output holds none for
 * them the field's JSON is drawn. A part of a shaped field is drawn from what the machinery made of the field, which its context holds
 * (`facts/viewContext.ts`): the questions of the closeout, the gate's budgets, the step's asks with their state, the gate's changes with
 * each definition's diff; where there is none, what the field itself says, or its JSON. The files the step handed on, and those its gate
 * asks a yes for, are in no field: a node of them draws nothing where there is none. A view names no part the registry lacks: one another
 * version froze is given its field's own part before it is served (objects' `knownViewOf`).
 *
 * A part that waits for a person's answer, held in a view, stands under a heading of its own (`Asked`) at the column's whole width, until
 * the answer is given.
 *
 * No part is told where it is drawn. What holds a view is the container `@container/view`: a part's own classes are the ones for little
 * room, and `@3xl/view:` the ones past 48rem. Counts that stand next to one another share a line that wraps.
 */
'use client';

import { useContext, type ReactNode } from 'react';
import { unescapeToken } from 'effect/JsonPointer';
import { isObject } from 'effect/Predicate';
import { partPropsOf, type ViewPartProps } from 'objects';
import type { View, ViewPart } from '../facts/viewParts.ts';
import type { ViewContext } from '../facts/viewContext.ts';
import { Label, Tag } from '../ds/index.ts';
import { partTitle } from '../facts/fieldTitle.ts';
import { askedHeadOf, headsItself } from '../facts/askedHead.ts';
import { Asked } from './Asked.tsx';
import { Asks } from './Asks.tsx';
import { Budgets } from './Budgets.tsx';
import { Changes } from './Changes.tsx';
import { CopyText } from './CopyText.tsx';
import { Count, First } from './Counted.tsx';
import { CUT_AT, Cut } from './Cut.tsx';
import { Files } from './Files.tsx';
import { HeadingUnder } from './headingUnder.ts';
import { Items } from './Items.tsx';
import { Json } from './Json.tsx';
import { Markdown as Prose } from './Markdown.tsx';
import { Questions } from './Questions.tsx';
import { SideScroll } from './SideScroll.tsx';
import { Dash, Figure, Link, List, Parts, Rows, Table, YesNo } from './Values.tsx';
import { READ_ALL } from '../facts/partWords.ts';

/**
 * What a part's component is handed: its props, its field's value, the field its text or its list is read from, the context it is drawn
 * from, and the nodes it holds, drawn.
 */
type Drawn<K extends ViewPart> = {
  props: ViewPartProps[K];
  value: unknown;
  reads: string | null;
  context: ViewContext;
  children: ReactNode;
};

/** What opens the whole of the field a node reads; none where it reads none, or its context has no other whole to open. */
const opens = (reads: string | null, { does }: ViewContext) => {
  const { readAll } = does;
  return reads === null || readAll === null ? undefined : () => readAll(reads);
};

/** The control under a text or a list that is cut, named by its field. */
const allOf = (reads: string | null, context: ViewContext) => {
  const open = opens(reads, context);
  return reads === null || open === undefined ? undefined : { face: READ_ALL.face, name: READ_ALL.named(partTitle(reads)), open };
};

/** The title over a part of a view, at the level its section gives. */
function Titled({ children }: { children: ReactNode }) {
  const level = useContext(HeadingUnder);
  return (
    <Label size="medium" component={level} colorRole="on-surface-variant" className="uppercase">
      {children}
    </Label>
  );
}

/** A title and what it heads, nearer one another where the container is narrow. */
const HEADED = 'flex min-w-0 flex-col gap-1.5 @3xl/view:gap-3';

/** A group's nodes under its title. */
const GroupPart = ({ props, children }: Drawn<'Group'>) => (
  <section className={HEADED} data-view-group={props.title}>
    <Titled>{props.title}</Titled>
    <div className="flex min-w-0 flex-col gap-3 @3xl/view:gap-4">{children}</div>
  </section>
);

/** A text as its markdown, cut where the room is small and there is a whole to open. */
function ProsePart({ props, reads, context }: Drawn<'Prose'>) {
  const all = allOf(reads, context);
  return (
    <Cut all={all} of={props.text}>
      <div data-cut-box data-view-text className={all && CUT_AT.text}>
        <Prose>{props.text}</Prose>
      </div>
    </Cut>
  );
}

/** The questions read of a field; the field's JSON where none was read. */
function QuestionsPart({ props, value, context }: Drawn<'Questions'>) {
  const questions = context.data.questions[props.field];
  if (questions === undefined || questions.length === 0) return <Json value={value} />;
  return <Questions field={props.field} questions={questions} context={context} />;
}

/** The files the step handed on, in the frame its panel draws, under the title the view gives them. */
const FilesPart = ({ props, context }: Drawn<'Files'>) => (
  <section className={HEADED} data-view-files={props.title}>
    <Titled>{props.title}</Titled>
    <Files context={context} which="handed" />
  </section>
);

/**
 * The registry: the component for each part the catalog names. Typed by the catalog's names and props, so a part with no
 * component here, or one handed props its part does not take, does not compile.
 */
const PARTS: { [K in ViewPart]: (drawn: Drawn<K>) => ReactNode } = {
  Stack: ({ children }) => <div className="flex min-w-0 flex-col gap-3 @3xl/view:gap-6">{children}</div>,
  Group: GroupPart,
  Prose: ProsePart,
  Tag: ({ props }) => (
    <Tag color="neutral" variant="outlined" data-words className="font-mono">
      {props.word}
    </Tag>
  ),
  Figure: ({ props }) => <Figure {...props} />,
  YesNo: ({ props }) => <YesNo {...props} />,
  List: ({ props, reads, context }) => <List items={props.items} all={allOf(reads, context)} />,
  Count: ({ props }) => <Count {...props} />,
  First: ({ props, reads, context }) => <First {...props} onAll={opens(reads, context)} />,
  Items: ({ props }) => <Items {...props} />,
  Table: ({ props }) => <Table rows={props.rows} />,
  Rows: ({ props }) => <Rows value={props.value} />,
  Link: ({ props }) => <Link {...props} />,
  CopyId: ({ props }) => <CopyText text={props.id} />,
  Parts: ({ props }) => <Parts {...props} />,
  Changes: ({ props, value, context }) => <Changes context={context} items={props.items} value={value} />,
  Questions: QuestionsPart,
  Budgets: ({ value, context }) => <Budgets context={context} value={value} />,
  Asks: ({ props, value, context }) => <Asks context={context} field={props.field} value={value} />,
  Files: FilesPart,
  ChangedFiles: ({ context }) => <Files context={context} which="asked" />,
  Json: ({ props }) => <Json value={props.value} />,
};

/** The parts of a word or two, which keep their own width in a column that would stretch them. */
const INLINE: ReadonlySet<string> = new Set<ViewPart>(['Tag', 'Link', 'CopyId']);

/** The parts drawn as wide as the column, each in a box that scrolls sideways, by what that box is named: rows, and a change's diff. */
const WIDE: ReadonlyMap<string, string> = new Map<ViewPart, string>([
  ['Rows', 'Fields'],
  ['Json', 'JSON'],
  ['Changes', 'Changes'],
]);

/** The parts that lay themselves out by the room they have, and so take the column's whole width; a table scrolls in a box of its own. */
const FLUID: ReadonlySet<string> = new Set<ViewPart>(['Budgets', 'Files', 'ChangedFiles', 'Items', 'Table']);

/** The parts that hold others, each of which has a width of its own. */
const HOLDERS: ReadonlySet<string> = new Set<ViewPart>(['Stack', 'Group']);

/** The parts that say in words of their own what they show, so no field's title heads them. */
const WORDED: ReadonlySet<string> = new Set<ViewPart>(['Count', 'First']);

/**
 * A held node of the part `type` in its box, or as it is for one that holds others: an inline part's own width, a wide part's scroll, the
 * whole width of the budgets, the files, the items and a table, and any other part's whole width while the container is narrow, its
 * reading column past that.
 */
function Boxed({ type, children }: { type: string; children: ReactNode }) {
  if (HOLDERS.has(type)) return children;
  const wide = WIDE.get(type);
  if (wide !== undefined) return <SideScroll label={wide}>{children}</SideScroll>;
  if (INLINE.has(type)) return <div className="flex max-w-full min-w-0">{children}</div>;
  return <div className={FLUID.has(type) ? 'w-full min-w-0' : 'w-full min-w-0 @3xl/view:max-w-lg'}>{children}</div>;
}

/** The output's field a node reads: its own, by its key, or the one its list or its text is bound to; null where its text is its own. */
function readsOf({ props }: View['elements'][string], field: string | null) {
  if (field !== null) return field;
  const bound: unknown = 'items' in props ? props.items : 'text' in props ? props.text : undefined;
  const token = isObject(bound) && typeof bound.$state === 'string' ? bound.$state.split('/')[2] : undefined;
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
function Held({ view, keys, context }: { view: View; keys: readonly string[]; context: ViewContext }) {
  return runsOf(view, keys).map((run) =>
    run.counts ? (
      <ul key={run.keys[0]} data-view-counts className="flex min-w-0 flex-wrap gap-x-5 gap-y-1">
        {run.keys.map((key) => (
          <li key={key} className="min-w-0">
            <ViewNode view={view} at={key} context={context} held />
          </li>
        ))}
      </ul>
    ) : (
      <ViewNode key={run.keys[0]} view={view} at={run.keys[0] ?? ''} context={context} held />
    ),
  );
}

/**
 * What `node` is drawn by, its props read from `output`: its own part, or, where the output holds nothing its part takes, the JSON of
 * its field's `value`; a node that holds others is then a plain column of them, so none is lost with it.
 */
function drawnBy(node: View['elements'][string], output: ViewContext['data']['output'], value: unknown) {
  const props = partPropsOf(node, output);
  if (props !== null) return { type: node.type, props };
  return node.children.length > 0 ? { type: 'Stack' as const, props: {} } : { type: 'Json' as const, props: { value } };
}

/** Whether a node is of files, the step's or those its gate asks a yes for, and there is none. */
const lacksFiles = ({ type }: View['elements'][string], { data }: ViewContext) =>
  (type === 'Files' && data.files.length === 0) || (type === 'ChangedFiles' && data.owed === null);

/**
 * The node of `view` at the key `at`, and the nodes it holds, drawn; a dash while nothing was given; nothing where the view holds no such
 * node, or it is of the files and there is none.
 * @param props.view The view.
 * @param props.at The node's key.
 * @param props.context What the view is drawn from: how it stands, what the viewer may do, and what it reads.
 * @param props.held Whether another node holds this one, which is then headed by its field's title and keeps its part's width.
 * @param props.named Whether what holds it names it already, so neither its field's title nor its group's heads it.
 */
export function ViewNode({
  view,
  at,
  context,
  held = false,
  named = false,
}: {
  view: View;
  at: string;
  context: ViewContext;
  held?: boolean;
  named?: boolean;
}) {
  const node = view.elements[at];
  if (node === undefined || lacksFiles(node, context)) return null;
  if (context.state === 'pending') return <Dash />;
  const { output } = context.data;
  const field = at.startsWith('field:') ? at.slice('field:'.length) : null;
  const value = field === null ? undefined : output[field];
  const { type, props } = drawnBy(named && node.type === 'Group' ? { ...node, type: 'Stack', props: {} } : node, output, value);
  const Part = PARTS[type] as (drawn: {
    props: unknown;
    value: unknown;
    reads: string | null;
    context: ViewContext;
    children: ReactNode;
  }) => ReactNode;
  const part = (
    <Part props={props} value={value} reads={readsOf(node, field)} context={context}>
      <Held view={view} keys={node.children} context={context} />
    </Part>
  );
  if (!held) return part;
  const head = named ? null : askedHeadOf(type, 'field' in props && typeof props.field === 'string' ? props.field : '', context);
  if (head !== null)
    return (
      <Asked of={type} head={head} context={context}>
        {part}
      </Asked>
    );
  const drawn = <Boxed type={type}>{part}</Boxed>;
  if (field === null || named || WORDED.has(type) || headsItself(type, context)) return drawn;
  return (
    <div className="flex min-w-0 max-w-full flex-col gap-2" data-view-field={field}>
      <Titled>{context.data.titles[field] ?? partTitle(field)}</Titled>
      {drawn}
    </div>
  );
}
