/**
 * The workflow builder's draft, without React: a folder of yours as its steps, changed a key at a time — an edge drawn or taken away, a
 * step added or removed, a value set — and put back in the listing's shape. Pure. What a step may say is the package's to judge when the
 * draft is saved; the draft judges only what it needs to stay a draft: one step per name, and a name to call it by.
 */
import type { GraphEdge } from './api/graph.ts';
import type { KeyField, KeyForm } from './api/builder.ts';
import type { ListedStep, StepWritten, WorkflowListing, WorkflowRow } from './api/workflows.ts';
import type { ViewKey } from '../../contracts/view-check.contract.ts';
import {
  BESIDE_KEYS,
  besideFileFor,
  NOTHING_BESIDE,
  type Beside,
  type BesideFile,
  type BesideKey,
  type WorkflowStepSpec,
} from './api/library.ts';
import { NODE_KIND_KEYS, type NodeKind } from 'objects';
import { COLUMN_WIDTH, layout, stepsOf } from './layout.ts';

/**
 * Whether a step on `harness` takes the key at all: a key whose words are the harness's (`byHarness`) is taken only on a harness that has
 * some. Each harness has one fence — Claude Code its `permissionMode`, codex its `sandbox` — and a form draws the other only where it is
 * written, to be taken off. A remote A2A agent (`harness: a2a:<name>`) takes none of the keys the package refuses on it (`remoteRefuses`),
 * whether the form offers that agent or not. Any other harness the form does not know is not judged here: the package judges it on save.
 * @param form The step form's keys, and the remote agents' prefix with the keys the package refuses on one.
 * @param field The key asked about, with the words it takes on each harness where they are the harness's.
 * @param harness The harness the step runs on.
 */
export function takes(form: Pick<KeyForm, 'keys' | 'remote'>, field: Pick<KeyField, 'key' | 'byHarness'>, harness: string) {
  if (remoteRefuses(form, field.key, harness)) return false;
  if (!field.byHarness || Object.hasOwn(field.byHarness, harness)) return true;
  return !(form.keys.find((k) => k.key === 'harness')?.choices ?? []).includes(harness);
}

/**
 * Whether a node of this kind takes a key: `kind` itself, which every kind takes, and each key the kind takes (`NODE_KIND_KEYS`), so a
 * `workflow` node is offered `workflow`, `brief` and `forEach` and none of a session's keys.
 * @param kind What the node is, or null where it is not yet said.
 * @param key The key asked about.
 */
export const offeredBy = (kind: NodeKind | null, key: string) =>
  kind === null || key === 'kind' || (NODE_KIND_KEYS[kind] as readonly string[]).includes(key);

/**
 * Whether the form shows a key for a node: its harness takes it and its kind does.
 * @param form The form's keys and whether its harness is remote.
 * @param field The key asked about.
 * @param harness The harness the node runs on.
 * @param kind What the node is, or null where it is not yet said.
 */
export const offeredAs = (
  form: Pick<KeyForm, 'keys' | 'remote'>,
  field: Pick<KeyField, 'key' | 'byHarness'>,
  harness: string,
  kind: NodeKind | null,
) => takes(form, field, harness) && offeredBy(kind, field.key);

/**
 * Whether `harness` names a remote A2A agent, on which the package refuses `key` (`KeyForm.remote`).
 * @param form The step form's remote agents: their prefix and the keys the package refuses on one; none where it offers none.
 * @param key The key asked about.
 * @param harness The harness named, as given.
 */
export const remoteRefuses = (form: Pick<KeyForm, 'remote'>, key: keyof WorkflowStepSpec, harness: string) =>
  !!form.remote && harness.startsWith(form.remote.prefix) && form.remote.refuses.includes(key);

/**
 * A step being built: as its file writes it, and the text typed for each file its keys name beside it, written on save — null for none. It
 * carries no `hired`: a factory's hire is the factory's, and no save writes it into a step file.
 */
export type DraftStep = StepWritten & { beside: Beside };

