/**
 * The workflows group's handlers (`objects`' `Api`): a namespace's workflows as objects. `default` is the person's library, and the
 * repository a `?repo=` names where a factory works on it; a factory's namespace is the workflows attached to it, its tree's first
 * (origin `factory`) in one made from a template.
 *
 * Each folder is read where it is (`heldIn`, no folder loaded), the one served of each name chosen by `definitionServed`
 * (served.ts), and only those served are loaded, as a start on the repository loads them (`loadedOf`, with the factory's hires),
 * into the object (`workflowObject`): its spec the folder as its files hold it (`workflowSpecAt`), its status what the store works
 * out of it — the folder's markdown as written (`sources`), the settings its page declares, the steps resolved in graph order, each
 * with the output it signs off with, the typed graph (`inputGraphOf`), and its revision, which a run started on it pins.
 *
 * The store's library, in no namespace (`/api/workflows`): the person's workflows beside the builtins, each with the factories that
 * attach it. Writes are the person's, at the library alone (`writeGoes`), a write sent to a namespace refused naming its way — but
 * a replace of a factory's own workflow there, which is saved as a proposal its caller approves in one call (`workflowSaved`,
 * `saveProgram`); a builtin's or the person's is written at the library, a checkout's in its repository: made with its steps (the
 * builder's `write`, builder.ts), written whole at the `metadata.resourceVersion` it was read at, its `spec.files` — served as the
 * folder's other text files — the whole set of them where given, so one it leaves out is removed; its `spec.description`, `needs`
 * and `body` written into WORKFLOW.md as given, a part left out kept (`workflowPageOf`, which a proposal's apply writes by too); —
 * a stale one is a 409 — and removed at the `?resourceVersion=` it was read at (`nemia delete workflows/<name>`), unless a factory
 * attaches it. The builder's refusal of a step is an `Invalid` naming the steps (`steps`).
 *
 * A step of one is read for its page (`step`, step/step.ts) in the namespace's factory, its folder the one the namespace serves of
 * that name (from `?origin=`, where one is asked); and the builder's form (`keys`), in no namespace, is read from the library's
 * agents.
 */
import path from 'node:path';
import { Predicate, Result, Schema } from 'effect';
import {
  definitionRevisionsNow,
  factoryDraftIn,
  foldersIn,
  libraryUsers,
  inputGraphOf,
  unattachedRefusal,
  unofferedFixes,
  WORKFLOWS_REMOVE,
  workflowDraftOfFiles,
  workflowSpecAt,
  workflowSpecOf,
  workflowPageOf,
  type FolderLoaded,
  workflowTable,
  saveApprovedFor,
  saveProgram,
  workflowStepsWritten,
} from 'agent-orchestrator';
import { BUILTIN_WORKFLOWS } from 'agent-orchestrator';
import { isStepText, renderStep, WorkflowError, workflowNameReason, type StepText } from 'agent-orchestrator/workflow';
import {
  Api,
  API_VERSION,
  DEFAULT_NAMESPACE,
  Invalid,
  NotFound,
  type DefinitionFiles,
  type Workflow,
  type WorkflowFile,
  WorkflowSpec,
  type WorkflowNode,
  type WorkflowNodeText,
  type WorkflowWrite,
} from 'objects';
import type { Served } from '../layer.ts';
import { repoLayer } from '../factory/place.ts';
import { queryOf } from '../factory/parts/index.ts';
import { answered, answeredIn, answeredWriteIn, readerRefused } from '../objects/refused.ts';
import { stepPage } from '../step/step.ts';
import { draftOf, keepsFilesOf, keyForm, schemasOf, write, yourAgentsRead } from './builder.ts';
import { workflowNameRefusal } from './words.ts';
import {
  listed as listingOf,
  loadedAt,
  loadedOf,
  placesOf,
  type ListedStep,
  type WorkflowListing,
  type WorkflowSource,
} from './workflows.ts';
import {
  listed,
  originIn,
  servedNamed,
  servedOf,
  thereOf,
  namespacedWriteRefused,
  writeGoes,
  writtenAt,
  type Origin,
} from '../definitions/served.ts';
import { readsBounded } from '../objects/answer-bound.ts';
import { listOrTable } from '../objects/table.ts';

