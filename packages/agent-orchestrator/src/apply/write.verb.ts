/**
 * One proposed object written into its factory, through the doors and verbs that already write a factory: a Workflow through the Workflow
 * door at the factory's tree, judged as `nemia apply -f workflow.yaml` judges it (`factoryWriteOf`); an Agent and a Skill through their
 * doors at the tree; a Hire and the Factory's attached workflows through `wire`, judged by `wiringRefusal`; an McpServer, the rules, the
 * instruction and the settings through the Factory door, so a Factory's spec is written through the doors alone. Answers the revision it
 * made: `<resource>/<name>#<n>`, the definition's revision, for a kind the index counts, else `<resource>/<name>`.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Effect } from 'effect';
import {
  RESOURCE_PLURALS,
  settingsMerged,
  type AgentSpec,
  type HireSpec,
  type LibraryAddSpec,
  type ProposedObject,
  type RoleBindingSpec,
  type RoleSpec,
  type SkillSpec,
  type WorkflowWriteSpec,
} from 'objects';
import { tried } from '../runtime-client.ts';
import { Invalid } from '../refusal/refusal.ts';
import { refOf, writeLibraryAdd } from '../library/library.verb.ts';
import { StoreRoot } from '../config/root.store.ts';
import { WorkflowDoor } from '../workflows/workflows.store.ts';
import { factoryWriteOf } from '../workflows/workflows.verb.ts';
import { AgentDoor, type AgentDoorShape } from '../agents/agent-door.store.ts';
import { AgentName, SkillName } from '../agents/agents.model.ts';
import { SkillDoor } from '../skills/skill-door.store.ts';
import { workflowDirAt, workflowPageOf } from '../folder/folder.store.ts';
import { nodeDraftOf } from '../propose/index.ts';
import { definitionRevisionNow, definitionsSwept } from '../definition-index/definition-index.store.ts';
import { FactoryDoor, filedFactory } from '../factory/door/factories.store.ts';
import { FactoryName } from '../factory/factory.model.ts';
import { headersKept, serverGiven } from '../factory/servers/servers.verb.ts';
import { ownAgentRefusal } from '../factory/wiring/own-agent.store.ts';
import { wire } from '../factory/wiring/wire.verb.ts';
import { withoutEntry } from '../factory/wiring/index.ts';
import type { ProposalCaller } from '../caller/index.ts';
import { rulesOfRoleRef } from '../role/role-ref.store.ts';
import { accessGatesJudged } from '../role/role.verb.ts';
import { RoleDoor } from '../role/role.store.ts';
import { rolesAmong } from '../role/tree-access.store.ts';
import { contentNow, skillsHolder, treeDir, type ProposalPlace } from '../propose/current.verb.ts';
import { AGENTS_FOLDER } from '../step/step.ts';
import { treeWiringOf, type Entry } from '../factory/applied/applied.store.ts';
import { fillsOf } from '../factory/factory.ts';
import { gateRolesJudged } from '../workflows/gate-roles.verb.ts';
import { namedServersJudged, namesAlready, objectServersJudged } from '../workflows/named-servers.verb.ts';
import { verbOf } from '../propose/propose.verb.ts';
import { settingsJudged, type SettingsSent } from '../factory/settings/judged.verb.ts';
import { proposedAt } from '../propose/settings.verb.ts';

/** An Agent's spec as the Agent door's draft. */
const agentDraftOf = (name: string, spec: AgentSpec) => ({
  name,
  ...(spec.role !== undefined && { role: spec.role }),
  ...(spec.description !== undefined && { description: spec.description }),
  ...(spec.skills !== undefined && { skills: spec.skills }),
  ...(spec.harnessPrompt !== undefined && { harnessPrompt: spec.harnessPrompt }),
  ...(spec.mcp !== undefined && { mcp: spec.mcp }),
  ...(spec.overridable !== undefined && { overridable: spec.overridable }),
  keys: spec.keys ?? {},
  body: spec.instructions ?? '',
});