/** The rounds a `loop:` runs when its step does not say: the package's `DEFAULT_ROUNDS`, which a loop drawn is given. */
export const DEFAULT_ROUNDS = 3;

/** A step that sets nothing, as the listing has one. */
export const UNSET: Readonly<WorkflowStepSpec> = {
  kind: 'step',
  harness: null,
  model: null,
  effort: null,
  context: null,
  codeMode: null,
  tracing: null,
  after: [],
  triggerRule: null,
  resume: null,
  consumes: [],
  place: null,
  writable: [],
  reads: [],
  slot: null,
  agent: null,
  skills: [],
  mcp: [],
  permissionMode: null,
  sandbox: null,
  tools: null,
  disallowedTools: [],
  allowedTools: [],
  denials: null,
  remote: null,
  deadlineSeconds: null,
  memory: null,
  memoryRequest: null,
  budget: null,
  check: null,
  checks: null,
  run: null,
  checkMemory: null,
  retries: null,
  checkFailurePolicy: null,
  env: null,
  gate: null,
  produces: null,
  output: null,
  view: null,
  gateView: null,
  tally: [],
  loop: null,
  rounds: null,
  brief: null,
  forEach: null,
  relabel: null,
  waitsFor: null,
  routes: null,
  route: null,
  workflow: null,
};

/**
 * Why a listing cannot be drafted, or null: a step a factory hires an agent into, whose `spec.agent` is the hire and not what its file
 * writes, so a save would write the hire into the file.
 */
const hiredRefusal = (steps: readonly ListedStep[]) => {
  const hired = steps.find((s) => s.hired !== null);
  return hired
    ? {
        step: hired.name,
        hired: hired.hired!,
        message: `Step ${hired.name} has hire ${hired.hired}: build outside any factory.`,
      }
    : null;
};

/** A listing the builder cannot draft: `step` is listed with `hired`, the agent its factory hires into it. */
export class HiredStep extends Error {
  readonly step: string;
  readonly hired: string;
  /**
   * @param message What the builder says, with the fix.
   * @param step The step the factory hires into.
   * @param hired The agent hired into it.
   */
  constructor(message: string, step: string, hired: string) {
    super(message);
    this.step = step;
    this.hired = hired;
  }
}

/**
 * A folder's steps as a draft: as they are listed, nothing pasted — and none of its lists the listing's, which the page's cache holds.
 * Throws on a listing read in a factory that hires into one of its steps (`hiredRefusal`).
 * @param workflow The folder as listed, its steps read.
 */
export const draftOf = (workflow: Pick<WorkflowListing, 'steps'>) => {
  const refused = hiredRefusal(workflow.steps);
  if (refused) throw new HiredStep(refused.message, refused.step, refused.hired);
  return workflow.steps.map(({ name, spec, body, own }) => ({
    name,
    spec: {
      ...spec,
      after: [...spec.after],
      consumes: [...spec.consumes],
      skills: [...spec.skills],
      mcp: [...spec.mcp],
      writable: [...spec.writable],
      reads: [...spec.reads],
      disallowedTools: [...spec.disallowedTools],
      allowedTools: [...spec.allowedTools],
      tally: [...spec.tally],
      tools: spec.tools && [...spec.tools],
    },
    body,
    own: own && { keys: [...own.keys], body: own.body },
    beside: NOTHING_BESIDE,
  }));
};

const without = (list: readonly string[], name: string) => list.filter((x) => x !== name);

/**
 * `name`'s spec with `change` made to it. On a step with an agent, a key the change sets is the step's own from then on, and one it unsets
 * is its agent's again: the save writes the step's own keys, and the agent's value comes back on the next read.
 */
const changed = (steps: readonly DraftStep[], name: string, change: (spec: WorkflowStepSpec) => WorkflowStepSpec) =>
  steps.map((step) => {
    if (step.name !== name) return step;
    const spec = change(step.spec);
    return { ...step, spec, own: ownAfter(step, spec) };
  });

/**
 * A step's own keys once its spec is `next`: each key `next` changed joins them when set, and leaves them when unset. None for a step with
 * no agent.
 */
