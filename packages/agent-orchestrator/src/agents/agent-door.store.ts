/**
 * The Agent door: the one way a program reads and writes an agent — its file in a folder of agents, the files beside it — and a
 * person's custom instructions for one, an Effect service, `AgentDoor`, whose methods take an agent's name as `AgentName` and answer an
 * Effect failing with a refusal. Its pattern is the Workflow door's (`src/door/door.store.ts`, `src/workflows/workflows.store.ts`).
 *
 * Two layers: the files (`agentFiles`, over `read.store.ts`, `agents.store.ts` and `custom.store.ts` at a store's root, so an agent is
 * the very bytes today's writer writes), and the memory stand-in (`agentDoorMemory`, `agent-memory.store.ts`), which a test gives its
 * program. Both are built by `agentDoorOver`, so each write is checked the one way on both, before the layer acts: the name changed and
 * the name written as `AgentName.OnCreate` checks them, the agent the draft renders to (`renderAgent`, `parseAgent`) as the model's
 * `Agent` (its `output:` the layer's to read, as a file beside it), a rename given the version it was read at, and then the write or
 * the removal judged at the name it changes against the version it was read at (`definitionVersionRefusal`), refused with the kind it
 * chooses, and a view sent held to the size a view may be (`sentViewRefusal`), unless it is the one the agent has. Custom instructions
 * written are words, never blank. What stays each layer's own: a frontmatter block in custom instructions
 * (`customInstructionsRefusal`, naming the layer's file), the place, a link, a sidecar, a step that still names the agent, a
 * rename onto an agent there, and a name no place has for custom instructions.
 *
 * The door's default is rooted (`rootedDoor`): the files at the store's root the program is given (`StoreRoot`), refused where it was
 * given none (`test/root-given.test.ts`).
 */
import path from 'node:path';
import { Context, Effect, Layer } from 'effect';
import { nemiaWritesAt } from '../audit/ledger.store.ts';
import { knownIn } from '../folder/known.store.ts';
import { checked, doorOf, fromThrow, rootedDoor, type DoorOf } from '../door/door.store.ts';
import { Invalid, NotFound, refusalOf, type Refusal } from '../refusal/refusal.ts';
import { AGENTS_FOLDER, WorkflowError, type FileCause } from '../step/step.ts';
import { Agent as AgentRecord, AgentName } from './agents.model.ts';
import {
  agentNameReason,
  definitionVersionRefusal,
  parseAgent,
  renderAgent,
  type Agent,
  type AgentDraft,
  type Agents,
  type DefinitionThere,
  type SkillsFound,
} from './agents.ts';
import { besideOf, type AgentBeside } from './beside/beside.ts';
import { sentViewRefusal } from '../view/index.ts';
import { removeAgent, writeAgent, type AgentWritten } from './agents.store.ts';
import { clearCustomInstructions, customInstructionsFor, writeCustomInstructions } from '../custom/custom.store.ts';
import { agentsFor, agentVersion, loadAgents, readCustomInstructions } from './read.store.ts';
import { skillsFor, type Places } from '../skills/read.store.ts';

/**
 * Where an agent is: its folder of agents (`<workflows>/agents`), the repository whose skills its version counts, as the board lists it
 * (`repo`), whether the folder is written though it is none of the places the board lists agents from (`anywhere`), and the skills its
 * version counts, where the reader found them (`skills`): a workflow's version counts an agent's skills as found beside the workflow, not
 * beside the agent. The memory layer's version counts no skill, so it reads none.
 */
export type AgentAt = { readonly dir: string; readonly repo?: string; readonly anywhere?: boolean; readonly skills?: SkillsFound };

/**
 * Where an agent is written, and the files its keys name, written beside it (`AgentBeside`), where any is sent; with `dryRun`, every check
 * is made and nothing is written.
 */
type AgentWriteAt = AgentAt & { readonly beside?: AgentBeside; readonly dryRun?: boolean };

/** What a removal answers: the folder, and each file removed. */
export type AgentRemoved = { dir: string; removed: string[] };

/**
 * A layer of the Agent door, as plain synchronous methods. `agents`: every agent a workflow's steps may name, found where a run of it
 * looks (`agentsFor`); the names a folder of agents holds; one agent read; what is at a name now and its version (`DefinitionThere`);
 * an agent written from a draft — renamed, where the draft's name is not the one it changes — at the version it was read at; and one
 * removed. `custom`: a person's custom instructions for the agent of a name a run on `repo` could name, read, written and cleared; read
 * given no `repo`, they are the words held for the name, whatever place names it — the read a run's start and Nemia's keeper make.
 */
