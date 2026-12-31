/**
 * The MCP servers a write names on an `mcp:` line, each checked where it is written: one its factory holds, by its own record or by a
 * library server it added. A name nobody holds would be found out by the first step that asks for it. What the same proposal writes
 * beside counts, so a server and the step that names it go in either order.
 */
import path from 'node:path';
import { Effect } from 'effect';
import type { HireSpec, LibraryAddSpec, McpServerSpec, ProposedObject } from 'objects';
import { AgentDoor } from '../agents/agent-door.store.ts';
import { StoreRoot } from '../config/root.store.ts';
import { DEFAULT_NAMESPACE } from '../factory/factory.ts';
import { FactoryName } from '../factory/factory.model.ts';
import { factoryOrNone, FactoryDoor } from '../factory/door/factories.store.ts';
import { secretsNamed } from '../secret/index.ts';
import { type FactoryServer, type NamedServer, namesIn, secretHarnessWords, unheldNamed, unheldWords } from '../factory/servers/index.ts';
import type { Fills } from '../folder/folder.ts';
import { frontmatterValues } from '../frontmatter/frontmatter.ts';
import { givesServersSecrets } from '../harness/harness.ts';
import { libraryServerHeld } from '../library/library.store.ts';
import { addedServersReadable, refOf } from '../library/library.verb.ts';
import { Invalid } from '../refusal/refusal.ts';
import { tried } from '../runtime-client.ts';
import { AGENTS_FOLDER } from '../step/step.ts';
import type { Places } from '../skills/read.store.ts';
import {
  agentGives,
  harnessIn,
  serverUnnamed,
  stepRead,
  stepsNamingServers,
  type StepsBeside,
  type WrittenStep,
} from './named-steps.verb.ts';

/** A server named, with the step's own name for the field a refusal is at, none for an agent's own line, and the step's harness. */
type Named = NamedServer & { readonly at?: string; readonly harness?: string | undefined };

/** The names an `mcp:` line gives: a list, or the line as its file writes it. */
const lineNames = (line: unknown) =>
  typeof line === 'string' ? namesIn((frontmatterValues(`mcp: ${line}`) as { readonly mcp?: unknown } | null)?.mcp) : namesIn(line);

/** The step a Hire is into, as `<workflow>/<step>`. */
const stepHired = ({ metadata, spec }: ProposedObject) => {
  const [workflow = '', ...rest] = metadata.name.split('.');
  const given = spec as HireSpec | undefined;
  return `${given?.workflow ?? workflow}/${given?.step ?? rest.join('.')}`;
};

/** The library server a LibraryAdd is of, or undefined for an add of another kind. */
const serverAdded = ({ metadata, spec }: ProposedObject) => {
  const ref = (spec as LibraryAddSpec | undefined) ?? refOf(metadata.name);
  return ref?.kind === 'McpServer' ? ref.name : undefined;
};

/** What an Agent's write gives a step: the servers its line names, and its harness. */
const agentWritten = ({ spec, verb }: ProposedObject) => {
  if (verb === 'delete') return { servers: [] };
  const given = spec as { readonly mcp?: unknown; readonly keys?: { readonly harness?: unknown } } | undefined;
  return { servers: lineNames(given?.mcp), harness: harnessIn(given?.keys?.harness) };
};

/** What the objects of one proposal write, as a judgement of the steps reads it (`StepsBeside`). */
const besideOf = (objects: readonly ProposedObject[]) => {
  const of = (kind: ProposedObject['kind']) => objects.filter((object) => object.kind === kind);
  const offered = of('Factory').flatMap(({ spec }) => (spec as { readonly workflows?: readonly string[] } | undefined)?.workflows ?? []);
  return {
    agents: new Map(of('Agent').map((agent) => [agent.metadata.name, agentWritten(agent)])),
    written: new Set(of('Workflow').map(({ metadata }) => metadata.name)),
    hires: new Map(
      of('Hire').map((hire) => [stepHired(hire), hire.verb === 'delete' ? undefined : (hire.spec as HireSpec | undefined)?.agent]),
    ),
    ...(of('Factory').some(({ spec }) => (spec as { readonly workflows?: unknown } | undefined)?.workflows !== undefined) && { offered }),
  } satisfies StepsBeside;
};

/** A server as its record holds it, or as a write of the same proposal sends it, read down to what names a Secret. */
type ServerNow = FactoryServer | Pick<McpServerSpec, 'env'> | undefined;