/** A folder of a workflow, where it is: the source word the api's own reads give it, and its path. */
type Folder = { from: WorkflowSource; dir: string };

/** What a write sends, said by its refusals. */
const SHAPE =
  '`{ "metadata": { "resourceVersion": "<as the Workflow was read>" }, "spec": { "nodes": [{ "name", "keys", "body" } or { "name", "file" }], "description"?, "needs"?, "takes"?: [{ "name", "description", "optional" }], "handsBack"?: ["<name>"], "settings"?: [{ "name", "type", "description", "default"?, "group"? }], "body"?, "files"?: [{ "path", "text" }] }, "schemas"?: [{ "file", "text" }] }`';

/**
 * A write's `spec.files`, refused 400 where one names a file `schemas` pastes too: a file holds one text, and either says it. Given, they
 * are the whole set of the folder's other text files (`write`, builder.ts).
 */
const filesOf = (files: readonly WorkflowFile[] | undefined, schemas: readonly { file: string }[], route: string) => {
  const twice = files?.find((f) => schemas.some((s) => s.file === f.path));
  if (twice !== undefined)
    throw readerRefused({
      reason: 'BadRequest',
      details: { causes: [{ reason: 'FieldValueDuplicate', field: 'payload.spec.files' }] },
      message: `${route}: ${twice.path} is in both \`schemas\` and \`spec.files\`, and a file holds one text. Give it in \`spec.files\` alone. Send ${SHAPE}.`,
    });
  return files;
};

/** The folders of `dir`, each held at `origin`, read as `from`: in a factory only those attached to it. Nothing is loaded. */
const foldersHeld = (s: Served, origin: Origin, from: WorkflowSource, dir: string) =>
  foldersIn(dir)
    .filter((name) => !s.factory || s.factory.workflows.includes(name))
    .map((name) => ({ name, origin, item: { from, dir: path.join(dir, name) } }));

/**
 * The workflows of the factory's tree (`<tree>/workflows`), each held at `origin` — `factory` in a namespace, `builtin` for a template's
 * render — and only those attached to it; none where the factory has no tree. The one reader of a tree's workflows. Nothing is loaded.
 * @param s The request's services, its caller and the place it is answered in.
 * @param origin The origin each workflow is held at.
 */
export const treeWorkflowsHeld = (s: Served, origin: Origin) =>
  s.factory?.tree === undefined ? [] : foldersHeld(s, origin, 'repo', path.join(s.factory.tree, 'workflows'));

/**
 * Every folder the namespace holds, at each origin, by name, in the lookup order: a factory's tree, the repository (`repoLayer`: none on
 * an install with no factory named, refused for a factory named whose repository the request leaves open), yours,
 * and, in a factory, the builtin workflows it lists.
 * @param s The request's services, its caller and the place it is answered in.
 */
const heldIn = (s: Served) => {
  const repo = repoLayer(s);
  return [
    ...treeWorkflowsHeld(s, 'factory'),
    ...(repo === undefined ? [] : foldersHeld(s, 'repo', 'repo', path.join(repo, 'workflows'))),
    ...foldersHeld(s, 'user', 'user', path.join(s.home, 'workflows')),
    ...(s.factory === undefined ? [] : foldersHeld(s, 'builtin', 'builtin', BUILTIN_WORKFLOWS)),
  ];
};

/** The workflows Nemia comes with, held at `builtin` whether or not a factory is named, none filtered by an attach. */
const builtinHeld = (s: Served) => foldersHeld({ ...s, factory: undefined }, 'builtin', 'builtin', BUILTIN_WORKFLOWS);

/** What a namespace's single reads find: what it lists, and, in the default factory, which attaches none, the builtins by name. */
const readableIn = (s: Served) => (s.factory === undefined ? [...heldIn(s), ...builtinHeld(s)] : heldIn(s));

/** The spec of a step in the object's words: the keys it serves, `shape` (a key the listing holds for its own use) left out. */
const keysOf = (spec: ListedStep['spec']) => {
  const { shape: _shape, ...keys } = spec as ListedStep['spec'] & { shape?: unknown };
  return keys;
};