/**
 * The content digest of the object `object` names as its files hold it now, which the folder writers compare their write to: the
 * proposal's own version, a revision, was judged fresh before the apply, and the writers read files.
 * @param place Where the proposal is applied.
 * @param factory The factory's name.
 * @param object The object the proposal writes.
 */
const digestNow = (place: ProposalPlace, factory: string, object: ProposedObject) =>
  Effect.map(contentNow(place, factory, object.kind, object.metadata.name), (now) => now.version ?? undefined);

/**
 * The revision a write of the factory's definition made: the index swept, then the revision the definition stands at.
 * @param kind What the definition is.
 * @param factory The factory it is written in, the namespace it is served in.
 * @param object The object the proposal writes.
 */
const counted = (kind: 'Agent' | 'Skill' | 'Workflow', factory: string, object: ProposedObject) =>
  Effect.flatMap(definitionsSwept(), () =>
    Effect.map(
      definitionRevisionNow(kind, factory, object.metadata.name),
      (n) => `${RESOURCE_PLURALS[object.kind]}/${object.metadata.name}#${n}`,
    ),
  );

/** The revision of a kind the index does not count. */
const uncounted = (object: ProposedObject) => `${RESOURCE_PLURALS[object.kind]}/${object.metadata.name}`;

/** The agents' folder of a factory's tree, `workflows/agents/`, as its files' paths in the tree begin. */
const TREE_AGENTS = `workflows/${AGENTS_FOLDER}/`;

/**
 * `program` with the Agent door it is given finding a workflow's agents in the tree `against` rather than in the factory's (`found`): its
 * agents' folder, each agent's file and the files beside it, written into a folder of its own for the program's span and
 * removed after it, where a workflow beside it would look first; the places after it as they were. The door's other methods, the version
 * a write is judged at and answers among them, still read the factory's tree. `program` as it is where no tree is given.
 */
const agentsFoundIn = <A, E, R>(against: readonly Entry[] | undefined, program: Effect.Effect<A, E, R>) =>
  against === undefined
    ? program
    : Effect.scoped(
        Effect.gen(function* () {
          const root = yield* Effect.acquireRelease(
            Effect.sync(() => fs.mkdtempSync(path.join(os.tmpdir(), 'nemia-composed-'))),
            (dir) => Effect.sync(() => fs.rmSync(dir, { recursive: true, force: true })),
          );
          const folder = path.join(root, 'workflows', AGENTS_FOLDER);
          fs.mkdirSync(folder, { recursive: true });
          for (const entry of against) {
            const file = entry.path.slice(TREE_AGENTS.length);
            if (entry.path.startsWith(TREE_AGENTS) && file.length > 0 && !file.includes('/'))
              fs.writeFileSync(path.join(folder, file), entry.bytes);
          }
          const door = yield* AgentDoor;
          const composed: AgentDoorShape = {
            ...door,
            agents: {
              ...door.agents,
              found: ({ dir, places }) => door.agents.found({ dir: path.join(root, 'workflows', path.basename(dir)), places }),
            },
          };
          return yield* Effect.provideService(program, AgentDoor, composed);
        }),
      );

/**
 * What a write of a proposal's object is judged by beside the store: the tree whose agents a Workflow is judged against (`against`; absent,
 * the factory's tree), the Roles the same proposal writes (`beside`), and who approved it (`approver`), whom a write of access is judged
 * for; absent where nobody is known, who holds no gate's role; and every object the proposal carries (`together`), whose servers and
 * steps count as written (`objectServersJudged`); and whether it resolves an upgrade's
 * conflicts (`resolving`), where a server an object names already is not judged (`namesAlready`).
 */
export type WriteGiven = {
  readonly against?: readonly Entry[] | undefined;
  readonly beside?: readonly RoleSpec[];
  readonly approver?: ProposalCaller | undefined;
  readonly together?: readonly ProposedObject[];
  readonly resolving?: boolean;
};

