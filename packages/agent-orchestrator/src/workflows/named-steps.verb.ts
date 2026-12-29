/**
 * Which steps of a factory name which MCP servers, as a start of its workflows would read them, and the refusal of a server's removal
 * while one still does. Apart from the judgement of a write (`named-servers.verb.ts`), since the library's verbs ask it too.
 */
import { Effect } from 'effect';
import { StoreRoot } from '../config/root.store.ts';
import { factoryOrNone } from '../factory/door/factories.store.ts';
import { type Factory, workedOn } from '../factory/factory.ts';
import { stillNamedWords } from '../factory/servers/index.ts';
import { Conflict } from '../refusal/refusal.ts';
import { factoryFills } from '../factory/rules/rules.store.ts';
import { workflowDirAt } from '../folder/folder.store.ts';
import { tried } from '../runtime-client.ts';
import { workflowsFilled } from '../roster/fills.store.ts';
import { WorkflowDoor } from './workflows.store.ts';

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
export const NOTHING_BESIDE: StepsBeside = { agents: new Map(), written: new Set(), hires: new Map() };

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
 * Each server a step of a workflow `factory` offers names, on its own line or its agent's, in the order the workflows are listed. A
 * workflow that does not load names none here: a start of it is refused already.
 * @param factory The factory whose workflows are read.
 * @param beside What the same proposal writes, read over what the store holds.
 */
export const stepsNamingServers = Effect.fnUntraced(function* (factory: Factory, beside: StepsBeside = NOTHING_BESIDE) {
  const home = yield* StoreRoot;
  const door = (yield* WorkflowDoor).workflows;
  const after = factoryAfter(factory, beside);
  const repo = workedOn(after)[0] ?? after.tree;
  const places = { home, ...(repo === undefined ? {} : { repo }) };
  const named: { workflow: string; step: string; server: string }[] = [];
  for (const { dir, workflow } of workflowsFilled(repo, home, after)) {
    if (beside.written.has(workflow)) continue;
    const read = Effect.flatMap(
      tried(() => workflowDirAt(dir)),
      (at) => door.read(at, places, factoryFills(home, after, workflow).fills),
    );
    const steps = yield* Effect.orElseSucceed(read, () => []);
    for (const step of steps) {
      const agent = beside.agents.get(step.agent?.name ?? '') ?? step.agent?.mcp ?? [];
      for (const server of new Set([...agent, ...(step.mcp ?? [])])) named.push({ workflow, step: step.name, server });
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
