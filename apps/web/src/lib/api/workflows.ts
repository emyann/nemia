/**
 * The workflows as the board reads them — the Workflow objects of a namespace (`objects.ts`), each seen as a `WorkflowListing` — a step's
 * page, and a run started from one (apps/api/src/step/step.ts, apps/api/src/workflows/workflows.ts); and the builder's writes of a folder
 * of yours, through the Workflow object, which answer the folder as the list reads it.
 */
import { queryOptions } from '@tanstack/react-query';
import { Option, Schema } from 'effect';
import { stepOfField, type StatusCause } from 'objects';
import {
  DEFAULT_NAMESPACE,
  DEFINITION_ORIGINS,
  type DefinitionOrigin,
  type Workflow,
  type WorkflowList,
  type WorkflowFile,
  type WorkflowStepStatus,
  type StepOutputServed,
} from 'objects';
import type { GraphEdge, RunGraph } from './graph.ts';
import type { StepLayers } from './layers.ts';
import { files, library, proposals, runs, workflows as served, type Refuse, type StartFiles } from './objects.ts';
import { namespaceOf } from './namespace.ts';
import { draftChecked } from './draftChecked.ts';
import { schemaAsked } from '../viewPreview.ts';
import { WriteRefusal } from './read.ts';
import type { EditPress } from '../stepEdit.ts';
import { sourceOf, type BesideFile, NodeKeySchema, WorkflowStepSpecSchema, type NodeKey, type WorkflowStepSpec } from './library.ts';

/**
 * A step as the board reads it, off a Workflow's `status.steps`: `spec` and `body` are the step resolved; `own` is what a step with an
 * agent sets itself, null for a step with none; `hired` is the agent the factory the workflow is read in hires into it, which `spec.agent`
 * then names too — null for a step it hires no one into, and in the default namespace. `layers` is what a run of a step with an agent would
 * be told, by layer — the agent's instructions, your custom instructions, the step's policy — null for a step with none. `mcp` is the MCP
 * servers its sessions load, its agent's then those the step's own line adds (`spec.mcp`): empty where neither names any or the step has
 * no agent. `output` is what it signs off with, merged from its agent's and its own, with who declares each field; null for a step that
 * declares none.
 */
export type ListedStep = {
  name: string;
  spec: WorkflowStepSpec;
  body: string;
  own: StepOwn | null;
  hired: string | null;
  layers: StepLayers | null;
  mcp: string[];
  output?: StepOutputServed | null;
};

/** A step as the builder puts it back: a listed step without `hired`, `layers`, `mcp` and `output`, which no step file writes. */
export type StepWritten = Omit<ListedStep, 'hired' | 'layers' | 'mcp' | 'output'>;

/** The keys a step with an agent sets itself — the rest are its agent's — and its own note. */
type StepOwn = { keys: NodeKey[]; body: string };

/**
 * A workflow as the board reads it, off its Workflow object: its name, where it is read from (`from`, the object's `status.origin`: the
 * factory's own tree, the repository's `workflows/`, or yours), its folder, its description, its steps, its graph and the schemas
 * beside its steps; or, for a folder that does not read as a workflow, the loader's refusal and no steps.
 */
export type WorkflowListing = {
  name: string;
  from: DefinitionOrigin;
  dir: string;
  description: string | null;
  /** The machine needs its WORKFLOW.md declares, by name and what each is, none for a workflow that declares none. */
  needs?: Array<{ name: string; message: string }>;
  /** What a run of it takes, by name, with what each is and whether a run may start without it. */
  takes?: Array<{ name: string; description: string; optional: boolean }>;
  /** What it hands back, by name. */
  handsBack?: string[];
  /** Whether the caller's own save would be approved at once (the api's `status.savesApproved`); absent where it says nothing. */
  savesApproved?: boolean;
  /** The folder's other text files, by their path in it. */
  files?: string[];
  /** The folder's markdown files as written, by their path in it: WORKFLOW.md, each step's file, a README. */
  sources?: WorkflowFile[];
  /** The folder's other text files as written (its schemas among them), by their path in it. */
  fileTexts?: WorkflowFile[];
  /** The markdown of its WORKFLOW.md below the frontmatter, written for a reader choosing a workflow; null for none. */
  body: string | null;
  steps: ListedStep[];
  /** Each step's file as it writes it: the name and the keys its own file sets, with their values as written. */
  nodes: Array<{ name: string; keys: Record<string, unknown> }>;
  graph: RunGraph;
  /** The `.json` files beside the steps, which an `output:` may name. */
  schemas: string[];
  /**
   * Whether every step says `place: folder`: a team that works in folders the run makes and never looks at a repository. A card
   * for one is filed with no `repo:` (the api refuses one), and a run of one has no branch to read.
   */
  folderTeam: boolean;
  /**
   * What the folder's files held when it was read (its `metadata.resourceVersion`): a save carries it, and the api refuses one of a folder
   * changed since (409).
   */
  version: string;
  error: string | null;
  /**
   * Why a run of it cannot start in the factory it is read in, in the package's words: the steps its hires leave with no agent, and the
   * hire that fills each. Null where every step has one, in the default namespace, and for a folder that does not load.
   */
  unfilled: string | null;
};

