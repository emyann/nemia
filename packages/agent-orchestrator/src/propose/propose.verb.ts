/**
 * A proposal made (`proposeProgram`), and an undo proposed (`undoProgram`): the objects a caller proposes for a factory, judged
 * whole before a byte is written — the caller may propose there (`mayPropose`); each object of a kind a proposal carries, its spec
 * as that kind's spec says it, a Workflow's steps checked as a write of them is (`workflowStepsWritten`) (objects'
 * `WorkflowWriteSpec`, each step its keys and note or its whole file, `AgentSpec` with the files beside it its `output`, `view` and
 * `gateView` carry, `SkillProposed` with the folder's other text files its `files` carry, `HireSpec`, `McpServerSpec`, and the Factory's
 * attached workflows, rules, instruction, the settings its workflows and template declare, judged by `settingsAsked`, and the files of its
 * home nobody owns, removed), never what of a
 * Factory is the person's nor an agent's custom instructions; each at the version it was
 * read at, still the one served, one sent as edits made whole first (`objectsWhole`) — then its changes, what each does to access
 * (`accessOf`, `accessChange`) and whether the whole widens it, written as a proposal that waits, named from its title and proposed by
 * the caller, never by the body.
 */
import { Effect, Result, Schema } from 'effect';
import {
  AgentSpec,
  API_VERSION,
  HireSpec,
  LibraryAddSpec,
  RoleBindingSpec,
  RoleSpec,
  McpServerWrite,
  ProposalCreate,
  proposedOf,
  type ProposalUndo,
  RESOURCE_PLURALS,
  WorkflowWriteSpec,
  type ChangeVerb,
  PROPOSAL_OFFERS,
  type Proposal,
  type ProposalChange,
  type ProposedObject,
  type StatusCause,
  DEFAULT_NAMESPACE,
} from 'objects';
import { AlreadyExists, Conflict, Forbidden, Invalid, NotFound, type Refusal } from '../refusal/refusal.ts';
import { brokenBy } from '../door/door.store.ts';
import { mayPropose } from '../approval/index.ts';
import { accessChange, accessOf, accessTogether, widenedLines } from './access.ts';
import type { AccessPair } from './settings-access.ts';
import { workflowPairs } from './workflow-access.ts';
import type { SettingsSent } from '../factory/settings/judged.verb.ts';
import { settingsAsked } from './settings.verb.ts';
import { tried } from '../runtime-client.ts';
import { isLocalServer, serverFacts, serverRead } from '../factory/servers/index.ts';
import { libraryServerHeld } from '../library/library.store.ts';
import { workflowPageRefusal, workflowPageRefusalMessage } from '../folder/folder.ts';
import { currentOf, thereRefusal, workflowStepsWritten, type ProposalPlace } from './current.verb.ts';
import { objectsWhole } from './edited.verb.ts';
import { agentProposed, agentsFoundUnder, proposedAgents, workflowProposed } from './agent-write.verb.ts';
import { proposedServersJudged } from './servers-judged.verb.ts';
import { addsFilled } from './library-adds.verb.ts';
import { ProposalDoor, type ProposalMade } from '../proposal/proposal.store.ts';
import { PROPOSAL_INITIAL } from '../proposal/index.ts';
import type { ProposalCaller } from '../caller/index.ts';
import { skillFilesRefusal } from '../skills/index.ts';
import { readResolutions } from '../factory/applied/applied.store.ts';
import { runId } from '../record/record.store.ts';
import { useLine } from '../secret/index.ts';
import { workflowUses } from '../secret/users.verb.ts';
import { factoryOrNone } from '../factory/door/factories.store.ts';
import type { Access } from '../../contracts/proposal-access.contract.ts';
import type { HomeFilesSent } from '../factory/home/home.ts';
import { homeFilesJudged, homeFilesWarnings } from './home-files.verb.ts';
import { skillPlace, skillRemovalJudged } from './skill-place.verb.ts';
import { SkillProposed } from './skill-proposed.model.ts';

/**
 * What a proposal of the Factory may change: its attached workflows, its rules, its instruction and its settings, by name: each one named
 * set, or taken off where null so its default is read again, and each left out kept; and the files of its home nobody owns, by path, each
 * null, its removal: no proposal writes one.
 */
const FactoryProposed = Schema.Struct({
  workflows: Schema.optionalKey(Schema.Array(Schema.String)),
  rules: Schema.optionalKey(Schema.String),
  instruction: Schema.optionalKey(Schema.String),
  settings: Schema.optionalKey(Schema.Record(Schema.String, Schema.NullOr(Schema.Union([Schema.String, Schema.Number, Schema.Boolean])))),
  homeFiles: Schema.optionalKey(Schema.Record(Schema.String, Schema.Null)),
});