/**
 * The server `object` writes, whether it is the factory's own or one it adds, its name, and the server as the write leaves it; undefined
 * for an object that writes none.
 */
const serverWrittenBy = (home: string, object: ProposedObject) => {
  if (object.kind === 'McpServer') return { own: true, name: object.metadata.name, now: object.spec as McpServerSpec | undefined };
  const name = object.kind === 'LibraryAdd' ? serverAdded(object) : undefined;
  if (name === undefined) return undefined;
  return { own: false, name, now: (object.spec as LibraryAddSpec | undefined)?.server ?? libraryServerHeld(home, name) };
};

/**
 * Each server a session of `factory` can be handed, by name: its own record's, else those of the library servers it added. Fails where the
 * record does not read, in its words.
 */
const serversNow = Effect.fnUntraced(function* (factory: string, objects: readonly ProposedObject[]) {
  const home = yield* StoreRoot;
  const door = yield* FactoryDoor;
  const recorded = new Map<string, ServerNow>(Object.entries(yield* door.servers.read(FactoryName.read(factory))));
  const added = new Map<string, ServerNow>(addedServersReadable(home, factory).map(({ name, server }) => [name, server]));
  for (const object of objects) {
    const written = serverWrittenBy(home, object);
    if (written === undefined) continue;
    const held = written.own ? recorded : added;
    if (object.verb === 'delete') held.delete(written.name);
    else held.set(written.name, written.now);
  }
  return new Map([...added, ...recorded]);
});

/**
 * The name of every server a session of `factory` can be handed: its own record's, and those of the library servers it added. Fails where
 * the record does not read, in its words.
 * @param factory The factory's name, `default` among them.
 * @param objects What the same proposal writes: a server recorded or added counts, one taken off does not.
 */
export const serversHeldBy = (factory: string, objects: readonly ProposedObject[] = []) =>
  Effect.map(serversNow(factory, objects), (servers) => [...servers.keys()]);

/**
 * What a write is judged beside: every object of its proposal, and the servers its object named `already`, which it does not bring: none
 * but where it resolves an upgrade's conflict (`namesAlready`).
 */
export type Beside = { readonly objects?: readonly ProposedObject[]; readonly already?: readonly string[] };

/** The servers the agent `agent` of a factory's `tree` names on its own line now. */
const agentNamesNow = Effect.fnUntraced(function* (home: string, tree: string | undefined, agent: string) {
  if (tree === undefined) return [];
  const dir = path.join(tree, 'workflows', AGENTS_FOLDER);
  const found = (yield* (yield* AgentDoor).agents.found({ dir, places: { home } })).get(agent);
  return found === undefined || found instanceof Error ? [] : (found.mcp ?? []);
});

/**
 * The servers `object` names in `factory` as it is, before the write: an upgrade's conflict resolved by keeping what the factory has is
 * not refused for a name the upgrade did not bring.
 * @param factory The factory the object is written into.
 * @param object The object written.
 */
export const namesAlready = Effect.fnUntraced(function* (factory: string, object: ProposedObject) {
  const filed = yield* factoryOrNone(factory);
  if (filed === undefined) return [];
  if (object.kind === 'Agent') return yield* agentNamesNow(yield* StoreRoot, filed.tree, object.metadata.name);
  const step = object.kind === 'Hire' ? stepHired(object) : undefined;
  const named = yield* stepsNamingServers(filed);
  return named.flatMap((one) =>
    (step === undefined ? one.workflow === object.metadata.name : step === `${one.workflow}/${one.step}`) ? [one.server] : [],
  );
});

/** Refuse (`Invalid`, at each line) the write of the object `of` whose steps name in `named` a server `factory` does not hold. */
const heldOrRefused = Effect.fnUntraced(function* (
  factory: string,
  of: Pick<ProposedObject, 'kind' | 'metadata'>,
  named: readonly Named[],
  { objects = [], already = [] }: Beside,
) {
  const brought = named.filter(({ server }) => !already.includes(server));
  if (brought.length === 0) return;
  const servers = yield* serversNow(factory, objects);
  const missing = unheldNamed(brought, [...servers.keys()]) satisfies readonly NamedServer[] as readonly Named[];
  if (missing.length > 0) return yield* Effect.fail(namedRefused(of, missing, 'FieldValueNotFound', unheldWords(factory, missing)));
  yield* secretsKept(factory, of, brought, servers);
});