/** A step as a list of workflows carries it: a listed step without its file's content — its body, its own note and its layers. */
type StepRow = Omit<ListedStep, 'body' | 'own' | 'layers' | 'output'> & { own: Omit<StepOwn, 'body'> | null };

/**
 * A workflow as a list carries it: a `WorkflowListing` without its files' content — its body and each step's body, own note and layers —
 * which a read of the one workflow answers (`workflowQuery`).
 */
export type WorkflowRow = Omit<WorkflowListing, 'body' | 'steps' | 'nodes' | 'sources' | 'fileTexts'> & { steps: StepRow[] };

/** Whether `key` is a key a step may set. */
const isNodeKey = (key: string): key is NodeKey => (NodeKeySchema.literals as readonly string[]).includes(key);

/** A list copied, as the board's plain types hold one: mutable. */
const copied = <T>(list: readonly T[]) => [...list];

/** A step's keys as the object has them, decoded as the board's every key: a key the api left out refused, one it does not know dropped. */
const specOf = (keys: WorkflowStepStatus['spec']) => Schema.decodeUnknownSync(WorkflowStepSpecSchema)(keys);

/** A step of a listed Workflow's status, as a list of them carries it (`StepRow`). */
const stepRowOf = (step: WorkflowList['items'][number]['status']['steps'][number]) =>
  ({
    name: step.name,
    spec: specOf(step.spec),
    own: step.own === null ? null : { keys: step.own.keys.filter(isNodeKey) },
    hired: step.hired,
    mcp: copied(step.mcp),
  }) satisfies StepRow as StepRow;

/** A step of a Workflow's status, as the board reads it. */
const stepOf = (step: WorkflowStepStatus) =>
  ({
    ...stepRowOf(step),
    body: step.body,
    output: step.output === null ? null : { ...step.output },
    own: step.own === null ? null : { keys: step.own.keys.filter(isNodeKey), body: step.own.body },
    layers:
      step.layers === null
        ? null
        : {
            ...step.layers,
            agentSkills: copied(step.layers.agentSkills),
            addedSkills: copied(step.layers.addedSkills),
            fence: step.layers.fence.map((f) => ({ ...f })),
          },
  }) satisfies ListedStep as ListedStep;

/** A graph's edge the board draws: an input's is not drawn, as a run's page draws none (`runView.ts`). */
const drawnEdge = (edge: Workflow['status']['graph']['edges'][number]): edge is GraphEdge => edge.kind !== 'consumes';

/** A Workflow of a list, as the board lists it (`WorkflowRow`). */
const workflowRowOf = (workflow: WorkflowList['items'][number]) =>
  ({
    name: workflow.metadata.name,
    from: workflow.status.origin,
    dir: workflow.status.dir,
    description: workflow.spec.description ?? null,
    needs: (workflow.spec.needs ?? []).map(({ name, message }) => ({ name, message })),
    takes: (workflow.spec.takes ?? []).map(({ name, description, optional }) => ({ name, description, optional })),
    handsBack: copied(workflow.spec.handsBack ?? []),
    files: (workflow.spec.files ?? []).map(({ path }) => path),
    steps: workflow.status.steps.map(stepRowOf),
    graph: {
      roots: copied(workflow.status.graph.roots),
      edges: workflow.status.graph.edges.filter(drawnEdge).map((e) => ({ ...e })),
      nodes: workflow.status.graph.nodes.map((n) => ({ ...n, ...(n.ends ? { ends: copied(n.ends) } : {}) })),
    },
    schemas: copied(workflow.status.schemas),
    folderTeam: workflow.status.folderTeam,
    version: workflow.metadata.resourceVersion,
    error: workflow.status.error,
    unfilled: workflow.status.unfilled,
  }) satisfies WorkflowRow as WorkflowRow;

