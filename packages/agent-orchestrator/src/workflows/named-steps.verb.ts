/**
 * Which steps of a factory name which MCP servers, as a start of its workflows would read them, and the refusal of a server's removal
 * while one still does. Apart from the judgement of a write (`named-servers.verb.ts`), since the library's verbs ask it too.
 */
import { Effect } from 'effect';
import { AgentDoor } from '../agents/agent-door.store.ts';
import { StoreRoot } from '../config/root.store.ts';
import { factoryOrNone } from '../factory/door/factories.store.ts';
import { type Factory, fillsOf, workedOn } from '../factory/factory.ts';
import { namesIn, stillNamedWords } from '../factory/servers/index.ts';
import { Conflict } from '../refusal/refusal.ts';
import { frontmatterValues } from '../frontmatter/frontmatter.ts';
import { splitFrontmatter } from '../step/step.ts';
import { tried } from '../runtime-client.ts';
import { stepTextsIn, workflowsFilled } from '../roster/fills.store.ts';

/**
 * What the same proposal writes beside a removal or a hire: the agents, each with the servers its line names, the workflows, judged as
 * they are written and so not read here, the hires, by `<workflow>/<step>`, none where one is taken back, and the workflows offered.
 */
export type StepsBeside = {
  readonly agents: ReadonlyMap<string, readonly string[]>;
  readonly written: ReadonlySet<string>;
  readonly hires: ReadonlyMap<string, string | undefined>;
  readonly offered?: readonly string[] | undefined;
};

/** Nothing written beside. */
const NOTHING_BESIDE: StepsBeside = { agents: new Map(), written: new Set(), hires: new Map() };

/** A step as a write of a workflow gives it: its keys flat, or the whole text of its file. */
export type WrittenStep = {
  readonly name: string;
  readonly agent?: unknown;
  readonly mcp?: unknown;
  readonly file?: string;
  readonly text?: string;
};

/**
 * The agent a step as written names and the servers its own line does.
 * @param step The step, its keys flat or its file's whole text.
 */
export const stepRead = (step: WrittenStep) => {
  const { name, agent, mcp, file, text = file } = step;
  const block = text === undefined ? null : splitFrontmatter(name, text).block;
  const keys = block === null ? { agent, mcp } : (frontmatterValues(block) as { readonly agent?: unknown; readonly mcp?: unknown } | null);
  const named = keys?.agent !== null && typeof keys?.agent === 'object' ? (keys.agent as { readonly name?: unknown }).name : keys?.agent;
  return { agent: typeof named === 'string' ? named : undefined, servers: namesIn(keys?.mcp) };
};

/** `factory` as the writes of `beside` leave it. */
const factoryAfter = (factory: Factory, { hires, offered }: StepsBeside) => {
  const kept = Object.entries(factory.hires).filter(([step]) => !hires.has(step));
  const hired = [...hires].flatMap(([step, agent]) => (agent === undefined ? [] : [[step, agent] as const]));
  return {
    ...factory,
    hires: Object.fromEntries([...kept, ...hired]),
    workflows: offered === undefined ? factory.workflows : [...offered],
  } satisfies Factory;
};

/**
 * Each server a step of a workflow `factory` offers names, on its own line or its agent's, in the order the workflows are listed.
 * Each step is read by its own file, so a workflow that does not load, for an agent it lacks yet, is judged as any other.
 * @param factory The factory whose workflows are read.
 * @param beside What the same proposal writes, read over what the store holds.
 */
export const stepsNamingServers = Effect.fnUntraced(function* (factory: Factory, beside: StepsBeside = NOTHING_BESIDE) {
  const home = yield* StoreRoot;
  const door = (yield* AgentDoor).agents;
  const after = factoryAfter(factory, beside);
  const repo = workedOn(after)[0] ?? after.tree;
  const places = { home, ...(repo === undefined ? {} : { repo }) };
  const named: { workflow: string; step: string; server: string }[] = [];
  for (const { dir, workflow } of workflowsFilled(repo, home, after)) {
    if (beside.written.has(workflow)) continue;
    const agents = yield* door.found({ dir, places });
    const hires = fillsOf(after.hires, workflow);
    for (const { step, text } of stepTextsIn(dir)) {
      const { agent, servers } = yield* Effect.orElseSucceed(
        tried(() => stepRead({ name: step, text })),
        () => ({ agent: undefined, servers: [] }),
      );
      const filled = hires[step] ?? agent ?? '';
      const found = agents.get(filled);
      const given = beside.agents.get(filled) ?? (found === undefined || found instanceof Error ? [] : (found.mcp ?? []));
      for (const server of new Set([...given, ...servers])) named.push({ workflow, step, server });
    }
  }
  return named;
});

/**
 * Refuse (`Conflict`, naming each step) taking the server `server` off `factory` while a step of a workflow it offers names it. Asked once
 * nothing else of the factory holds the name. The default factory, whose workflows are your own library's, is not judged.
 * @param factory The factory's name.
 * @param server The server's name.
 * @param beside What the same proposal writes: an edit that takes the name off its step lets the server go.
 */
export const serverUnnamed = Effect.fnUntraced(function* (factory: string, server: string, beside?: StepsBeside) {
  const filed = yield* factoryOrNone(factory);
  if (filed === undefined) return;
  const named = yield* stepsNamingServers(filed, beside);
  const users = [...new Set(named.filter((one) => one.server === server).map(({ workflow, step }) => `${workflow}/${step}`))];
  if (users.length === 0) return;
  return yield* Effect.fail(
    new Conflict({
      message: stillNamedWords(factory, server, users),
      details: { kind: 'McpServer', name: server, causes: [{ reason: 'InUse', field: 'metadata.name' }], users },
    }),
  );
});