export type AgentLayer = {
  readonly agents: {
    readonly found: (where: { readonly dir: string; readonly places?: Places }) => Agents;
    readonly list: (holder: string) => readonly string[];
    readonly read: (name: string, at: AgentAt) => Agent;
    readonly there: (name: string, at: AgentAt) => DefinitionThere;
    readonly write: (
      name: string,
      draft: AgentDraft,
      version: string | undefined,
      at: AgentWriteAt,
    ) => AgentWritten | Effect.Effect<AgentWritten, Refusal>;
    readonly remove: (name: string, version: string | undefined, at: AgentAt) => AgentRemoved | Effect.Effect<AgentRemoved, Refusal>;
  };
  readonly custom: {
    readonly read: (name: string, repo?: string) => string | undefined;
    readonly write: (name: string, text: string, repo?: string) => string;
    readonly clear: (name: string, repo?: string) => boolean;
  };
};

type Doored = DoorOf<AgentLayer, AgentName>;

/**
 * The Agent door's shape: each method of `AgentLayer` answering an Effect, an agent's name taken as `AgentName`; but `list`, whose
 * holder is a plain path.
 */
export type AgentDoorShape = {
  readonly agents: Omit<Doored['agents'], 'list'> & {
    readonly list: (holder: string) => Effect.Effect<readonly string[], Refusal>;
  };
  readonly custom: Doored['custom'];
};

/** A name the door is given, as `AgentName.OnCreate` checks it. */
const nameChecked = checked(AgentName.OnCreate, (name: unknown) => ({
  words: `the agent ${JSON.stringify(name)}`,
  kind: 'Agent',
  ...(typeof name === 'string' ? { name, reason: agentNameReason(name) } : {}),
  field: 'metadata.name',
}));

/** The agent a draft renders to, as the model's `Agent` checks it. */
const agentChecked = checked(AgentRecord, (agent: { name: string }) => ({
  words: `${AGENTS_FOLDER}/${agent.name}.md`,
  kind: 'Agent',
  name: agent.name,
}));

/**
 * A draft as the door parses it, its `output:`, `view:` and `gateView:` lines left out: what each names is a file beside the agent,
 * which the layer reads — the one sent, or the one its folder holds — and judges as it writes, the views against the schema
 * (`viewsJudged`); the model's `Agent` holds no output.
 */
const unread = (draft: AgentDraft) => ({ ...draft, keys: { ...draft.keys, output: null, view: null, gateView: null } });

/** The cause of each view `sent` past the size a save takes (`sentViewRefusal`) that is not the one `held`, on the key that names it. */
const sizeCauses = (name: string, sent: AgentBeside, held: AgentBeside) =>
  (['view', 'gateView'] as const).flatMap((field) => {
    const one = sent[field];
    const why = one ? sentViewRefusal(one.text, held[field]?.text) : undefined;
    return why === undefined
      ? []
      : [
          {
            reason: 'FieldValueInvalid',
            field,
            message: `${AGENTS_FOLDER}/${name}.md: \`${field}: ${one?.file}\` ${why}`,
          } satisfies FileCause,
        ];
  });

/** The cause of a rename or a removal given no version: the one refusal of a version that is `Invalid` (`definitionVersionRefusal`). */
const UNVERSIONED = { reason: 'FieldValueRequired', field: 'version' } as const;

/**
 * The door over `layer`: each method as `doorOf` makes it, each name and each write checked before the layer acts.
 * @param layer The layer the door acts on: the store's files, or the memory stand-in.
 */
export function agentDoorOver(layer: AgentLayer) {
  const door = doorOf<AgentLayer, AgentName>(layer);
  const judged = (name: AgentName, does: 'write' | 'remove', version: string | undefined, at: AgentAt) =>
    Effect.flatMap(door.agents.there(name, at), (there) => {
      const refused = definitionVersionRefusal('agent', name, does, there, version);
      return refused === null
        ? Effect.void
        : Effect.fail(
            refusalOf(refused.kind, {
              message: refused.message,
              details: { kind: 'Agent', name, ...(refused.kind === 'Invalid' && { causes: [UNVERSIONED] }) },
            }),
          );
    });
  const viewsSized = (name: AgentName, to: string, at: AgentWriteAt) =>
    Effect.gen(function* () {
      const sent = at.beside ?? {};
      if (sizeCauses(to, sent, {}).length === 0) return;
      const held = yield* Effect.orElseSucceed(Effect.map(door.agents.read(name, at), besideOf), () => ({}) satisfies AgentBeside);
      const [first, ...rest] = sizeCauses(to, sent, held);
      if (first !== undefined) return yield* Effect.fail(new WorkflowError([first, ...rest]));
    });
  return {
    agents: {
      found: (where) => door.agents.found(where),
      list: (holder) =>
        path.isAbsolute(holder)
          ? door.agents.list(holder as AgentName)
          : Effect.fail(
              new Invalid({
                message: `${holder} is not absolute: name the folder of agents by its whole path.`,
                details: { causes: [{ reason: 'FieldValueInvalid', field: 'dir' }] },
              }),
            ),
      read: (name, at) => Effect.andThen(nameChecked(name), door.agents.read(name, at)),
      there: (name, at) => Effect.andThen(nameChecked(name), door.agents.there(name, at)),
      write: (name, draft, version, at) =>
        Effect.gen(function* () {
          yield* nameChecked(name);
          yield* nameChecked(draft?.name);
          if (draft.name !== name && version === undefined)
            return yield* Effect.fail(
              new Invalid({
                message: `a new agent is not renamed from another: to rename ${AGENTS_FOLDER}/${name}.md to ${draft.name}, give the version it was read at.`,
                details: { kind: 'Agent', name: draft.name, causes: [UNVERSIONED] },
              }),
            );
          yield* agentChecked(yield* fromThrow(() => parseAgent(draft.name, renderAgent(unread(draft)))));
          yield* judged(name, 'write', version, at);
          yield* viewsSized(name, draft.name, at);
          return yield* door.agents.write(name, draft, version, at);
        }),
      remove: (name, version, at) =>
        Effect.gen(function* () {
          yield* nameChecked(name);
          yield* judged(name, 'remove', version, at);
          return yield* door.agents.remove(name, version, at);
        }),
    },
    custom: {
      read: (name, repo) => door.custom.read(name, repo),
      clear: (name, repo) => door.custom.clear(name, repo),
      write: (name, text, repo) =>
        Effect.gen(function* () {
          yield* nameChecked(name);
          if (!String(text ?? '').trim())
            return yield* Effect.fail(
              new Invalid({
                message: `the custom instructions for ${name} are blank. Write the words the agent is to be told, or remove them: nemia agents custom ${name} --clear.`,
                details: { kind: 'Agent', name, causes: [{ reason: 'FieldValueRequired', field: 'text' }] },
              }),
            );
          return yield* door.custom.write(name, text, repo);
        }),
    },
  } satisfies AgentDoorShape;
}

