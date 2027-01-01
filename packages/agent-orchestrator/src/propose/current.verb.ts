/**
 * What a proposed object is now, in its factory: the `resourceVersion` it is served at (null where nothing is at its name) and its spec
 * as a proposal carries it, so a proposal's changes, their access and its stale check are read the one way, and an undo proposes the
 * spec it read. A factory's Workflows, Agents and Skills are its tree's (`<tree>/workflows`, and its `agents/` and `skills/`; a Skill
 * its home holds, the home's), read through the Workflow, Agent and Skill doors — an Agent with the files its keys name beside it
 * (`agentSpecOf`), a Skill with its folder's other text files (`skillSpecOf`); its Hires, McpServers and the Factory itself are read as
 * the objects the api serves (`hireObject`, `mcpServerObject`, `factoryObject`), their versions those objects'.
 */
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { type ProposableKind, type ProposedObject, RESOURCE_PLURALS, type WorkflowWriteSpec } from 'objects';
import { tried } from '../runtime-client.ts';
import { Conflict, Invalid, NotFound, type Refusal } from '../refusal/refusal.ts';
import { notThereFixes, readAgainFixes } from '../fixes/index.ts';
import { factoryAdds, libraryAddObject, refOf } from '../library/library.verb.ts';
import { sameAdd } from '../library/library.ts';
import { roleBindingGet, roleGet } from '../role/role.verb.ts';
import { WorkflowDoor } from '../workflows/workflows.store.ts';
import { factoryWriteOf } from '../workflows/workflows.verb.ts';
import { AgentDoor } from '../agents/agent-door.store.ts';
import { AgentName, SkillName } from '../agents/agents.model.ts';
import { SkillDoor } from '../skills/skill-door.store.ts';
import { workflowDirAt, workflowPageOf } from '../folder/folder.store.ts';
import { AGENTS_FOLDER, HOME_FOLDER, SKILLS_FOLDER, WorkflowError } from '../step/step.ts';
import { homeSkillsOf } from '../skills/read.store.ts';
import { nodeDraftOf, workflowSpecOf } from './workflow-spec.ts';
import { agentSpecOf } from './agent-spec.ts';
import { skillSpecOf } from './skill-spec.ts';
import { textIn } from '../folder/folder.ts';
import { stepFilesOf } from '../folder/write.store.ts';
import { FactoryDoor, factoryOrNone, templatedOf } from '../factory/door/factories.store.ts';
import { FactoryName, isDefaultFactory } from '../factory/factory.model.ts';
import { factoryObject } from '../factory/object/factory.verb.ts';
import { hireObject } from '../factory/object/hire.verb.ts';
import { mcpServerObject } from '../factory/object/mcp-server.verb.ts';
import { StoreRoot } from '../config/root.store.ts';
import { unownedHomeTexts } from '../factory/home/home.store.ts';
import { kindRevisions } from '../list-watch/kind-revisions.verb.ts';
import { definitionsSwept } from '../definition-index/definition-index.store.ts';

/** Where a proposal is read and applied: the store's root, whose factories say their own repositories. */
export type ProposalPlace = { readonly home: string };

/** An object as it is now: the version it is served at, null where nothing is at its name, and its spec where something is. */
export type Current = { readonly version: string | null; readonly spec?: unknown; readonly specVersion?: number };

/**
 * Whether a proposal read the object at a version a write still follows: the version served now, or one between the revision of its
 * spec's records and the version served now, where only what its status reads moved since; a version past the one served is never
 * one read.
 * @param now The object as it is now.
 * @param read The `resourceVersion` the proposal read it at, none where it names none.
 */
export const readFresh = (now: Current, read: string | undefined) =>
  now.version === read ||
  (now.specVersion !== undefined &&
    now.version !== null &&
    read !== undefined &&
    /^\d+$/.test(read) &&
    Number(read) >= now.specVersion &&
    Number(read) <= Number(now.version));

