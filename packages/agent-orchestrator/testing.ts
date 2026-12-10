/**
 * The testing entry (`agent-orchestrator/testing`): the test place, `testPlace` (`place/memory`), which makes a place that answers from
 * memory with no process, and the types of what it answers; and the stand-ins of the Agent and Skill doors, `agentDoorMemory` and
 * `skillDoorMemory`, which hold agents and skills in maps (`MEMORY_AGENTS` the folder of yours there); and the folder of builtin
 * templates (`BuiltinTemplates`), which a test gives a scratch folder of its own, never the builtin templates Nemia carries. A file of
 * its own, since a place's code imports nothing of `src` but what a place is (`test/boundary.test.ts`). A test names it where it gives
 * its programs a place or a door; no file of the program the package exports imports it (`test/contract.test.ts`).
 */
export { testPlace, type TestPlace, type Tree, type World } from './place/memory/index.ts';
export { agentDoorMemory, MEMORY_AGENTS } from './src/agents/agent-memory.store.ts';
export { auditDoorMemory } from './src/audit/memory.store.ts';
export { skillDoorMemory } from './src/skills/skill-memory.store.ts';
export { BuiltinTemplates } from './src/template/door/templates.store.ts';

import { knownIn } from './src/folder/known.store.ts';
import { DEFAULT_NAMESPACE } from 'objects';
import { Cause, Effect, Exit } from 'effect';
import { FactoryName, isDefaultFactory } from './src/factory/factory.model.ts';
import {
  FactoryDoor,
  type FactoryDoorShape,
  scheduleOf,
  scheduleRefused,
  refuseName,
  volumesGiven,
} from './src/factory/door/factories.store.ts';
import { workedOnNone } from './src/factory/factory.store.ts';
import { factoriesDirAt } from './src/factory/factory.store.ts';
import { wire } from './src/factory/wiring/wire.verb.ts';
import { ownAgentRefusal } from './src/factory/wiring/own-agent.store.ts';
import { instructionPlaced } from './src/factory/words.verb.ts';
import { treeDir } from './src/factory/applied/applied.store.ts';
import { Invalid, Missing } from './src/refusal/refusal.ts';
import { unhiredFireRefusal, unscheduledRefusal, type Factory, type FactoryTemplate, type InstructionAt } from './src/factory/factory.ts';
import type { FactoryServers } from './src/factory/servers/index.ts';
import type { Status } from './src/factory/applied/applied.store.ts';
import {
  APPLIED_PREFIX,
  FACTORIES_PREFIX,
  ACCESS_PREFIX,
  SERVERS_PREFIX,
  accessKey,
  appliedKey,
  factoryKey,
  serversKey,
} from './src/factory/door/index.ts';
import { FACTORY_FILES } from './src/factory/door/records.store.ts';
import { RoleDoor } from './src/role/role.store.ts';
import { bindingsNaming } from './src/role/role.verb.ts';
import fs from 'node:fs';
import path from 'node:path';
import { agentFilesAt } from './src/agents/agents.store.ts';
import { wfRoot } from './src/config/config.store.ts';
import { StoreRoot } from './src/config/root.store.ts';
import { EngineService, type Engine } from './src/runtime-client.ts';
import { tokenDoorAt } from './src/token/token.store.ts';
import { programsOnce } from './src/program/program.verb.ts';
import { indexSweep } from './src/definition-index/definition-index.store.ts';
import { keyspaceAt, keyspaceFile, type Cell, type Keyspace, type KeyTxn } from './src/keyspace/keyspace.store.ts';
import { labelsWritten } from './src/keyspace/labels.store.ts';
import { markedKeyspace, markedKeyspaceHeld } from './src/runs/records.store.ts';
import { askWritten, runPut, runPutIfThere, runRemoved, runRow, type RowReads } from './src/runs/rows.store.ts';
import { claimedBy, claimOf, claimPut, claimRowOf } from './src/runs/claims.store.ts';
import { runRowColumns, statusColumns } from './src/runs/run-row.ts';
import { recordIn as statusIn } from './src/run-status/run-status.store.ts';
import { runNamespace } from './src/run-list/run-list.ts';
import { runFilesOf } from './src/runs/run-files.store.ts';
import { ASKS_PREFIX, askKey, askKeyOf, asksPrefix, CLAIMS_PREFIX, RUN_FORGETTING_PREFIX, RUN_MARKERS, runKey, RUNS_PREFIX, RUNSTATUS_PREFIX, runStatsKey } from './src/runs/run-keys.ts';
import { cancelledIn, recordValue } from './src/record/record.store.ts';
import { keptIn } from './src/frozen/frozen.store.ts';
import { frozenStepsAt, STEPS_FILE, stepsFilesOf } from './src/frozen/steps.store.ts';
import { frozenKey, frozenKeysOf, pointing, STEPS_CONVERTED_KEY } from './src/frozen/frozen-keys.ts';
import { stepsConvertedOf } from './src/frozen/steps-converted.store.ts';
import { shrunkOnce } from './src/keyspace/compact.verb.ts';
import { frozenDir } from './src/record/places.store.ts';
import type { Run } from './src/record/record.ts';
import { RunDoor, type RunDoorShape, type RunsLayer } from './src/runs/runs.store.ts';
import type { Actor } from 'objects';
import {
  FORGETTING_PREFIX,
  RUNMARKS_PREFIX,
  RUNSTATS_PREFIX,
  runMarkKey,
  runMarksPrefix,
  type RunMarker,
} from './src/runs/run-keys.ts';
import { CARD_FILES, CardDoor, cardDoorAt, cardKey, cardTryKey } from './src/cards/cards.store.ts';
import { kindKeyspaceHeld } from './src/keyspace/import.store.ts';
import { SUBSCRIPTION_FILES } from './src/subscription/subscription.store.ts';
import { TOKEN_FILES } from './src/token/token.store.ts';
import { workflowsOf } from './src/summary/reads.verb.ts';
export { credentialKeptNow, mintStandingToken } from './src/token/token.store.ts';
import { CardName } from './src/inbox/inbox.model.ts';

/**
 * A program over the Factory door run at once at the store `home` (`StoreRoot`), a refusal thrown as itself: how a test reads and writes
 * the factories the door holds. A test's alone: no program of the package reads a factory but through the Effect it yields.
 * @param home The store's root folder.
 * @param program The program run.
 */
export const factoriesNow = <A, E>(home: string, program: Effect.Effect<A, E, StoreRoot>) => {
  const exit = Effect.runSyncExit(Effect.provideService(program, StoreRoot, home));
  if (Exit.isFailure(exit)) throw Cause.squash(exit.cause);
  return exit.value;
};

/**
 * What the store `home` knows of where workflows, agents and skills are kept besides its own folders: its factories' repositories.
 * @param home The store's root folder.
 */
export const knownAt = (home: string) => factoriesNow(home, knownIn(home));

/** The program `use` of the Factory door. */
const throughDoor = <A, E>(use: (door: FactoryDoorShape) => Effect.Effect<A, E>) => Effect.flatMap(FactoryDoor, use);

/** `factoriesDirAt` at the test's root. */
export const factoriesDir = () => factoriesDirAt(wfRoot(process.env));

/**
 * The names of the factories the store `home` holds a record of, in the door's order: the default factory, which is no record, is not one.
 * @param home The store's root folder.
 */
export const factoryNamesAt = (home: string) =>
  factoriesNow(
    home,
    throughDoor((door) => door.factories.list()),
  ).filter((name) => name !== DEFAULT_NAMESPACE);

/**
 * Every factory the store `home` lists, each read or with why it does not read.
 * @param home The store's root folder.
 */
export const readFactoriesAt = (home: string) =>
  factoriesNow(
    home,
    throughDoor((door) => door.factories.listed()),
  );

/**
 * The factory `name` of the store `home` as a run started in it reads it.
 * @param home The store's root folder.
 * @param name The factory's name.
 * @param notDone What the caller did not do, said at the end of a refusal.
 */