/**
 * The files of the store `home`, as a layer of the door: today's agents and custom instructions, read and written by the agents' own
 * functions. A version counts the skills a start on `repo` finds, where `repo` is given, as `writeAgent` reads it. Custom instructions
 * read given no repository are read with no check of a place (`readCustomInstructions`).
 * @param home The store's root.
 */
export function agentFiles(home: string) {
  const skillsAt = (at: AgentAt) =>
    at.repo === undefined
      ? undefined
      : skillsFor(path.join(path.dirname(path.resolve(at.dir)), '_'), { repo: path.resolve(at.repo), home });
  const placed = (at: AgentAt) => ({
    ...(at.anywhere !== undefined && { anywhere: at.anywhere }),
    ...(at.repo !== undefined && { repo: at.repo }),
  });
  return {
    agents: {
      found: ({ dir, places }) => agentsFor(dir, places ?? {}),
      list: (holder) => [...loadAgents(holder).keys()].sort(),
      read: (name, at) => {
        const agent = loadAgents(at.dir).get(name);
        if (agent === undefined)
          throw new NotFound({
            message: `${path.join(at.dir, `${name}.md`)} is not there: name an agent the folder has, or write it first.`,
            details: { kind: 'Agent', name },
          });
        if (agent instanceof Error) throw agent;
        return agent;
      },
      there: (name, at) => {
        const version = agentVersion(at.dir, name, at.skills ?? skillsAt(at));
        return version === null ? { kind: 'none' } : { kind: 'held', version };
      },
      write: (name, draft, version, at) => {
        const written = Effect.flatMap(knownIn(home), (known) =>
          fromThrow(() =>
            writeAgent(home, at.dir, draft, {
              version: version ?? null,
              ...(version !== undefined || draft.name !== name ? { from: name } : {}),
              ...(at.beside !== undefined && { beside: at.beside }),
              ...(at.dryRun === true && { dryRun: true }),
              ...placed(at),
              known,
            }),
          ),
        );
        return at.dryRun === true ? written : nemiaWritesAt(home, at.dir, written);
      },
      remove: (name, version, at) =>
        nemiaWritesAt(
          home,
          at.dir,
          Effect.flatMap(knownIn(home), (known) =>
            fromThrow(() => removeAgent(home, at.dir, name, { version: version ?? null, ...placed(at), known })),
          ),
        ),
    },
    custom: {
      read: (name, repo) => (repo === undefined ? readCustomInstructions(home, name) : customInstructionsFor(home, name, repo)),
      write: (name, text, repo) => writeCustomInstructions(home, name, text, repo),
      clear: (name, repo) => clearCustomInstructions(home, name, repo),
    },
  } satisfies AgentLayer;
}

/**
 * The Agent door, as the service a program yields: a reference whose default is rooted (`rootedDoor`) — the door over the files at the
 * store's root the program is given, refused `Invalid` where it was given none — so a handler that yields it is run where its program is
 * composed with `StoreRoot` (`storeConfigLayer`, `src/config/root.store.ts`), and a test gives `agentDoorMemory()` with no root at all.
 */
export const AgentDoor = Context.Reference<AgentDoorShape>('agent-orchestrator/AgentDoor', {
  defaultValue: () => rootedDoor((root) => agentDoorOver(agentFiles(root)), 'Agent door'),
});

/**
 * The Agent door over the files of the store `root`, as a layer: for a program that names its root by the door.
 * @param root The store's root.
 */
export const agentDoorFiles = (root: string) => Layer.succeed(AgentDoor)(agentDoorOver(agentFiles(root)));