/**
 * Why a change or a removal of `object` finds nothing to act on, or undefined where it does: nothing is at its name (`NotFound`), or it
 * was read at a version no longer served (`Conflict`, `readFresh`).
 * @param factory The factory the proposal is in.
 * @param object The object proposed, at the version it was read at.
 * @param verb What the proposal does to it, as the refusal says it.
 * @param now The object as it is now.
 */
export const thereRefusal = (
  factory: string,
  object: Pick<ProposedObject, 'kind' | 'metadata'>,
  verb: 'update' | 'delete',
  now: Current,
) => {
  const { kind } = object;
  const { name, resourceVersion } = object.metadata;
  if (now.version === null)
    return new NotFound({
      details: { kind, name, remedies: notThereFixes(RESOURCE_PLURALS[kind], factory) },
      message: `${kind} ${name} is not there to ${verb}.`,
    });
  if (readFresh(now, resourceVersion)) return undefined;
  return new Conflict({
    details: {
      kind,
      name,
      causes: [{ reason: 'FieldValueInvalid', field: 'metadata.resourceVersion' }],
      remedies: readAgainFixes(RESOURCE_PLURALS[kind], name, factory),
    },
    message: `${kind} ${name} was read at ${resourceVersion ?? 'none'} and is now at ${now.version}: read it again, and file the proposal again on what it holds now.`,
  });
};

/** Nothing at the name. */
const NONE: Current = { version: null };

/**
 * The folder of a factory's tree that holds `what`: its workflows, or the agents or skills beside them. Refused, `Invalid`, for a factory
 * made from no template, which has no tree a proposal writes: its definitions are its repositories' and the person's library's.
 * @param home The store's root folder.
 * @param factory The factory's name.
 * @param what Which folder of the tree: its workflows, its agents or its skills.
 */
export const treeDir = Effect.fn('treeDir')(function* (home: string, factory: string, what: 'workflows' | 'agents' | 'skills') {
  const filed = yield* factoryOrNone(factory).pipe(Effect.provideService(StoreRoot, home));
  if (filed?.tree === undefined)
    return yield* Effect.fail(
      new Invalid({
        details: { kind: 'Proposal', causes: [{ reason: 'FieldValueNotSupported', field: 'metadata.namespace' }] },
        message:
          `nemia propose: the factory ${factory} is made from no template, so it has no tree a proposal writes: its ${what} are its ` +
          "repositories', changed there, and your library's, which the person writes (`nemia apply -f workflow.yaml`, " +
          '`nemia apply -f agent.yaml`, `nemia apply -f skill.yaml`). Nothing was proposed.',
      }),
    );
  const { tree } = yield* templatedOf(factory, 'nemia propose').pipe(Effect.provideService(StoreRoot, home));
  const workflows = path.join(tree, 'workflows');
  return what === 'workflows' ? workflows : path.join(workflows, what === 'agents' ? AGENTS_FOLDER : SKILLS_FOLDER);
});

/**
 * The folder of skills of a factory's home, from `tree`, the folder of skills of its tree.
 * @param tree The factory's own skills folder, as `treeDir` answers it.
 */
export const homeSkillsBeside = (tree: string) => homeSkillsOf(path.join(path.dirname(path.dirname(tree)), HOME_FOLDER));

/**
 * The folder of skills that holds the Skill `name` of a factory: its home's where the home holds it (the folder the factory serves it
 * from), else its tree's, where a Skill is created. Refused as `treeDir` refuses.
 * @param home The store's root folder.
 * @param factory The factory's name.
 * @param name The Skill's name.
 */
export const skillsHolder = Effect.fn('skillsHolder')(function* (home: string, factory: string, name: string) {
  const tree = yield* treeDir(home, factory, 'skills');
  const homed = homeSkillsBeside(tree);
  const there = yield* (yield* SkillDoor).skills.there(SkillName.read(name), homed);
  return there.kind === 'held' ? homed : tree;
});