function ownAfter(step: DraftStep, next: WorkflowStepSpec) {
  if (!step.own) return null;
  const keys = new Set(step.own.keys);
  for (const key of Object.keys(next) as Array<keyof WorkflowStepSpec>) {
    if (key === 'agent' || JSON.stringify(next[key]) === JSON.stringify(step.spec[key])) continue;
    if (isSet(next[key])) keys.add(key);
    else keys.delete(key);
  }
  return { ...step.own, keys: [...keys] };
}

/** Whether a key's value says something: not null, and not a list with nothing in it. */
const isSet = (value: unknown) => value !== null && !(Array.isArray(value) && !value.length);

/**
 * An edge drawn from `source` to `target`: `after: source` on `target` — or, drawn from the loop handle, `loop: target` on `source`, with
 * the default rounds when it had none. Nothing for an edge from a step to itself, one already there, or a name the draft does not have: the
 * canvas only draws between its own nodes, and the parser refuses a step waiting on itself in words the board need not provoke.
 * @param steps The draft's steps.
 * @param source The name of the step the edge is drawn from.
 * @param target The name of the step the edge is drawn to.
 * @param loop Whether the edge is drawn from the loop handle.
 */
export function connect(steps: readonly DraftStep[], source: string, target: string, loop: boolean) {
  const names = steps.map((s) => s.name);
  if (source === target || !names.includes(source) || !names.includes(target)) return [...steps];
  if (loop) return changed(steps, source, (spec) => ({ ...spec, loop: target, rounds: spec.rounds ?? DEFAULT_ROUNDS }));
  return changed(steps, target, (spec) => (spec.after.includes(source) ? spec : { ...spec, after: [...spec.after, source] }));
}

/**
 * An edge taken away, by its id on the canvas (`edgesOf`): `a->b` takes `a` from `b`'s `after` — and `resume: a`, which `after` lists too,
 * so the key does not put the edge back — and `loop:a->b` takes `a`'s `loop` and its `rounds`.
 * @param steps The draft's steps.
 * @param id The edge's id on the canvas.
 */
export function disconnect(steps: readonly DraftStep[], id: string) {
  const loop = /^loop:(.+)->(.+)$/.exec(id);
  if (loop) return changed(steps, loop[1], (spec) => ({ ...spec, loop: null, rounds: null }));
  const after = /^(.+)->(.+)$/.exec(id);
  if (!after) return [...steps];
  const [, from, to] = after as unknown as [string, string, string];
  return changed(steps, to, (spec) => ({ ...spec, after: without(spec.after, from), resume: spec.resume === from ? null : spec.resume }));
}

/**
 * Why `name` cannot be added as a step, or null: a name there is none of, or one the draft has already. The rest is the package's to say on
 * save.
 * @param steps The draft's steps.
 * @param name The name as typed.
 */
export function nameRefusal(steps: readonly DraftStep[], name: string) {
  if (!name.trim()) return 'A step needs a name: its file is <name>.md.';
  if (steps.some((s) => s.name === name)) return `There is a step named ${name} already.`;
  return null;
}

/**
 * A step added: its name and what it is told, every key unset but its place, the one the draft's steps say — every step of a workflow
 * says the same — or none in a draft that says none. The draft as it was, for a name refused (`nameRefusal`).
 * @param steps The draft's steps.
 * @param name The new step's name.
 * @param body What the new step's agent is told.
 */
export function addStep(steps: readonly DraftStep[], name: string, body: string) {
  if (nameRefusal(steps, name)) return [...steps];
  const place = steps.find((s) => s.spec.place !== null)?.spec.place ?? null;
  return [
    ...steps,
    {
      name,
      spec: {
        ...UNSET,
        place,
        after: [],
        consumes: [],
        skills: [],
        mcp: [],
        writable: [],
        reads: [],
        disallowedTools: [],
        allowedTools: [],
        tally: [],
      },
      body,
      own: null,
      beside: NOTHING_BESIDE,
    },
  ];
}