export const readFactoryAt = (home: string, name: string, notDone = 'Nothing was started.') =>
  factoriesNow(
    home,
    Effect.gen(function* () {
      const record = yield* Effect.flatMap(FactoryDoor, (door) =>
        door.factories
          .read(FactoryName.read(name))
          .pipe(
            Effect.catchTag('Missing', (miss) =>
              Effect.fail(new Missing({ message: miss.message.replace(/Nothing was read\.$/, notDone) })),
            ),
          ),
      );
      if (isDefaultFactory(record))
        return yield* Effect.fail(new Invalid({ message: `${name} is the default factory, which is no record to read.` }));
      return record;
    }),
  );

/**
 * A factory filed in the store `home` as `nemia factory add` files one: its name and volumes refused as the verb refuses them, the record
 * written by the door. Answers the factory and the key of its record (`file`).
 * @param home The store's root folder.
 * @param opts The factory's name, each `--volume` as typed, the folder a relative one is resolved from, and the template it is made from.
 */
export const addFactoryAt = (
  home: string,
  opts: { name: string; volumes: readonly string[]; cwd?: string; template?: FactoryTemplate },
) => {
  refuseName(opts.name, 'add');
  const volumes = volumesGiven(home, opts.name, opts.volumes, opts.cwd ?? process.cwd());
  const template = opts.template;
  const made = template === undefined ? {} : { template, tree: treeDir(home, opts.name) };
  const stored = template === undefined && workedOnNone(volumes) ? { instruction: { store: true as const } } : {};
  const factory: Factory = { name: opts.name, volumes, workflows: [], hires: {}, schedules: {}, ...made, ...stored };
  return {
    factory,
    file: factoriesNow(
      home,
      throughDoor((door) => door.factories.create(factory)),
    ),
  };
};

/**
 * A factory filed in the store `home` as it is, its record written by the door: answers the record's key.
 * @param home The store's root folder.
 * @param factory The factory filed.
 */
export const createFactoryAt = (home: string, factory: Factory) =>
  factoriesNow(
    home,
    throughDoor((door) => door.factories.create(factory)),
  );

/**
 * A factory's record written over at the store `home`, as it is: answers the record's key.
 * @param home The store's root folder.
 * @param factory The factory written.
 */
export const rewriteFactoryAt = (home: string, factory: Factory) =>
  factoriesNow(
    home,
    throughDoor((door) => door.factories.rewrite(factory)),
  );

/**
 * A factory's record planted at the store `home` as the text given, unchecked: created where none is there, written over where one is.
 * What a test plants to see how the door reads a record that is no factory, or one of an earlier shape.
 * @param home The store's root folder.
 * @param name The factory's name.
 * @param text The record's text.
 */
export const plantFactory = (home: string, name: string, text: string) => {
  factoriesTakenUp(home);
  plantKey(home, factoryKey(name), text);
};

/** The files of the store `home` from before the keyspace, which a test planted, taken up as the door takes them up when it opens. */
const factoriesTakenUp = (home: string) => void Effect.runSync(kindKeyspaceHeld(home, FACTORY_FILES));

/**
 * A record planted at `key` in the store `home` as the text given, unchecked: created where none is there, written over where one is.
 * @param home The store's root folder.
 * @param key The record's key.
 * @param text The record's text.
 */
export const plantKey = (home: string, key: string, text: string) => {
  if (placeOfKey(key) !== undefined) return planted(home, key, text, undefined);
  const keyspace = keyspaceNow(home);
  const held = Effect.runSync(keyspace.get(key));
  void Effect.runSync(
    keyspace.write(
      key,
      held === undefined ? { verb: 'create', expected: null, value: text } : { verb: 'update', expected: held.revision, value: text },
    ),
  );
};

/**
 * The text a factory's record holds at the store `home`, raw: undefined where none is there.
 * @param home The store's root folder.
 * @param name The factory's name.
 */
export const factoryText = (home: string, name: string) => {
  factoriesTakenUp(home);
  return recordText(home, factoryKey(name));
};

/**
 * The factory `name` taken away from the store `home` wherever it is held: its records, and the file it was planted as where it was not
 * taken up yet; one that is not there is passed over. What a test does to take back a factory it planted.
 * @param home The store's root folder.
 * @param name The factory's name.
 */
export const dropFactory = (home: string, name: string) => {
  for (const key of [factoryKey, serversKey, appliedKey, accessKey]) dropRecord(home, key(name));
  fs.rmSync(path.join(factoriesDirAt(home), `${name}.json`), { force: true });
};

/**
 * Every factory of the store `home` taken away: its records (the factory, its servers and its status) and its folder, the
 * default factory's servers among them. What a test does to start from a store with no factory.
 * @param home The store's root folder.
 */
export const clearFactories = (home: string) => {
  for (const prefix of [FACTORIES_PREFIX, SERVERS_PREFIX, APPLIED_PREFIX, ACCESS_PREFIX])
    for (const key of keysUnder(home, prefix)) dropRecord(home, key);
  fs.rmSync(factoriesDirAt(home), { recursive: true, force: true });
};

/**
 * The records of an earlier release's volumes moved once to one list at the store `home`, answering each moved and each left with why.
 * @param home The store's root folder.
 */
export const volumesMovedAt = (home: string) =>
  factoriesNow(
    home,
    throughDoor((door) => door.factories.moveVolumes()),
  );

/**
 * A RoleBinding named for the agent `agent` in the factory `factory` at the store `home`, giving it the ClusterRole `role` there: how a
 * test
 * turns Nemia on in a factory. A refusal of the Role door is thrown.
 * @param home The store's root folder.
 * @param factory The factory the binding is in.
 * @param role The ClusterRole it gives: `edit` to act and ask, `admin` to answer too.
 * @param agent The agent it names, Nemia by default.
 * @param inNamespace The namespace its subject names, where it names one: the agent of that factory, not hers.
 */
export const bindNemia = (home: string, factory = 'acme', role = 'edit', agent = 'nemia', inNamespace?: string) =>
  factoriesNow(
    home,
    Effect.flatMap(RoleDoor, (door) =>
      door.bindings.write({
        namespace: factory,
        name: agent,
        since: new Date().toISOString(),
        spec: {
          roleRef: { kind: 'ClusterRole', name: role },
          subjects: [{ kind: 'Agent', name: agent, ...(inNamespace === undefined ? {} : { namespace: inNamespace }) }],
        },
      }),
    ),
  );

/**
 * Every binding that names Nemia removed at the store `home`: how a test turns her off. A refusal of the Role door is thrown.
 * @param home The store's root folder.
 */
export const unbindNemia = (home: string) =>
  factoriesNow(
    home,
    Effect.gen(function* () {
      const door = yield* RoleDoor;
      for (const one of yield* bindingsNaming('nemia')) {
        if (one.factory === null) yield* door.clusterBindings.remove(null, one.name);
        else yield* door.bindings.remove(one.factory, one.name);
      }
    }),
  );

/**
 * The servers of the factory `name` at the store `home`, as its record holds them: none where it has none.
 * @param home The store's root folder.
 * @param name The factory's name.
 */
export const readFactoryServers = (home: string, name: string) =>
  factoriesNow(
    home,
    throughDoor((door) => door.servers.read(FactoryName.read(name))),
  );

/**
 * The servers of the factory `name` written at the store `home`.
 * @param home The store's root folder.
 * @param name The factory's name.
 * @param servers The servers written.
 */
export const writeFactoryServers = (home: string, name: string, servers: FactoryServers) =>
  factoriesNow(
    home,
    throughDoor((door) => door.servers.write(FactoryName.read(name), servers)),
  );

/**
 * What the controller last observed of the factory `name` at the store `home`: undefined where it observed none.
 * @param home The store's root folder.
 * @param name The factory's name.
 */
export const readStatus = (home: string, name: string) =>
  factoriesNow(
    home,
    throughDoor((door) => door.status.read(FactoryName.read(name))),
  );