/**
 * A Workflow of the factory's tree written or removed. Its page, WORKFLOW.md, is written as the api's write writes it
 * (`workflowPageOf`): each of its
 * `description`, `needs` and `body` as given and each left out kept, so a Workflow read as served and proposed back writes it byte
 * for byte. A spec that gives `files` gives the whole set of the folder's other
 * text files, so one it leaves out is removed (`whole`); one that gives none leaves them as they are. Its steps are judged against the
 * agents, the hires and the roles of `against` where it is given (`agentsFoundIn`, the wiring its `factory.json` holds, `rolesAmong`),
 * the tree an upgrade composes, else against the factory's tree, its hires and its roles.
 */
const workflowWritten = (
  place: ProposalPlace,
  factory: string,
  object: ProposedObject,
  { against, beside, together, resolving }: WriteGiven,
) =>
  Effect.gen(function* () {
    const name = object.metadata.name;
    const holder = yield* treeDir(place.home, factory, 'workflows');
    const dir = yield* tried(() => workflowDirAt(path.join(holder, name)));
    const written = yield* factoryWriteOf(place.home, factory, name);
    const { places } = written;
    const composed = against === undefined ? undefined : treeWiringOf(against);
    const fills =
      composed !== undefined && 'wiring' in composed ? { ...written.fills, agents: fillsOf(composed.wiring.hires, name) } : written.fills;
    const door = (yield* WorkflowDoor).workflows;
    if (verbOf(object) === 'delete') {
      yield* door.remove(dir, yield* digestNow(place, factory, object), [], places);
      return uncounted(object);
    }
    const spec = object.spec as WorkflowWriteSpec;
    const page = workflowPageOf(dir, spec);
    yield* gateRolesJudged(factory, name, spec.nodes, beside, against && rolesAmong(against));
    const steps = spec.nodes.map(nodeDraftOf);
    const already = resolving !== true ? [] : yield* namesAlready(factory, object);
    yield* agentsFoundIn(against, namedServersJudged(factory, { name, dir, steps, places, fills }, { objects: together ?? [], already }));
    yield* agentsFoundIn(
      against,
      door.write(
        dir,
        {
          steps,
          ...(page !== undefined && { page }),
          ...(spec.files !== undefined && { files: spec.files, whole: true }),
        },
        yield* digestNow(place, factory, object),
        places,
        fills,
      ),
    );
    return yield* counted('Workflow', factory, object);
  });

/**
 * The Agent door's write of the agent `object` in the factory's tree, the files its spec carries beside it; under
 * `dryRun` every check of the door is made and nothing is written.
 */
const agentWrite = (place: ProposalPlace, factory: string, object: ProposedObject, dryRun: boolean) =>
  Effect.gen(function* () {
    const dir = yield* treeDir(place.home, factory, 'agents');
    const name = AgentName.read(object.metadata.name);
    const spec = object.spec as AgentSpec;
    return yield* (yield* AgentDoor).agents.write(name, agentDraftOf(name, spec), yield* digestNow(place, factory, object), {
      dir,
      anywhere: true,
      beside: { output: spec.output, view: spec.view, gateView: spec.gateView },
      ...(dryRun && { dryRun }),
    });
  });

/**
 * The agent `object` as the apply of its proposal would leave it in the factory's tree, checked as that apply checks it and nothing
 * written: what the Agent door's dry-run write answers, refused as the write would be.
 * @param place Where the definitions are read.
 * @param factory The factory whose tree holds the agent.
 * @param object The Agent as a proposal carries it.
 */
export const agentWouldBe = (place: ProposalPlace, factory: string, object: ProposedObject) => agentWrite(place, factory, object, true);

/** An Agent of the factory's tree written or removed, the files its spec carries written beside it. */
const agentWritten = (place: ProposalPlace, factory: string, object: ProposedObject) =>
  Effect.gen(function* () {
    if (verbOf(object) === 'delete') {
      const dir = yield* treeDir(place.home, factory, 'agents');
      const name = AgentName.read(object.metadata.name);
      yield* (yield* AgentDoor).agents.remove(name, yield* digestNow(place, factory, object), { dir, anywhere: true });
      return uncounted(object);
    }
    yield* agentWrite(place, factory, object, false);
    return yield* counted('Agent', factory, object);
  });

