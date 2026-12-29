/**
 * The MCP servers a write names on an `mcp:` line, each checked where it is written: one its factory holds, by its own record or by a
 * library server it added. A name nobody holds would be found out by the first step that asks for it. What the same proposal writes
 * beside counts, so a server and the step that names it go in either order.
 */
import { Effect } from 'effect';
import type { HireSpec, LibraryAddSpec, ProposedObject } from 'objects';
import { AgentDoor } from '../agents/agent-door.store.ts';
import { StoreRoot } from '../config/root.store.ts';
import { DEFAULT_NAMESPACE, fillsOf } from '../factory/factory.ts';
import { FactoryName } from '../factory/factory.model.ts';
import { factoryOrNone, FactoryDoor } from '../factory/door/factories.store.ts';
import { type NamedServer, unheldNamed, unheldWords } from '../factory/servers/index.ts';
import { namesIn } from '../factory/upgrade/index.ts';
import type { Fills } from '../folder/folder.ts';
import { frontmatterValues } from '../frontmatter/frontmatter.ts';
import { addedServersReadable, refOf } from '../library/library.verb.ts';
import { Invalid } from '../refusal/refusal.ts';
import { tried } from '../runtime-client.ts';
import type { Places } from '../skills/read.store.ts';
import { splitFrontmatter } from '../step/step.ts';
import { serverUnnamed, stepsNamingServers, type StepsBeside } from './named-steps.verb.ts';

/** A step as a write of a workflow gives it: its keys flat, or the whole text of its file. */
type WrittenStep = {
  readonly name: string;
  readonly agent?: unknown;
  readonly mcp?: unknown;
  readonly file?: string;
  readonly text?: string;
};

/** A server named, with the step's own name for the field a refusal is at; none for an agent's own line. */
type Named = NamedServer & { readonly at?: string };

/** The names an `mcp:` line gives: a list, or the line as its file writes it. */
const lineNames = (line: unknown) =>
  typeof line === 'string' ? namesIn((frontmatterValues(`mcp: ${line}`) as { readonly mcp?: unknown } | null)?.mcp) : namesIn(line);

/** The agent a step as written names and the servers its own line does. */
const stepRead = ({ name, agent, mcp, file, text = file }: WrittenStep) => {
  const block = text === undefined ? null : splitFrontmatter(name, text).block;
  const keys = block === null ? { agent, mcp } : (frontmatterValues(block) as { readonly agent?: unknown; readonly mcp?: unknown } | null);
  const named = keys?.agent !== null && typeof keys?.agent === 'object' ? (keys.agent as { readonly name?: unknown }).name : keys?.agent;
  return { agent: typeof named === 'string' ? named : undefined, servers: namesIn(keys?.mcp) };
};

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

/** What the objects of one proposal write, as a judgement of the steps reads it (`StepsBeside`). */
const besideOf = (objects: readonly ProposedObject[]) => {
  const of = (kind: ProposedObject['kind']) => objects.filter((object) => object.kind === kind);
  const offered = of('Factory').flatMap(({ spec }) => (spec as { readonly workflows?: readonly string[] } | undefined)?.workflows ?? []);
  return {
    agents: new Map(
      of('Agent').map(({ metadata, spec, verb }) => [
        metadata.name,
        verb === 'delete' ? [] : lineNames((spec as { readonly mcp?: unknown } | undefined)?.mcp),
      ]),
    ),
    written: new Set(of('Workflow').map(({ metadata }) => metadata.name)),
    hires: new Map(
      of('Hire').map((hire) => [stepHired(hire), hire.verb === 'delete' ? undefined : (hire.spec as HireSpec | undefined)?.agent]),
    ),
    ...(of('Factory').some(({ spec }) => (spec as { readonly workflows?: unknown } | undefined)?.workflows !== undefined) && { offered }),
  } satisfies StepsBeside;
};

/**
 * Every server a session of `factory` can be handed: its own record's, and those of the library servers it added. Fails where the record
 * does not read, in its words.
 * @param factory The factory's name, `default` among them.
 * @param objects What the same proposal writes: a server recorded or added counts, one taken off does not.
 */
export const serversHeldBy = Effect.fnUntraced(function* (factory: string, objects: readonly ProposedObject[] = []) {
  const home = yield* StoreRoot;
  const door = yield* FactoryDoor;
  const recorded = new Set(Object.keys(yield* door.servers.read(FactoryName.read(factory))));
  const added = new Set(addedServersReadable(home, factory).map(({ name }) => name));
  for (const object of objects) {
    const held = object.kind === 'McpServer' ? recorded : added;
    const server = object.kind === 'McpServer' ? object.metadata.name : object.kind === 'LibraryAdd' ? serverAdded(object) : undefined;
    if (server === undefined) continue;
    if (object.verb === 'delete') held.delete(server);
    else held.add(server);
  }
  return [...recorded, ...added];
});

/** Refuse (`Invalid`, at each line) the write of the object `of` whose steps name in `named` a server `factory` does not hold. */
const heldOrRefused = Effect.fnUntraced(function* (
  factory: string,
  of: Pick<ProposedObject, 'kind' | 'metadata'>,
  named: readonly Named[],
  objects: readonly ProposedObject[],
) {
  if (named.length === 0) return;
  const missing = unheldNamed(named, yield* serversHeldBy(factory, objects)) satisfies readonly NamedServer[] as readonly Named[];
  if (missing.length === 0) return;
  return yield* Effect.fail(
    new Invalid({
      message: `${unheldWords(factory, missing)} Nothing was written.`,
      details: {
        kind: of.kind,
        name: of.metadata.name,
        causes: missing.map(({ at }) => ({ reason: 'FieldValueNotFound', field: at === undefined ? 'mcp' : `steps[${at}].mcp` })),
      },
    }),
  );
});

