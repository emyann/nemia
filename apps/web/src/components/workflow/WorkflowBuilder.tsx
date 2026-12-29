import { useCallback, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Background, BackgroundVariant, MarkerType, Position, ReactFlow, type Connection, type NodeChange } from '@xyflow/react';
import { BuildRefusal, checkWorkflow, saveWorkflow, workflowQuery, workflowsQuery, type WorkflowListing } from '../../lib/api/workflows.ts';
import { keyFormQuery } from '../../lib/api/builder.ts';
import {
  addStep,
  besideFilesOf,
  connect,
  disconnect,
  draftGraph,
  draftOf,
  described,
  filesSaved,
  listedWith,
  nameRefusal,
  namesView,
  orderOf,
  placesOf,
  bodySent,
  descriptionSent,
  toPut,
  unsaved,
  pageUnsaved,
  unsavedSteps,
  type DraftStep,
  type WorkflowSaved,
} from '../../lib/builder';
import { edgeStroke, LOOP_SOURCE, LOOP_TARGET } from '../../lib/canvas';
import { extentOf } from '../../lib/layout';
import { useDraftCheck } from '../../lib/useDraftCheck';
import { rereadWorkflows } from '../../lib/placed';
import { BuilderEdge, type BuilderFlowEdge } from './BuilderEdge';
import { StepForm, type DraftUpdate } from '../step/StepForm';
import { SpecNode, type SpecFlowNode } from '../step/StepNode';
import { ringed } from 'ui/facts/meaning';
import { FLOOR_BOX } from '../../lib/classes';
import { cn } from '../../lib/utils';
import { Reading } from 'ui/parts';
import { CutPress, PendingButton, ReadTrouble } from '@/components/look';
import { Button, Skeleton, TextField } from 'ui/ds';
import { troubleLine } from '@/lib/api/read';

/** The builder's node types for React Flow, one object for the module's life. */
const nodeTypes = { spec: SpecNode };
/** The builder's edge types for React Flow, one object for the module's life. */
const edgeTypes = { builder: BuilderEdge };

const FIT = { padding: 0.2, maxZoom: 1 };

/** Room under the lowest row for an edge drawn beneath it — a loop's, or one of steps that wait on each other — and its button. */
const UNDER_ROOM = 100;

/**
 * A folder of yours, built on the board: its steps as blocks with handles, drawn left to right by `after`. Drag from a block's right-hand
 * dot to another's left-hand dot and that one waits on it; from the violet dot underneath, and the block runs the other again (`loop:`,
 * with its rounds). An edge's button takes its key away. A block is added with a name and what it is told, and a block clicked opens its
 * form. Above them, its description, one line, and its body, sent with a save only where they changed (`descriptionSent`, `bodySent`).
 *
 * Nothing is written until Save, which puts the whole folder with any schema pasted for an `output:` (a `PUT` of
 * `/api/namespaces/default/workflows/:name`) in one write, judged whole by the api before any of it is written, at the version the draft
 * was read from. The api answers the folder read back from disk, which the draft starts again from; or the package's refusal, shown above
 * the canvas and on each step it names (`SaveRefused`); or, for a folder changed on disk since, a 409 with Read the folder again, rather
 * than a write over it. Changes not saved are marked on the card and on each step, and the draft is compared with the folder as it was last
 * read.
 *
 * Read the folder again starts the draft from what the folder holds now, and lets go of what was drawn; a folder gone, or one that no
 * longer reads, closes the builder, and the card says why. A read that fails keeps the refusal's status, so a 409's "nothing written" is
 * not turned into "it may have been written" by a read that wrote nothing either. After a save or a discard, the form is a new one with
 * its fields as the draft has them. The canvas is fitted again, mounted anew, whenever a step comes, goes or moves — an edge drawn moves
 * the step it points at a column right — so every step stays in the frame to draw from.
 */