/**
 * What the controller observed of the factory `name` written at the store `home`.
 * @param home The store's root folder.
 * @param name The factory's name.
 * @param status The status written.
 */
export const writeStatus = (home: string, name: string, status: Status) =>
  factoriesNow(
    home,
    throughDoor((door) => door.status.write(FactoryName.read(name), status)),
  );

/**
 * The factory `name` removed from the store `home` with its servers and status, one that does not read included.
 * @param home The store's root folder.
 * @param name The factory's name.
 */
export const removeFactoryAt = (home: string, name: string) => {
  refuseName(name, 'rm');
  return {
    file: factoriesNow(
      home,
      throughDoor((door) => door.factories.remove(FactoryName.read(name))),
    ),
  };
};

/**
 * a Hire applied (`nemia apply -f hire.yaml`) at the store `home`: the agent `opts.agent` hired into the step `opts.step`;
 * answers the record's key and the agent
 * it replaced.
 * @param home The store's root folder.
 * @param opts The factory's name, the agent, the step as `<workflow>/<step>`, and the store whose `workflows/` is looked in, `home` absent.
 */
export const hireAgentAt = (home: string, opts: { factory: string; agent: string; step: string; home?: string }) => {
  const { was, file } = factoriesNow(
    home,
    wire(opts.factory, { verb: 'hire', step: opts.step, agent: opts.agent }, (factory) =>
      ownAgentRefusal(opts.home ?? home, factory, opts.step),
    ),
  );
  const replaced = was.hires[opts.step];
  return { file, ...(replaced !== undefined && replaced !== opts.agent ? { replaced } : {}) };
};

/**
 * a Hire deleted (`nemia delete hires/<name>`) at the store `home`: the hire into `opts.step` taken back; answers the record's
 * key and the agent fired.
 * @param home The store's root folder.
 * @param opts The factory's name and the step as `<workflow>/<step>`.
 */
export const fireAgentAt = (home: string, opts: { factory: string; step: string }) => {
  const { was, file } = factoriesNow(home, wire(opts.factory, { verb: 'fire', step: opts.step }));
  const fired = was.hires[opts.step];
  if (fired === undefined) throw new Missing({ message: unhiredFireRefusal(opts.factory, opts.step, was.hires) });
  return { file, fired };
};

/**
 * a workflow added to the factory's `workflows` (`nemia edit factories/<factory>`) at the store `home`: the workflow
 * `opts.workflow` attached, on the repository `opts.repo` where one is named.
 * @param home The store's root folder.
 * @param opts The factory's name, the workflow's folder name, and the folder name of the repository its runs work on, where one is named.
 */
export const attachWorkflowAt = (home: string, opts: { factory: string; workflow: string; repo?: string }) => {
  const change = { verb: 'attach', workflow: opts.workflow, ...(opts.repo === undefined ? {} : { repo: opts.repo }) } as const;
  const { was, now, file } = factoriesNow(home, wire(opts.factory, change));
  return (now === was ? { file, already: true } : { file }) satisfies { file: string; already?: true };
};

/**
 * `nemia factory words --path` at the store `home`: where the instruction is kept.
 * @param home The store's root folder.
 * @param opts The factory's name, and where its instruction is kept, or undefined to remove the key.
 */
export const setInstructionAt = (home: string, opts: { factory: string; at: InstructionAt | undefined }) => ({
  file: factoriesNow(home, instructionPlaced(opts.factory, opts.at)),
});

/**
 * a Schedule applied (`nemia apply -f schedule.yaml`) at the store `home`: the schedule of `opts.workflow` written, one
 * already there replaced.
 * @param home The store's root folder.
 * @param opts The factory's name, the workflow's folder name, the cron, the brief, the retired repository and the time zone, where given.
 */
export const setScheduleAt = (
  home: string,
  opts: { factory: string; workflow: string; cron: string; brief: string; repo?: string; tz?: string },
) => {
  const schedule = scheduleOf(opts);
  const { was, file } = factoriesNow(
    home,
    wire(opts.factory, { verb: 'schedule', workflow: opts.workflow, schedule }, (factory) => scheduleRefused(factory, opts)),
  );
  const replaced = was.schedules[opts.workflow];
  return { file, schedule, ...(replaced ? { replaced } : {}) };
};

/**
 * a Schedule deleted (`nemia delete schedules/<workflow>`) at the store `home`: the schedule of `opts.workflow` taken off.
 * @param home The store's root folder.
 * @param opts The factory's name and the workflow's folder name.
 */
export const clearScheduleAt = (home: string, opts: { factory: string; workflow: string }) => {
  const { was, file } = factoriesNow(home, wire(opts.factory, { verb: 'unschedule', workflow: opts.workflow }));
  const cleared = was.schedules[opts.workflow];
  if (cleared === undefined) throw new Missing({ message: unscheduledRefusal(opts.factory, opts.workflow, Object.keys(was.schedules)) });
  return { file, cleared };
};

/** Each of the above at the test's root, `WF_ROOT` as the process names it when it is called, read then and never as the module loads. */
const atRoot =
  <A extends unknown[], R>(at: (home: string, ...args: A) => R) =>
  (...args: A) =>
    at(wfRoot(process.env), ...args);

/**
 * One beat of the programs' controller at the store `home` over `engine`: each program the store's factories declare and the engine
 * holds no task of is filed, as the daemon's controller files it.
 * @param home The store's root folder.
 * @param engine The engine the programs' tasks are filed on.
 */
export const programsBeatAt = (home: string, engine: Engine) =>
  Effect.runPromise(
    programsOnce().pipe(
      Effect.provide(EngineService.layer(engine)),
      Effect.provide(tokenDoorAt(home)),
      Effect.provide(StoreRoot.layer(home)),
    ),
  );

/** `programsBeatAt` at the test's root. */
export const programsBeat = atRoot(programsBeatAt);
/** `factoryNamesAt` at the test's root. */
export const factoryNames = atRoot(factoryNamesAt);
/** `readFactoriesAt` at the test's root. */
export const readFactories = atRoot(readFactoriesAt);
/** `addFactoryAt` at the test's root. */
export const addFactory = atRoot(addFactoryAt);
/** `removeFactoryAt` at the test's root. */
export const removeFactory = atRoot(removeFactoryAt);
/** `readFactoryAt` at the test's root. */
export const readFactory = atRoot(readFactoryAt);
/** `hireAgentAt` at the test's root. */
export const hireAgent = atRoot(hireAgentAt);
/** `fireAgentAt` at the test's root. */
export const fireAgent = atRoot(fireAgentAt);
/** `attachWorkflowAt` at the test's root. */
export const attachWorkflow = atRoot(attachWorkflowAt);
/** `setInstructionAt` at the test's root. */
export const setInstruction = atRoot(setInstructionAt);
/** `setScheduleAt` at the test's root. */
export const setSchedule = atRoot(setScheduleAt);
/** `clearScheduleAt` at the test's root. */
export const clearSchedule = atRoot(clearScheduleAt);

/**
 * Open the store `root` as the Run door does, taking up the run files a test planted under it: what a test runs after it wrote a run's
 * record, ask or claim as a file once its process had opened the store. The records are imported, their steps converted and then moved
 * into the run's tables, as the door's open does them.
 * @param root The store's root folder.
 */
export const runFilesImported = (root: string) => Effect.runPromise(importedAt(root));

/** The run files planted under the store `root` taken up by the door's open: none to take up opens no keyspace, so makes no file. */
const importedAt = (root: string) =>
  Effect.suspend(() => {
    const { runs, claims } = runFilesOf(root);
    return runs.length === 0 && claims.length === 0 ? Effect.void : Effect.asVoid(markedKeyspace(root));
  });

/**
 * `program` run at the store `root` (`StoreRoot`), the run files planted there imported first: a test's way to run a program that yields
 * the Run door.
 * @param root The store's root folder.
 * @param program The program run.
 */
export const atStore = <A, E>(root: string, program: Effect.Effect<A, E, StoreRoot>) =>
  runFilesImported(root).then(() => Effect.runPromise(Effect.provideService(program, StoreRoot, root)));