/** Each kind's spec as a proposal carries it. */
const SPECS = {
  Workflow: WorkflowWriteSpec,
  Agent: AgentSpec,
  Skill: SkillProposed,
  Hire: HireSpec,
  McpServer: McpServerWrite,
  Factory: FactoryProposed,
  LibraryAdd: LibraryAddSpec,
  Role: RoleSpec,
  RoleBinding: RoleBindingSpec,
} as const;

/** The kinds a Workflow's steps are judged against. */
const JUDGED_AGAINST: ReadonlySet<ProposedObject['kind']> = new Set(['Agent', 'Skill', 'Hire', 'Factory']);

/**
 * Whether the steps of the Workflow at `at` of `objects` are left to the apply, which writes the objects in order and judges each after
 * those it wrote: where a Skill, a Hire or the Factory is written before it. An Agent written before it is judged with it
 * (`proposedAgents`). An undo puts back what the factory held, in the order it was changed, so it leaves them wherever one of the kinds
 * they are judged against is beside them.
 */
const leftToApply = (objects: readonly ProposedObject[], at: number, undo: boolean) =>
  undo
    ? objects.some(({ kind }) => JUDGED_AGAINST.has(kind))
    : objects.slice(0, at).some(({ kind }) => kind !== 'Agent' && JUDGED_AGAINST.has(kind));

/** What of a Factory's spec is the person's, each with what the person types to change it: no proposal carries one. */
const PERSONS_SETTINGS: Readonly<Record<string, string>> = {
  volumes: 'nemia apply -f volume.yaml -n <factory> and nemia delete volumes/<name> -n <factory>',
  harnessSettings: 'nemia edit factories/<factory>',
  costLines: 'nemia edit factories/<factory>',
  revisions: 'nemia edit factories/<factory>',
  template: 'nemia factory upgrade <factory>',
};

/**
 * The verb an object is proposed with: as given, else `create` where it carries no version and `update` where it carries one.
 * @param object The object proposed.
 */
export const verbOf = (object: ProposedObject) => object.verb ?? (object.metadata.resourceVersion === undefined ? 'create' : 'update');

/** An object's label in a refusal: `Workflow build`. */
const labelOf = (object: ProposedObject) => `${object.kind} ${object.metadata.name}`;

/**
 * Why a Factory or an Agent `object` carries what is not its own to propose, or undefined where it carries none: a key of
 * `PERSONS_SETTINGS` or custom instructions, which are the person's, or `hires`, each of which is a Hire object of the proposal. An
 * Agent's result schema and views (`output`, `view`, `gateView`) are not: they grant no access, and are written beside the agent with it.
 */
function personsRefusal(object: ProposedObject, label: string, verb: ChangeVerb) {
  const spec = typeof object.spec === 'object' && object.spec !== null ? (object.spec as Record<string, unknown>) : undefined;
  if (object.kind === 'Factory') {
    const setting = spec === undefined ? undefined : Object.keys(spec).find((key) => PERSONS_SETTINGS[key] !== undefined);
    if (setting !== undefined)
      return `${label}: ${setting} is the person's, and no proposal carries it: the person changes it with ${PERSONS_SETTINGS[setting]}.`;
    if (spec !== undefined && 'hires' in spec)
      return `${label}: a Factory's spec takes no hires here: add a Hire object named <workflow>.<step> to this proposal for each, and leave hires out.`;
    if (verb !== 'update')
      return `${label}: a proposal changes a factory's wiring, rules, instruction and settings and removes files of its home, never makes or removes the factory: say verb update.`;
  }
  if (object.kind === 'Agent' && spec !== undefined && 'custom' in spec)
    return `${label}: an agent's custom instructions are the person's, and no proposal carries them: the person writes them with nemia agents custom ${object.metadata.name} --file <path>.`;
  return undefined;
}

/** Why `object`'s verb does not go with what it carries, or undefined where it does: a spec, a version. */
function verbRefusal(object: ProposedObject, label: string, verb: ChangeVerb, factory: string) {
  if (verb === 'delete' && object.spec !== undefined) return `${label}: a removal carries no spec: leave spec out.`;
  if (verb !== 'delete' && object.spec === undefined)
    return `${label}: a ${verb} carries the object's spec: give it${verb === 'update' ? ', or, for a few lines of a Workflow, an Agent or a Skill, its edits' : ''}.`;
  if (verb === 'create' && object.metadata.resourceVersion !== undefined)
    return `${label}: a creation carries no resourceVersion, since nothing is there to have read: leave it out, or say verb update.`;
  if (verb !== 'create' && object.metadata.resourceVersion === undefined)
    return `${label}: a ${verb} carries the resourceVersion the object was read at: read it with nemia get ${RESOURCE_PLURALS[object.kind]} ${object.metadata.name} -n ${factory}.`;
  return undefined;
}