export function WorkflowBuilder({ workflow, onClose }: { workflow: WorkflowListing; onClose: () => void }) {
  const queryClient = useQueryClient();
  const form = useQuery(keyFormQuery);
  const [base, setBase] = useState(workflow);
  const [steps, setSteps] = useState<DraftStep[]>(() => draftOf(workflow));
  const { description, setDescription, body, setBody, resetPage } = usePageDraft(workflow);
  const [selected, setSelected] = useState<string | null>(workflow.steps[0]?.name ?? null);
  const [version, setVersion] = useState(0);
  const [adding, setAdding] = useState(false);
  const [refusal, setRefusal] = useState<BuildRefusal | null>(null);
  const [saved, setSaved] = useState<WorkflowSaved | null>(null);

  const update: DraftUpdate = useCallback((change) => {
    setSteps((all) => change(all));
    setSaved(null);
  }, []);

  const startFrom = (listing: WorkflowListing) => {
    setBase(listing);
    setSteps(draftOf(listing));
    resetPage(listing);
    setVersion((v) => v + 1);
  };

  const save = useMutation({
    mutationFn: (draft: PageDraft) => savedOf(base, draft),
    onMutate: () => {
      setRefusal(null);
      setSaved(null);
    },
    onSuccess: (answer) => {
      startFrom(answer.workflow);
      setSaved(answer);
      queryClient.setQueryData(workflowsQuery.queryKey, (list) => listedWith(list, answer.workflow));
      queryClient.setQueryData(workflowQuery('user', answer.workflow.name).queryKey, answer.workflow);
      void rereadWorkflows(queryClient);
    },
    onError: (err) => {
      const refused = err instanceof BuildRefusal ? err : new BuildRefusal(err.message, []);
      setRefusal(refused);
      if (refused.steps[0]) setSelected(refused.steps[0]);
    },
  });

  const reread = useMutation({
    mutationFn: () => queryClient.fetchQuery({ ...workflowQuery('user', base.name), staleTime: 0 }),
    onSuccess: (now) => {
      if (now.error) return onClose();
      startFrom(now);
      setRefusal(null);
      setSaved(null);
    },
    onError: (err) => setRefusal((was) => new BuildRefusal(troubleLine('the folder again', err), [], was?.status ?? null)),
  });

  const dirty = unsaved(steps, base) || pageUnsaved(description, body, base);
  const changedSteps = new Set(unsavedSteps(steps, base));
  const order = orderOf(steps);
  const { at, cycle } = placesOf(steps);
  const graph = draftGraph(steps);
  const refusedSteps = new Set(refusal?.steps ?? []);

  const nodes = nodesOf(steps, at, (name) => ({
    index: order.indexOf(name),
    build: { unsaved: changedSteps.has(name), refused: refusedSteps.has(name), selected: selected === name },
  }));
  const edges = edgesOf(graph.edges, (id) => update((all) => disconnect(all, id)));
  const height = Math.min(
    Math.max(extentOf(at).height + (cycle || graph.edges.some((e) => e.kind === 'loop') ? UNDER_ROOM : 0) + 60, 260),
    460,
  );
  const step = steps.find((s) => s.name === selected) ?? null;
  const check = useViewsCheck(base, { steps, description, body }, dirty ? step : null);

  return (
    <section aria-label={`Builder of ${base.name}`} data-builder={base.name} className="space-y-3">
      <BuilderToolbar
        name={base.name}
        dirty={dirty}
        saving={save.isPending}
        adding={adding}
        empty={!steps.length || !described(description)}
        onAdd={() => setAdding(true)}
        onDiscard={() => {
          startFrom(base);
          setRefusal(null);
        }}
        onClose={onClose}
        onSave={() => save.mutate({ steps, description, body })}
      />

      {refusal && <SaveRefused refusal={refusal} rereading={reread.isPending} onReread={() => reread.mutate()} />}
      {saved && !dirty && (
        <p data-saved className="text-body-small text-on-surface-variant">
          Saved to <code className="font-mono break-all">{saved.workflow.dir}</code>: {fileLine(saved)}.
        </p>
      )}
      {adding && (
        <AddStep
          steps={steps}
          onAdd={(name, body) => {
            update((all) => addStep(all, name, body));
            setSelected(name);
            setAdding(false);
          }}
          onCancel={() => setAdding(false)}
        />
      )}

      <PageFields
        description={description}
        body={body}
        base={base}
        onDescription={setDescription}
        onBody={setBody}
        onEdit={() => setSaved(null)}
      />
      <div className="grid gap-4 @3xl/page:grid-cols-[minmax(0,1fr)_18rem]">
        <div
          aria-label={`The steps of ${base.name}, to draw`}
          className={cn(FLOOR_BOX, 'self-start @3xl/page:sticky @3xl/page:top-4')}
          style={{ height }}
        >
          <BuilderCanvas
            key={steps.map((s) => `${s.name}@${at.get(s.name)!.x},${at.get(s.name)!.y}`).join('\n')}
            id={`builder-${base.name}`}
            nodes={nodes}
            edges={edges}
            onConnect={(connection) =>
              update((all) => connect(all, connection.source, connection.target, connection.sourceHandle === LOOP_SOURCE))
            }
            onPick={setSelected}
          />
        </div>

        <aside aria-label="Step" className="min-w-0 border border-outline-variant p-3">
          {form.error ? (
            <ReadTrouble what="the keys a step may set" error={form.error} className="text-body-small" />
          ) : !form.data ? (
            <KeysReading />
          ) : step ? (
            <StepForm
              key={`${step.name}:${version}`}
              step={step}
              steps={steps}
              form={form.data}
              schemas={base.schemas}
              base={base}
              check={check}
              refused={refusal?.steps.includes(step.name) ? refusal.saidOf(step.name) : null}
              layers={layersOf(base, step.name)}
              update={update}
              onRemoved={() => setSelected(null)}
            />
          ) : (
            <NoStepPicked />
          )}
        </aside>
      </div>
    </section>
  );
}