/** A Workflow read alone, as its page and its builder read it (`WorkflowListing`): its row, its body and its steps whole. */
const workflowViewOf = (workflow: Workflow) =>
  ({
    ...workflowRowOf(workflow),
    body: workflow.spec.body ?? null,
    steps: workflow.status.steps.map(stepOf),
    nodes: workflow.spec.nodes.map(({ name, keys }) => ({ name, keys: { ...keys } })),
    ...(workflow.status.savesApproved === undefined ? {} : { savesApproved: workflow.status.savesApproved }),
    sources: workflow.status.sources.map(({ path, text }) => ({ path, text })),
    fileTexts: (workflow.spec.files ?? []).map(({ path, text }) => ({ path, text })),
  }) satisfies WorkflowListing;

/** The keys whose unset value is null, so a list of none (`tools: []`) is a line the file writes. */
const LISTS_OF_NONE: readonly string[] = ['tools'];

/** Whether a step's file writes `key`'s line: a value set, an empty list only where unset is null. */
const isSet = (key: string, value: unknown) =>
  value !== null && value !== undefined && !(Array.isArray(value) && !value.length && !LISTS_OF_NONE.includes(key));

/**
 * A step as its file writes it, which a save sends (`spec.nodes`): a step with an agent, its `agent`, the keys it sets itself (`own.keys`,
 * which leave `agent` out) and its own note; one with none, every key it sets and all of its body.
 * @param step The step as the builder holds it.
 */
export const writtenStepOf = (step: StepWritten) => {
  const entries = Object.entries(step.spec) as Array<[NodeKey, unknown]>;
  const kept =
    step.own === null
      ? entries.filter(([key, value]) => isSet(key, value))
      : entries.filter(([key, value]) => (key === 'agent' && isSet(key, value)) || step.own?.keys.includes(key));
  return { name: step.name, keys: Object.fromEntries(kept), body: step.own === null ? step.body : step.own.body };
};

/**
 * A step as a save sends it (`writtenStepOf`), its `gate` as its file writes it where the step still has the gate it was listed with: a
 * step is listed with what a gate's setting expressions give today, which written back would take the settings out of the file.
 * @param step The step as the builder holds it.
 * @param base The folder as listed, its steps resolved and as their files write them.
 */
const savedStepOf = (step: StepWritten, base: Pick<WorkflowListing, 'steps' | 'nodes'>) => {
  const sent = writtenStepOf(step);
  const listed = base.steps.find(({ name }) => name === step.name)?.spec.gate ?? null;
  const gate = base.nodes.find(({ name }) => name === step.name)?.keys.gate;
  const kept = listed !== null && gate !== undefined && JSON.stringify(listed) === JSON.stringify(step.spec.gate);
  return kept ? { ...sent, keys: { ...sent.keys, gate } } : sent;
};

/** Every workflow the default namespace serves: the api's repository's and yours. Not polled: it changes when a person edits a folder. */
export const workflowsQuery = queryOptions({
  queryKey: ['workflows'],
  queryFn: async () => (await served.list(DEFAULT_NAMESPACE)).map(workflowRowOf),
});

/** The names of the workflows Nemia comes with: the library lists them, the default namespace's list leaves them out. */
export const builtinWorkflowsQuery = queryOptions({
  queryKey: ['workflows', 'builtin'],
  queryFn: async () => (await library.workflows('builtin')).map((one) => one.metadata.name),
});

/**
 * Where a start runs and a listing is read, as the api resolves `?factory=` and `?repo=` (`placeFor`): a factory, and one of its
 * repositories.
 */
export type Place = { factory: string; repo: string };

/**
 * The query naming `place`: none for no place and for the default factory, whose answer is the same as naming none.
 * @param place The factory and its repository; undefined or null for none.
 */
export const placeQuery = (place?: Place | null) =>
  !place || place.factory === DEFAULT_NAMESPACE
    ? ''
    : `?factory=${encodeURIComponent(place.factory)}&repo=${encodeURIComponent(place.repo)}`;