/**
 * Why a Workflow's spec is not one a folder can hold, or undefined where it is: a key a Workflow does not read, which the schema's decode
 * drops and a proposal that sent it would apply with its change left out, unsaid (`readme` among them: a workflow's text is its
 * `description`, `needs` and `body`); and a description given that says no line or runs over more than one (`workflowPageRefusal`).
 */
function workflowSpecRefusal(object: ProposedObject, label: string) {
  const spec = recordOf(object.spec) ?? {};
  const unread = Object.keys(spec).filter((key) => !Object.hasOwn(WorkflowWriteSpec.fields, key));
  if (unread.length > 0)
    return `${label}: its spec carries ${unread.map((key) => `\`${key}\``).join(', ')}, which a Workflow does not read: its keys are ${Object.keys(WorkflowWriteSpec.fields).join(', ')} (nemia explain workflows.spec).`;
  if (spec.description === undefined) return undefined;
  const description = typeof spec.description === 'string' && spec.description.trim() !== '' ? spec.description : null;
  const refused = workflowPageRefusal({ found: true, description });
  return refused === undefined ? undefined : `${label}: ${workflowPageRefusalMessage(`workflows/${object.metadata.name}`, refused.reason)}`;
}

/**
 * Why an Agent's spec carries a key the Agent does not read, or undefined where it carries none: the schema's decode drops such a key,
 * and a proposal that sent it would apply with the key's change left out, unsaid.
 */
function agentSpecRefusal(object: ProposedObject, label: string) {
  const spec = recordOf(object.spec) ?? {};
  const unread = Object.keys(spec).filter((key) => !Object.hasOwn(AgentSpec.fields, key));
  if (unread.length === 0) return undefined;
  return `${label}: its spec carries ${unread.map((key) => `\`${key}\``).join(', ')}, which an Agent does not read: its keys are ${Object.keys(AgentSpec.fields).join(', ')} (nemia explain agents.spec).`;
}

/**
 * Why a Factory's spec carries a key no proposal of one reads, or undefined where it carries none: the schema's decode would drop it, and
 * the proposal apply with it left out, unsaid.
 */
function factorySpecRefusal(object: ProposedObject, label: string) {
  const unread = Object.keys(recordOf(object.spec) ?? {}).filter((key) => !Object.hasOwn(FactoryProposed.fields, key));
  if (unread.length === 0) return undefined;
  return `${label}: its spec carries ${unread.map((key) => `\`${key}\``).join(', ')}, which no proposal changes: those a proposal of a Factory takes are ${Object.keys(FactoryProposed.fields).join(', ')}. The person changes any other with nemia edit factories/${object.metadata.name}.`;
}

/**
 * Why `object`'s spec is not its kind's, or undefined where it is: the kind's schema, an Agent's key it does not read
 * (`agentSpecRefusal`), a Factory's no proposal reads (`factorySpecRefusal`), a Skill's file at a path out of its folder or given
 * twice (`skillFilesRefusal`), a Workflow's unread key or description (`workflowSpecRefusal`), and a Hire named after its step.
 */
function specRefusal(object: ProposedObject, label: string) {
  const server = object.kind === 'McpServer' ? serverRead(object.spec) : undefined;
  if (server?.refused !== undefined) return `${label}: ${server.refused}`;
  const broken = brokenBy(SPECS[object.kind], object.spec);
  if (broken !== null) return `${label}: its spec ${broken}: write it as nemia explain ${RESOURCE_PLURALS[object.kind]}.spec says.`;
  if (object.kind === 'Workflow') return workflowSpecRefusal(object, label);
  if (object.kind === 'Agent') return agentSpecRefusal(object, label);
  if (object.kind === 'Factory') return factorySpecRefusal(object, label);
  if (object.kind === 'Skill') {
    const files = skillFilesRefusal((object.spec as SkillProposed).files);
    return files === undefined ? undefined : `${label}: ${files}`;
  }
  if (object.kind !== 'Hire') return undefined;
  const spec = object.spec as HireSpec;
  return `${spec.workflow}.${spec.step}` === object.metadata.name
    ? undefined
    : `${label}: a Hire is named <workflow>.<step>, and its spec says ${spec.workflow}.${spec.step}: name it so.`;
}

/**
 * Why `object` is no object a proposal of `factory` carries, or undefined where it is one: another namespace, what is the person's,
 * a verb that does not go with what it carries, a spec its kind does not read. Pure.
 * @param object The object proposed.
 * @param factory The factory the proposal is in.
 */
function objectRefusal(object: ProposedObject, factory: string) {
  const label = labelOf(object);
  const verb = verbOf(object);
  if (object.metadata.namespace !== undefined && object.metadata.namespace !== factory)
    return `${label} names the namespace ${object.metadata.namespace}, and this proposal is ${factory}'s: propose it in its own factory, -n ${object.metadata.namespace}.`;
  return (
    personsRefusal(object, label, verb) ??
    verbRefusal(object, label, verb, factory) ??
    (verb === 'delete' ? undefined : specRefusal(object, label))
  );
}