/**
 * A new workflow's first step: its name, what it is told, and where it works, every other key unset. Null until each is given: a step
 * says its place, and none is chosen for a person.
 * @param name The step's name, as typed.
 * @param body What its agent is told, as typed.
 * @param place Where it works, or null while none is chosen.
 */
export function firstStep(name: string, body: string, place: WorkflowStepSpec['place']) {
  if (!name.trim() || !body.trim() || place === null) return null;
  return { name, spec: { ...UNSET, place }, body, own: null };
}

/**
 * A step removed, and every key of another step that names it: `after`, `resume`, and `loop` with its rounds, and the handoff it
 * produced from what the others consume. A file typed for it that another step names is that step's to write.
 * @param steps The draft's steps.
 * @param name The name of the step to remove.
 */
export function removeStep(steps: readonly DraftStep[], name: string) {
  const produced = steps.find((s) => s.name === name)?.spec.produces ?? null;
  const left = steps
    .filter((s) => s.name !== name)
    .map((step) => {
      const { spec } = step;
      const names =
        spec.after.includes(name) || (produced !== null && spec.consumes.includes(produced)) || spec.resume === name || spec.loop === name;
      if (!names) return step;
      return {
        ...step,
        spec: {
          ...spec,
          after: without(spec.after, name),
          consumes: produced === null ? spec.consumes : without(spec.consumes, produced),
          resume: spec.resume === name ? null : spec.resume,
          ...(spec.loop === name ? { loop: null, rounds: null } : {}),
        },
      };
    });
  return handedOn(steps, left);
}

/**
 * One key set on a step. `loop` brings its rounds with it — the default when set with none, none when unset — as drawing and taking away
 * the edge do; `resume` waits on the step it names, as the parser reads it. Every other key is set as given; a role key unset on a step
 * with an agent is the agent's again, and takes the agent's value, which is what the save reads back.
 *
 * `agent` set on a step with none makes what the step has its own — every key it sets, and what it is told as its note after the agent's
 * words. Set, from none or from another agent, every role key the step does not set itself takes the new agent's value (`agents`, from the
 * key form), or none where it sets none: never the agent before's. Unset, the step keeps what its agent gave it as its own, words and all.
 * @param steps The draft's steps.
 * @param name The name of the step the key is set on.
 * @param key The key to set.
 * @param value Its value; null, or an empty list, unsets it.
 * @param form The key form's role keys and each agent's values for them; none of either by default.
 */
export function setKey<K extends keyof WorkflowStepSpec>(
  steps: readonly DraftStep[],
  name: string,
  key: K,
  value: WorkflowStepSpec[K],
  form: Pick<KeyForm, 'roleKeys' | 'agents'> = { roleKeys: [], agents: {} },
) {
  if (key === 'agent') {
    return steps.map((step) => {
      if (step.name !== name) return step;
      const agent = value as string | null;
      if (agent === null) {
        const views = Object.fromEntries(VIEW_KEYS.map((k) => [k, ownFile(step, k)]));
        return { ...step, spec: { ...step.spec, ...views, agent }, own: null };
      }
      const keys = (Object.keys(step.spec) as Array<keyof WorkflowStepSpec>).filter((k) => k !== 'agent' && isSet(step.spec[k]));
      const own = step.own ?? { keys, body: step.body };
      const given = form.agents[agent] ?? {};
      const spec: WorkflowStepSpec = { ...step.spec, agent };
      for (const k of form.roleKeys) if (!own.keys.includes(k)) (spec as Record<string, unknown>)[k] = given[k] ?? UNSET[k];
      return { ...step, spec, own };
    });
  }
  const next = changed(steps, name, (spec) => {
    const next = { ...spec, [key]: value };
    if (key === 'loop') next.rounds = value === null ? null : (spec.rounds ?? DEFAULT_ROUNDS);
    if (key === 'resume' && typeof value === 'string' && !spec.after.includes(value)) next.after = [...spec.after, value];
    return next;
  });
  if (isSet(value) || !form.roleKeys.includes(key)) return next;
  return next.map((step) => {
    const given = step.name === name && step.own && step.spec.agent ? form.agents[step.spec.agent]?.[key] : undefined;
    return given === undefined ? step : { ...step, spec: { ...step.spec, [key]: given } };
  });
}