/**
 * The Run door over the keyspace of the store `root`, handed to `use`, the run files planted there imported first.
 * @param root The store's root folder.
 * @param use What the test reads and writes through the door.
 */
export const runDoorAt = <A, E>(root: string, use: (door: RunDoorShape) => Effect.Effect<A, E>) =>
  atStore(root, Effect.flatMap(RunDoor, use));

/**
 * The Run door over the keyspace of the store `root`, each method run at once: a test's synchronous reading and writing of what a program
 * reads through the door, the run files planted there taken up by its open. A test's alone: no program of the package reads a run
 * but through the Effect it yields.
 * @param root The store's root folder.
 */
export const runsNow = (root: string) => {
  const door = Effect.runSync(Effect.provideService(RunDoor, StoreRoot, root));
  return Object.fromEntries(
    Object.entries(door as Record<string, Record<string, (...args: never[]) => Effect.Effect<unknown, unknown, StoreRoot>>>).map(
      ([group, methods]) => [
        group,
        Object.fromEntries(
          Object.entries(methods).map(([name, method]) => [
            name,
            (...args: never[]) => Effect.runSync(Effect.provideService(method(...args), StoreRoot, root)),
          ]),
        ),
      ],
    ),
  ) as RunsLayer;
};

/** The keyspace of the store `root`, opened at once, its planted run files imported first: what a test's raw writes write through. */
const keyspaceNow = (root: string) => Effect.runSync(markedKeyspace(root));

/** The keyspace of the store `root` a read reads, its planted files imported: undefined where it has no keyspace and none planted. */
const keyspaceRead = (root: string) => {
  const { runs, claims } = runFilesOf(root);
  return !fs.existsSync(keyspaceFile(root)) && runs.length === 0 && claims.length === 0 ? undefined : keyspaceNow(root);
};

/**
 * A run as the Run door reads it at the store `root`, at once: what a test reads a run's record by.
 * @param root The store's root folder.
 * @param id The run's id.
 */
export const runRecord = (root: string, id: string) => runsNow(root).runs.read(id);

/**
 * `steps` kept in the frozen store of `root` as `nemia start` keeps a run's, and the hex of their digest: what a planted record names as
 * its `stepsFiles`.
 * @param root The store's root folder.
 * @param steps The steps to keep.
 */
export const keepSteps = (root: string, steps: readonly unknown[]) => Effect.runSync(keptIn(keyspaceNow(root), root, stepsFilesOf(steps)));

/**
 * What a run of the folder `dir` would freeze at `nemia start`: the folder's steps as they read now, kept in the frozen store of `root`,
 * and the hex of their digest; undefined where the folder does not read as a workflow.
 * @param root The store's root folder.
 * @param dir The workflow folder.
 */
export const freezeFolder = (root: string, dir: string) => {
  const { steps } = Effect.runSync(workflowsOf({ workflowDir: dir } as Run, root));
  return steps === null ? undefined : keepSteps(root, steps);
};

/**
 * The steps `run` froze, read from the frozen store of `root` in the order they run; none for a record that names none.
 * @param root The store's root folder.
 * @param run The run, whose `stepsFiles` names them.
 */
export const stepsRecorded = (root: string, run: Pick<Run, 'stepsFiles'>) =>
  run.stepsFiles === undefined ? [] : [...frozenStepsAt(root, run.stepsFiles)];

/** The keyspace compacted past everything written (two sweeps, no window) and its file rebuilt: whether it was. */
const compactedThrough = (keyspace: Keyspace) =>
  Effect.gen(function* () {
    yield* keyspace.compact(0, Date.now());
    yield* keyspace.compact(0, Date.now() + 1);
    return yield* keyspace.shrink;
  });

/**
 * The store `root`, a store of this release, written back as a store of the release before it: each run is a record at its key of the
 * layout before the run's tables (its asks and markers left behind), holding its steps inline (`workflow`) and naming no digest of them, the frozen folders of the steps and the key that says the store was converted are gone,
 * and the file is compacted and rebuilt so it is the size such a store was. What a measure of the conversion at open starts from.
 * @param root The store's root folder.
 */
export const formerStore = (root: string) =>
  Effect.runSync(
    Effect.gen(function* () {
      const keyspace = keyspaceNow(root);
      const hexes = new Set<string>();
      let written = 0;
      for (const row of yield* keyspace.rows.all<{ readonly name: string; readonly doc: string }>("SELECT name, doc FROM runs WHERE namespace = ''")) {
        const raw: Record<string, unknown> = JSON.parse(row.doc);
        const { stepsFiles, ...rest } = raw;
        if (typeof stepsFiles !== 'string') continue;
        hexes.add(stepsFiles);
        const workflow = JSON.parse(fs.readFileSync(path.join(frozenDir(root, stepsFiles), STEPS_FILE), 'utf8'));
        const named = (field: string) => (typeof rest[field] === 'string' ? String(rest[field]) : undefined);
        const agents = rest.agentFiles;
        yield* keyspace.within((tx) =>
          Effect.gen(function* () {
            yield* runRemoved(tx, row.name);
            yield* tx.write(runKey(row.name), {
              verb: 'create',
              expected: null,
              value: JSON.stringify({ ...rest, workflow }),
              points: frozenKeysOf({
                workflow: named('workflowFiles'),
                carried: named('carriedFiles'),
                dependencies: named('dependencyFiles'),
                steps: undefined,
                home: named('frozenHome'),
                agents: typeof agents === 'object' && agents !== null ? Object.values(agents).map(String) : undefined,
              }),
            });
          }),
        );
        written += 1;
      }
      for (const hex of hexes) {
        yield* keyspace.write(frozenKey(hex), { verb: 'delete', expected: null, value: '' });
        fs.chmodSync(frozenDir(root, hex), 0o755);
        fs.rmSync(frozenDir(root, hex), { recursive: true, force: true });
      }
      yield* keyspace.write(STEPS_CONVERTED_KEY, { verb: 'delete', expected: null, value: '' }).pipe(Effect.ignore);
      fs.rmSync(path.join(root, 'db', 'state.db.before-steps'), { force: true });
      yield* compactedThrough(keyspace);
      return written;
    }),
  );

/**
 * The store `root` once the compaction has passed everything written and the file is rebuilt: whether it was, and how many records still
 * hold their steps inline.
 * @param root The store's root folder.
 */
export const compactedStore = (root: string) =>
  Effect.runSync(
    Effect.gen(function* () {
      const keyspace = keyspaceNow(root);
      yield* keyspace.compact(0, Date.now());
      yield* keyspace.compact(0, Date.now() + 1);
      yield* shrunkOnce(keyspace);
      const held = yield* keyspace.get(STEPS_CONVERTED_KEY);
      const shrunk = held !== undefined && stepsConvertedOf(held.value).shrunk;
      const docs = yield* keyspace.rows.all<{ readonly doc: string }>("SELECT doc FROM runs WHERE namespace = ''");
      return { shrunk, inline: docs.filter((row) => row.doc.includes('"workflow":[')).length };
    }),
  );

/**
 * The steps the run `id` froze, as its record at `root` names them (`stepsRecorded`).
 * @param root The store's root folder.
 * @param id The run's id.
 */
export const stepsOfRecord = (root: string, id: string) => stepsRecorded(root, runRecord(root, id));

/**
 * The folder of the step's rendered agent as the run's record names it in the frozen store (`agentFilesAt`); a path nothing holds where
 * the record names none, so a test asks whether it is there.
 * @param root The store's root folder.
 * @param id The run's id.
 * @param step The step's name.
 */
export const agentDirOf = (root: string, id: string, step: string) =>
  agentFilesAt(root, runRecord(root, id), step) ?? path.join(root, 'frozen', 'none', step);

/**
 * Every run as the Run door lists it at the store `root`, at once.
 * @param root The store's root folder.
 * @param said Where a record that does not read is said.
 * @param kept The run a memo keeps for an id, listed as given and its record not read.
 */