/**
 * The workflows a factory offers on one of its repositories, its namespace read on `?repo=`, with its hires: each says what they leave
 * `unfilled`, and each step the agent `hired` into it. Keyed apart from `workflowsQuery`, which the builder drafts from: a builder never
 * reads this one. Read by a factory's start, and by the Workflows page, a workflow's page and a step's bar reached in a factory
 * (`workflowsInQuery`).
 * @param place The factory and the repository its namespace is read on.
 */
export const factoryWorkflowsQuery = (place: Place) =>
  queryOptions({
    queryKey: ['factory-workflows', place.factory, place.repo],
    queryFn: async () => (await served.list(place.factory, { repo: place.repo })).map(workflowRowOf),
  });

/**
 * The list of workflows read in `place`: `workflowsQuery` for none, `factoryWorkflowsQuery` in a factory on one of its repositories, each
 * under its own key, so a page and a factory's start share one read.
 * @param place The factory and one of its repositories; null for the default namespace.
 */
export const workflowsInQuery = (place: Place | null) => (place === null ? workflowsQuery : factoryWorkflowsQuery(place));

/**
 * Whether a workflow read from `from` is the one an address naming `named` means: the same origin, or, where the address is a route's kept
 * on Hono, which names the factory's own tree `repo` (`sourceOf`), the same word there.
 * @param from The origin the workflow was read from.
 * @param named The origin the address names.
 */
export const fromMatches = (from: DefinitionOrigin, named: string) => from === named || sourceOf(from) === named;

export type { WorkflowStepPage } from 'objects';

/** The place a workflow's or a step's page is read in, as its address carries it: a factory, and a repository where one is named. */
export type PagePlace = { factory?: string; repo?: string };

/**
 * One workflow, read from disk now, whole: `workflowQuery`'s read, for a write that must read it past the cache.
 * @param from The origin the page's address names.
 * @param workflow The workflow's name.
 * @param place The factory and repository it is read in; empty for the default namespace on no repository.
 */
export const readWorkflow = async (from: string, workflow: string, place: PagePlace = {}) =>
  workflowViewOf(
    await served.get(namespaceOf(place.factory), workflow, {
      origin: DEFINITION_ORIGINS.find((origin) => origin === from) ?? sourceOf(from),
      ...(place.repo ? { repo: place.repo } : {}),
    }),
  );

/**
 * One workflow, read whole for its page and its builder — its body, and each step's body, own note and layers, which no list carries —
 * in `place`, from the origin the page's address names, as `stepQuery` reads it. Keyed under `['workflow']`, which a write reads again
 * with the lists (`rereadWorkflows`).
 * @param from The origin the page's address names.
 * @param workflow The workflow's name.
 * @param place The factory and repository it is read in; empty for the default namespace on no repository.
 */
export const workflowQuery = (from: string, workflow: string, place: PagePlace = {}) =>
  queryOptions({
    queryKey: ['workflow', from, workflow, place.factory ?? null, place.repo ?? null],
    queryFn: () => readWorkflow(from, workflow, place),
  });

/**
 * A step of a workflow, for its page, read in `place`: the factory picked and its repository. Read again on each visit, as the Workflows
 * page is: a person edits the folder, and a factory's hires. `from` is the origin the page's address names, sent as the api's
 * `?origin=` where it is one (a factory's own tree is `factory`, which the api serves apart from the repository's), else as `sourceOf`
 * reads it.
 * @param from The origin the page's address names.
 * @param workflow The workflow's name.
 * @param step The step's name.
 * @param place The factory and repository it is read in; empty for the default namespace on no repository.
 */
export const stepQuery = (from: string, workflow: string, step: string, place: PagePlace = {}) =>
  queryOptions({
    queryKey: ['workflows', from, workflow, step, place.factory ?? null, place.repo ?? null],
    queryFn: () =>
      served.step(namespaceOf(place.factory), workflow, step, {
        origin: DEFINITION_ORIGINS.find((origin) => origin === from) ?? sourceOf(from),
        ...(place.repo ? { repo: place.repo } : {}),
      }),
  });

/**
 * A workflow by name, as the Workflows page lists it: the last segment of its folder.
 * @param workflowDir The workflow's folder, by its path.
 */
export const workflowNameOf = (workflowDir: string) =>
  workflowDir
    .replace(/[\\/]+$/, '')
    .split(/[\\/]/)
    .at(-1) || workflowDir;