/** A failure of a read that says nothing is there (`NotFound`) as nothing at the name; any other refusal as it was. */
const orNone = <A, R>(read: Effect.Effect<A, Refusal, R>, current: (a: A) => Current) =>
  read.pipe(
    Effect.map(current),
    Effect.catch((err) => (err._tag === 'NotFound' ? Effect.succeed(NONE) : Effect.fail(err))),
  );

/**
 * The text files directly in a workflow's folder, each by its name: what its spec is read from (`workflowSpecAt`) and its edits are made
 * on.
 * @param dir The workflow's folder.
 */
export const folderTexts = (dir: string) =>
  fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((e) => e.isFile())
    .flatMap((e) => {
      const text = textIn(fs.readFileSync(path.join(dir, e.name)));
      return text === null ? [] : [{ name: e.name, text }];
    });

/**
 * A workflow folder's spec as its files write it, the one reader of it: each step's keys and body, by file name, its page,
 * WORKFLOW.md, as `description`, `needs` and `body` — so an undo that writes this spec back writes the page byte for byte — and its
 * other text files. A file that is not text, or not directly in it, a Workflow's spec does not carry. What the api serves as a Workflow's
 * `spec`, and what a proposal's stale check and access read, so a spec read and proposed back changes nothing.
 * @param dir The workflow's folder.
 */
export const workflowSpecAt = (dir: string) => workflowSpecOf(folderTexts(dir));

/**
 * The step files the Workflow `name` of the factory's tree would hold once `steps` are written over it, each by its step's name: each as
 * its write would write it (`stepFilesOf`), against the
 * agents the write finds in the places it is judged in (`factoryWriteOf`), its agent's denies and the agent its factory hires into
 * it left to them. Where `judged`,
 * first the Workflow door's own write is run as a dry run, the check a write of the library and an apply run, against the folder's
 * version now, the places and the hires of the factory: a step with problems is refused (`Invalid`, a positioned cause for each)
 * before a proposal of it is filed. Where they are not `judged`, since the apply judges them against what is not there yet
 * (`changesJudged`, `propose.verb.ts`), a step that does not render is left as it was sent (undefined). The agents are those the Agent
 * door it is given finds, a proposal's own among them (`agentsFoundUnder`).
 * @param place Where the factory's tree is.
 * @param factory The factory's name.
 * @param name The Workflow's name.
 * @param spec The Workflow proposed, each step as its keys and note or as its whole file.
 * @param judged Whether the door's check is run now: false where the steps are left to the apply.
 */
export const workflowFilesWritten = (place: ProposalPlace, factory: string, name: string, spec: WorkflowWriteSpec, judged: boolean) =>
  Effect.gen(function* () {
    const holder = yield* treeDir(place.home, factory, 'workflows');
    const dir = yield* tried(() => workflowDirAt(path.join(holder, name)));
    const { places, fills } = yield* factoryWriteOf(place.home, factory, name);
    const steps = spec.nodes.map(nodeDraftOf);
    if (judged) {
      const door = (yield* WorkflowDoor).workflows;
      const there = yield* door.there(dir, places);
      const page = workflowPageOf(dir, spec);
      yield* door.write(
        dir,
        {
          steps,
          dryRun: true,
          ...(page !== undefined && { page }),
          ...(spec.files !== undefined && { files: spec.files, whole: true }),
        },
        there.kind === 'folder' ? there.version : undefined,
        places,
        fills,
      );
    }
    const agents = yield* (yield* AgentDoor).agents.found({ dir, places });
    return judged ? stepFilesOf(steps, agents, fills) : renderedOrNone(() => stepFilesOf(steps, agents, fills));
  });