export const listRuns = (root: string, said?: (line: string) => void, kept?: (id: string) => Run | undefined) =>
  runsNow(root).runs.list(said, kept);

/**
 * A run's record planted at the store `root` as it is, unchecked, and its claim not made: a test's run, made as no verb would make it.
 * Refused where a record is at its id.
 * @param root The store's root folder.
 * @param run The record planted.
 */
export const writeRun = (root: string, run: Run) =>
  void Effect.runSync(
    keyspaceNow(root).within((tx) =>
      Effect.gen(function* () {
        if ((yield* runRow(tx, run.id)) !== undefined) throw new Error(`writeRun: a record is at ${run.id} already`);
        yield* runPut(tx, run.id, 'record', runRowColumns(run, recordValue(run)), []);
      }),
    ),
  );

/**
 * A run's record written over at the store `root` as it is, unchecked: false where none is there.
 * @param root The store's root folder.
 * @param run The record written.
 */
export const rewriteRun = (root: string, run: Run) =>
  Effect.runSync(
    keyspaceNow(root).within((tx) =>
      Effect.gen(function* () {
        if ((yield* runRow(tx, run.id)) === undefined) return false;
        yield* runPut(tx, run.id, 'record', runRowColumns(run, recordValue(run)), []);
        return true;
      }),
    ),
  );

/**
 * The text a record or an ask holds at its key in the store `root`, raw: undefined where none is there.
 * @param root The store's root folder.
 * @param key The record's key (`runKey`, `askKey`, `claimKey`).
 */
export const recordText = (root: string, key: string) => heldAtKey(root, key)?.value;

/** What a place of a run's tables holds: its text and the revision of the row it hangs from. */
type HeldText = { readonly value: string; readonly revision: number };

/** A key of the old layout (a run's record, ask, marker, word, claim on a child, card claim, forgetting marker or status), read as the table row it is now. */
type Place =
  | { readonly of: 'run'; readonly id: string }
  | { readonly of: 'ask'; readonly id: string; readonly name: string; readonly spent: boolean }
  | { readonly of: 'marker'; readonly id: string; readonly marker: RunMarker }
  | { readonly of: 'said'; readonly id: string; readonly n: number }
  | { readonly of: 'child'; readonly id: string; readonly node: string; readonly part: string }
  | { readonly of: 'claim'; readonly card: string }
  | { readonly of: 'forgetting'; readonly id: string }
  | { readonly of: 'status'; readonly id: string };

/**
 * The place a key of the old layout names, or undefined for a key the keyspace still holds as it is.
 * @param key The key.
 */
const placeOfKey = (key: string): Place | undefined => {
  if (key.startsWith(RUNS_PREFIX)) return { of: 'run', id: key.slice(RUNS_PREFIX.length) };
  if (key.startsWith(CLAIMS_PREFIX)) return { of: 'claim', card: key.slice(CLAIMS_PREFIX.length) };
  if (key.startsWith(FORGETTING_PREFIX)) return { of: 'forgetting', id: key.slice(FORGETTING_PREFIX.length) };
  if (key.startsWith(RUN_FORGETTING_PREFIX)) return { of: 'forgetting', id: key.slice(RUN_FORGETTING_PREFIX.length) };
  if (key.startsWith(RUNSTATUS_PREFIX)) return { of: 'status', id: key.slice(RUNSTATUS_PREFIX.length) };
  if (key.startsWith(ASKS_PREFIX)) {
    const rest = key.slice(ASKS_PREFIX.length);
    const slash = rest.indexOf('/');
    const name = rest.slice(slash + 1);
    const spent = name.startsWith('done/');
    return { of: 'ask', id: rest.slice(0, slash), name: spent ? name.slice('done/'.length) : name, spent };
  }
  if (key.startsWith(RUNMARKS_PREFIX)) {
    const rest = key.slice(RUNMARKS_PREFIX.length);
    const slash = rest.indexOf('/');
    const id = rest.slice(0, slash);
    const name = rest.slice(slash + 1);
    const said = /^said\/(\d+)$/.exec(name);
    if (said?.[1] !== undefined) return { of: 'said', id, n: Number(said[1]) };
    if (name.startsWith('started/')) {
      const [node = '', ...part] = name.slice('started/'.length).split('/');
      return { of: 'child', id, node, part: part.join('/') };
    }
    const marker = RUN_MARKERS.find((m) => m === name);
    if (marker !== undefined) return { of: 'marker', id, marker };
  }
  return undefined;
};

/** The run's table row that `place` hangs from, and the revision it is at. */
const heldAtPlace = (keyspace: RowReads, place: Place) => {
  const rows = (text: string, params: readonly Cell[]) =>
    Effect.map(keyspace.rows.all<HeldText>(text, params), (found) => found[0]);
  switch (place.of) {
    case 'run':
      return rows("SELECT doc AS value, revision FROM runs WHERE namespace = '' AND name = ?", [place.id]);
    case 'status':
      return rows("SELECT status AS value, revision FROM runs WHERE namespace = '' AND name = ? AND status IS NOT NULL", [place.id]);
    case 'marker':
      return rows(`SELECT ${place.marker} AS value, revision FROM runs WHERE namespace = '' AND name = ? AND ${place.marker} IS NOT NULL`, [place.id]);
    case 'ask':
      return rows(
        "SELECT a.doc AS value, r.revision AS revision FROM run_asks a JOIN runs r ON r.namespace = '' AND r.name = a.run WHERE a.run = ? AND a.spent = ? AND a.name = ?",
        [place.id, place.spent ? 1 : 0, place.name],
      );
    case 'said':
      return rows("SELECT s.text AS value, r.revision AS revision FROM run_said s JOIN runs r ON r.namespace = '' AND r.name = s.run WHERE s.run = ? AND s.n = ?", [place.id, place.n]);
    case 'child':
      return Effect.map(
        keyspace.rows.all<{ readonly child: string; readonly revision: number }>(
          "SELECT c.child AS child, r.revision AS revision FROM run_children c JOIN runs r ON r.namespace = '' AND r.name = c.parent WHERE c.parent = ? AND c.node = ? AND c.part = ?",
          [place.id, place.node, place.part],
        ),
        (found) => (found[0] === undefined ? undefined : { value: JSON.stringify({ run: found[0].child }), revision: found[0].revision }),
      );
    case 'claim':
      return rows("SELECT doc AS value, revision FROM card_claims WHERE namespace = '' AND name = ?", [place.card]);
    case 'forgetting':
      return rows("SELECT doc AS value, revision FROM run_forgetting WHERE namespace = '' AND name = ?", [place.id]);
  }
};

/** What the store `root` holds at `key`, in the old layout's words: a run's tables' row, or a record of the keyspace. */
const heldAtKey = (root: string, key: string) => {
  const keyspace = keyspaceRead(root);
  if (keyspace === undefined) return undefined;
  const place = placeOfKey(key);
  return place === undefined ? Effect.runSync(keyspace.get(key)) : Effect.runSync(heldAtPlace(keyspace, place));
};