/**
 * What a step's agent is told, set — for a step with an agent, its own note, which follows the agent's words.
 * @param steps The draft's steps.
 * @param name The name of the step.
 * @param body What its agent is told, or its own note on a step with an agent.
 */
export const setBody = (steps: readonly DraftStep[], name: string, body: string) =>
  steps.map((step) => (step.name !== name ? step : step.own ? { ...step, own: { ...step.own, body } } : { ...step, body }));

/**
 * A file pasted for a step's `key`, which names it: written beside the steps when the draft is saved. Null takes the paste back, and
 * leaves the key as it is.
 * @param steps The draft's steps.
 * @param name The name of the step.
 * @param key The key that names the file.
 * @param file The pasted file and its text, or null to take the paste back.
 */
export const setBeside = (steps: readonly DraftStep[], name: string, key: BesideKey, file: BesideFile | null) =>
  steps.map((step) => {
    if (step.name !== name) return step;
    const own = file && step.own && !step.own.keys.includes(key) ? { ...step.own, keys: [...step.own.keys, key] } : step.own;
    return { ...step, beside: { ...step.beside, [key]: file }, spec: file ? { ...step.spec, [key]: file.file } : step.spec, own };
  });

/** The file a step itself names by `key`; null for none, and for one its agent gives. */
const ownFile = (step: Pick<StepWritten, 'spec' | 'own'> | undefined, key: BesideKey) =>
  step === undefined || (step.own !== null && !step.own.keys.includes(key)) ? null : step.spec[key];

/**
 * `after`, with each file typed in `before` that no step carries any more held by the first step that still names it: an edit of a file
 * several steps name outlives the step it was typed for.
 */
const handedOn = (before: readonly DraftStep[], after: DraftStep[]) =>
  besideFilesOf(before).reduce((steps, held) => {
    if (besideFilesOf(steps).some(({ file }) => file === held.file)) return steps;
    const heir = steps.flatMap((step) =>
      VIEW_KEYS.filter((k) => ownFile(step, k) === held.file).map((k) => ({ name: step.name, key: k })),
    )[0];
    return heir === undefined ? steps : setBeside(steps, heir.name, heir.key, held);
  }, after);

/** The keys that each name a view. */
const VIEW_KEYS = ['view', 'gateView'] as const satisfies readonly BesideKey[];

/**
 * Whether a step itself names a view of its closeout or of its gate, one typed for it included.
 * @param step The step of the draft.
 */
export const namesView = (step: DraftStep) => VIEW_KEYS.some((key) => ownFile(step, key) !== null);

/** The file a view of the step `name` is written to: the one it names, else the one it was listed with, else one named after it. */
const viewFileOf = (steps: readonly DraftStep[], name: string, key: ViewKey, base: ViewsBase) =>
  ownFile(
    steps.find((s) => s.name === name),
    key,
  ) ??
  ownFile(
    base.steps.find((s) => s.name === name),
    key,
  ) ??
  besideFileFor(name, key);

/** What a view's box reads of the folder as listed: its steps, and the text of its files. */
export type ViewsBase = Pick<WorkflowListing, 'steps' | 'fileTexts'>;

/** The text of `file` in the folder as listed; undefined where it holds none. */
const folderText = (base: ViewsBase, file: string) => base.fileTexts?.find(({ path }) => path === file)?.text;

/**
 * What the box of a step's view shows: its text — as typed, by any step that names the file, else the folder's, none where the step names
 * no view of its own — the file it is written to, whether that replaces a file of the folder no step names, and what else names it, whose
 * view an edit changes too.
 * @param steps The draft's steps.
 * @param name The name of the step.
 * @param key Which view it is.
 * @param base The folder as listed.
 */