/**
 * A Skill of the factory's tree or its home written. A spec that gives `files` gives the whole set of the folder's other text files,
 * so one it leaves out is removed; one that gives none leaves them as they are; a file that is not text is never touched.
 */
const skillWritten = (place: ProposalPlace, factory: string, object: ProposedObject) =>
  Effect.gen(function* () {
    const at = yield* skillsHolder(place.home, factory, object.metadata.name);
    const { files, ...spec } = object.spec as SkillSpec;
    yield* (yield* SkillDoor).skills.write(
      SkillName.read(object.metadata.name),
      { name: object.metadata.name, ...spec, ...(files !== undefined && { files }) },
      yield* digestNow(place, factory, object),
      at,
      { anywhere: true },
    );
    return yield* counted('Skill', factory, object);
  });

/** A Hire written: the agent hired into its step, or the step's hire taken back where it names none or is removed. */
const hireWritten = (place: ProposalPlace, factory: string, object: ProposedObject) =>
  Effect.gen(function* () {
    const spec = object.spec as HireSpec | undefined;
    const [workflow = '', ...rest] = object.metadata.name.split('.');
    const step = `${spec?.workflow ?? workflow}/${spec?.step ?? rest.join('.')}`;
    if (verbOf(object) === 'delete' || spec?.agent === undefined) yield* wire(factory, { verb: 'fire', step });
    else yield* wire(factory, { verb: 'hire', step, agent: spec.agent }, (f) => ownAgentRefusal(place.home, f, step));
    return uncounted(object);
  });

/** An McpServer recorded as a direct write records one (`serverGiven`, `headersKept`), or taken back where it is removed. */
const serverWritten = (factory: string, object: ProposedObject) =>
  Effect.gen(function* () {
    const door = (yield* FactoryDoor).servers;
    const name = FactoryName.read(factory);
    const servers = yield* door.read(name);
    const server = object.metadata.name;
    const now =
      verbOf(object) === 'delete'
        ? withoutEntry(servers, server)
        : { ...servers, [server]: yield* tried(() => headersKept(serverGiven(server, object.spec), servers[server], server)) };
    yield* door.write(name, now);
    return uncounted(object);
  });

/**
 * A LibraryAdd written: the library item added to the factory, a local server as it was approved and not as the library holds it by now, or
 * its add taken off where it is removed.
 */
const libraryAddWritten = (factory: string, object: ProposedObject) =>
  Effect.gen(function* () {
    const home = yield* StoreRoot;
    const spec = object.spec as LibraryAddSpec | undefined;
    const ref = spec ?? refOf(object.metadata.name);
    if (ref === undefined)
      return yield* Effect.fail(
        new Invalid({
          details: { kind: 'LibraryAdd', name: object.metadata.name, causes: [{ reason: 'FieldValueInvalid', field: 'metadata.name' }] },
          message: `${object.metadata.name} is no add: name it <kind>.<name>, its kind Agent or McpServer.`,
        }),
      );
    yield* writeLibraryAdd(
      home,
      factory,
      verbOf(object) === 'delete' ? 'remove' : 'add',
      { kind: ref.kind, name: ref.name },
      { approved: { server: spec?.server } },
    );
    return uncounted(object);
  });

/**
 * A Role or a RoleBinding of the factory written or removed through the Role door. The approval already judged who may; what the object
 * does to a gate that names a role is judged again as it is written (`accessGatesJudged`), since a role may have been given a gate
 * meanwhile.
 */