/**
 * The builder's canvas: the draft's steps and edges on React Flow, a step pressed picked (`onPick`) and an edge drawn between two dots
 * told (`onConnect`). It hands each step back with the size React Flow measured it at: a step handed over with none loses its dots, and
 * every edge on it its button, until it is measured again, so a press under way while the draft is drawn again would land on nothing.
 */
function BuilderCanvas({
  id,
  nodes,
  edges,
  onConnect,
  onPick,
}: {
  id: string;
  nodes: readonly SpecFlowNode[];
  edges: BuilderFlowEdge[];
  onConnect: (connection: Connection) => void;
  onPick: (step: string) => void;
}) {
  const [sizes, setSizes] = useState<ReadonlyMap<string, SpecFlowNode['measured']>>(new Map());
  const measure = (changes: readonly NodeChange<SpecFlowNode>[]) => {
    const read = changes.flatMap((change) => (change.type === 'dimensions' ? [[change.id, change.dimensions] as const] : []));
    if (read.length) setSizes((was) => new Map([...was, ...read]));
  };
  return (
    <ReactFlow
      id={id}
      nodes={nodes.map((node) => ({ ...node, measured: sizes.get(node.id) }))}
      edges={edges}
      nodeTypes={nodeTypes}
      edgeTypes={edgeTypes}
      nodesDraggable={false}
      nodesConnectable
      elementsSelectable={false}
      nodesFocusable={false}
      edgesFocusable={false}
      onNodesChange={measure}
      onConnect={onConnect}
      connectionRadius={30}
      onNodeClick={(_, node) => onPick(node.id)}
      zoomOnScroll={false}
      zoomOnDoubleClick={false}
      preventScrolling={false}
      deleteKeyCode={null}
      colorMode="system"
      defaultMarkerColor={null}
      fitView
      fitViewOptions={FIT}
    >
      <Background variant={BackgroundVariant.Dots} gap={16} />
    </ReactFlow>
  );
}