export function viewBoxOf(steps: readonly DraftStep[], name: string, key: ViewKey, base: ViewsBase) {
  const file = viewFileOf(steps, name, key, base);
  const names = steps.some((s) => s.name === name && ownFile(s, key) === file);
  const typed = besideFilesOf(steps).find((held) => held.file === file)?.text;
  const inFolder = folderText(base, file);
  const users = steps.flatMap((s) =>
    VIEW_KEYS.filter((k) => ownFile(s, k) === file && !(s.name === name && k === key)).map((k) => (s.name === name ? k : s.name)),
  );
  return {
    text: names ? (typed ?? inFolder ?? '') : '',
    file,
    replaces: inFolder !== undefined && !base.steps.some((s) => BESIDE_KEYS.some((k) => ownFile(s, k) === file)),
    shared: [...new Set(users)],
  };
}

/**
 * A view typed for a step: written to its file (`viewFileOf`) when the draft is saved, and carried by this step alone where several name
 * it. The folder's own text carries nothing. A blank one unsets the key, which is then the agent's again, and leaves the file as typed to
 * the others that name it.
 * @param steps The draft's steps.
 * @param name The name of the step.
 * @param key Which view it is.
 * @param text The view as typed.
 * @param base The folder as listed.
 * @param form The key form's role keys and each agent's values for them, as `setKey` takes them.
 */
export function setView(
  steps: readonly DraftStep[],
  name: string,
  key: ViewKey,
  text: string,
  base: ViewsBase,
  form?: Pick<KeyForm, 'roleKeys' | 'agents'>,
) {
  const file = viewFileOf(steps, name, key, base);
  const alone = steps.map((step) => {
    const carried = VIEW_KEYS.filter((k) => step.beside[k]?.file === file);
    return carried.length === 0 ? step : { ...step, beside: { ...step.beside, ...Object.fromEntries(carried.map((k) => [k, null])) } };
  });
  if (!text.trim()) return handedOn(steps, setKey(setBeside(steps, name, key, null), name, key, null, form));
  const set = setBeside(alone, name, key, { file, text });
  return text === folderText(base, file) ? setBeside(set, name, key, null) : set;
}

/**
 * The draft's graph, as the api's `graphOf` draws a folder's: its roots, an `after` edge per step a step waits on, and a `loop` edge from
 * each looping step back. Only between its own steps, and with no field on an edge: a draft's canvas says none.
 * @param steps The draft's steps.
 */
export function draftGraph(steps: readonly DraftStep[]) {
  const names = new Set(steps.map((s) => s.name));
  const edges: GraphEdge[] = [];
  const roots: string[] = [];
  for (const { name, spec } of steps) {
    const after = [...new Set(spec.after)].filter((from) => names.has(from) && from !== name);
    if (!after.length) roots.push(name);
    for (const from of after) edges.push({ from, to: name, kind: 'after' });
    if (spec.loop && names.has(spec.loop) && spec.loop !== name)
      edges.push({ from: name, to: spec.loop, kind: 'loop', rounds: spec.rounds ?? DEFAULT_ROUNDS });
  }
  return { roots, edges };
}

/**
 * Where each step goes on the builder's canvas: as a folder's graph is laid out, left to right by `after`. Steps that wait on each other
 * have no such order — the package refuses them on save, and the board lets a person draw them to see it — so they go in a row, in the
 * draft's order.
 * @param steps The draft's steps.
 */
export function placesOf(steps: readonly DraftStep[]) {
  const names = steps.map((s) => s.name);
  try {
    return { at: layout(stepsOf(names, draftGraph(steps).edges)), cycle: false };
  } catch {
    return { at: new Map(names.map((name, i) => [name, { x: i * COLUMN_WIDTH, y: 0 }])), cycle: true };
  }
}

/**
 * The steps in the order a run of them runs, as the package orders a folder's (`orderSteps`): each after what it waits on, ties as given.
 * @param steps The draft's steps.
 */