const accessWritten = (factory: string, object: ProposedObject, approver: ProposalCaller | undefined) =>
  Effect.gen(function* () {
    const door = yield* RoleDoor;
    const { name } = object.metadata;
    const kind = object.kind === 'Role' ? 'Role' : 'RoleBinding';
    const rules =
      verbOf(object) === 'delete'
        ? []
        : kind === 'Role'
          ? (object.spec as RoleSpec).rules
          : ((yield* rulesOfRoleRef(door, factory, (object.spec as RoleBindingSpec).roleRef)) ?? []);
    yield* accessGatesJudged(approver ?? null, factory, { kind, name, rules });
    const collection = object.kind === 'Role' ? door.roles : door.bindings;
    if (verbOf(object) === 'delete') yield* collection.remove(factory, object.metadata.name, 'user');
    else {
      const record = { namespace: factory, name: object.metadata.name, since: new Date().toISOString(), origin: 'user' } as const;
      if (object.kind === 'Role') yield* door.roles.write({ ...record, spec: object.spec as RoleSpec });
      else yield* door.bindings.write({ ...record, spec: object.spec as RoleBindingSpec });
    }
    return uncounted(object);
  });

/**
 * The Factory's attached workflows, rules, instruction and settings, each the proposal names, written through the Factory door. The
 * settings are judged first (`settingsJudged`), so ones the factory no longer takes leave the rest unwritten, and are written name by name
 * over the record as it then stands.
 */
const factoryWritten = (place: ProposalPlace, factory: string, object: ProposedObject) =>
  Effect.gen(function* () {
    const spec = object.spec as { workflows?: readonly string[]; rules?: string; instruction?: string; settings?: SettingsSent };
    const door = yield* FactoryDoor;
    if (spec.settings !== undefined)
      yield* settingsJudged(place.home, yield* filedFactory(factory, 'upgrade'), spec.settings, proposedAt(factory));
    if (spec.workflows !== undefined) {
      const was = (yield* filedFactory(factory, 'attach')).workflows;
      for (const workflow of spec.workflows.filter((w) => !was.includes(w))) yield* wire(factory, { verb: 'attach', workflow });
      for (const workflow of was.filter((w) => !spec.workflows?.includes(w))) yield* wire(factory, { verb: 'detach', workflow });
    }
    if (spec.rules !== undefined) yield* door.rules.write(FactoryName.read(factory), spec.rules);
    if (spec.instruction !== undefined) yield* door.instruction.write(FactoryName.read(factory), spec.instruction);
    if (spec.settings !== undefined) {
      const { settings: held, ...rest } = yield* filedFactory(factory, 'upgrade');
      const settings: NonNullable<typeof held> = settingsMerged(held, spec.settings);
      yield* door.factories.rewrite({ ...rest, ...(Object.keys(settings).length > 0 && { settings }) });
    }
    return uncounted(object);
  });

/**
 * `object` written into the factory `factory`: the revision it made. Refused as the door or the verb that writes it refuses. A Workflow
 * is judged against the agents of `against`, where it is given: the tree the upgrade a resolution resolves composes.
 * @param place Where the proposal is read and applied: the store's root.
 * @param factory The factory's name.
 * @param object The object the proposal names, written by its kind: a workflow, an agent, a skill, a hire, a server or the factory.
 * @param given What the write is judged by beside the store: `WriteGiven`.
 */
export const objectWritten = (place: ProposalPlace, factory: string, object: ProposedObject, given: WriteGiven = {}) => {
  const written = (() => {
    switch (object.kind) {
      case 'Workflow':
        return workflowWritten(place, factory, object, given);
      case 'Agent':
        return agentWritten(place, factory, object);
      case 'Skill':
        return skillWritten(place, factory, object);
      case 'Hire':
        return hireWritten(place, factory, object);
      case 'McpServer':
        return serverWritten(factory, object);
      case 'Factory':
        return factoryWritten(place, factory, object);
      case 'LibraryAdd':
        return libraryAddWritten(factory, object);
      case 'Role':
      case 'RoleBinding':
        return accessWritten(factory, object, given.approver);
    }
  })();
  const servers = Effect.flatMap(given.resolving !== true ? Effect.succeed([]) : namesAlready(factory, object), (already) =>
    objectServersJudged(factory, object, { objects: given.together ?? [object], already }),
  );
  const judged = Effect.andThen(servers, written);
  return Effect.provideService(judged, StoreRoot, place.home);
};