/**
 * The steps of the Workflow `name` as its folder would read them once written (`workflowFilesWritten`), in the shape `currentOf` reads a
 * folder in (`workflowSpecOf`), so a Workflow sent as the api serves it, its steps resolved, reads as the folder it would leave.
 * @param place Where the factory's tree is.
 * @param factory The factory's name.
 * @param name The Workflow's name.
 * @param spec The Workflow proposed, each step as its keys and note or as its whole file.
 * @param judged Whether the door's check is run now: false where the steps are left to the apply.
 */
export const workflowStepsWritten = (place: ProposalPlace, factory: string, name: string, spec: WorkflowWriteSpec, judged: boolean) =>
  Effect.map(workflowFilesWritten(place, factory, name, spec, judged), (files) =>
    files === undefined ? undefined : workflowSpecOf(files.map(([step, text]) => ({ name: `${step}.md`, text }))).nodes,
  );

/** What `render` answers, or undefined where it refuses a step (`WorkflowError`); anything else it throws, thrown. */
const renderedOrNone = <A>(render: () => A) => {
  try {
    return render();
  } catch (err) {
    if (err instanceof WorkflowError) return undefined;
    throw err;
  }
};

/** The values of `held` at the names `asked` gives, null for one it holds no value of. */
const atNames = (held: Readonly<Record<string, unknown>>, asked: Readonly<Record<string, unknown>>) =>
  Object.fromEntries(Object.keys(asked).map((key) => [key, Object.hasOwn(held, key) ? held[key] : null]));

/** The parts of a Factory a proposal changes name by name, each left out of what it is read as where the proposal names none. */
type ByName = { readonly settings?: Readonly<Record<string, unknown>>; readonly homeFiles?: Readonly<Record<string, unknown>> };

/**
 * A Factory's parts `now` as a proposal that sends `sent` reads them: its settings and its home's files cut to the names `sent` gives,
 * null for one the factory holds no value of, and left out where `sent` gives none, so an undo puts back those settings alone and a
 * proposal keeps the text of the files it removes alone.
 */
const settingsAsSent = (now: unknown, sent: unknown) => {
  if (now === undefined) return now;
  const { settings = {}, homeFiles = {}, ...parts } = (now ?? {}) as ByName;
  const asked = (sent ?? {}) as ByName;
  return {
    ...parts,
    ...(asked.settings !== undefined && { settings: atNames(settings, asked.settings) }),
    ...(asked.homeFiles !== undefined && { homeFiles: atNames(homeFiles, asked.homeFiles) }),
  };
};

/**
 * A Workflow's spec `now` as a proposal that sends `sent` reads it: each step `sent` gives as its whole file read as the file it is on
 * disk now, the rest as they are, so a proposal's diff, its counted lines and the `before` an undo puts back compare file with file.
 * A Factory's with the settings `sent` names alone (`settingsAsSent`). Any other kind's spec, and a Workflow sent with no step as a file,
 * as it is.
 * @param place Where the factory's tree is.
 * @param factory The factory's name.
 * @param kind The kind of the object.
 * @param name The object's name.
 * @param now The spec the object holds now.
 * @param sent The spec the proposal sends.
 */
export const asSent = (place: ProposalPlace, factory: string, kind: ProposableKind, name: string, now: unknown, sent: unknown) =>
  Effect.gen(function* () {
    if (kind === 'Factory') return settingsAsSent(now, sent);
    const held = typeof now === 'object' && now !== null ? (now as { nodes?: readonly { name: string }[] }) : undefined;
    const given = typeof sent === 'object' && sent !== null ? (sent as { nodes?: readonly object[] }) : undefined;
    if (kind !== 'Workflow' || !Array.isArray(held?.nodes) || !Array.isArray(given?.nodes)) return now;
    const files = new Set(given.nodes.flatMap((node) => ('file' in node && 'name' in node ? [String(node.name)] : [])));
    if (files.size === 0) return now;
    const holder = yield* treeDir(place.home, factory, 'workflows');
    const dir = yield* tried(() => workflowDirAt(path.join(holder, name)));
    const nodes = held.nodes.map((node) => {
      if (!files.has(node.name)) return node;
      const at = path.join(dir, `${node.name}.md`);
      const text = fs.existsSync(at) ? textIn(fs.readFileSync(at)) : null;
      return text === null ? node : { name: node.name, file: text };
    });
    return { ...held, nodes };
  });