/** The refusal of the write of `of` for the servers `named`, each at its line, for `reason` and in `words`. */
const namedRefused = (
  of: Pick<ProposedObject, 'kind' | 'metadata'>,
  named: readonly Named[],
  reason: 'FieldValueNotFound' | 'FieldValueNotSupported',
  words: string,
) =>
  new Invalid({
    message: `${words} Nothing was written.`,
    details: {
      kind: of.kind,
      name: of.metadata.name,
      causes: named.map(({ at }) => ({ reason, field: at === undefined ? 'mcp' : `steps[${at}].mcp` })),
    },
  });

/**
 * Refuse (`Invalid`) the write of `of` where a step of `named` names one of `servers` that takes a key of a Secret, on a harness that
 * cannot give one server a value and no other process of its own (`givesServersSecrets`): learnt here, rather than as the step waits.
 */
const secretsKept = Effect.fnUntraced(function* (
  factory: string,
  of: Pick<ProposedObject, 'kind' | 'metadata'>,
  named: readonly Named[],
  servers: ReadonlyMap<string, ServerNow>,
) {
  const plain = [...servers].filter(([, server]) => server === undefined || !takesSecret(server)).map(([name]) => name);
  const cannot = named.filter(({ harness }) => !givesServersSecrets(harness));
  const refused = unheldNamed(cannot, plain) satisfies readonly NamedServer[] as readonly Named[];
  if (refused.length > 0) yield* Effect.fail(namedRefused(of, refused, 'FieldValueNotSupported', secretHarnessWords(factory, refused)));
});

/** Whether `server` names a key of a Secret, in its environment or its headers. */
const takesSecret = (server: NonNullable<ServerNow>) =>
  secretsNamed('env' in server ? server.env : undefined).length > 0 ||
  secretsNamed('headers' in server ? server.headers : undefined).length > 0;

/**
 * Refuse (`Invalid`) the write of an agent or of a server that leaves a step of `factory` on a harness which cannot give the server it
 * names the Secret the server takes (`secretsKept`): each step the agent fills, whichever line names the server, or each that names the
 * server, read with all its proposal writes.
 * @param factory The factory the object is written into.
 * @param object The object written: an Agent, an McpServer or a LibraryAdd.
 * @param objects Every object of its proposal, itself among them.
 */
export const secretStepsJudged = Effect.fnUntraced(function* (
  factory: string,
  object: ProposedObject,
  objects: readonly ProposedObject[] = [object],
) {
  if (factory === DEFAULT_NAMESPACE) return;
  const written = object.kind === 'McpServer' ? object.metadata.name : object.kind === 'Agent' ? undefined : serverAdded(object);
  const servers = yield* serversNow(factory, objects);
  const taking = [...servers].flatMap(([name, server]) =>
    server !== undefined && takesSecret(server) && (object.kind === 'Agent' || name === written) ? [name] : [],
  );
  const filed = taking.length === 0 ? undefined : yield* factoryOrNone(factory);
  if (filed === undefined) return;
  const named = yield* stepsNamingServers(filed, besideOf(objects));
  const steps = named.filter(({ server, agent }) => taking.includes(server) && (object.kind !== 'Agent' || agent === object.metadata.name));
  yield* secretsKept(
    factory,
    object,
    steps.map(({ workflow, step, server, harness }) => ({ step: `${workflow}/${step}`, server, at: step, harness })),
    servers,
  );
});

/**
 * Refuse (`Invalid`, at `steps[<step>].mcp`) the write of the workflow `workflow` into `factory` where a step, or the agent that fills it,
 * names a server the factory does not hold, or one that takes a Secret on a harness that cannot give it one.
 * @param factory The factory the workflow is written into.
 * @param workflow The workflow's name, its folder, its steps as the write gives them, and how a run of it reads them: where its agents
 *   are looked for, and the hires that fill it.
 * @param judged What it is judged beside.
 */
export const namedServersJudged = Effect.fnUntraced(function* (
  factory: string,
  workflow: {
    readonly name: string;
    readonly dir: string;
    readonly steps: readonly WrittenStep[];
    readonly places: Places;
    readonly fills?: Fills | undefined;
  },
  judged: Beside = {},
) {
  const { name, dir, steps, places, fills } = workflow;
  const beside = besideOf(judged.objects ?? []);
  const agents = yield* (yield* AgentDoor).agents.found({ dir, places });
  const hires = new Map<string, string | undefined>(Object.entries(fills?.agents ?? {}));
  for (const [at, agent] of beside.hires) if (at.startsWith(`${name}/`)) hires.set(at.slice(name.length + 1), agent);
  const named = yield* tried(() =>
    steps.flatMap((step) => {
      const read = stepRead(step);
      const given = agentGives(hires.get(step.name) ?? read.agent, beside.agents, agents);
      const servers = new Set([...given.servers, ...read.servers]);
      const harness = read.harness ?? given.harness;
      return [...servers].map((server) => ({ step: `${name}/${step.name}`, server, at: step.name, harness }));
    }),
  );
  yield* heldOrRefused(factory, { kind: 'Workflow', metadata: { name } }, named, judged);
});