export function orderOf(steps: readonly DraftStep[]) {
  const names = new Set(steps.map((s) => s.name));
  const placed: string[] = [];
  let pending = [...steps];
  for (;;) {
    const next = pending.find((s) => s.spec.after.every((a) => placed.includes(a) || !names.has(a)));
    if (!next) break;
    placed.push(next.name);
    pending = pending.filter((s) => s !== next);
  }
  return [...placed, ...pending.map((s) => s.name)];
}

/** A step as it is compared: its keys in one order, its body, what it sets itself, and the files it carries. */
const said = (step: StepWritten, beside: Beside) =>
  JSON.stringify([
    Object.keys(step.spec)
      .sort()
      .map((k) => [k, step.spec[k as keyof WorkflowStepSpec]]),
    step.body,
    step.own && [[...step.own.keys].sort(), step.own.body],
    beside,
  ]);

/**
 * The steps of the draft that are not as the folder was listed — changed, added, or given a file to write beside it — by name.
 * @param steps The draft's steps.
 * @param workflow The folder as listed, its steps read.
 */
export function unsavedSteps(steps: readonly DraftStep[], workflow: Pick<WorkflowListing, 'steps'>) {
  const was = new Map(workflow.steps.map((s) => [s.name, said(s, NOTHING_BESIDE)]));
  return steps.filter((step) => was.get(step.name) !== said(step, step.beside)).map((s) => s.name);
}

/**
 * Whether the draft is not the folder as listed: a step changed or added, or one listed and gone.
 * @param steps The draft's steps.
 * @param workflow The folder as listed, its steps read.
 */
export const unsaved = (steps: readonly DraftStep[], workflow: Pick<WorkflowListing, 'steps'>) =>
  unsavedSteps(steps, workflow).length > 0 || workflow.steps.some((listed) => !steps.some((s) => s.name === listed.name));

/**
 * The description a save sends: the draft when it is not the description as listed, and nothing when it is.
 * @param draft The description as typed.
 * @param workflow The folder as listed, its description read, null where it has none.
 */
export const descriptionSent = (draft: string, workflow: Pick<WorkflowListing, 'description'>) =>
  draft === (workflow.description ?? '') ? undefined : draft;

/**
 * The body a save sends: the draft when it is not the body as listed, and nothing when it is — a blank draft over a folder with no body
 * included, so a save writes no empty body of its own accord.
 * @param draft The body as typed.
 * @param workflow The folder as listed, its body read, null or absent where it has none.
 */
export const bodySent = (draft: string, workflow: Pick<WorkflowListing, 'body'>) => (draft === (workflow.body ?? '') ? undefined : draft);

/**
 * Whether the page's description or body, as the draft has them, differ from the folder as it was listed.
 *
 * @param description The draft's description.
 * @param body The draft's body.
 * @param workflow The workflow as it was last read.
 */
export const pageUnsaved = (description: string, body: string, workflow: Pick<WorkflowListing, 'description' | 'body'>) =>
  descriptionSent(description, workflow) !== undefined || bodySent(body, workflow) !== undefined;

/**
 * Whether the draft's description says a line, which a save needs: a workflow's page holds one, and the api refuses a save that blanks it.
 * @param description The description as typed.
 */
export const described = (description: string) => description.trim() !== '';

/**
 * The draft as a save puts it: each step in the listing's shape, each file it carries named by its key.
 * @param steps The draft's steps.
 */
export const toPut = (steps: readonly DraftStep[]) =>
  steps.map(({ name, spec, body, own, beside }) => ({
    name,
    spec: { ...spec, ...Object.fromEntries(BESIDE_KEYS.flatMap((key) => (beside[key] ? [[key, beside[key].file]] : []))) },
    body,
    own,
  }));

/**
 * A folder saved: the folder read back from disk, and its files by name — written, left as they were, removed — as the save sent them
 * against the folder it drafted from (`filesSaved`).
 */
export type WorkflowSaved = { workflow: WorkflowListing; written: string[]; kept: string[]; removed: string[] };

