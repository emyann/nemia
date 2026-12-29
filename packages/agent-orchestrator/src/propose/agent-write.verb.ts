/**
 * An Agent a proposal carries, through the Agent door: written into a folder of agents or judged as that write would (`agentWrite`,
 * `agentWouldBe`), and the agents of a factory as the proposal's own leave them (`proposedAgents`), so a proposal is refused as it is filed
 * where its apply would be, and a Workflow in it is judged against the agents proposed before it. A workflow is judged against another
 * folder of agents than its tree's by `agentsFoundUnder`, which the apply of an upgrade's resolution uses too (`apply/write.verb.ts`).
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Effect } from 'effect';
import type { AgentSpec, ProposedObject } from 'objects';
import { AgentDoor, type AgentDoorShape } from '../agents/agent-door.store.ts';
import { AgentName } from '../agents/agents.model.ts';
import { AGENTS_FOLDER } from '../step/step.ts';
import { treeDir, type ProposalPlace } from './current.verb.ts';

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

/** The version the agent `name` of the folder `dir` stands at, undefined where the folder holds none. */
const versionIn = (dir: string, name: AgentName) =>
  Effect.gen(function* () {
    const there = yield* (yield* AgentDoor).agents.there(name, { dir });
    return there.kind === 'held' ? there.version : undefined;
  });

/**
 * The Agent door's write of the agent `object` in a folder of agents, over what the folder holds now, the files its spec carries beside
 * it; under `dryRun` every check of the door is made and nothing is written.
 * @param dir The folder of agents.
 * @param object The Agent as a proposal carries it.
 * @param dryRun Whether to judge only.
 */
export const agentWrite = (dir: string, object: ProposedObject, dryRun: boolean) =>
  Effect.gen(function* () {
    const name = AgentName.read(object.metadata.name);
    const spec = object.spec as AgentSpec;
    return yield* (yield* AgentDoor).agents.write(name, agentDraftOf(name, spec), yield* versionIn(dir, name), {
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
export const agentWouldBe = (place: ProposalPlace, factory: string, object: ProposedObject) =>
  Effect.flatMap(treeDir(place.home, factory, 'agents'), (dir) => agentWrite(dir, object, true));

/** An empty folder of agents, `workflows/agents/` in a folder of its own, removed with the scope it is made in. */
export const agentsScratch = () =>
  Effect.map(
    Effect.acquireRelease(
      Effect.sync(() => fs.mkdtempSync(path.join(os.tmpdir(), 'nemia-composed-'))),
      (root) => Effect.sync(() => fs.rmSync(root, { recursive: true, force: true })),
    ),
    (root) => {
      const folder = path.join(root, 'workflows', AGENTS_FOLDER);
      fs.mkdirSync(folder, { recursive: true });
      return folder;
    },
  );

/**
 * `program` with the Agent door it is given finding a workflow's agents in `folder` (`found`), where a workflow beside it would look first,
 * rather than in the factory's tree; the places after it as they were. The door's other methods, the version a write is judged at and
 * answers among them, still read the factory's tree.
 * @param folder The folder of agents, as `agentsScratch` makes one.
 * @param program What judges or writes a workflow.
 */
export const agentsFoundUnder = <A, E, R>(folder: string, program: Effect.Effect<A, E, R>) =>
  Effect.gen(function* () {
    const door = yield* AgentDoor;
    const composed: AgentDoorShape = {
      ...door,
      agents: {
        ...door.agents,
        found: ({ dir, places }) => door.agents.found({ dir: path.join(path.dirname(folder), path.basename(dir)), places }),
      },
    };
    return yield* Effect.provideService(program, AgentDoor, composed);
  });

/**
 * The agents of the factory's tree in a folder of their own (`agentsScratch`), which the Agents of a proposal are written into one by one.
 * @param place Where the definitions are read.
 * @param factory The factory whose tree holds the agents.
 */
export const proposedAgents = Effect.fn('proposedAgents')(function* (place: ProposalPlace, factory: string) {
  const folder = yield* agentsScratch();
  const tree = yield* treeDir(place.home, factory, 'agents');
  yield* Effect.sync(() => {
    if (fs.existsSync(tree)) fs.cpSync(tree, folder, { recursive: true });
  });
  return folder;
});

/**
 * The Agent `object` written into `folder`, or removed from it, as its apply would in the factory's tree: refused as that write would be.
 * @param folder The agents as the objects before it leave them (`proposedAgents`).
 * @param object The Agent as a proposal carries it.
 */
export const agentProposed = (folder: string, object: ProposedObject) =>
  Effect.gen(function* () {
    if (object.verb !== 'delete') return void (yield* agentWrite(folder, object, false));
    const name = AgentName.read(object.metadata.name);
    yield* (yield* AgentDoor).agents.remove(name, yield* versionIn(folder, name), { dir: folder, anywhere: true });
  });