/**
 * The spec of a folder as its files hold it (`workflowSpecAt`, the orchestrator's one reader of it, which a proposal's stale check reads
 * too), so a spec read and proposed back changes nothing. No steps where a step's frontmatter does not read (`WorkflowError`, or its YAML
 * refused), nor where a key holds a value no step's key takes (`WorkflowSpec`), which the loader refuses too: `status.error` says why.
 */
const specAt = (dir: string) => {
  let read: unknown;
  try {
    read = workflowSpecAt(dir);
  } catch (err) {
    if (err instanceof WorkflowError || (err instanceof Error && err.name.startsWith('YAML'))) return { nodes: [] };
    if (Predicate.isError(err) && 'code' in err && err.code === 'ENOENT') return { nodes: [] };
    throw err;
  }
  const spec = Schema.decodeUnknownResult(WorkflowSpec)(read);
  return Result.isSuccess(spec) ? spec.success : { ...(read as WorkflowSpec), nodes: [] };
};

/**
 * A folder sent as its files (`POST /api/workflows/read`), judged by the package's reader on the request's repository and yours, and
 * answered as a GET of the same folder answers its spec, as its files hold it (`workflowSpecOf`): its name and its spec, writing nothing.
 * On a request that reads no repository (the default factory with no `?repo=`), its steps' agents and skills are looked for in
 * yours alone:
 * a read names no repository it needs. Read for a factory (`?factory=`), as a run of it there reads it (`factoryDraftIn`): each step the
 * factory hires an agent into read as if its file named that agent, and a templated factory's agents looked for in its tree. Refused
 * `Invalid` without a name, and as the reader refuses.
 */
async function folderRead(s: Served, { name, files }: DefinitionFiles) {
  if (name === undefined)
    throw new Invalid({
      message:
        'POST /api/workflows/read reads a folder under its name: send `{ "name": "<the folder\'s name>", "files": [{ "path", "text" }] }`.',
      details: { causes: [{ reason: 'FieldValueRequired', field: 'payload.name' }] },
    });
  const { places, fills } =
    s.factory === undefined
      ? { places: s.repo === undefined ? { home: s.home } : placesOf(s.repo, s.home), fills: undefined }
      : factoryDraftIn(s.home, s.factory, name, s.repo);
  await s.inRequest(workflowDraftOfFiles(name, files, places, fills));
  return { metadata: { name }, spec: workflowSpecOf(files.map((f) => ({ name: f.path, text: f.text }))) };
}

/** A step the object sends, as the builder takes it: `agent` among its keys makes every key its own, and its body its own note. */
const stepBodyOf = (step: WorkflowNode) => ({
  name: step.name,
  spec: step.keys,
  body: step.body,
  own: typeof step.keys.agent === 'string' ? { keys: Object.keys(step.keys), body: step.body } : null,
});

/**
 * The object of one folder served: its listing, the loading its graph is drawn from, and its revision; with no namespace and no revision
 * for one no namespace holds (a template's).
 */
const workflowObject = (
  namespace: string | undefined,
  origin: Origin,
  shadowedBy: Origin | null,
  listing: WorkflowListing,
  loaded: FolderLoaded,
) =>
  ({
    apiVersion: API_VERSION,
    kind: 'Workflow',
    metadata: {
      name: listing.name,
      ...(namespace !== undefined && { namespace }),
      creationTimestamp: writtenAt(listing.dir),
      resourceVersion: listing.version,
    },
    spec: specAt(listing.dir),
    status: {
      origin,
      ...(shadowedBy !== null && { shadowedBy }),
      dir: listing.dir,
      graph: inputGraphOf('error' in loaded ? [] : loaded.steps),
      steps: listing.steps.map((step) => ({ ...step, spec: keysOf(step.spec) })),
      schemas: listing.schemas,
      sources: listing.sources,
      settings: listing.settings,
      folderTeam: listing.folderTeam,
      error: listing.error,
      unfilled: listing.unfilled,
    },
  }) satisfies Workflow;

/**
 * The objects of the folders `served`, each loaded now as a start in the request's factory would load it, its hires filling their steps:
 * in `namespace` where one is given, each at its revision there; with none for a template's documents. The factory is handed to the
 * loader whole, so a template's render, which the store does not hold, is loaded in the factory of its wiring as one applied from it is.
 * On no repository, each is loaded as one of yours is, its agents and skills looked for in yours alone.
 * @param s The request's services, its caller and the place it is answered in.
 * @param served The folders to answer, each with its origin and what shadows it.
 * @param namespace The namespace the objects are in, which each revision is read in; none for a template's documents.
 */