/**
 * The Workflow `name` of the factory's tree, now: its version read in the places its write is judged in (`factoryWriteOf`), the factory's
 * repository among them, so a proposal is pinned to the version its apply writes over, a skill a step adds from that repository counted.
 */
const workflowNow = (place: ProposalPlace, factory: string, name: string) =>
  Effect.gen(function* () {
    const holder = yield* treeDir(place.home, factory, 'workflows');
    const dir = yield* tried(() => workflowDirAt(path.join(holder, name)));
    const { places } = yield* factoryWriteOf(place.home, factory, name);
    const there = yield* (yield* WorkflowDoor).workflows.there(dir, places);
    return there.kind === 'folder' ? { version: there.version, spec: yield* tried(() => workflowSpecAt(dir)) } : NONE;
  });

/**
 * The Agent `name` of the factory's tree, now: its spec with the files its keys name, read beside it, where it reads; its
 * version alone, with no spec, where its files are there but no longer read (`Invalid`) — a result schema whose shape a release of
 * Nemia renamed — so a proposal that writes it whole, an upgrade's resolution among them, is judged by what it writes, never refused for
 * what the tree held.
 */
const agentNow = (place: ProposalPlace, factory: string, name: string) =>
  Effect.gen(function* () {
    const dir = yield* treeDir(place.home, factory, 'agents');
    const door = (yield* AgentDoor).agents;
    const there = yield* door.there(AgentName.read(name), { dir });
    if (there.kind !== 'held') return NONE;
    const a = yield* door.read(AgentName.read(name), { dir }).pipe(Effect.catchTag('Invalid', () => Effect.succeed(undefined)));
    if (a === undefined) return { version: there.version } satisfies Current;
    return { version: there.version, spec: agentSpecOf(a) };
  });

/** The Skill `name` of the factory's tree or its home, now: its SKILL.md, its folder's other text files and, in the home, that it is. */
const skillNow = (place: ProposalPlace, factory: string, name: string) =>
  Effect.gen(function* () {
    const at = yield* skillsHolder(place.home, factory, name);
    const door = (yield* SkillDoor).skills;
    const there = yield* door.there(SkillName.read(name), at);
    if (there.kind !== 'held') return NONE;
    const page = yield* door.read(SkillName.read(name), at);
    const others = yield* door.others(SkillName.read(name), at);
    const inHome = at === homeSkillsBeside(yield* treeDir(place.home, factory, 'skills'));
    const spec = skillSpecOf(name, page.text, others, page.preload);
    return { version: there.version, spec: inHome ? { ...spec, storedIn: 'home' } : spec };
  });

/** `object`'s version and spec as a `Current`, from a served object. */
const servedNow = (object: { metadata: { resourceVersion: string }; spec: unknown }) => ({
  version: object.metadata.resourceVersion,
  spec: object.spec,
});

/**
 * The Factory's proposable parts now: its attached workflows, its rules, its instruction, the settings it holds and the text of each file
 * of its home nobody owns; its version the
 * served object's, which digests its rules and its instruction beside its spec and status, so an edit of any of them makes a proposal
 * read before it stale.
 */