/** Every key of the old layout the run's tables hold, as the keys they were held at. */
const tableKeys = (keyspace: Keyspace) =>
  Effect.gen(function* () {
    const keys: string[] = [];
    const markers = RUN_MARKERS.map((m) => `(${m} IS NOT NULL) AS ${m}`).join(', ');
    for (const row of yield* keyspace.rows.all<Record<string, number | string>>(
      `SELECT name, (status IS NOT NULL) AS status, ${markers} FROM runs WHERE namespace = ''`,
    )) {
      const id = String(row.name);
      keys.push(`${RUNS_PREFIX}${id}`);
      if (row.status === 1) keys.push(`${RUNSTATUS_PREFIX}${id}`);
      for (const marker of RUN_MARKERS) if (row[marker] === 1) keys.push(runMarkKey(id, marker));
    }
    for (const row of yield* keyspace.rows.all<{ readonly run: string; readonly name: string; readonly spent: number }>('SELECT run, name, spent FROM run_asks'))
      keys.push(`${asksPrefix(row.run)}${row.spent === 1 ? 'done/' : ''}${row.name}`);
    for (const row of yield* keyspace.rows.all<{ readonly run: string; readonly n: number }>('SELECT run, n FROM run_said')) keys.push(`${runMarksPrefix(row.run)}said/${row.n}`);
    for (const row of yield* keyspace.rows.all<{ readonly parent: string; readonly node: string; readonly part: string }>('SELECT parent, node, part FROM run_children'))
      keys.push(`${runMarksPrefix(row.parent)}started/${row.node}${row.part === '' ? '' : `/${row.part}`}`);
    for (const row of yield* keyspace.rows.all<{ readonly name: string }>("SELECT name FROM card_claims WHERE namespace = ''")) keys.push(`${CLAIMS_PREFIX}${row.name}`);
    for (const row of yield* keyspace.rows.all<{ readonly name: string }>("SELECT name FROM run_forgetting WHERE namespace = ''")) keys.push(`${RUN_FORGETTING_PREFIX}${row.name}`);
    return keys;
  });

/**
 * The names under the store `home`'s `runs/` folder, none where the folder is not there: a run's own folders, which a store with no run
 * started has none of.
 * @param home The store's root folder.
 */
export const runFolderNames = (home: string) => {
  const dir = path.join(home, 'runs');
  return fs.existsSync(dir) ? fs.readdirSync(dir) : [];
};

/**
 * The revision a record holds at its key in the store `root`: undefined where none is there. Two reads that answer the same prove no
 * write came between.
 * @param root The store's root folder.
 * @param key The record's key.
 */
export const recordRevision = (root: string, key: string) => heldAtKey(root, key)?.revision;

/**
 * The keys under `prefix` in the store `root`: what a test reads a run's asks by.
 * @param root The store's root folder.
 * @param prefix The keys' prefix (`asksPrefix`).
 */
export const keysUnder = (root: string, prefix: string) => {
  const keyspace = keyspaceRead(root);
  if (keyspace === undefined) return [];
  const named = Effect.runSync(
    Effect.gen(function* () {
      return [...(yield* keyspace.keys(prefix)), ...(yield* tableKeys(keyspace)).filter((key) => key.startsWith(prefix))];
    }),
  );
  return [...new Set(named)].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
};

/**
 * Text planted at a key of the store `root`, over what is there: a test's raw ask or record, written as no verb would write it, a run's
 * record with its open mark, as the Run door writes the two together. A run's record names its steps by `stepsFiles` (`keepSteps`): one
 * that holds them in `workflow` is refused.
 * @param root The store's root folder.
 * @param key The key (`askKey`, `runKey`).
 * @param text What it holds.
 */
export const plantRecord = (root: string, key: string, text: string) => planted(root, key, unsteppedRecord(key, text), pointsOf(key, text));

/**
 * The keys of the frozen records a run's record planted at `key` names (its steps, and its workflow, carried files, dependencies, home
 * and agents where it names them), which it points to as the Run door writes it (`pointing`), so the keyspace refuses to let go of
 * kept content a planted run names (`planted` keeps the pointers to the keys it holds); none for any other key, or a record that names
 * none.
 * @param key The key the text is planted at.
 * @param text The text planted.
 */
const pointsOf = (key: string, text: string) => {
  if (!key.startsWith(RUNS_PREFIX)) return undefined;
  const parsed: unknown = (() => {
    try {
      return JSON.parse(text);
    } catch {
      return null;
    }
  })();
  if (typeof parsed !== 'object' || parsed === null) return undefined;
  const named = (field: string) => {
    const value: unknown = (parsed as Record<string, unknown>)[field];
    return typeof value === 'string' ? value : undefined;
  };
  const agents: unknown = (parsed as Record<string, unknown>).agentFiles;
  const agentFiles =
    typeof agents === 'object' && agents !== null
      ? Object.fromEntries(Object.entries(agents).filter((entry): entry is [string, string] => typeof entry[1] === 'string'))
      : undefined;
  const points = pointing(
    {},
    {
      stepsFiles: named('stepsFiles'),
      workflowFiles: named('workflowFiles'),
      carriedFiles: named('carriedFiles'),
      dependencyFiles: named('dependencyFiles'),
      frozenHome: named('frozenHome'),
      agentFiles,
    },
  ).points;
  return points.length === 0 ? undefined : points;
};

/**
 * The text planted, refused where it is a run's record that holds its steps in `workflow`: a record names its steps by `stepsFiles`,
 * kept by `keepSteps`, and a record as an older version wrote it is planted by `plantRawRecord`.
 * @param key The key the text is planted at.
 * @param text The text planted.
 */
const unsteppedRecord = (key: string, text: string) => {
  if (!key.startsWith(RUNS_PREFIX)) return text;
  const parsed: unknown = (() => {
    try {
      return JSON.parse(text);
    } catch {
      return null;
    }
  })();
  if (typeof parsed === 'object' && parsed !== null && 'workflow' in parsed)
    throw new Error(
      `plantRecord: the record at ${key} holds its steps in \`workflow\`, which the store no longer keeps on a record: plant them with \`stepsFiles: keepSteps(root, steps)\`, or plant a record as an older version wrote it with plantRawRecord`,
    );
  return text;
};

/**
 * Text planted at a key of the keyspace's own table as it is, whatever it holds: a record as an older version wrote it, at the run's
 * key of the layout before the run's tables, with the steps inline in `workflow`, which the store converts when it opens and then moves.
 * @param root The store's root folder.
 * @param key The key (`askKey`, `runKey`).
 * @param text What it holds.
 */
export const plantRawRecord = (root: string, key: string, text: string) =>
  void Effect.runSync(
    Effect.gen(function* () {
      const keyspace = yield* keyspaceAt(keyspaceFile(root));
      const there = yield* keyspace.get(key);
      yield* keyspace.write(key, { verb: there === undefined ? 'create' : 'update', expected: null, value: text });
    }),
  );

/**
 * Text written at a key of the store `root` with its run's open mark, pointing to each of `points` the keyspace holds: a digest a fixture
 * names whose folder it wrote by hand, with no record of it kept, is no kept content and is left unpointed.
 */
const planted = (root: string, key: string, text: string, points: readonly string[] | undefined) =>
  Effect.runSync(
    keyspaceNow(root).within((tx) =>
      Effect.gen(function* () {
        const held: string[] = [];
        for (const point of points ?? []) if ((yield* tx.get(point)) !== undefined) held.push(point);
        const place = placeOfKey(key);
        if (place === undefined) {
          const there = yield* tx.get(key);
          yield* tx.write(key, { verb: there === undefined ? 'create' : 'update', expected: null, value: text, ...(held.length === 0 ? {} : { points: held }) });
          return;
        }
        yield* plantedAt(tx, key, place, text, held);
      }),
    ),
  );

/** The text `text` as the field `name` of a record's JSON, a string, or null where it is none. */
const fieldOf = (read: unknown, name: string) => {
  const value: unknown = typeof read === 'object' && read !== null ? (read as Record<string, unknown>)[name] : undefined;
  return typeof value === 'string' ? value : null;
};

/** The record `text` reads as, or null where it reads as no object. */
const readJson = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};

/**
 * The run's row that a marker, ask, word or claim hangs from, made with an empty record where the run has none: a store of this test's
 * plants the part before the run's record (`plantRecord` at `runKey` writes over it), as a person's file once stood before it, and the
 * door reads such a row as a record that does not read.
 */
const rowOf = (tx: KeyTxn, _key: string, id: string) =>
  Effect.gen(function* () {
    if ((yield* runRow(tx, id)) === undefined)
      yield* runPut(tx, id, 'record', { doc: '{}', factory: null, run_namespace: runNamespace(undefined), card: null, parent: null, created_at: null });
  });