/** The objects of a proposal, each named once per kind; refused (`Invalid`) where one is no object a proposal carries. */
const objectsChecked = (objects: readonly ProposedObject[], factory: string) => {
  if (objects.length === 0)
    return Effect.fail(
      new Invalid({
        message: 'a proposal carries one object at least: give its objects as spec.objects.',
        details: { kind: 'Proposal', causes: [{ reason: 'FieldValueRequired', field: 'spec.objects' }] },
      }),
    );
  const seen = new Set<string>();
  for (const object of objects) {
    const why = objectRefusal(object, factory);
    const key = `${object.kind}/${object.metadata.name}`;
    if (why !== undefined)
      return Effect.fail(
        new Invalid({
          message: why,
          details: { kind: 'Proposal', causes: [{ reason: 'FieldValueInvalid', field: `spec.objects[${key}]` }] },
        }),
      );
    if (seen.has(key))
      return Effect.fail(
        new Invalid({
          message: `${labelOf(object)} is given twice: give each object once.`,
          details: { kind: 'Proposal', causes: [{ reason: 'FieldValueDuplicate', field: `spec.objects[${key}]` }] },
        }),
      );
    seen.add(key);
  }
  return Effect.void;
};

/**
 * The access a Factory `object`'s settings change, each step and file apart, judged as they are asked (`settingsAsked`); none for no
 * settings.
 */
const settingsAccess = (place: ProposalPlace, factory: string, object: ProposedObject) => {
  const asked = object.kind === 'Factory' ? recordOf(object.spec)?.settings : undefined;
  return asked === undefined ? Effect.succeed<readonly AccessPair[]>([]) : settingsAsked(place.home, factory, asked as SettingsSent);
};

/** What the objects of a proposal are judged by beside the store: those written before this one, and an upgrade's resolutions held. */
type Beside = { readonly earlier: readonly ProposedObject[]; readonly resolving: boolean };

/**
 * What the approver is told of `object` before a yes: who names a skill it removes, and what is kept of a home's files it removes. Refused
 * as `skillPlace`, `skillRemovalJudged` and `homeFilesJudged` refuse.
 */
const warned = (place: ProposalPlace, factory: string, object: ProposedObject, verb: ChangeVerb, beside: Beside) =>
  Effect.gen(function* () {
    const { kind, metadata } = object;
    if (kind === 'Factory')
      return homeFilesWarnings(yield* homeFilesJudged(place, factory, recordOf(object.spec)?.homeFiles as HomeFilesSent));
    if (kind !== 'Skill') return [];
    if (verb === 'delete') return (yield* skillRemovalJudged(place, factory, metadata.name, beside)).warnings;
    yield* skillPlace(place, factory, metadata.name, object.spec as SkillProposed, verb === 'create');
    return [];
  });

/**
 * The change `object` makes, read against what is there now: its resource, name, verb and access, a Factory's settings judged and
 * compared step by step beside the rest of it (`settingsAccess`), a Workflow's commands and scripts compared each by itself
 * (`workflowPairs`), and what the approver is told of it (`warned`). Refused: settings the
 * factory does not take (`Invalid`); a creation where something is there already (`Conflict`), a change or removal of nothing (`NotFound`),
 * and one read at a version no longer served (`Conflict`).
 */