const factoryNow = (place: ProposalPlace, factory: string) =>
  orNone(factoryObject(place.home, factory), servedNow).pipe(
    Effect.flatMap((served) =>
      served.version === null
        ? Effect.succeed(NONE)
        : Effect.gen(function* () {
            const door = yield* FactoryDoor;
            const named = FactoryName.read(factory);
            const rules = yield* door.rules.read(named);
            const record = yield* door.factories.read(named);
            const instruction = (yield* door.instruction.read(named)).words;
            const homeFiles = yield* tried(() => unownedHomeTexts(isDefaultFactory(record) ? undefined : record.tree));
            return {
              version: served.version,
              spec: {
                workflows: isDefaultFactory(record) ? [] : [...record.workflows],
                ...(rules.words !== null && { rules: rules.words }),
                ...(instruction !== null && { instruction }),
                ...(!isDefaultFactory(record) && record.settings !== undefined && { settings: { ...record.settings } }),
                ...(Object.keys(homeFiles).length > 0 && { homeFiles }),
              },
            };
          }),
    ),
  );

/**
 * The object of `kind` named `name` in the factory `factory`, now: its version and spec, or nothing there. Refused as the read refuses: a
 * factory with no tree for a Workflow, an Agent or a Skill (`Invalid`), one not rendered yet (`Conflict`).
 * @param place Where the proposal is read: the store's root.
 * @param factory The factory's name.
 * @param kind The kind of the object.
 * @param name The object's name; for a Factory, the factory's own.
 */
export const contentNow = (place: ProposalPlace, factory: string, kind: ProposableKind, name: string) => {
  switch (kind) {
    case 'Workflow':
      return workflowNow(place, factory, name);
    case 'Agent':
      return agentNow(place, factory, name);
    case 'Skill':
      return skillNow(place, factory, name);
    case 'Hire':
      return orNone(hireObject(place.home, factory, name), servedNow);
    case 'McpServer':
      return orNone(mcpServerObject(place.home, factory, name, 'recorded'), servedNow);
    case 'LibraryAdd':
      return Effect.gen(function* () {
        const ref = refOf(name);
        const { adds, recorded } = yield* factoryAdds(place.home, factory);
        const add = ref === undefined ? undefined : adds.find((a) => sameAdd(a, ref));
        return add === undefined ? NONE : servedNow(yield* libraryAddObject(place.home, factory, add, recorded));
      });
    case 'Role':
      return orNone(Effect.provideService(roleGet(factory, name), StoreRoot, place.home), servedNow);
    case 'RoleBinding':
      return orNone(Effect.provideService(roleBindingGet(factory, name), StoreRoot, place.home), servedNow);
    case 'Factory':
      return name === factory
        ? factoryNow(place, factory)
        : Effect.fail(
            new Invalid({
              message: `a proposal in ${factory} changes the Factory ${factory} alone, not ${name}: name it ${factory}.`,
              details: { kind: 'Proposal', causes: [{ reason: 'FieldValueInvalid', field: `spec.objects[Factory/${name}]` }] },
            }),
          );
  }
};

/**
 * The object of `kind` named `name` in the factory `factory` as it is now, its version the revision it is served at (the keyspace's), the
 * definitions numbered first (`definitionsSwept`) so what a proposal read stays the revision it holds until a file moves, and its spec:
 * what a proposal's stale check and an apply compare the version a proposal read to. Refused as `contentNow` refuses.
 * @param place Where the proposal is read: the store's root.
 * @param factory The factory's name.
 * @param kind The kind of the object.
 * @param name The object's name; for a Factory, the factory's own.
 */
export const currentOf = (place: ProposalPlace, factory: string, kind: ProposableKind, name: string) =>
  definitionsSwept().pipe(
    Effect.provideService(StoreRoot, place.home),
    Effect.andThen(contentNow(place, factory, kind, name)),
    Effect.flatMap((now) =>
      now.version === null
        ? Effect.succeed(now)
        : Effect.gen(function* () {
            const { of, specOf } = yield* kindRevisions(kind);
            const space = kind === 'Factory' ? undefined : factory;
            return { ...now, version: String(of(space, name)), specVersion: specOf(space, name) } satisfies Current;
          }).pipe(Effect.provideService(StoreRoot, place.home)),
    ),
  );