export async function workflowObjectsOf(s: Served, served: ReturnType<typeof servedOf<Folder>>, namespace?: string) {
  const repo = repoLayer(s);
  const loaded = await loadedOf(
    s.e,
    s,
    served.map((f) => f.item.dir),
    repo,
    s.home,
    s.factory,
  );
  const revisions = await s.inRequest(definitionRevisionsNow());
  return served.map(({ name, origin, shadowedBy, item: { from, dir } }) => {
    const version = String(revisions.of('Workflow', namespace, name));
    const folder = loadedAt(loaded, dir);
    return workflowObject(namespace, origin, shadowedBy, listingOf(name, from, dir, folder, version, s.factory), folder);
  });
}

const listPath = (namespace: string) => `GET /api/namespaces/${namespace}/workflows`;

/**
 * The workflow `name` the namespace serves (from `asked`, where one is), read now.
 * @param s The request's services, its caller and the place it is answered in.
 * @param namespace The namespace the request names.
 * @param name The workflow's name.
 * @param asked The origin asked for, or undefined for the one the name resolves to.
 */
async function workflowAt(s: Served, namespace: string, name: string, asked?: Origin) {
  const [one] = await workflowObjectsOf(s, [servedNamed(readableIn(s), name, asked, listPath(namespace), 'Workflow')], namespace);
  if (one === undefined) throw new Error(`${name} was served and then not read.`);
  return one satisfies Workflow;
}

/** The namespace the library is read in: the default factory with no repository, whose workflows are the person's and the builtins. */
const LIBRARY = 'default';

/** The library's list, as a refusal names it. */
const LIBRARY_PATH = 'GET /api/workflows';

/** The workflows the library holds: the person's and the builtins, at each origin. */
const libraryHeld = (s: Served) => [...heldIn(s).filter((h) => h.origin === 'user'), ...builtinHeld(s)];

/** The library's objects of the workflows `served`, in no namespace, each with the factories that attach it. */
const libraryObjectsOf = async (s: Served, served: Parameters<typeof workflowObjectsOf>[1]) =>
  Promise.all(
    (await workflowObjectsOf(s, served)).map(async (one) => ({
      ...one,
      status: { ...one.status, factories: await s.inRequest(libraryUsers(s.home, { kind: 'Workflow', name: one.metadata.name })) },
    })),
  ) satisfies Promise<Workflow[]>;

/** The library's workflow `name` (from `asked`, where one is), read now. */
async function libraryAt(s: Served, name: string, asked?: Origin) {
  const [one] = await libraryObjectsOf(s, [servedNamed(libraryHeld(s), name, asked, LIBRARY_PATH, 'Workflow')]);
  if (one === undefined) throw new Error(`${name} was served and then not read.`);
  return one satisfies Workflow as Workflow;
}

/**
 * The steps a write sends, as the builder drafts them, or the first refusal of one, thrown as the `Api`'s error. A step sent as its
 * file (`{ name, file }`) is handed on as its text, for the package's reader to judge as it judges a file on disk.
 */
const draftsOf = (steps: readonly (WorkflowNode | WorkflowNodeText)[], route: string) =>
  steps.map((step, i) => {
    if ('file' in step) {
      const text: StepText = { name: step.name, text: step.file };
      return text;
    }
    const draft = draftOf(stepBodyOf(step), i, route, SHAPE);
    if ('reason' in draft) throw readerRefused(draft);
    return draft;
  });

/** The writing of yours' folder `name`, on the request's services. */
const writing = (s: Served, name: string, read: string | undefined) => ({
  e: s.e,
  placeService: s.placeService,
  config: s.config,
  trace: s.trace,
  reads: s.reads,
  name,
  dir: path.join(s.home, 'workflows', name),
  repo: repoLayer(s),
  home: s.home,
  read,
  inRequest: s.inRequest,
});

/**
 * The library's workflow `name` written over from `payload`, at the version it was read at, or made where nothing holds the
 * name, read back.
 */