const changeOf = (place: ProposalPlace, factory: string, object: ProposedObject, judged: boolean, beside: Beside) =>
  Effect.gen(function* () {
    const verb = verbOf(object);
    const label = labelOf(object);
    const now = yield* currentOf(place, factory, object.kind, object.metadata.name);
    if (verb === 'create' && now.version !== null)
      return yield* Effect.fail(
        new AlreadyExists({
          details: { kind: object.kind, name: object.metadata.name, causes: [{ reason: 'FieldValueDuplicate', field: 'metadata.name' }] },
          message: `${label} is there already, at ${now.version}: propose an update at that resourceVersion (nemia get ${RESOURCE_PLURALS[object.kind]} ${object.metadata.name} -n ${factory}).`,
        }),
      );
    const refused = verb === 'create' ? undefined : thereRefusal(factory, object, verb, now);
    if (refused !== undefined) return yield* Effect.fail(refused);
    const warnings = yield* warned(place, factory, object, verb, beside);
    const merged = verb === 'delete' ? undefined : mergedSpec(object, now.spec);
    const accessed = (spec: unknown) =>
      Effect.gen(function* () {
        const access = accessOf(object.kind, object.metadata.name, yield* serverAdded(place.home, object, spec));
        const given = object.kind === 'Factory' ? yield* attachedSecrets(place.home, object.metadata.name, spec) : [];
        return { ...access, allows: [...access.allows, ...given] } satisfies Access;
      });
    const before = yield* accessed(now.spec);
    const shaped = verb === 'delete' ? null : yield* folderShaped(place, factory, object, merged, judged);
    const after = verb === 'delete' ? null : yield* accessed(shaped);
    const pairs = object.kind === 'Workflow' ? workflowPairs(now.spec, shaped) : yield* settingsAccess(place, factory, object);
    const widened = [...new Set([...widenedLines(before, after), ...pairs.flatMap((pair) => widenedLines(pair.before, pair.after))])];
    const change: ProposalChange = {
      resource: RESOURCE_PLURALS[object.kind],
      name: object.metadata.name,
      verb,
      access: accessTogether([accessChange(before, after), ...pairs.map((pair) => accessChange(pair.before, pair.after))]),
      ...(widened.length > 0 && { widenedBy: widened }),
      ...(warnings.length > 0 && { warnings }),
    };
    return change;
  });

/**
 * A line for each key of a Secret a step or a check of a workflow the factory `name` attaches in `spec` is given, as its files say now, so
 * attaching a workflow says them as writing one does.
 */
const attachedSecrets = Effect.fnUntraced(function* (home: string, name: string, spec: unknown) {
  const workflows = recordOf(spec)?.workflows;
  const factory = yield* factoryOrNone(name);
  if (factory === undefined || !Array.isArray(workflows)) return [];
  const attached = { ...factory, workflows: workflows.filter((one): one is string => typeof one === 'string') };
  const uses = yield* tried(() => workflowUses(home, attached));
  return uses.map((use) => useLine(use.by.name.split('/').slice(0, 2).join('/'), use));
});

/**
 * The spec of a LibraryAdd of a server with what the factory's steps are handed under its name (`server`), so its access says it: the
 * local server the add gives, else the library's remote one; undefined for a local one the add has no copy of, which starts nothing. Any
 * other spec as it is.
 */
const serverAdded = (home: string, object: ProposedObject, spec: unknown) =>
  tried(() => {
    const add = object.kind === 'LibraryAdd' && spec !== undefined && spec !== null ? (recordOf(spec) ?? {}) : undefined;
    if (add?.kind !== 'McpServer' || add.server !== undefined) return spec;
    const held = libraryServerHeld(home, String(add.name));
    if (held !== undefined && isLocalServer(held)) return undefined;
    return { ...add, ...(held !== undefined && { server: serverFacts(held) }) };
  });

/**
 * The spec `merged` an object will hold once written, in the shape `currentOf` reads what is there now, so `accessOf` reads both sides
 * alike: a Workflow's steps as its folder would read them once written (`workflowStepsWritten`), each step's keys its file's own, never
 * those its agent gives it or the agent its factory hires into it, which the api serves on each step; its steps as given where one does
 * is checked by the Workflow door's own dry-run write first where `judged` (`changesJudged`); any other
 * kind's spec as it is.
 */
const folderShaped = (place: ProposalPlace, factory: string, object: ProposedObject, merged: unknown, judged: boolean) => {
  const spec = recordOf(merged);
  if (object.kind !== 'Workflow' || spec === undefined || !Array.isArray(spec.nodes)) return Effect.succeed(merged);
  return Effect.map(workflowStepsWritten(place, factory, object.metadata.name, spec as WorkflowWriteSpec, judged), (steps) =>
    steps === undefined ? merged : { ...spec, nodes: steps },
  );
};

/** `value` as a record, or none where it is not an object. */
const recordOf = (value: unknown) =>
  typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : undefined;

/**
 * A Workflow's `spec` as its apply writes it over `now`, the spec its folder holds (`currentOf`): each of its `description`, `needs`,
 * `settings` and `body`, and its other `files`, as given, null or an empty list taking the part away, and each left out `now`'s own
 * (`workflow-page-written`).
 */
const workflowAsWritten = (spec: Readonly<Record<string, unknown>>, now: Readonly<Record<string, unknown>> | undefined) => {
  const { description, needs, settings, body, files, ...rest } = spec;
  const kept = (given: unknown, was: unknown) => (given === undefined ? was : given);
  const parts = {
    description: kept(description, now?.description),
    needs: kept(needs, now?.needs),
    settings: kept(settings, now?.settings),
    body: kept(body, now?.body),
    files: kept(files, now?.files),
  };
  const present = Object.entries(parts).filter(
    ([, value]) => value !== undefined && value !== null && !(Array.isArray(value) && value.length === 0),
  );
  return { ...rest, ...Object.fromEntries(present) };
};