/** What a start answers: the new run. An inbox card started stays in the inbox, listed as `started`. */
export type Started = { id: string };

/**
 * Start a run of a workflow, as the CLI's `start` does: the api writes the run's record and files nothing. Resolves with the new run's id;
 * rejects with the api's refusal in full — the loader's, the CLI `start`'s (`afterRefusal`'s, for a run it will not wait on), or the api's
 * own about the request; and an answer the board does not read, saying the run may have started. `after` names the runs it waits on, as
 * `--after` does; left out when there are none. `context` names the runs it reads as context, as `--from` does; left out when there are
 * none.
 *
 * An inbox card is started through the Card's own verb (`startCard`, inbox.ts), never here.
 *
 * `place` starts it in a factory, on one of its repositories, as the CLI's `start --factory` does: the Run's `create` in the factory's
 * namespace, the repository sent as `?repo=` (none for the default factory, which needs none), refused in the package's words for a
 * workflow the factory has not attached, a step its hires leave unfilled, or a repository outside it.
 *
 * `files` hands the run files, as `--input` does: each uploaded first into the namespace the run starts in, then named among its inputs by
 * its id (`files.uploaded`).
 *
 * Sent as `application/json`, which the api requires of a start: the one body a page on another site cannot send it unasked.
 * @param start What the run is: its workflow by name and where it is from (none to have the api find it by its name), its brief,
 *   the runs it waits on, the runs it reads as context, the files it is handed.
 * @param place The factory and the repository it starts in; undefined, null or the default factory for the default namespace.
 */
export const startRun = (
  start: {
    workflow: string;
    from?: WorkflowListing['from'];
    brief: string;
    after?: readonly string[];
    context?: readonly string[];
    files?: StartFiles;
  },
  place?: (Pick<Place, 'factory'> & Partial<Pick<Place, 'repo'>>) | null,
) => {
  const { files: given, from, ...run } = start;
  const namespace = namespaceOf(place?.factory);
  return (given === undefined || given.listed.length === 0 ? Promise.resolve([]) : files.uploaded(namespace, given)).then((inputs) =>
    runs.create(
      namespace,
      { ...run, ...(from === undefined ? {} : { from: sourceOf(from) }), ...(inputs.length === 0 ? {} : { inputs }) },
      'The run may have started: look on the Runs page before starting it again.',
      !place || place.factory === DEFAULT_NAMESPACE ? undefined : place.repo,
    ),
  );
};

/**
 * A write of the builder's the api refused: its sentence, and the steps it names — one, several for a cycle, or none for a refusal of the
 * folder or the request — which the board shows it by. `status` is the api's: 409 for a folder changed since the board read it. Null for a
 * write refused before an answer said why.
 */
export class BuildRefusal extends Error {
  readonly steps: string[];
  readonly status: number | null;
  readonly said: ReadonlyMap<string, string>;
  constructor(message: string, steps: readonly string[], status: number | null = null, said: ReadonlyMap<string, string> = new Map()) {
    super(message);
    this.steps = [...steps];
    this.status = status;
    this.said = said;
  }

  /**
   * What the api said of one step: the words of the causes that name it, one to a line, or the whole refusal where none has any.
   * @param step The step's name.
   */
  saidOf(step: string) {
    return this.said.get(step) ?? this.message;
  }
}

/** The causes of a refusal of the builder's: each one's `field`, naming a step as `steps[<name>]` (`stepOfField`), and its words. */
const CausesOf = Schema.Struct({
  details: Schema.Struct({
    causes: Schema.Array(Schema.Struct({ field: Schema.optionalKey(Schema.String), message: Schema.optionalKey(Schema.String) })),
  }),
});

/** How a builder's write is refused: a `BuildRefusal` in the api's words, with the steps its causes name, what each says, its status. */
const refused: Refuse = (words, status, answer) => {
  const said = new Map<string, string[]>();
  for (const cause of Option.match(Schema.decodeUnknownOption(CausesOf)(answer), { onNone: () => [], onSome: (s) => s.details.causes })) {
    const step = cause.field === undefined ? undefined : stepOfField(cause.field);
    if (step === undefined) continue;
    said.set(step, [...(said.get(step) ?? []), ...(cause.message === undefined ? [] : [cause.message])]);
  }
  return new BuildRefusal(
    words,
    [...said.keys()],
    status,
    new Map([...said].filter(([, lines]) => lines.length > 0).map(([step, lines]) => [step, [...new Set(lines)].join('\n')])),
  );
};