async function libraryReplaced(s: Served, name: string, payload: WorkflowWrite, dryRun: boolean) {
  const route = `PUT /api/workflows/${name}`;
  const there = thereOf(libraryHeld(s), name);
  writeGoes({ kind: 'Workflow', name }, 'library', there === 'none' ? 'create' : 'replace', there);
  if (there === 'none') {
    const wrong = workflowNameRefusal(name);
    if (wrong !== undefined)
      throw new Invalid({
        message: `${route}: ${wrong}`,
        details: { kind: 'Workflow', name, causes: [{ reason: workflowNameReason(name), field: 'params.name' }] },
      });
    if (payload.spec.nodes.length === 0)
      throw new Invalid({
        message: `${route}: a workflow is made with its first step. Send ${SHAPE}, with one step at least.`,
        details: { kind: 'Workflow', name, causes: [{ reason: 'FieldValueRequired', field: 'payload.spec.nodes' }] },
      });
  }
  const steps = draftsOf(payload.spec.nodes, route);
  const schemas = schemasOf(payload.schemas, route, SHAPE);
  if ('reason' in schemas) throw readerRefused(schemas);
  const files = filesOf(payload.spec.files, schemas, route);
  const given = payload.metadata?.resourceVersion;
  if (given === undefined && there !== 'none')
    throw new Invalid({
      message: `${route} takes the \`metadata.resourceVersion\` the Workflow was read at, so a folder changed since is not written over: ${SHAPE}.`,
      details: { kind: 'Workflow', name, causes: [{ reason: 'FieldValueRequired', field: 'payload.metadata.resourceVersion' }] },
    });
  const at = writing(s, name, given);
  const page = workflowPageOf(at.dir, payload.spec);
  const written = await write(at, steps, page, schemas, files, dryRun);
  if (!dryRun) return libraryAt(s, name, 'user');
  return previewed(s, name, there === 'none', written.workflow, written.steps, [
    ...steps.map((step) => ({ name: `${step.name}.md`, text: isStepText(step) ? step.text : renderStep(step) })),
    ...(page === undefined ? [] : [{ name: 'WORKFLOW.md', text: page }]),
    ...(
      payload.spec.files ??
      keepsFilesOf(
        at.dir,
        schemas.map((f) => f.file),
      )
    ).map((f) => ({ name: f.path, text: f.text })),
    ...schemas.map((f) => ({ name: f.file, text: f.text })),
  ]);
}

/**
 * The workflow a dry run of a write answers: the object as it would read once written, built in memory from the steps the package read
 * and the files it would write (`workflowSpecOf`), with nothing on disk changed. Its `resourceVersion` is the one the write was sent at.
 * @param s The request's services, its caller and the place it is answered in.
 * @param name The workflow's name.
 * @param made Whether no folder is held under the name now: no factory attaches it yet.
 * @param listing The folder as the write would leave it, as a listing holds it.
 * @param steps The steps the package read of it.
 * @param files The folder's files as the write would leave them, each by its name.
 */
async function previewed(
  s: Served,
  name: string,
  made: boolean,
  listing: WorkflowListing,
  steps: Exclude<FolderLoaded, { error: string }>['steps'],
  files: readonly { name: string; text: string }[],
) {
  const one = workflowObject(undefined, 'user', null, listing, { steps: [...steps] });
  const factories = made ? [] : await s.inRequest(libraryUsers(s.home, { kind: 'Workflow', name }));
  return {
    ...one,
    spec: workflowSpecOf(files),
    status: { ...one.status, factories },
  } satisfies Workflow as Workflow;
}

/**
 * A factory's own workflow `name` saved from `payload`: the change filed as a proposal and approved by the caller in one call
 * (`saveProgram`), which judges it whole before it writes anything — each step file as the library's write checks it, the
 * `metadata.resourceVersion` it was read at (a stale one is a Conflict), the caller's approval — and answers the workflow as it
 * is now, its
 * `status.savedAs` naming the applied proposal. `schemas` are folded into `spec.files`, the folder's other files whole, so a file neither
 * names is removed. Under `dryRun` every judgement is made and nothing is written: the answer is the workflow with its steps as the save
 * would leave them.
 * @param s The request's services, its caller and the place it is answered in.
 * @param namespace The factory the workflow is in.
 * @param name The workflow's name.
 * @param payload The write: the version read, the spec and the schemas pasted.
 * @param dryRun Whether to judge only.
 */