/**
 * The spec an object will hold once written: a Factory's parts it names over what it holds, its settings name by name (`proposedOf`); a
 * Skill's with where it is stored; a Workflow's page parts as its apply writes them (`workflowAsWritten`); any other kind's spec whole.
 * @param object The object proposed.
 * @param now The spec the object holds now; undefined where nothing is there.
 */
export const mergedSpec = (object: ProposedObject, now: unknown) => {
  const spec = recordOf(object.spec);
  const was = recordOf(now);
  if (spec === undefined) return object.spec;
  if (object.kind === 'Workflow') return workflowAsWritten(spec, was);
  return object.kind === 'Factory' || object.kind === 'Skill' ? proposedOf(object.kind, now, object.spec) : object.spec;
};

/**
 * A refusal of a definition's file, which its reader makes knowing no object (`WorkflowError`), as the refusal of `object`: its name in the
 * words and its kind and name in `details`, each cause as it was; `later`, the objects written after it (`orderSaid`).
 */
const refusedOf =
  (object: ProposedObject, later: readonly ProposedObject[]) =>
  <A, E, R>(program: Effect.Effect<A, E | Refusal, R>) =>
    Effect.mapError(program, (err) =>
      err instanceof Invalid && err.details?.kind === undefined
        ? new Invalid({
            message: `${labelOf(object)}: ${err.message}${orderSaid(err.details?.causes ?? [], later)}`,
            details: { ...err.details, kind: object.kind, name: object.metadata.name },
          })
        : err,
    );

/**
 * What a refused Workflow is told where its step names an agent that `later`, the objects written after it, makes: the order to give them
 * in; nothing for any other refusal.
 */
const orderSaid = (causes: readonly StatusCause[], later: readonly ProposedObject[]) => {
  const made = later.filter((object) => object.kind === 'Agent' && verbOf(object) === 'create').map(labelOf);
  const unfound = causes.some(({ reason, field }) => reason === 'FieldValueNotFound' && field?.endsWith('.agent'));
  return made.length > 0 && unfound ? ` The objects are written in the order given: give ${made.join(', ')} before it.` : '';
};

/**
 * The change each of `objects` makes (`changeOf`), judged in the order the apply writes them: an Agent as its own write would judge it
 * (`agentProposed`), its removal against the steps as those before it leave them (`workflowProposed`), and a Workflow against the agents as
 * those before it leave them. An undo's Agents are left to its apply, since it puts back what the factory held; a Workflow's steps are left
 * to it by `leftToApply` and, but for a save, while the factory holds an upgrade's resolutions, whose steps the apply judges against the
 * tree the upgrade composes.
 */
const changesJudged = (
  place: ProposalPlace,
  factory: string,
  objects: readonly ProposedObject[],
  { saved, undo }: { readonly saved: boolean; readonly undo: boolean },
) =>
  Effect.scoped(
    Effect.gen(function* () {
      const changes: ProposalChange[] = [];
      const resolving = readResolutions(place.home, factory) !== undefined;
      const agents = undo || !objects.some(({ kind }) => kind === 'Agent') ? undefined : yield* proposedAgents(place, factory);
      for (const [at, object] of objects.entries()) {
        const refused = refusedOf(object, objects.slice(at + 1));
        const judged = saved || (!resolving && !leftToApply(objects, at, undo));
        const change = changeOf(place, factory, object, judged, { earlier: objects.slice(0, at), resolving }).pipe(refused);
        changes.push(yield* agents === undefined || object.kind !== 'Workflow' ? change : agentsFoundUnder(agents, change));
        if (agents !== undefined && object.kind === 'Agent') yield* agentProposed(agents, object).pipe(refused);
        if (agents !== undefined && object.kind === 'Workflow') yield* workflowProposed(agents, place, factory, object);
      }
      return changes;
    }),
  );

/**
 * Refuses (`Invalid`) the removal of a home's files in a list a run's gate answers: anyone who reads the run reads that list, and a file
 * there may hold a secret, so it is proposed by itself, where only who may approve it reads its text.
 */
const homeFilesAlone = (objects: readonly ProposedObject[]) =>
  objects.some(({ kind, spec }) => kind === 'Factory' && recordOf(spec)?.homeFiles !== undefined)
    ? Effect.fail(
        new Invalid({
          message:
            "the removal of a home's files is no item of a run's list, since anyone who reads the run would read their text: propose it by itself.",
          details: { kind: 'Proposal', causes: [{ reason: 'FieldValueNotSupported', field: 'spec.homeFiles' }] },
        }),
      )
    : Effect.void;