/** What a save of a folder of yours sends: its steps, the files beside them, and its page where it changed, over `base`, as read. */
type WorkflowSave = {
  base: Pick<WorkflowListing, 'version' | 'steps' | 'nodes'>;
  steps: readonly StepWritten[];
  beside: readonly BesideFile[];
  description?: string;
  body?: string;
};

/** A folder's write: its steps as their files write them, at the version read, the files beside them sent as `schemas`. */
const workflowWriteOf = ({ base, steps, beside, description, body }: WorkflowSave) => ({
  metadata: { resourceVersion: base.version },
  spec: {
    nodes: steps.map((step) => savedStepOf(step, base)),
    ...(description === undefined ? {} : { description }),
    ...(body === undefined ? {} : { body }),
  },
  ...(beside.length ? { schemas: beside } : {}),
});

/**
 * Put a folder of yours back from its steps, as their files write them (`savedStepOf`), the schemas pasted for them and its
 * description and body when they changed, as the builder saves it (`PUT /api/namespaces/default/workflows/<name>`), at the `version`
 * it was read at: answers the folder
 * read back from disk. Rejects with a `BuildRefusal`: the package's sentence and the steps it names, a folder changed since it was read
 * (409), or the api's own about the request; and with an `UnreadAnswer` for an answer the board does not read, saying the folder may be
 * written.
 * @param name The folder's name, the workflow's.
 * @param save Its steps, the files written beside them (sent as `schemas`), its description and body where they changed, and `base`, the
 *   folder as it was read, whose version the save is held to.
 */
export const saveWorkflow = async (name: string, save: WorkflowSave) =>
  workflowViewOf(await served.replace(name, workflowWriteOf(save), refused));

/**
 * Whether `saveWorkflow` would write the draft `save`, judged whole by the api's dry run of it (`?dryRun=All`), which writes nothing.
 * @param name The folder's name, the workflow's.
 * @param save What a save would send.
 * @param signal Aborts the check, for a newer draft.
 */
export const checkWorkflow = (name: string, save: WorkflowSave, signal?: AbortSignal) =>
  draftChecked(served.replace(name, workflowWriteOf(save), undefined, { signal }), ({ status }) =>
    Object.fromEntries(status.steps.flatMap((step) => (step.output === null ? [] : [[step.name, schemaAsked(step.output)]]))),
  );

/** A step file's write: every step as its file's text, at the version read. */
const stepFileWrite = (workflow: WorkflowListing, step: string, text: string) => ({
  metadata: { resourceVersion: workflow.version },
  spec: {
    nodes: workflow.steps.map(({ name }) => {
      const file = name === step ? text : workflow.sources?.find(({ path }) => path === `${name}.md`)?.text;
      if (file === undefined) throw new Error(`No file for step ${name}: read the workflow again.`);
      return { name, file };
    }),
  },
});

/** What Nemia's check answered of a step's file: it is clean, it has problems, or the workflow changed since it was read. */
type StepChecked =
  | { kind: 'clean'; keys: Readonly<Record<string, unknown>> | null; body: string }
  | { kind: 'problems'; causes: readonly StatusCause[] }
  | { kind: 'conflict'; message: string };

/**
 * Where a step's file is written, and by what press: `save` writes it (yours, in the library; a factory's own, filed as a proposal and
 * approved in one call, in the factory `factory`), `propose` files it as a proposal in `factory` for another to approve.
 */
type WrittenAt = { press: Exclude<EditPress, 'none'>; factory: string | undefined };

/** The proposal that changes one workflow whole: each step as its file, at the version read, titled for the step. */
const stepFileProposal = (workflow: WorkflowListing, step: string, text: string) => ({
  objects: [
    {
      kind: 'Workflow' as const,
      verb: 'update' as const,
      metadata: { name: workflow.name, resourceVersion: workflow.version },
      spec: stepFileWrite(workflow, step, text).spec,
    },
  ],
  title: `Edit ${workflow.name}/${step}`,
});