/** The draft's steps as the canvas draws them, each at its place in `at`, with what `drawn` says of it: its number and its marks. */
const nodesOf = (
  steps: readonly DraftStep[],
  at: ReturnType<typeof placesOf>['at'],
  drawn: (name: string) => Pick<SpecFlowNode['data'], 'index' | 'build'>,
) =>
  steps.map(({ name, spec }) => ({
    id: name,
    type: 'spec',
    position: at.get(name)!,
    sourcePosition: Position.Right,
    targetPosition: Position.Left,
    data: { name, spec, ...drawn(name) },
    draggable: false,
    selectable: false,
  })) satisfies SpecFlowNode[] as SpecFlowNode[];

/** The draft's edges as the canvas draws them, each with the button that takes it away (`remove`, by its id). */
const edgesOf = (edges: ReturnType<typeof draftGraph>['edges'], remove: (id: string) => void) =>
  edges.map((edge) => {
    const loop = edge.kind === 'loop';
    const id = loop ? `loop:${edge.from}->${edge.to}` : `${edge.from}->${edge.to}`;
    return {
      id,
      source: edge.from,
      target: edge.to,
      type: 'builder',
      ...(loop ? { sourceHandle: LOOP_SOURCE, targetHandle: LOOP_TARGET } : {}),
      markerEnd: { type: MarkerType.ArrowClosed, color: edgeStroke('to-come', loop), width: 20, height: 20, markerUnits: 'userSpaceOnUse' },
      data: {
        loop,
        said: loop ? `${edge.from}'s loop back to ${edge.to}` : `the edge ${edge.from} → ${edge.to}`,
        remove: () => remove(id),
      },
      selectable: false,
      focusable: false,
    };
  }) satisfies BuilderFlowEdge[] as BuilderFlowEdge[];

/** The draft's description and body, started from `workflow` and put back to a listing's by `resetPage`. */
function usePageDraft(workflow: WorkflowListing) {
  const [description, setDescription] = useState(workflow.description ?? '');
  const [body, setBody] = useState(workflow.body ?? '');
  const resetPage = (listing: WorkflowListing) => {
    setDescription(listing.description ?? '');
    setBody(listing.body ?? '');
  };
  return { description, setDescription, body, setBody, resetPage };
}

/**
 * The page's two fields of the draft, a one-line description and a markdown body, each marked where it differs from the folder as
 * read.
 */
function PageFields(props: {
  description: string;
  body: string;
  base: WorkflowListing;
  onDescription: (text: string) => void;
  onBody: (text: string) => void;
  onEdit: () => void;
}) {
  const { description, body, base } = props;
  return (
    <>
      <PageField
        label="Description"
        help="One line: what this workflow is for."
        text={description}
        changed={descriptionSent(description, base) !== undefined}
        onChange={(text) => {
          props.onDescription(text.replace(/\n/g, ' '));
          props.onEdit();
        }}
      />
      <PageField
        label="Body"
        help="Optional. Markdown."
        multiline
        text={body}
        changed={bodySent(body, base) !== undefined}
        onChange={(text) => {
          props.onBody(text);
          props.onEdit();
        }}
      />
    </>
  );
}

/**
 * The builder's toolbar: whether the draft is saved, Add a step, Discard changes, Close — which discards what is unsaved — and Save, for a
 * draft with a change and a step.
 */