/** A spec read for a proposal, refused (`Invalid`) where it is no proposal's: the body as `ProposalCreate` decodes it. */
const specRead = (body: unknown) => {
  const read = Schema.decodeUnknownResult(ProposalCreate)(body);
  return Result.isSuccess(read)
    ? Effect.succeed(read.success)
    : Effect.fail(
        new Invalid({
          details: { kind: 'Proposal', causes: [{ reason: 'FieldValueInvalid', field: 'spec' }] },
          message: `the proposal ${brokenBy(ProposalCreate, body) ?? 'does not read'}: send { "objects": [...], "title": "<one line>", "body"?, "applyAt"? }.`,
        }),
      );
};

/**
 * Who a proposal made by `caller` is proposed by, as its status records it: the user, or the agent with its run and step.
 * @param caller Who proposes.
 */
export const proposedByOf = (caller: ProposalCaller) =>
  caller.kind === 'agent'
    ? { agent: caller.agent, ...(caller.run != null && { run: caller.run }), ...(caller.step != null && { step: caller.step }) }
    : { user: caller.name };

/**
 * The proposal `body` of `caller` in the factory `factory`, judged whole, as the proposal that would be written, with no phase
 * yet, each object sent as edits made whole before any of it is judged. Refused: as `objectsWhole` refuses an edit;
 * a caller that may not propose there (`Forbidden`, `OtherFactory`), the default namespace (`Invalid`), an object no proposal carries
 * (`Invalid`), each object as `changeOf` refuses it, and an Agent as its write would (`changesJudged`). Writes nothing.
 * @param caller Who proposes.
 * @param factory The factory the proposal is in.
 * @param body The proposal as the caller sent it: its objects, title and body.
 * @param place Where the definitions are read and judged.
 * @param saved Whether the proposal is a save (`saveProgram`): its Workflow is always checked when filed, as it is applied against the tree
 * as it is.
 * @param named The name the proposal is made under, where one is fixed (a gate's `<run>-<node>-<item>`); where none, one made from
 * its title as a card's is (`runId`), which is `run-` and its random letters for a title with no letter or digit.
 * @param undo Whether the proposal puts back what a factory held (`undoProgram`).
 */
export const proposalMade = Effect.fn('proposalMade')(function* (
  caller: ProposalCaller,
  factory: string,
  body: unknown,
  place: ProposalPlace,
  saved = false,
  named?: string,
  undo = false,
) {
  if (!mayPropose(caller, factory))
    return yield* Effect.fail(
      new Forbidden({
        details: { kind: 'Proposal', causes: [{ reason: 'OtherFactory', field: 'metadata.namespace' }] },
        message: `a session of ${caller.kind === 'agent' ? (caller.factory ?? 'the store') : 'the person'} proposes in its own factory, not ${factory}: propose there, or ask the person.`,
      }),
    );
  if (factory === DEFAULT_NAMESPACE)
    return yield* Effect.fail(
      new Invalid({
        details: { kind: 'Proposal', causes: [{ reason: 'FieldValueNotSupported', field: 'metadata.namespace' }] },
        message: 'the default namespace holds your own library, which you write yourself: propose in a factory, -n <factory>.',
      }),
    );
  const asked = yield* specRead(body);
  const whole = yield* objectsWhole(place, factory, asked.objects);
  yield* objectsChecked(whole, factory);
  if (named !== undefined) yield* homeFilesAlone(whole);
  const spec = { ...asked, objects: yield* addsFilled(place.home, whole, { gated: named !== undefined, undo }) };
  const changes = yield* changesJudged(place, factory, spec.objects, { saved, undo });
  yield* proposedServersJudged(place, factory, spec.objects);
  const proposal: ProposalMade = {
    apiVersion: API_VERSION,
    kind: 'Proposal',
    metadata: {
      name: named ?? runId(spec.title),
      namespace: factory,
      creationTimestamp: new Date().toISOString(),
      resourceVersion: '',
    },
    spec,
    status: {
      proposedBy: proposedByOf(caller),
      changes,
      widens: changes.some((c) => c.access === 'widens'),
    },
  };
  return proposal;
});

/**
 * The proposal `body` of `caller` in the factory `factory`, judged whole (`proposalMade`) and written, waiting: what it answers.
 * @param caller Who proposes.
 * @param factory The factory the proposal is in.
 * @param body The proposal as the caller sent it: its objects, title and body.
 * @param place Where the definitions are read and judged.
 * @param dryRun Whether to judge only: the proposal is answered as it would be written, and nothing is.
 * @param undo Whether the proposal puts back what a factory held (`undoProgram`).
 */