async function workflowSaved(s: Served, namespace: string, name: string, payload: WorkflowWrite, dryRun: boolean) {
  const route = `PUT /api/namespaces/${namespace}/workflows/${name}`;
  const given = payload.metadata?.resourceVersion;
  if (given === undefined)
    throw new Invalid({
      message: `${route} takes the \`metadata.resourceVersion\` the Workflow was read at, so a folder changed since is not saved over: ${SHAPE}.`,
      details: { kind: 'Workflow', name, causes: [{ reason: 'FieldValueRequired', field: 'payload.metadata.resourceVersion' }] },
    });
  const schemas = schemasOf(payload.schemas, route, SHAPE);
  if ('reason' in schemas) throw readerRefused(schemas);
  const files = filesOf(payload.spec.files, schemas, route);
  const dir = treeWorkflowsHeld(s, 'factory').find((held) => held.name === name)?.item.dir ?? '';
  const whole =
    files === undefined && schemas.length === 0
      ? undefined
      : [
          ...(files ??
            keepsFilesOf(
              dir,
              schemas.map((f) => f.file),
            )),
          ...schemas.map((f) => ({ path: f.file, text: f.text })),
        ];
  const spec = { ...payload.spec, ...(whole !== undefined && { files: whole }) };
  const body = {
    objects: [{ kind: 'Workflow', verb: 'update', metadata: { name, resourceVersion: given }, spec }],
    title: `Save ${name}`,
  };
  const saved = await s.inRequest(saveProgram(s.caller, namespace, body, { home: s.home }, dryRun));
  const one = await workflowAt(s, namespace, name, 'factory');
  if (dryRun) {
    const nodes = await s.inRequest(workflowStepsWritten({ home: s.home }, namespace, name, spec, false));
    return nodes === undefined ? one : ({ ...one, spec: { ...one.spec, nodes } } satisfies Workflow as Workflow);
  }
  return { ...one, status: { ...one.status, savedAs: saved.metadata.name } } satisfies Workflow as Workflow;
}

/**
 * The workflow `name` a namespace serves, and, where it is a factory's own, whether the caller's save of it would be approved by
 * the caller
 * (`status.savesApproved`, from `saveApprovedFor`, the approval a save is judged by), so a client offers Propose only where
 * another approves.
 * @param s The request's services, its caller and the place it is answered in.
 * @param namespace The namespace the request names.
 * @param name The workflow's name.
 * @param asked The origin asked for, or undefined for the one the name resolves to.
 */
async function workflowGot(s: Served, namespace: string, name: string, asked: Origin | undefined) {
  const one = await workflowAt(s, namespace, name, asked);
  if (one.status.origin !== 'factory') return one;
  const savesApproved = await s.inRequest(saveApprovedFor(s.caller, namespace, 'Workflow', name, { home: s.home }));
  return { ...one, status: { ...one.status, savesApproved } } satisfies Workflow as Workflow;
}

/**
 * A write sent to the namespace's workflow: refused naming its way (`writeGoes`) unless it replaces a factory's own, which is saved
 * (`workflowSaved`).
 * @param s The request's services, its caller and the place it is answered in.
 * @param namespace The namespace the write was sent to.
 * @param name The workflow's name.
 * @param payload The write.
 * @param dryRun Whether to judge only.
 */
async function workflowReplaced(s: Served, namespace: string, name: string, payload: WorkflowWrite, dryRun: boolean) {
  const there = thereOf(heldIn(s), name);
  if (namespace === DEFAULT_NAMESPACE) namespacedWriteRefused({ kind: 'Workflow', name }, namespace, 'replace', there);
  writeGoes({ kind: 'Workflow', name }, 'factory', 'replace', there);
  return workflowSaved(s, namespace, name, payload, dryRun);
}

/**
 * How many workflows the namespace's list answers: the count `GET /api/namespaces/:namespace/workflows` makes of them.
 * @param s What the request is served with.
 * @param namespace The namespace the workflows are in.
 */