function BuilderToolbar(props: {
  name: string;
  dirty: boolean;
  saving: boolean;
  adding: boolean;
  empty: boolean;
  onAdd: () => void;
  onDiscard: () => void;
  onClose: () => void;
  onSave: () => void;
}) {
  const { name, dirty, saving } = props;
  return (
    <div role="toolbar" aria-label={`Build ${name}`} className="flex flex-wrap items-center gap-2">
      <span
        data-unsaved={dirty || undefined}
        className={`px-2 py-0.5 text-body-small font-medium ${dirty ? ringed.yours : 'bg-surface-container-highest text-on-surface-variant'}`}
      >
        {dirty ? 'Unsaved changes' : 'Saved'}
      </span>
      <Button variant="outlined" size="xsmall" onPress={props.onAdd} isDisabled={props.adding}>
        Add a step
      </Button>
      <span className="flex-1" />
      <Button variant="outlined" size="xsmall" isDisabled={!dirty || saving} onPress={props.onDiscard}>
        Discard changes
      </Button>
      <Button variant="outlined" size="xsmall" onPress={props.onClose}>
        {dirty ? 'Discard and close' : 'Close'}
      </Button>
      <CutPress pending={saving} isDisabled={!dirty || props.empty} onPress={props.onSave}>
        {saving ? 'Saving…' : 'Save'}
      </CutPress>
    </div>
  );
}

/**
 * A part of the workflow's page in the builder, `label`ed: its description or its body, written with the steps by Save. `changed` marks
 * it not as the folder was read.
 */
function PageField({
  label,
  help,
  text,
  changed,
  multiline = false,
  onChange,
}: {
  label: string;
  help: string;
  text: string;
  changed: boolean;
  multiline?: boolean;
  onChange: (text: string) => void;
}) {
  return (
    <div className="space-y-1">
      <p className="flex items-baseline gap-2 text-body-small font-medium text-on-surface">
        {label}
        <span className="font-normal text-on-surface-variant">{help}</span>
        {changed && (
          <span data-page-unsaved className="font-normal text-yours">
            unsaved
          </span>
        )}
      </p>
      <TextField
        aria-label={label}
        multiline={multiline}
        value={text}
        onChange={onChange}
        placeholder={help}
        inputClassName={multiline ? 'font-mono text-body-small' : 'text-body-small'}
      />
    </div>
  );
}

/** The whole draft: the workflow's steps, and its page's two parts as typed. */
type PageDraft = { steps: readonly DraftStep[]; description: string; body: string };

/** The api's dry run of the draft over `base`, asked while `picked`, the step whose form is open on an unsaved draft, names a view. */
function useViewsCheck(base: WorkflowListing, draft: PageDraft, picked: DraftStep | null) {
  const sent = sentOf(base, draft);
  return useDraftCheck({
    scope: ['workflow', base.name, base.version],
    draft: sent,
    asks: picked !== null && namesView(picked),
    check: (signal) => checkWorkflow(base.name, { base, ...sent }, signal),
  });
}

/** What a save of the draft over `base` sends: its steps, the files beside them, and each part of its page that changed. */
function sentOf(base: WorkflowListing, draft: PageDraft) {
  const description = descriptionSent(draft.description, base);
  const body = bodySent(draft.body, base);
  return {
    steps: toPut(draft.steps),
    beside: besideFilesOf(draft.steps),
    ...(description === undefined ? {} : { description }),
    ...(body === undefined ? {} : { body }),
  };
}

/**
 * The draft saved over `base`, the folder it was drafted from, at the version `base` was read at: the folder read back, and the files the
 * save wrote, left and removed (`filesSaved`).
 */
async function savedOf(base: WorkflowListing, draft: PageDraft) {
  const sent = sentOf(base, draft);
  const workflow = await saveWorkflow(base.name, { base, ...sent });
  return { workflow, ...filesSaved(draft.steps, sent.description !== undefined || sent.body !== undefined, base) };
}

/** The step's form while the keys a step may set are read: its fields, each a label over its box. */
function KeysReading() {
  return (
    <Reading label="Reading keys…" className="flex flex-col gap-3">
      {[0, 1, 2].map((at) => (
        <div key={at} className="flex flex-col gap-1">
          <Skeleton className="w-20 text-label-medium" />
          <Skeleton shape="rectangle" className="h-9" />
        </div>
      ))}
    </Reading>
  );
}