/**
 * Refuse (`Invalid`, at `mcp`) the write of the agent `agent` into `factory` where its line names a server the factory does not hold.
 * @param factory The factory the agent is written into.
 * @param agent The agent's name.
 * @param mcp Its `mcp:` line, as a list or as its file writes it.
 * @param judged What it is judged beside.
 */
export const agentServersJudged = Effect.fnUntraced(function* (factory: string, agent: string, mcp: unknown, judged: Beside = {}) {
  const names = yield* tried(() => lineNames(mcp));
  const { objects = [], already = [] } = judged;
  const named = names.filter((server) => !already.includes(server)).map((server) => ({ step: `the agent ${agent}`, server }));
  if (named.length === 0) return;
  const missing = unheldNamed(named, yield* serversHeldBy(factory, objects)) satisfies readonly NamedServer[] as readonly Named[];
  if (missing.length === 0) return;
  const of = { kind: 'Agent', metadata: { name: agent } } as const;
  yield* Effect.fail(namedRefused(of, missing, 'FieldValueNotFound', unheldWords(factory, missing)));
});

/**
 * Refuse (`Invalid`) a step or a workflow `factory` takes on, a hire into the one or an attach of the other, where what it brings names
 * a server the factory does not hold. A name another step of the factory lacks already does not count.
 */
const wiredJudged = Effect.fnUntraced(function* (factory: string, object: ProposedObject, judged: Beside) {
  const filed = yield* factoryOrNone(factory);
  if (filed === undefined) return;
  const hired = object.kind === 'Hire' ? stepHired(object) : undefined;
  const named = yield* stepsNamingServers(filed, besideOf(judged.objects ?? []));
  const brought = named.filter(({ workflow, step }) =>
    hired === undefined ? !filed.workflows.includes(workflow) : hired === `${workflow}/${step}`,
  );
  yield* heldOrRefused(
    factory,
    object,
    brought.map(({ workflow, step, server, harness }) => ({ step: `${workflow}/${step}`, server, at: step, harness })),
    judged,
  );
});

/** Refuse (`Conflict`) taking `server` off `factory` where nothing else of it holds the name and a step still names it. */
const removalJudged = Effect.fnUntraced(function* (factory: string, server: string, objects: readonly ProposedObject[]) {
  if ((yield* serversHeldBy(factory, objects)).includes(server)) return;
  yield* serverUnnamed(factory, server, besideOf(objects));
});

/**
 * Refuse the write of `object` into `factory` where it leaves a step naming a server the factory does not hold: an agent, a hire or an
 * attached workflow that names one (`Invalid`), a server or a library server taken off that a step still names (`Conflict`); or one that
 * takes a Secret on a harness that cannot give it one (`Invalid`, `secretsKept`). A Workflow
 * is judged by its own reader (`namedServersJudged`).
 * @param factory The factory the object is written into.
 * @param object The object written.
 * @param judged What it is judged beside: every object of its proposal, itself among them.
 */
export const objectServersJudged = Effect.fnUntraced(function* (
  factory: string,
  object: ProposedObject,
  { objects = [object], already = [] }: Beside = {},
) {
  const judged = { objects, already };
  const gone = object.verb === 'delete';
  if (factory === DEFAULT_NAMESPACE) return;
  if (object.kind === 'Agent' && !gone)
    yield* agentServersJudged(factory, object.metadata.name, (object.spec as { readonly mcp?: unknown } | undefined)?.mcp, judged);
  if ((object.kind === 'Hire' && !gone) || object.kind === 'Factory') yield* wiredJudged(factory, object, judged);
  if (object.kind === 'McpServer' && gone) yield* removalJudged(factory, object.metadata.name, objects);
  if ((object.kind === 'Agent' || object.kind === 'McpServer' || object.kind === 'LibraryAdd') && !gone)
    yield* secretStepsJudged(factory, object, objects);
  const added = object.kind === 'LibraryAdd' && gone ? serverAdded(object) : undefined;
  if (added !== undefined) yield* removalJudged(factory, added, objects);
});