/** `text` planted as the row `place` names, in `tx`: what the Run door writes of that part of a run, its row moved as it moves it. */
const plantedAt = (tx: KeyTxn, key: string, place: Place, text: string, points: readonly string[]) =>
  Effect.gen(function* () {
    switch (place.of) {
      case 'run': {
        const read = readJson(text);
        const factory = fieldOf(read, 'factory');
        const from: unknown = typeof read === 'object' && read !== null ? (read as Record<string, unknown>).from : undefined;
        const by: unknown = typeof read === 'object' && read !== null ? (read as Record<string, unknown>).startedBy : undefined;
        yield* runPut(
          tx,
          place.id,
          'record',
          {
            doc: text,
            factory,
            run_namespace: runNamespace(factory ?? undefined),
            card: fieldOf(from, 'inbox'),
            parent: fieldOf(by, 'run'),
            created_at: fieldOf(read, 'createdAt'),
          },
          points,
        );
        return;
      }
      case 'ask':
        yield* rowOf(tx, key, place.id);
        if (place.spent) {
          yield* tx.rows.run('DELETE FROM run_asks WHERE run = ? AND spent = 1 AND name = ?', [place.id, place.name]);
          yield* tx.rows.run('INSERT INTO run_asks (run, name, spent, of, step, n, at, doc) VALUES (?, ?, 1, NULL, NULL, NULL, NULL, ?)', [place.id, place.name, text]);
          yield* runPutIfThere(tx, place.id, 'ask');
        } else yield* askWritten(tx, place.id, place.name, text, true);
        return;
      case 'marker':
        yield* rowOf(tx, key, place.id);
        yield* runPutIfThere(tx, place.id, place.marker, { [place.marker]: text });
        return;
      case 'said':
        yield* rowOf(tx, key, place.id);
        yield* tx.rows.run('INSERT OR REPLACE INTO run_said (run, n, text) VALUES (?, ?, ?)', [place.id, place.n, text]);
        yield* runPutIfThere(tx, place.id, 'said');
        return;
      case 'child': {
        yield* rowOf(tx, key, place.id);
        const child = claimedBy(text);
        if (child === undefined) throw new Error(`plantRecord: ${key} holds no claim on a run: plant {"run": "<id>"}`);
        yield* tx.rows.run('INSERT OR REPLACE INTO run_children (parent, node, part, child) VALUES (?, ?, ?, ?)', [place.id, place.node, place.part, child]);
        yield* runPutIfThere(tx, place.id, 'child');
        return;
      }
      case 'claim': {
        const claim = claimOf(text);
        if (claim === undefined) throw new Error(`plantRecord: ${key} holds no claim: plant {"run": "<id>"}`);
        yield* claimPut(tx, place.card, claim, (yield* claimRowOf(tx, place.card)) !== undefined);
        return;
      }
      case 'forgetting': {
        const there = yield* tx.rows.all<{ readonly one: number }>("SELECT 1 AS one FROM run_forgetting WHERE namespace = '' AND name = ?", [place.id]);
        yield* tx.put('run_forgetting', { verb: there.length === 0 ? 'create' : 'update', namespace: '', name: place.id, expected: null, columns: { doc: text }, files: [] });
        return;
      }
      case 'status': {
        yield* rowOf(tx, key, place.id);
        const doc = statusIn(text);
        if (doc === null) throw new Error(`plantRecord: ${key} holds no observed status`);
        yield* runPut(tx, place.id, 'status', statusColumns(doc));
        yield* labelsWritten(tx, 'runs', '', place.id, doc.metadata.labels);
        return;
      }
    }
  });

/** The row `place` names taken away in `tx`, there or not. */
const droppedAt = (tx: KeyTxn, place: Place) =>
  Effect.gen(function* () {
    switch (place.of) {
      case 'run':
        yield* runRemoved(tx, place.id);
        return;
      case 'ask':
        yield* tx.rows.run('DELETE FROM run_asks WHERE run = ? AND spent = ? AND name = ?', [place.id, place.spent ? 1 : 0, place.name]);
        yield* runPutIfThere(tx, place.id, 'ask');
        return;
      case 'marker':
        yield* runPutIfThere(tx, place.id, place.marker, { [place.marker]: null });
        return;
      case 'said':
        yield* tx.rows.run('DELETE FROM run_said WHERE run = ? AND n = ?', [place.id, place.n]);
        yield* runPutIfThere(tx, place.id, 'said');
        return;
      case 'child':
        yield* tx.rows.run('DELETE FROM run_children WHERE parent = ? AND node = ? AND part = ?', [place.id, place.node, place.part]);
        yield* runPutIfThere(tx, place.id, 'child');
        return;
      case 'claim':
        if ((yield* claimRowOf(tx, place.card)) !== undefined)
          yield* tx.put('card_claims', { verb: 'delete', namespace: '', name: place.card, expected: null, columns: {}, files: [] });
        return;
      case 'forgetting': {
        const there = yield* tx.rows.all<{ readonly one: number }>("SELECT 1 AS one FROM run_forgetting WHERE namespace = '' AND name = ?", [place.id]);
        if (there.length > 0) yield* tx.put('run_forgetting', { verb: 'delete', namespace: '', name: place.id, expected: null, columns: {}, files: [] });
        return;
      }
      case 'status':
        yield* runPutIfThere(tx, place.id, 'status', { status: null, fingerprint: null, state: null, outcome: null, finished_ms: null, phase: null, unjudged: null });
        yield* tx.rows.run("DELETE FROM labels WHERE kind = 'runs' AND namespace = '' AND name = ?", [place.id]);
        return;
    }
  });

/**
 * The definition index of the store `root` swept once, as the daemon's sweep does: each definition file held numbered, so a test that
 * reads a revision, writes by hand and reads again sees it move as it does in a daemon that has swept.
 * @param root The store's root folder.
 */
export const definitionsIndexed = (root: string) => Effect.runPromise(Effect.provideService(indexSweep(), StoreRoot, root));

/**
 * Every run's record, claim, ask and marker of the store `root` deleted: what a test that empties its store between stories runs beside
 * removing
 * `runs/`, since the keyspace keeps them.
 * @param root The store's root folder.
 */
export const emptyRuns = (root: string) => {
  for (const prefix of [RUNSTATS_PREFIX, RUNS_PREFIX, CLAIMS_PREFIX, RUN_FORGETTING_PREFIX]) for (const key of keysUnder(root, prefix)) dropRecord(root, key);
};

/**
 * The keyspace of the store `root` compacted as the daemon's sweep does at `now`, keeping the last `windowMs`: the revision it
 * compacted up to. A test that sweeps twice, a window apart, sees what a watch from a revision older than the first is refused.
 * @param root The store's root folder.
 * @param windowMs How long a revision is kept at least, in milliseconds.
 * @param now The time of the sweep, in milliseconds.
 */
export const compactedAt = (root: string, windowMs: number, now: number) => Effect.runSync(keyspaceNow(root).compact(windowMs, now));

/**
 * A key of the store `root` deleted, there or not, with the stats record of the run it is the record of (the record points at it).
 * @param root The store's root folder.
 * @param key The key.
 */
export const dropRecord = (root: string, key: string) => {
  const place = placeOfKey(key);
  if (place === undefined) return dropKey(root, key);
  if (place.of === 'run') dropKey(root, runStatsKey(place.id));
  if (keyspaceRead(root) === undefined) return;
  void Effect.runSync(keyspaceNow(root).within((tx) => droppedAt(tx, place)).pipe(Effect.catchTag('KeyRefused', () => Effect.void)));
};

/** A key of the store `root` deleted where it is there and nothing refuses it. */
const dropKey = (root: string, key: string) =>
  void Effect.runSync(
    keyspaceNow(root)
      .write(key, { verb: 'delete', expected: null, value: '' })
      .pipe(Effect.catchTag('KeyRefused', () => Effect.void)),
  );

export {
  askDoneKey,
  askKey,
  askKeyOf,
  asksPrefix,
  claimKey,
  forgettingKey,
  runKey,
  runStatsKey,
  runMarkKey,
  runMarksPrefix,
  runStatusKey,
  saidKey,
} from './src/runs/run-keys.ts';