/**
 * Refuse (`Invalid`, at `steps[<step>].mcp`) the write of the workflow `workflow` into `factory` where a step, or the agent that fills it,
 * names a server the factory does not hold.
 * @param factory The factory the workflow is written into.
 * @param workflow The workflow's name, its folder, its steps as the write gives them, and how a run of it reads them: where its agents
 *   are looked for, and the hires that fill it.
 * @param objects What the same proposal writes.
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
  objects: readonly ProposedObject[] = [],
) {
  const { name, dir, steps, places, fills } = workflow;
  const beside = besideOf(objects);
  const agents = yield* (yield* AgentDoor).agents.found({ dir, places });
  const hires = {
    ...fills?.agents,
    ...fillsOf(Object.fromEntries([...beside.hires].flatMap(([at, agent]) => (agent ? [[at, agent]] : []))), name),
  };
  const serversOf = (agent: string | undefined) => {
    const found = agent === undefined ? undefined : agents.get(agent);
    return beside.agents.get(agent ?? '') ?? (found === undefined || found instanceof Error ? [] : (found.mcp ?? []));
  };
  const named = yield* tried(() =>
    steps.flatMap((step) => {
      const read = stepRead(step);
      const servers = new Set([...serversOf(hires[step.name] ?? read.agent), ...read.servers]);
      return [...servers].map((server) => ({ step: `${name}/${step.name}`, server, at: step.name }));
    }),
  );
  yield* heldOrRefused(factory, { kind: 'Workflow', metadata: { name } }, named, objects);
});

/**
 * Refuse (`Invalid`, at `mcp`) the write of the agent `agent` into `factory` where its line names a server the factory does not hold.
 * @param factory The factory the agent is written into.
 * @param agent The agent's name.
 * @param mcp Its `mcp:` line, as a list or as its file writes it.
 * @param objects What the same proposal writes.
 */
export const agentServersJudged = Effect.fnUntraced(function* (
  factory: string,
  agent: string,
  mcp: unknown,
  objects: readonly ProposedObject[] = [],
) {
  const names = yield* tried(() => lineNames(mcp));
  const named = names.map((server) => ({ step: `the agent ${agent}`, server }));
  yield* heldOrRefused(factory, { kind: 'Agent', metadata: { name: agent } }, named, objects);
});

/**
 * Refuse (`Invalid`) a step or a workflow `factory` takes on, a hire into the one or an attach of the other, where what it brings names
 * a server the factory does not hold. A name another step of the factory lacks already does not count.
 */
const wiredJudged = Effect.fnUntraced(function* (factory: string, object: ProposedObject, objects: readonly ProposedObject[]) {
  const filed = yield* factoryOrNone(factory);
  if (filed === undefined) return;
  const hired = object.kind === 'Hire' ? stepHired(object) : undefined;
  const named = yield* stepsNamingServers(filed, besideOf(objects));
  const brought = named.filter(({ workflow, step }) =>
    hired === undefined ? !filed.workflows.includes(workflow) : hired === `${workflow}/${step}`,
  );
  yield* heldOrRefused(
    factory,
    object,
    brought.map(({ workflow, step, server }) => ({ step: `${workflow}/${step}`, server, at: step })),
    objects,
  );
});

/** Refuse (`Conflict`) taking `server` off `factory` where nothing else of it holds the name and a step still names it. */
const removalJudged = Effect.fnUntraced(function* (factory: string, server: string, objects: readonly ProposedObject[]) {
  if ((yield* serversHeldBy(factory, objects)).includes(server)) return;
  yield* serverUnnamed(factory, server, besideOf(objects));
});

/**
 * Refuse the write of `object` into `factory` where it leaves a step naming a server the factory does not hold: an agent, a hire or an
 * attached workflow that names one (`Invalid`), a server or a library server taken off that a step still names (`Conflict`). A Workflow
 * is judged by its own reader (`namedServersJudged`).
 * @param factory The factory the object is written into.
 * @param object The object written.
 * @param objects Every object of its proposal, itself among them.
 */
export const objectServersJudged = Effect.fnUntraced(function* (
  factory: string,
  object: ProposedObject,
  objects: readonly ProposedObject[] = [object],
) {
  const gone = object.verb === 'delete';
  if (factory === DEFAULT_NAMESPACE) return;
  if (object.kind === 'Agent' && !gone)
    yield* agentServersJudged(factory, object.metadata.name, (object.spec as { readonly mcp?: unknown } | undefined)?.mcp, objects);
  if ((object.kind === 'Hire' && !gone) || object.kind === 'Factory') yield* wiredJudged(factory, object, objects);
  if (object.kind === 'McpServer' && gone) yield* removalJudged(factory, object.metadata.name, objects);
  const added = object.kind === 'LibraryAdd' && gone ? serverAdded(object) : undefined;
  if (added !== undefined) yield* removalJudged(factory, added, objects);
});