export const proposeProgram = Effect.fn('proposeProgram')(function* (
  caller: ProposalCaller,
  factory: string,
  body: unknown,
  place: ProposalPlace,
  dryRun = false,
  undo = false,
) {
  const proposal = yield* proposalMade(caller, factory, body, place, false, undefined, undo);
  if (dryRun) return { ...proposal, status: { ...proposal.status, phase: PROPOSAL_INITIAL } } satisfies Proposal;
  return yield* (yield* ProposalDoor).proposals.create(proposal);
});

/**
 * What a refused undo says of a proposal not applied, naming the command that declines it where it waits, else the one that reads it.
 * @param factory The factory the proposal is in.
 * @param name The proposal asked to be undone.
 * @param phase The phase it stands in.
 */
const notAppliedMessage = (factory: string, name: string, phase: keyof typeof PROPOSAL_OFFERS) =>
  PROPOSAL_OFFERS[phase].decline
    ? `${name} has not applied, so there is nothing to undo: decline it, \`nemia proposals decline ${name} -n ${factory}\`.`
    : `${name} is ${phase}, not applied, so there is nothing to undo: see it, \`nemia get proposal ${name} -n ${factory} -o yaml\`.`;

/** The refusal of an undo of a proposal that removed files of its factory's home, naming where their text is kept. */
const goneForGood = (factory: string, name: string, files: readonly string[]) =>
  new Invalid({
    message: `${name} removed ${files.join(', ')} from the home of ${factory}, and no proposal writes a file there. Their text is kept in it: read it there, and propose what it did besides by hand.`,
    details: {
      kind: 'Proposal',
      name,
      causes: [{ reason: 'FieldValueNotSupported', field: 'spec.homeFiles' }],
      remedies: [{ name: 'Read its text', hint: `The proposal ${name} holds each file's text in its status, under before.` }],
    },
  });

/**
 * The undo of the proposal `name` of `factory`, proposed by `caller` as a new proposal: each object it changed put back as `before` holds
 * it, at the version it is served at now, and each object it made removed, a skill put back before what names it and one it made removed
 * after, titled `Undo <name>` where `asked` gives no title. Refused: a
 * proposal not applied (`Conflict`, naming the command that declines or reads it), one that removed files of the home, which no proposal
 * writes (`goneForGood`), and as `proposeProgram` refuses the undo.
 * @param caller Who proposes the undo.
 * @param factory The factory whose proposal is undone.
 * @param name The proposal undone.
 * @param place Where the definitions are judged and applied.
 * @param asked The title and the body of the new proposal, each optional.
 */
export const undoProgram = Effect.fn('undoProgram')(function* (
  caller: ProposalCaller,
  factory: string,
  name: string,
  place: ProposalPlace,
  asked: ProposalUndo = {},
) {
  const door = (yield* ProposalDoor).proposals;
  const applied = yield* door.read(factory, name);
  if (applied === undefined)
    return yield* Effect.fail(
      new NotFound({
        message: `${factory} has no proposal ${name}: list them with nemia get proposals -n ${factory}.`,
        details: { kind: 'Proposal', name },
      }),
    );
  if (!PROPOSAL_OFFERS[applied.status.phase].undo || applied.status.before === undefined)
    return yield* Effect.fail(
      new Conflict({
        message: notAppliedMessage(factory, name, applied.status.phase),
        details: { kind: 'Proposal', name, causes: [{ reason: 'FieldValueInvalid', field: 'status.phase' }] },
      }),
    );
  const before = applied.status.before;
  const gone = applied.spec.objects.flatMap(({ kind, spec }) =>
    kind === 'Factory' ? Object.keys(recordOf(recordOf(spec)?.homeFiles) ?? {}) : [],
  );
  if (gone.length > 0) return yield* Effect.fail(goneForGood(factory, name, gone));
  const objects: ProposedObject[] = [];
  for (const object of applied.spec.objects) {
    const now = yield* currentOf(place, factory, object.kind, object.metadata.name);
    const was = before.find((b) => b.kind === object.kind && b.metadata.name === object.metadata.name);
    const meta = { name: object.metadata.name, ...(now.version !== null && { resourceVersion: now.version }) };
    if (was === undefined) {
      if (now.version !== null) objects.push({ kind: object.kind, metadata: meta, verb: 'delete' });
    } else objects.push({ kind: object.kind, metadata: meta, spec: was.spec, verb: now.version === null ? 'create' : 'update' });
  }
  const order = (object: ProposedObject) => (object.kind !== 'Skill' ? 1 : object.verb === 'delete' ? 2 : 0);
  objects.sort((a, b) => order(a) - order(b));
  return yield* proposeProgram(
    caller,
    factory,
    { objects, title: asked.title ?? `Undo ${name}`, ...(asked.body !== undefined && { body: asked.body }) },
    place,
    false,
    true,
  );
});