/**
 * What a save that did not go through says, by what the api answered.
 *
 * A 4xx is the api's judgement of the request — the package's refusal, a body it will not read, a folder changed since (409) — and it
 * writes nothing, so the banner says so. Anything else leaves what the folder holds unknown: a 500 is a write that broke off partway, and
 * an answer with no status of its own may have been carried out all the same — a fetch that never arrived, or one the api answered with
 * what
 * the board does not read (`saveWorkflow` in lib/api/workflows.ts), which is why the words for it are what the api did not say rather than
 * that it said nothing. None of them says nothing was written, and each offers to read the folder again, as a 409 does — the one way back
 * to what is on disk, since the draft is a folder read at a version the api no longer has.
 */
export function SaveRefused({ refusal, rereading, onReread }: { refusal: BuildRefusal; rereading: boolean; onReread: () => void }) {
  const nothingWritten = refusal.status !== null && refusal.status < 500;
  return (
    <div data-refused className="space-y-1 border border-failure bg-failure-container px-3 py-2">
      <p className="text-body-medium font-medium text-on-failure-container">
        {nothingWritten ? (
          <>
            Not saved, and nothing written. The api refused it
            {refusal.steps.length > 0 && <>, for {refusal.steps.join(' and ')}</>}:
          </>
        ) : (
          <>Not saved. The folder may have changed: {refusal.status === null ? 'no answer' : `error ${refusal.status}`}.</>
        )}
      </p>
      <p className="font-mono text-body-small whitespace-pre-wrap break-words text-on-failure-container">{refusal.message}</p>
      {(!nothingWritten || refusal.status === 409) && (
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <PendingButton pending={rereading} variant="outlined" size="xsmall" onPress={onReread}>
            {rereading ? 'Reading…' : 'Read again'}
          </PendingButton>
          <span className="text-body-small text-yours">Your edits here are lost. Copy them first.</span>
        </div>
      )}
    </div>
  );
}

/** What a save did to the folder's files, in a line: written, left as they were, removed. */
function fileLine({ written, kept, removed }: WorkflowSaved) {
  const said = [
    written.length ? `wrote ${written.join(', ')}` : '',
    kept.length ? `left ${kept.join(', ')} as ${kept.length === 1 ? 'it was' : 'they were'}` : '',
    removed.length ? `removed ${removed.join(', ')}` : '',
  ].filter(Boolean);
  return said.join('; ') || 'nothing to change';
}

/** A block added: a name — its file's, without .md — and what it is told. */
function AddStep({
  steps,
  onAdd,
  onCancel,
}: {
  steps: readonly DraftStep[];
  onAdd: (name: string, body: string) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState('');
  const [body, setBody] = useState('');
  const refused = name ? nameRefusal(steps, name) : null;

  return (
    <form
      aria-label="Add a step"
      className="space-y-2 border border-dashed border-outline p-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (!nameRefusal(steps, name) && body.trim()) onAdd(name, body);
      }}
    >
      <div className="grid gap-2 @md/page:grid-cols-[12rem_minmax(0,1fr)]">
        <div className="space-y-1">
          <TextField label="Step name" value={name} onChange={setName} placeholder="verify" inputClassName="font-mono" />
          {refused && <p className="text-body-small text-failure">{refused}</p>}
        </div>
        <TextField label="Instructions" multiline value={body} onChange={setBody} />
      </div>
      <div className="flex gap-2">
        <Button type="submit" variant="outlined" size="xsmall" isDisabled={Boolean(nameRefusal(steps, name)) || !body.trim()}>
          Add
        </Button>
        <Button variant="outlined" size="xsmall" onPress={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

/** What the listing `listing` read of step `name`'s layers, or null for a step it does not list or one with no agent. */
const layersOf = (listing: WorkflowListing, name: string) => listing.steps.find((listed) => listed.name === name)?.layers ?? null;

/** The aside while no step is picked: how to pick one, and how to wire two. */
function NoStepPicked() {
  return (
    <p className="text-body-small text-on-surface-variant" title="Drag from the violet dot to loop back.">
      Click a step to edit. Drag between dots to connect.
    </p>
  );
}