export async function workflowCountOf(s: Served, namespace: string) {
  const placed: Served = { ...s, ...(await s.placedIn(namespace)) };
  return (await workflowObjectsOf(placed, servedOf(heldIn(placed), originIn(placed, undefined)), namespace)).length;
}

export const workflowsHandlers = readsBounded(Api, 'workflows', (handlers) =>
  handlers
    .handle('list', ({ params: { namespace }, query }) =>
      listOrTable(
        answeredWriteIn(namespace, async (s) => {
          const { origin, ...page } = query;
          const items = await workflowObjectsOf(s, servedOf(heldIn(s), originIn(s, origin)), namespace);
          return listed('Workflow', items, queryOf(page));
        }),
        workflowTable,
      ),
    )
    .handle('get', ({ params: { namespace, name }, query }) =>
      answeredWriteIn(namespace, (s) => workflowGot(s, namespace, name, originIn(s, query.origin))),
    )
    .handle('create', ({ params: { namespace }, payload }) =>
      answeredWriteIn(namespace, async (s) => {
        namespacedWriteRefused(
          { kind: 'Workflow', name: payload.metadata.name },
          namespace,
          'create',
          thereOf(heldIn(s), payload.metadata.name),
        );
      }),
    )
    .handle('replace', ({ params: { namespace, name }, payload, query }) =>
      answeredWriteIn(namespace, (s) => workflowReplaced(s, namespace, name, payload, query.dryRun === 'All')),
    )
    .handle('delete', ({ params: { namespace, name } }) =>
      answeredWriteIn(namespace, async (s) => {
        namespacedWriteRefused({ kind: 'Workflow', name }, namespace, 'remove', thereOf(heldIn(s), name));
      }),
    )
    .handle('listLibrary', ({ query }) =>
      listOrTable(
        answeredWriteIn(LIBRARY, async (s) => {
          const { origin, ...page } = query;
          return listed('Workflow', await libraryObjectsOf(s, servedOf(libraryHeld(s), originIn(s, origin))), queryOf(page));
        }),
        workflowTable,
      ),
    )
    .handle('getLibrary', ({ params: { name }, query }) => answeredWriteIn(LIBRARY, (s) => libraryAt(s, name, originIn(s, query.origin))))
    .handle('replaceLibrary', ({ params: { name }, payload, query }) =>
      answeredWriteIn(LIBRARY, (s) => libraryReplaced(s, name, payload, query.dryRun === 'All')),
    )
    .handle('deleteLibrary', ({ params: { name }, query }) =>
      answeredWriteIn(LIBRARY, async (s) => {
        const route = `DELETE /api/workflows/${name}`;
        const version = query.resourceVersion;
        if (!version)
          throw new Invalid({
            message: `${route} takes the \`?resourceVersion=\` the Workflow was read at, so a folder changed since is not removed unseen.`,
            details: { kind: 'Workflow', name, causes: [{ reason: 'FieldValueRequired', field: 'query.resourceVersion' }] },
          });
        writeGoes(
          { kind: 'Workflow', name },
          'library',
          'remove',
          thereOf(libraryHeld(s), name),
          await s.inRequest(libraryUsers(s.home, { kind: 'Workflow', name })),
        );
        const before = await libraryAt(s, name, 'user');
        const { removed } = await s.inRequest(WORKFLOWS_REMOVE.handler({ from: 'user', name, version, repo: query.repo }));
        return { ...before, status: { ...before.status, removed } };
      }),
    )
    .handle('step', ({ params: { namespace, name, step }, query }) =>
      answeredIn(namespace, async (s) => {
        const unattached = s.factory && unattachedRefusal(s.factory, name);
        if (s.factory && unattached)
          throw new NotFound({ message: unattached, details: { kind: 'Workflow', name, remedies: unofferedFixes(s.factory) } });
        const { item } = servedNamed(readableIn(s), name, originIn(s, query.origin), listPath(namespace), 'Workflow');
        return stepPage(s, { name, ...item }, step);
      }),
    )
    .handle('read', ({ payload }) => answered((s) => folderRead(s, payload)))
    .handle('keys', () => answered(async (s) => keyForm(await s.inRequest(yourAgentsRead(s.home)), s.home))),
);