/**
 * Nemia's own check of one step's file text, the api's dry run of the write: for yours the library's (`PUT /api/workflows/<name>`), for a
 * factory's own the namespace's (`PUT /api/namespaces/<factory>/workflows/<name>`), and for a proposal that of its filing (`POST
 * /api/namespaces/<factory>/proposals`), each with `?dryRun=All`: every step is sent as its file, this one's as `text`, at the version
 * read, and nothing is written. The board checks nothing itself. Answers the step as the file reads when clean, its keys and note (no keys
 * for a proposal, which holds none parsed); the problems of a 422; a conflict for a 409; rejects for any other answer.
 * @param workflow The workflow as read, whose files and version are sent.
 * @param step The step whose file is checked.
 * @param text The step's file as typed.
 * @param at Where the file is written and by what press.
 * @param signal Aborts the check, for a newer text.
 */
export const checkStepFile = async (workflow: WorkflowListing, step: string, text: string, at: WrittenAt, signal?: AbortSignal) => {
  try {
    if (at.press === 'propose' && at.factory !== undefined) {
      await proposals.create(at.factory, stepFileProposal(workflow, step, text), undefined, { signal });
      return { kind: 'clean', keys: null, body: '' } satisfies StepChecked as StepChecked;
    }
    const body = stepFileWrite(workflow, step, text);
    const answer =
      workflow.from === 'factory' && at.factory !== undefined
        ? await served.save(at.factory, workflow.name, body, undefined, { signal })
        : await served.replace(workflow.name, body, undefined, { signal });
    const node = answer.spec.nodes.find((one) => one.name === step);
    return { kind: 'clean', keys: node?.keys ?? {}, body: node?.body ?? '' } satisfies StepChecked as StepChecked;
  } catch (error) {
    if (error instanceof WriteRefusal && error.status === 422)
      return { kind: 'problems', causes: error.causes } satisfies StepChecked as StepChecked;
    if (error instanceof WriteRefusal && error.status === 409)
      return { kind: 'conflict', message: error.message } satisfies StepChecked as StepChecked;
    throw error;
  }
};

/**
 * Write one step's file text, as `checkStepFile` checked it: into yours at the version read (`PUT /api/workflows/<name>`), into a
 * factory's own by the namespace's save, which files a proposal and approves it (`PUT /api/namespaces/<factory>/workflows/<name>`), or
 * filed as a proposal that waits (`POST /api/namespaces/<factory>/proposals`). Answers the version the workflow is at now and the
 * proposal that holds the change, none for yours. Rejects with the api's refusal, a `WriteRefusal`.
 * @param workflow The workflow as read, whose files and version are sent.
 * @param step The step whose file is written.
 * @param text The step's file as typed.
 * @param at Where the file is written and by what press.
 */
export const saveStepFile = async (workflow: WorkflowListing, step: string, text: string, at: WrittenAt) => {
  if (at.press === 'propose' && at.factory !== undefined) {
    const filed = await proposals.create(at.factory, stepFileProposal(workflow, step, text));
    return { version: workflow.version, proposal: filed.metadata.name as string | null };
  }
  const body = stepFileWrite(workflow, step, text);
  if (workflow.from === 'factory' && at.factory !== undefined) {
    const saved = await served.save(at.factory, workflow.name, body);
    return { version: saved.metadata.resourceVersion, proposal: saved.status.savedAs ?? null };
  }
  const view = workflowViewOf(await served.replace(workflow.name, body));
  return { version: view.version, proposal: null as string | null };
};

/**
 * Make a folder of yours with its first step (`POST /api/namespaces/default/workflows`). Rejects with a `BuildRefusal`, as a save does: a
 * name taken, or a step the package refuses.
 * @param name The folder's name, the workflow's.
 * @param step Its first step, as the builder holds it.
 * @param description What the workflow is for, in one line: its page's `description`.
 */
export const createWorkflow = async (name: string, step: StepWritten, description: string) =>
  workflowViewOf(await served.replace(name, { metadata: { name }, spec: { description, nodes: [writtenStepOf(step)] } }, refused));

/**
 * Remove a folder of yours whole, against the version it was read at (`DELETE /api/namespaces/default/workflows/<name>`): answers the
 * folder as it was. Rejects with a `WriteRefusal` in the api's words: a folder changed since it was read (409), or one a run, a queued card
 * or a factory still needs, each named with the command that frees it (409); and with an `UnreadAnswer` for an answer the board does not
 * read, saying the folder may be gone.
 * @param name The folder's name, the workflow's.
 * @param version The version it was read at (`WorkflowListing.version`).
 */
export const removeWorkflow = async (name: string, version: string) => workflowViewOf(await served.delete(name, version));