/**
 * The files a save of `steps` and the page's parts (sent, `descriptionSent`, `bodySent`) writes over the folder `base` was listed
 * as: each step changed or added and each file carried beside them written, WORKFLOW.md when a part was sent, each step as it was left,
 * and each step listed and gone removed.
 * @param steps The draft's steps, as saved.
 * @param pageSent Whether the save sent a description or a body.
 * @param base The folder as listed when the draft was drawn, its steps read.
 */
export function filesSaved(steps: readonly DraftStep[], pageSent: boolean, base: Pick<WorkflowListing, 'steps'>) {
  const changed = new Set(unsavedSteps(steps, base));
  return {
    written: [
      ...(pageSent ? ['WORKFLOW.md'] : []),
      ...steps.filter((s) => changed.has(s.name)).map((s) => `${s.name}.md`),
      ...besideFilesOf(steps).map((s) => s.file),
    ],
    kept: steps.filter((s) => !changed.has(s.name)).map((s) => `${s.name}.md`),
    removed: base.steps.filter((listed) => !steps.some((s) => s.name === listed.name)).map((s) => `${s.name}.md`),
  };
}

/**
 * The files pasted in the draft, schemas and views, as a save carries them: written beside the steps with them, judged with them first.
 * @param steps The draft's steps.
 */
export const besideFilesOf = (steps: readonly DraftStep[]) =>
  steps.flatMap(({ beside }) => BESIDE_KEYS.flatMap((key) => (beside[key] ? [{ file: beside[key].file, text: beside[key].text }] : [])));

/**
 * A list typed as the form's list fields take one — `Read, Grep` — as the listing has it: its names, or none for nothing typed.
 * @param typed The list as typed, comma-separated.
 */
export const listOf = (typed: string) =>
  typed
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

/** What an empty list field leaves its key at, said in its box: the harness's own tools, or none of what the list names. */
const LIST_UNSET: Readonly<Partial<Record<keyof WorkflowStepSpec, string>>> = {
  tools: "the harness's own set",
  mcp: 'no servers added',
  writable: 'none writable',
  reads: 'reads no store folder',
  disallowedTools: 'nothing denied',
  allowedTools: 'nothing allowed',
  tally: 'nothing counted',
};

/**
 * The words an empty list field of `key` shows (`LIST_UNSET`), `none` for a list key it does not name.
 * @param key The list field's key.
 */
export const listUnsetWords = (key: keyof WorkflowStepSpec) => LIST_UNSET[key] ?? 'none';

/**
 * Tokens as a person types them — `200k`, `150000`, `1M` — or null for none, or for anything else: the package's `tokensOf`, which the page
 * cannot import. Whether the harness takes the number is the package's to say when the draft is saved.
 * @param typed The tokens as typed.
 */
export function tokensOf(typed: string) {
  const m = /^(\d+)([km])?$/i.exec(typed.trim());
  if (!m) return null;
  const n = Number(m[1]) * (m[2] ? (m[2].toLowerCase() === 'k' ? 1_000 : 1_000_000) : 1);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}

/**
 * A context window as the package's `renderStep` writes it: thousands with `k` when it is a whole number of them, digits otherwise. A copy
 * that stays: the board writes the step's text in the browser before anything is sent, and the api serves no rendering of a step's keys.
 * @param tokens The context window, in tokens.
 */
export const contextText = (tokens: number) => (tokens % 1_000 === 0 ? `${tokens / 1_000}k` : String(tokens));

/**
 * A folder written, put into the page's listing in the listing's order — the repository's first, then yours, each by name — for the next
 * read to confirm.
 * @param list The page's listing, or undefined before it is read.
 * @param written The folder as the write returned it.
 */
export function listedWith(list: readonly WorkflowRow[] | undefined, written: WorkflowRow) {
  const others = (list ?? []).filter((w) => !(w.from === written.from && w.name === written.name));
  return [...others, written].sort((a, b) =>
    a.from === b.from ? (a.name < b.name ? -1 : a.name > b.name ? 1 : 0) : a.from === 'repo' ? -1 : 1,
  );
}