/**
 * Text planted as one of the run's markers at the store `root`, over what is there: a test's marker, written as no verb would write it. A
 * word said to a step is `said/<n>`.
 * @param root The store's root folder.
 * @param id The run's id.
 * @param marker The marker's name under the run's marks: `cancelled`, `pruned`, `hold`, `unheld`, `labels`, `refresh`, or `said/<n>`.
 * @param text What it holds.
 */
export const plantMarker = (root: string, id: string, marker: RunMarker | `said/${number}`, text: string) =>
  plantRecord(root, `${runMarksPrefix(id)}${marker}`, text);

/**
 * Mark the run cancelled at the store `root`, as `nemia cancel` does where none stands: the first cancellation is kept, its actor with it.
 * Answers the time that stands.
 * @param root The store's root folder.
 * @param id The run's id.
 * @param actor Who calls the run off, where known.
 */
export const markCancelled = (root: string, id: string, actor?: Actor) => {
  const there = recordText(root, runMarkKey(id, 'cancelled'));
  if (there !== undefined) return cancelledIn(there).at;
  const at = new Date().toISOString();
  plantMarker(root, id, 'cancelled', actor ? JSON.stringify({ at, actor }) : at);
  return at;
};

/**
 * The text of one of the run's markers at the store `root`, or undefined where it has none.
 * @param root The store's root folder.
 * @param id The run's id.
 * @param marker The marker's name under the run's marks (`plantMarker`).
 */
export const markerText = (root: string, id: string, marker: RunMarker | `said/${number}`) =>
  recordText(root, `${runMarksPrefix(id)}${marker}`);

/**
 * The names of the markers the run has at the store `root`, sorted: `cancelled`, `hold`, `said/1`, …
 * @param root The store's root folder.
 * @param id The run's id.
 */
export const markerKeys = (root: string, id: string) =>
  keysUnder(root, runMarksPrefix(id)).map((key) => key.slice(runMarksPrefix(id).length));

/**
 * One of the run's markers at the store `root` taken away, there or not.
 * @param root The store's root folder.
 * @param id The run's id.
 * @param marker The marker's name under the run's marks (`plantMarker`).
 */
export const dropMarker = (root: string, id: string, marker: RunMarker | `said/${number}`) =>
  dropRecord(root, `${runMarksPrefix(id)}${marker}`);

/**
 * The key a retry ask of the step's try `n` is written at, as `nemia retry` answers it.
 * @param id The run's id.
 * @param step The step's name.
 * @param n The try asked for.
 */
export const retryAskKey = (id: string, step: string, n: number) => askKey(id, { of: 'try', step, n });

/**
 * The key a round ask of the loop `step`'s round `n` is written at, as `nemia round` answers it.
 * @param id The run's id.
 * @param step The loop's step.
 * @param n The round asked for.
 */
export const roundAskKey = (id: string, step: string, n: number) => askKey(id, { of: 'round', step, n });

/**
 * The key an approval of the gate at the step's try `n` is written at, as `nemia approve` answers it.
 * @param id The run's id.
 * @param step The gated step.
 * @param n The try approved.
 */
export const approvalKey = (id: string, step: string, n: number) => askKey(id, { of: 'gate', step, n });

/**
 * The key an acceptance of the loop `step`'s try `n` is written at, as `nemia approve` of a loop out of rounds answers it.
 * @param id The run's id.
 * @param step The loop's step.
 * @param n The try accepted.
 */
export const acceptKey = (id: string, step: string, n: number) => askKey(id, { of: 'loop', step, n });

/**
 * The names of the run's asks at the store `root`, waiting (`retry-implement-2`) and, under `done/`, spent: what a test reads a run's
 * asks by, as it once listed `runs/<id>.asks/`.
 * @param root The store's root folder.
 * @param id The run's id.
 */
export const askNames = (root: string, id: string) => keysUnder(root, asksPrefix(id)).map((key) => key.slice(asksPrefix(id).length));

/**
 * The text of the run's ask `name` at the store `root` (`retry-implement-2`, `done/approve-ship-1`), or undefined where none is.
 * @param root The store's root folder.
 * @param id The run's id.
 * @param name The ask's name under the run's asks.
 */
export const askText = (root: string, id: string, name: string) => recordText(root, askKeyOf(id, name));

/**
 * Text planted as the run's ask `name` at the store `root`, over what is there: a test's ask, written as no verb would write it.
 * @param root The store's root folder.
 * @param id The run's id.
 * @param name The ask's name under the run's asks.
 * @param text What it holds.
 */
export const plantAsk = (root: string, id: string, name: string, text: string) => plantRecord(root, askKeyOf(id, name), text);

/**
 * The run's ask `name` at the store `root` taken away, there or not.
 * @param root The store's root folder.
 * @param id The run's id.
 * @param name The ask's name under the run's asks.
 */
export const dropAsk = (root: string, id: string, name: string) => dropRecord(root, askKeyOf(id, name));

/**
 * The run's asks waiting at the store `root`, as a pass reads them (`asks.read`).
 * @param root The store's root folder.
 * @param id The run's id.
 */
export const readAsks = (root: string, id: string) => runsNow(root).asks.read(id);

/**
 * Every retry ask of the run at the store `root` that carried a message, waiting or spent (`asks.answers`).
 * @param root The store's root folder.
 * @param id The run's id.
 */
export const readAnswers = (root: string, id: string) => runsNow(root).asks.answers(id);
export { RECORD_CEILING } from './src/keyspace/keyspace.store.ts';
export { deliveryKey, subscriptionKey } from './src/subscription/subscription.store.ts';
export { cardKey, cardTryKey };

/**
 * The text of the card `name` the store `root` holds, as the Card door reads it (a card file dropped into its inbox taken up first), or
 * null where it holds none: what a test reads a card filed or written back by.
 * @param root The store's root folder.
 * @param name The card's name.
 */
export const cardText = (root: string, name: string) =>
  Effect.runSync(Effect.flatMap(CardDoor, (door) => door.cards.read(CardName.read(name))).pipe(Effect.provide(cardDoorAt(root))));

/**
 * The names of the cards the store `root` holds, sorted, as the Card door lists them (a card file dropped into its inbox taken up first).
 * @param root The store's root folder.
 */
export const cardNames = (root: string) =>
  Effect.runSync(Effect.flatMap(CardDoor, (door) => door.cards.entries()).pipe(Effect.provide(cardDoorAt(root)))).map((e) =>
    e.file.slice(0, -'.md'.length),
  );

/**
 * The card `name` planted in the store `root` with `text`, over what is there: a card filed, or written over by hand, as no verb would.
 * @param root The store's root folder.
 * @param name The card's name.
 * @param text The card's text.
 * @param filedAt When it was filed, as an ISO time.
 */
export const plantCard = (root: string, name: string, text: string, filedAt = new Date().toISOString()) =>
  plantRecord(root, cardKey(name), JSON.stringify({ text, filedAt }));

/**
 * Every card and every try of one of the store `root` deleted: what a test that empties its store between stories runs beside removing
 * `inbox/` and `queue/`, since the keyspace keeps them.
 * @param root The store's root folder.
 */
export const emptyCards = (root: string) => {
  for (const key of [...keysUnder(root, '/registry/cards/'), ...keysUnder(root, '/registry/cardtries/')]) dropRecord(root, key);
};

/**
 * Every kind's files of before the keyspace the store `root` holds taken up into its records and moved aside — subscriptions, tokens,
 * cards and tries — as each door's first read takes them up, and the open marks of its runs built, as the daemon's first read builds
 * them: what a test that prints a store
 * before its first read runs first, so the store it prints is the one its reads leave.
 * @param root The store's root folder.
 */
export const kindsTakenUp = (root: string) => {
  for (const kind of [SUBSCRIPTION_FILES, TOKEN_FILES, CARD_FILES, FACTORY_FILES]) void Effect.runSync(kindKeyspaceHeld(root, kind));
  void Effect.runSync(markedKeyspaceHeld(root));
};
