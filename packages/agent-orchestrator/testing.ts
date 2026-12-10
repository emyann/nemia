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
export { appendFeed, emptyFeed, feedEnd, readFeed } from './test/feed-sync.ts';
export { freshMemo } from './src/feed/feed.ts';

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
import { tokenDigest, tokenDoorAt, type StandingTokenFiled, type TokenFiled } from './src/token/token.store.ts';
import { programsOnce } from './src/program/program.verb.ts';
import { indexSweep } from './src/definition-index/definition-index.store.ts';
import { keyspaceAt, keyspaceFile, type Keyspace, type KeyTxn } from './src/keyspace/keyspace.store.ts';
import { isDocTable, tableOfKey, type AccessTable, type TableName } from './src/keyspace/keyspace.ts';
import { markedKeyspace, markedKeyspaceHeld } from './src/runs/records.store.ts';
import {
  askNamesHeld,
  claimedCardsHeld,
  forgottenHeld,
  markerNamesHeld,
  partDropped,
  partHeld,
  partPlanted,
  runIdsHeld,
  type Part,
} from './src/runs/planted.store.ts';
import { runPut, runRemoved, runRow } from './src/runs/rows.store.ts';
import { triesForgotten } from './src/runs/tries.store.ts';
import { runRowColumns } from './src/run-status/index.ts';
import { runFilesOf } from './src/runs/run-files.store.ts';
import { askName } from './src/runs/run-names.ts';
import {
  ASKS_PREFIX,
  CLAIMS_PREFIX,
  FORGETTING_PREFIX,
  RUN_FORGETTING_PREFIX,
  runKey,
  RUNMARKS_PREFIX,
  RUNS_PREFIX,
  RUNSTATUS_PREFIX,
  type RunMarker,
} from './src/runs/run-keys.ts';
import { cancelledIn, recordValue } from './src/record/record.store.ts';
import { keptIn } from './src/frozen/frozen.store.ts';
import { frozenStepsAt, STEPS_FILE, stepsFilesOf } from './src/frozen/steps.store.ts';
import { frozenKey, frozenKeysOf, pointing, STEPS_CONVERTED_KEY } from './src/frozen/frozen-keys.ts';
import { stepsConvertedOf } from './src/frozen/steps-converted.store.ts';
import { shrunkOnce } from './src/keyspace/compact.verb.ts';
import { frozenDir } from './src/record/places.store.ts';
import type { AskKey, Run } from './src/record/record.ts';
import { RunDoor, type RunDoorShape, type RunsLayer } from './src/runs/runs.store.ts';
import type { Actor } from 'objects';
import { CARD_FILES, CardDoor, cardDoorAt, cardIndexed, cardUnindexed } from './src/cards/cards.store.ts';
import { docRow, docRows, dropDocRow, putDocRow } from './src/keyspace/rows.store.ts';
import { kindKeyspaceHeld } from './src/keyspace/import.store.ts';
import { SUBSCRIPTION_FILES } from './src/subscription/subscription.store.ts';
import { TOKEN_FILES } from './src/token/token.store.ts';
import { workflowsOf } from './src/summary/reads.verb.ts';
export { credentialKeptNow, mintStandingToken } from './src/token/token.store.ts';
import { CardName } from './src/inbox/inbox.model.ts';
import { taskEntriesInserted, taskEventRows } from './src/task-events/task-events.store.ts';
export { taskStoreOps } from './src/runtime-client.ts';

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

/** The table a key or a prefix is under where it is a doc table's, none for a key of Kine's. */
const docTableOf = (key: string) => {
  const table = tableOfKey(key);
  return table !== undefined && isDocTable(table) ? table : undefined;
};

/** The record at `key` in `keyspace`, read from its table where a doc table holds the key. */
const heldAt = (keyspace: Keyspace, key: string) => (docTableOf(key) === undefined ? keyspace.get(key) : keyspace.docGet(key));

/**
 * A record planted at `key` in the store `home` as the text given, unchecked: created where none is there, written over where one is.
 * @param home The store's root folder.
 * @param key The record's key.
 * @param text The record's text.
 */
export const plantKey = (home: string, key: string, text: string) => {
  refuseRunKey('plantKey', key);
  const keyspace = keyspaceNow(home);
  const held = Effect.runSync(heldAt(keyspace, key));
  const write =
    held === undefined
      ? ({ verb: 'create', expected: null, value: text } as const)
      : ({ verb: 'update', expected: held.revision, value: text } as const);
  void Effect.runSync(docTableOf(key) === undefined ? keyspace.write(key, write) : keyspace.docWrite(key, write));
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
 * layout before the run's tables (its asks and markers left behind), holding its steps inline (`workflow`) and naming no digest of
 * them, the frozen folders of the steps and the key that says the store was converted are gone,
 * and the file is compacted and rebuilt so it is the size such a store was. What a measure of the conversion at open starts from.
 * @param root The store's root folder.
 */
export const formerStore = (root: string) =>
  Effect.runSync(
    Effect.gen(function* () {
      const keyspace = keyspaceNow(root);
      const hexes = new Set<string>();
      let written = 0;
      for (const row of yield* keyspace.rows.all<{ readonly name: string; readonly doc: string }>(
        "SELECT name, doc FROM runs WHERE namespace = ''",
      )) {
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
        yield* keyspace.docWrite(frozenKey(hex), { verb: 'delete', expected: null, value: '' });
        fs.chmodSync(frozenDir(root, hex), 0o755);
        fs.rmSync(frozenDir(root, hex), { recursive: true, force: true });
      }
      yield* keyspace.docWrite(STEPS_CONVERTED_KEY, { verb: 'delete', expected: null, value: '' }).pipe(Effect.ignore);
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
      const held = yield* keyspace.docGet(STEPS_CONVERTED_KEY);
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
  Effect.runSync(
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
 * The text a record holds at its key in the store `root`, raw: undefined where none is there. A run's parts are read by their rows
 * (`runText`, `askText`, `markerText`, `claimText`), never by a key.
 * @param root The store's root folder.
 * @param key The record's key (`appliedKey`, say).
 */
export const recordText = (root: string, key: string) => heldAtKey(root, key)?.value;

/** What the store `root` holds at `key`, a key of no run's part. */
const heldAtKey = (root: string, key: string) => {
  refuseRunKey('recordText', key);
  const keyspace = keyspaceRead(root);
  return keyspace === undefined ? undefined : Effect.runSync(heldAt(keyspace, key));
};

/**
 * The keys a run's parts are announced under, which name rows of the run's tables and no record of the keyspace, and the old layout's
 * keys of a run's asks, markers and forgetting marker, which the store moves into those rows when it opens.
 */
const RUN_ROW_PREFIXES = [
  RUNS_PREFIX,
  RUNSTATUS_PREFIX,
  RUN_FORGETTING_PREFIX,
  CLAIMS_PREFIX,
  ASKS_PREFIX,
  RUNMARKS_PREFIX,
  FORGETTING_PREFIX,
] as const;

/**
 * Refuses a key that names a run's part: a run, its status, a card's claim and a forgetting marker are rows, planted and read by the
 * planters named in the refusal. A prefix wider than theirs (`/registry/`) lists the keyspace's own records, none of a run's.
 */
const refuseRunKey = (verb: string, key: string) => {
  if (RUN_ROW_PREFIXES.some((prefix) => key.startsWith(prefix)))
    throw new Error(
      `${verb}: ${key} names a run's rows, which no key holds: plant and read them with plantRun, plantRunStatus, plantClaim, plantForgetting, plantAsk and plantMarker, and their readers (runText, runIds, askText, markerText, claimText)`,
    );
};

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
 * The keys under `prefix` in the store `root`, sorted: a run's parts are listed by their rows (`runIds`, `askNames`, `markerKeys`).
 * @param root The store's root folder.
 * @param prefix The keys' prefix (`'/registry/cards/'`).
 */
export const keysUnder = (root: string, prefix: string) => {
  refuseRunKey('keysUnder', prefix);
  const keyspace = keyspaceRead(root);
  if (keyspace === undefined) return [];
  const docs = docTableOf(prefix);
  if (docs !== undefined)
    return Effect.runSync(keyspace.docList(docs))
      .records.map((record) => record.key)
      .filter((key) => key.startsWith(prefix));
  return [...Effect.runSync(keyspace.keys(prefix))].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
};

/**
 * Text planted at a key of the store `root`, over what is there: a test's raw record, written as no verb would write it. A run's parts are
 * planted by their rows (`plantRun`, `plantAsk`, `plantMarker`, `plantClaim`), never at a key.
 * @param root The store's root folder.
 * @param key The key (`appliedKey`, say).
 * @param text What it holds.
 */
export const plantRecord = (root: string, key: string, text: string) => {
  refuseRunKey('plantRecord', key);
  Effect.runSync(keyspaceNow(root).within((tx) => plantedPlain(tx, key, text)));
};

/**
 * The keys of the frozen records a run's record names (its steps, and its workflow, carried files, dependencies, home and agents where it
 * names them), which it points to as the Run door writes it (`pointing`), so the keyspace refuses to let go of kept content a planted run
 * names; none for a record that names none.
 * @param text The record's text.
 */
const pointsOf = (text: string) => {
  const parsed = parsedOf(text);
  if (typeof parsed !== 'object' || parsed === null) return [];
  const named = (field: string) => {
    const value: unknown = (parsed as Record<string, unknown>)[field];
    return typeof value === 'string' ? value : undefined;
  };
  const agents: unknown = (parsed as Record<string, unknown>).agentFiles;
  const agentFiles =
    typeof agents === 'object' && agents !== null
      ? Object.fromEntries(Object.entries(agents).filter((entry): entry is [string, string] => typeof entry[1] === 'string'))
      : undefined;
  return pointing(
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
};

/** The JSON `text` reads as, or null where it reads as none. */
const parsedOf = (text: string) => {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
};

/**
 * A run's record planted at the store `root` as the text given, unchecked, over what is there: the run's row, as the Run door writes it,
 * its factory, card, parent and creation read off the text, pointing to each frozen record it names that the keyspace holds (a digest a
 * fixture names whose folder it wrote by hand, with no record of it kept, is left unpointed). A record names its steps by `stepsFiles`
 * (`keepSteps`): one that holds them in `workflow` is refused, and a record as an older version wrote it is planted by `plantRawRecord`.
 * @param root The store's root folder.
 * @param id The run's id.
 * @param text The record's text.
 */
export const plantRun = (root: string, id: string, text: string) => {
  const parsed = parsedOf(text);
  if (typeof parsed === 'object' && parsed !== null && 'workflow' in parsed)
    throw new Error(
      `plantRun: the record of ${id} holds its steps in \`workflow\`, which the store no longer keeps on a record: plant them with \`stepsFiles: keepSteps(root, steps)\`, or plant a record as an older version wrote it with plantRawRecord`,
    );
  Effect.runSync(
    keyspaceNow(root).within((tx) =>
      Effect.gen(function* () {
        const held: string[] = [];
        for (const point of pointsOf(text)) if ((yield* heldIn(tx, point)) !== undefined) held.push(point);
        yield* partPlanted(tx, { of: 'run', id }, text, held);
      }),
    ),
  );
};

/**
 * Text planted at a key of the keyspace's own table as it is, whatever it holds: a record as an older version wrote it, at the run's
 * key of the layout before the run's tables, with the steps inline in `workflow`, which the store converts when it opens and then moves.
 * @param root The store's root folder.
 * @param key The key (`runKey`, say).
 * @param text What it holds.
 */
export const plantRawRecord = (root: string, key: string, text: string) =>
  Effect.runSync(
    Effect.gen(function* () {
      const keyspace = yield* keyspaceAt(keyspaceFile(root));
      const there = yield* keyspace.get(key);
      yield* keyspace.write(key, { verb: there === undefined ? 'create' : 'update', expected: null, value: text });
    }),
  );

/** The record at `key` in `tx`, read from the table that holds it where a doc table does, else from Kine's. */
const heldIn = (tx: KeyTxn, key: string) => (docTableOf(key) === undefined ? tx.get(key) : tx.docGet(key));

/** `text` written at a key that is no run's part, in `tx`: in its doc table where it has one, else in Kine's. */
const plantedPlain = (tx: KeyTxn, key: string, text: string) =>
  Effect.gen(function* () {
    const verb = (yield* heldIn(tx, key)) === undefined ? 'create' : 'update';
    if (docTableOf(key) !== undefined) yield* tx.docWrite(key, { verb, expected: null, value: text });
    else yield* tx.write(key, { verb, expected: null, value: text });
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
  const keyspace = keyspaceRead(root);
  if (keyspace === undefined) return;
  Effect.runSync(
    keyspace.within((tx) =>
      Effect.gen(function* () {
        for (const id of yield* runIdsHeld(tx)) {
          yield* runRemoved(tx, id);
          yield* triesForgotten(tx, id);
        }
        for (const card of yield* claimedCardsHeld(tx)) yield* partDropped(tx, { of: 'claim', card });
        for (const id of yield* forgottenHeld(tx)) yield* partDropped(tx, { of: 'forgetting', id });
      }),
    ),
  );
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
 * A key of the store `root` deleted, there or not, where nothing refuses it: a run's parts are dropped by their rows (`dropRun`).
 * @param root The store's root folder.
 * @param key The key.
 */
export const dropRecord = (root: string, key: string) => {
  refuseRunKey('dropRecord', key);
  const keyspace = keyspaceNow(root);
  const gone = { verb: 'delete', expected: null, value: '' } as const;
  return void Effect.runSync(
    (docTableOf(key) === undefined ? keyspace.write(key, gone) : keyspace.docWrite(key, gone)).pipe(
      Effect.catchTag('KeyRefused', () => Effect.void),
    ),
  );
};

/** A part of a run read at the store `root`: its text and the revision of its row, or undefined where it is not there. */
const partNow = (root: string, part: Part) => {
  const keyspace = keyspaceRead(root);
  return keyspace === undefined ? undefined : Effect.runSync(partHeld(keyspace, part));
};

/** A part of a run planted at the store `root` as the text given, over what is there. */
const partPlantedNow = (root: string, part: Part, text: string) =>
  Effect.runSync(keyspaceNow(root).within((tx) => partPlanted(tx, part, text)));

/** A part of a run at the store `root` taken away, there or not. */
const partDroppedNow = (root: string, part: Part) => {
  if (keyspaceRead(root) === undefined) return;
  Effect.runSync(
    keyspaceNow(root)
      .within((tx) => partDropped(tx, part))
      .pipe(Effect.catchTag('KeyRefused', () => Effect.void)),
  );
};

/** What the rows of the store `root` answer to `read`, none where it has no keyspace. */
const rowsNow = <A>(root: string, read: (keyspace: Keyspace) => Effect.Effect<A>, none: A) => {
  const keyspace = keyspaceRead(root);
  return keyspace === undefined ? none : Effect.runSync(read(keyspace));
};

/**
 * The text a run's record holds at the store `root`, raw: undefined where the run has no row.
 * @param root The store's root folder.
 * @param id The run's id.
 */
export const runText = (root: string, id: string) => partNow(root, { of: 'run', id })?.value;

/**
 * A run's row taken away from the store `root` with every row that hangs from it, there or not.
 * @param root The store's root folder.
 * @param id The run's id.
 */
export const dropRun = (root: string, id: string) => partDroppedNow(root, { of: 'run', id });

/**
 * The ids of the runs the store `root` holds a row of, sorted.
 * @param root The store's root folder.
 */
export const runIds = (root: string) => rowsNow(root, runIdsHeld, []);

/**
 * Every part of the run at the store `root` as its rows hold it: its record, its asks and its markers, each by its name with its text.
 * What a test compares before and after to see that nothing of a run was written.
 * @param root The store's root folder.
 * @param id The run's id.
 */
export const runRows = (root: string, id: string) => ({
  record: runText(root, id),
  asks: Object.fromEntries(askNames(root, id).map((name) => [name, askText(root, id, name)])),
  markers: Object.fromEntries(markerKeys(root, id).map((name) => [name, markerText(root, id, name as RunMarker)])),
});

/**
 * The observed status planted for a run at the store `root`, over what is there, as the run controller writes it.
 * @param root The store's root folder.
 * @param id The run's id.
 * @param text The status, as the run controller writes it.
 */
export const plantRunStatus = (root: string, id: string, text: string) => partPlantedNow(root, { of: 'status', id }, text);

/**
 * The text of a run's observed status at the store `root`: undefined where it has none.
 * @param root The store's root folder.
 * @param id The run's id.
 */
export const runStatusText = (root: string, id: string) => partNow(root, { of: 'status', id })?.value;

/**
 * A run's observed status at the store `root` taken away, there or not.
 * @param root The store's root folder.
 * @param id The run's id.
 */
export const dropRunStatus = (root: string, id: string) => partDroppedNow(root, { of: 'status', id });

/**
 * A run's claim on the card `card` planted at the store `root`, over what is there.
 * @param root The store's root folder.
 * @param card The card's name.
 * @param text The claim, `{"run": "<id>"}`.
 */
export const plantClaim = (root: string, card: string, text: string) => partPlantedNow(root, { of: 'claim', card }, text);

/**
 * The text of the claim a run holds on the card `card` at the store `root`: undefined where none holds one.
 * @param root The store's root folder.
 * @param card The card's name.
 */
export const claimText = (root: string, card: string) => partNow(root, { of: 'claim', card })?.value;

/**
 * The claim on the card `card` at the store `root` taken away, there or not.
 * @param root The store's root folder.
 * @param card The card's name.
 */
export const dropClaim = (root: string, card: string) => partDroppedNow(root, { of: 'claim', card });

/**
 * The cards a run holds a claim on at the store `root`, sorted.
 * @param root The store's root folder.
 */
export const claimedCards = (root: string) => rowsNow(root, claimedCardsHeld, []);

/**
 * The marker `nemia delete runs` keeps of a run it forgets planted at the store `root`, over what is there.
 * @param root The store's root folder.
 * @param id The run's id.
 * @param text What it holds.
 */
export const plantForgetting = (root: string, id: string, text: string) => partPlantedNow(root, { of: 'forgetting', id }, text);

/**
 * The text of the marker `nemia delete runs` keeps of the run at the store `root`: undefined where it keeps none.
 * @param root The store's root folder.
 * @param id The run's id.
 */
export const forgettingText = (root: string, id: string) => partNow(root, { of: 'forgetting', id })?.value;

/**
 * A marker of a run by its name: one of its markers, a word said to its steps (`said/<n>`), or a node's claim
 * (`started/<node>[/<part>]`).
 */
const markerPart = (id: string, marker: RunMarker | `said/${number}` | `started/${string}`) => {
  const said = /^said\/(\d+)$/.exec(marker);
  if (said?.[1] !== undefined) return { of: 'said', id, n: Number(said[1]) } satisfies Part;
  if (marker.startsWith('started/')) {
    const [node = '', ...part] = marker.slice('started/'.length).split('/');
    return { of: 'child', id, node, part: part.join('/') } satisfies Part;
  }
  return { of: 'marker', id, marker: marker as RunMarker } satisfies Part;
};

/**
 * Text planted as one of the run's markers at the store `root`, over what is there: a test's marker, written as no verb would write it. A
 * word said to a step is `said/<n>`, and the claim a node holds on the run it started `started/<node>[/<part>]`, holding `{"run": "<id>"}`.
 * @param root The store's root folder.
 * @param id The run's id.
 * @param marker The marker's name: `cancelled`, `pruned`, `hold`, `unheld`, `labels`, `refresh`, `said/<n>` or `started/<node>`.
 * @param text What it holds.
 */
export const plantMarker = (root: string, id: string, marker: RunMarker | `said/${number}` | `started/${string}`, text: string) =>
  partPlantedNow(root, markerPart(id, marker), text);

/**
 * Mark the run cancelled at the store `root`, as `nemia cancel` does where none stands: the first cancellation is kept, its actor with it.
 * Answers the time that stands.
 * @param root The store's root folder.
 * @param id The run's id.
 * @param actor Who calls the run off, where known.
 */
export const markCancelled = (root: string, id: string, actor?: Actor) => {
  const there = markerText(root, id, 'cancelled');
  if (there !== undefined) return cancelledIn(there).at;
  const at = new Date().toISOString();
  plantMarker(root, id, 'cancelled', actor ? JSON.stringify({ at, actor }) : at);
  return at;
};

/**
 * The text of one of the run's markers at the store `root`, or undefined where it has none.
 * @param root The store's root folder.
 * @param id The run's id.
 * @param marker The marker's name (`plantMarker`).
 */
export const markerText = (root: string, id: string, marker: RunMarker | `said/${number}` | `started/${string}`) =>
  partNow(root, markerPart(id, marker))?.value;

/**
 * The names of the markers the run has at the store `root`, sorted: `cancelled`, `hold`, `said/1`, `started/ship`, …
 * @param root The store's root folder.
 * @param id The run's id.
 */
export const markerKeys = (root: string, id: string) => rowsNow(root, (keyspace) => markerNamesHeld(keyspace, id), []);

/**
 * One of the run's markers at the store `root` taken away, there or not.
 * @param root The store's root folder.
 * @param id The run's id.
 * @param marker The marker's name (`plantMarker`).
 */
export const dropMarker = (root: string, id: string, marker: RunMarker | `said/${number}` | `started/${string}`) =>
  partDroppedNow(root, markerPart(id, marker));

/**
 * The name a retry ask of the step's try `n` is written under, as `nemia retry` names it.
 * @param step The step's name.
 * @param n The try asked for.
 */
export const retryAsk = (step: string, n: number) => askName({ of: 'try', step, n });

/**
 * The name a round ask of the loop `step`'s round `n` is written under, as `nemia round` names it.
 * @param step The loop's step.
 * @param n The round asked for.
 */
export const roundAsk = (step: string, n: number) => askName({ of: 'round', step, n });

/**
 * The name an approval of the gate at the step's try `n` is written under, as `nemia approve` names it.
 * @param step The gated step.
 * @param n The try approved.
 */
export const approvalAsk = (step: string, n: number) => askName({ of: 'gate', step, n });

/**
 * The name an acceptance of the loop `step`'s try `n` is written under, as `nemia approve` of a loop out of rounds names it.
 * @param step The loop's step.
 * @param n The try accepted.
 */
export const acceptAsk = (step: string, n: number) => askName({ of: 'loop', step, n });

/** An ask of the run by its name, a spent one under `done/`. */
const askPart = (id: string, name: string) =>
  name.startsWith('done/')
    ? ({ of: 'ask', id, name: name.slice('done/'.length), spent: true } satisfies Part)
    : ({ of: 'ask', id, name, spent: false } satisfies Part);

/**
 * The names of the run's asks at the store `root`, waiting (`retry-implement-2`) and, under `done/`, spent, sorted.
 * @param root The store's root folder.
 * @param id The run's id.
 */
export const askNames = (root: string, id: string) => rowsNow(root, (keyspace) => askNamesHeld(keyspace, id), []);

/**
 * The text of the run's ask `name` at the store `root` (`retry-implement-2`, `done/approve-ship-1`), or undefined where none is.
 * @param root The store's root folder.
 * @param id The run's id.
 * @param name The ask's name, a spent one under `done/`.
 */
export const askText = (root: string, id: string, name: string) => partNow(root, askPart(id, name))?.value;

/**
 * Text planted as the run's ask `name` at the store `root`, over what is there: a test's ask, written as no verb would write it.
 * @param root The store's root folder.
 * @param id The run's id.
 * @param name The ask's name, a spent one under `done/`.
 * @param text What it holds.
 */
export const plantAsk = (root: string, id: string, name: string, text: string) => partPlantedNow(root, askPart(id, name), text);

/**
 * The run's ask `name` at the store `root` taken away, there or not.
 * @param root The store's root folder.
 * @param id The run's id.
 * @param name The ask's name, a spent one under `done/`.
 */
export const dropAsk = (root: string, id: string, name: string) => partDroppedNow(root, askPart(id, name));

/**
 * Where the Run door tells a person the run's ask is (`asks.where`): what a verb that wrote the ask answers as its `file`, and what a
 * test compares that answer with.
 * @param root The store's root folder.
 * @param id The run's id.
 * @param key Which ask: its kind, its step and its number.
 */
export const askWhere = (root: string, id: string, key: AskKey) => runsNow(root).asks.where(id, key);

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
export { runKey } from './src/runs/run-keys.ts';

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
  Effect.runSync(
    keyspaceNow(root).within((tx) =>
      Effect.andThen(
        putDocRow(tx, 'cards', name, { filed_at: filedAt, doc: JSON.stringify({ text, filedAt }) }),
        cardIndexed(tx, name, text),
      ),
    ),
  );

/**
 * The row `name` of `table` in the store `root` planted with `doc`, over what is there: a record written as no door would write it.
 * @param root The store's root folder.
 * @param table The table of the kind (`cards`, `card_tries`, `subscriptions`, `deliveries`, `catalogs`).
 * @param name The row's name.
 * @param doc What its record holds.
 * @param columns The row's other columns, where the table has some.
 */
export const plantRow = (
  root: string,
  table: TableName,
  name: string,
  doc: string,
  columns: Readonly<Record<string, string | number | null>> = {},
) => void Effect.runSync(keyspaceNow(root).within((tx) => putDocRow(tx, table, name, { ...columns, doc })));

/**
 * The row `name` of `table` in the store `root` deleted, there or not.
 * @param root The store's root folder.
 * @param table The table of the kind.
 * @param name The row's name.
 */
export const dropRow = (root: string, table: TableName, name: string) =>
  void Effect.runSync(keyspaceNow(root).within((tx) => dropDocRow(tx, table, name)));

/**
 * What the row `name` of `table` in the store `root` holds as its record, raw: undefined where there is none.
 * @param root The store's root folder.
 * @param table The table of the kind.
 * @param name The row's name.
 */
export const rowDoc = (root: string, table: TableName, name: string) => {
  const keyspace = keyspaceRead(root);
  return keyspace === undefined ? undefined : Effect.runSync(docRow(keyspace, table, name))?.doc;
};

/**
 * The names of the rows of `table` in the store `root`, sorted.
 * @param root The store's root folder.
 * @param table The table of the kind.
 */
export const rowNames = (root: string, table: TableName) => {
  const keyspace = keyspaceRead(root);
  return keyspace === undefined ? [] : Effect.runSync(docRows(keyspace, table)).map((row) => row.name);
};

/**
 * The card `name` of the store `root` deleted, with its Files' rows, there or not.
 * @param root The store's root folder.
 * @param name The card's name.
 */
export const dropCard = (root: string, name: string) =>
  Effect.runSync(keyspaceNow(root).within((tx) => Effect.andThen(dropDocRow(tx, 'cards', name), cardUnindexed(tx, name))));

/**
 * The tick's try of the card `name` of the store `root`, as the Card door holds it: raw, or undefined where there is none.
 * @param root The store's root folder.
 * @param name The card's name.
 */
export const cardTryDoc = (root: string, name: string) => rowDoc(root, 'card_tries', name);

/**
 * Every card and every try of one of the store `root` deleted: what a test that empties its store between stories runs beside removing
 * `inbox/` and `queue/`, since the keyspace keeps them.
 * @param root The store's root folder.
 */
export const emptyCards = (root: string) => {
  for (const name of rowNames(root, 'cards')) dropCard(root, name);
  for (const name of rowNames(root, 'card_tries')) dropRow(root, 'card_tries', name);
};

/**
 * Every kind's files of before the keyspace the store `root` holds taken up into its records and moved aside — subscriptions, tokens,
 * cards and tries — as each door's first read takes them up, and the open flags of its runs built, as the daemon's first read builds
 * them: what a test that prints a store
 * before its first read runs first, so the store it prints is the one its reads leave.
 * @param root The store's root folder.
 */
export const kindsTakenUp = (root: string) => {
  for (const kind of [SUBSCRIPTION_FILES, TOKEN_FILES, CARD_FILES, FACTORY_FILES]) void Effect.runSync(kindKeyspaceHeld(root, kind));
  Effect.runSync(markedKeyspaceHeld(root));
};

/**
 * Entries written as the next rows of the task `taskId` in the store `root`, its row made where it has none: a string is a line's
 * text (kept as a string where it is no JSON), any other entry its JSON.
 * @param root The store's root folder.
 * @param taskId The task.
 * @param entries The entries to write, in order.
 */
export const taskEntriesWritten = (root: string, taskId: string, entries: readonly unknown[]) =>
  Effect.runSync(Effect.flatMap(keyspaceAt(keyspaceFile(root)), (keyspace) => taskEntriesInserted(keyspace, taskId, entries)));

/**
 * The entries of the task `taskId` in the store `root`, in order, parsed as its rows hold them; none for a task with no row.
 * @param root The store's root folder.
 * @param taskId The task.
 */
export const taskEntriesOf = (root: string, taskId: string) =>
  Effect.runSync(Effect.flatMap(keyspaceAt(keyspaceFile(root)), (keyspace) => taskEventRows(Effect.succeed(keyspace)).read(taskId)));

/**
 * The raw text of every entry's row of the task `taskId` in the store `root`, in order: what is stored, not what it parses to.
 * @param root The store's root folder.
 * @param taskId The task.
 */
export const taskDocsOf = (root: string, taskId: string) =>
  Effect.runSync(
    Effect.flatMap(keyspaceAt(keyspaceFile(root)), (keyspace) =>
      Effect.map(keyspace.rows.all<{ doc: string }>('SELECT doc FROM task_events WHERE task = ? ORDER BY seq', [taskId]), (rows) =>
        rows.map((row) => row.doc),
      ),
    ),
  );

/**
 * A session token planted at the store `root`, as its row: the token itself, so a request may present it, and what it vouches for. A
 * session token the door would mint is minted by the door (`mintToken`); this one is for a test that needs a token of its own choosing.
 * @param root The store's root folder.
 * @param token The token, presented as is.
 * @param record What the token vouches for.
 */
export const plantSessionToken = (root: string, token: string, record: TokenFiled) =>
  Effect.runSync(
    keyspaceNow(root).within((tx) =>
      tx.rows.run(
        'INSERT OR REPLACE INTO session_tokens (digest, task, run, factory, workflow, step, attempt, agent, holds, asks) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [
          tokenDigest(token),
          record.task,
          record.run,
          record.factory,
          record.workflow,
          record.step,
          record.attempt,
          record.agent,
          record.holds,
          record.asks ? 1 : 0,
        ],
      ),
    ),
  );

/**
 * The task `taskId` of the store `root` made to hold the lines of `text`, a journal file's text, in place of what it held: a line is a
 * row, a line that is no JSON a row holding its text. For a test that writes a journal as the files store did.
 * @param root The store's root folder.
 * @param taskId The task.
 * @param text The journal's text.
 */
export const taskJournalWritten = (root: string, taskId: string, text: string) => {
  taskForgotten(root, taskId);
  const lines = text.split('\n').filter(Boolean);
  if (lines.length > 0) taskEntriesWritten(root, taskId, lines);
};

/**
 * The task `taskId` of the store `root` taken out with its rows, there or not.
 * @param root The store's root folder.
 * @param taskId The task.
 */
export const taskForgotten = (root: string, taskId: string) =>
  void Effect.runSync(Effect.flatMap(keyspaceAt(keyspaceFile(root)), (ks) => taskEventRows(Effect.succeed(ks)).forget([taskId])));

/**
 * The lines of `text` appended to the task `taskId` of the store `root`, as `taskJournalWritten` reads them.
 * @param root The store's root folder.
 * @param taskId The task.
 * @param text The lines' text.
 */
export const taskJournalAppended = (root: string, taskId: string, text: string) =>
  taskEntriesWritten(root, taskId, text.split('\n').filter(Boolean));

/**
 * The ids of the tasks the store `root` holds, in order: none where it has no rows.
 * @param root The store's root folder.
 */
export const taskIdsOf = (root: string) =>
  Effect.runSync(Effect.flatMap(keyspaceAt(keyspaceFile(root)), (keyspace) => taskEventRows(Effect.succeed(keyspace)).list));

/**
 * What the store `root` holds of the runtime's tasks: how many, their events, and the bytes of their entries as JSON lines.
 * @param root The store's root folder.
 */
export const taskRowsCounted = (root: string) =>
  Effect.runSync(
    Effect.flatMap(keyspaceAt(keyspaceFile(root)), (keyspace) =>
      Effect.map(
        keyspace.rows.all<{ tasks: number; events: number; bytes: number }>(
          'SELECT (SELECT COUNT(*) FROM tasks) AS tasks, COUNT(*) AS events, COALESCE(SUM(LENGTH(doc) + 1), 0) AS bytes FROM task_events',
        ),
        ([row]) => row ?? { tasks: 0, events: 0, bytes: 0 },
      ),
    ),
  );

/**
 * The session token `token` taken away from the store `root`, as the sweep takes one; one not there is passed over.
 * @param root The store's root folder.
 * @param token The token, as it is presented.
 */
export const dropSessionToken = (root: string, token: string) =>
  Effect.runSync(keyspaceNow(root).within((tx) => tx.rows.run('DELETE FROM session_tokens WHERE digest = ?', [tokenDigest(token)])));

/**
 * Every row of the session tokens the store `root` holds, as its columns: what a test reads of what the table keeps.
 * @param root The store's root folder.
 */
export const sessionTokenRows = (root: string) =>
  Effect.runSync(keyspaceNow(root).rows.all<Record<string, unknown>>('SELECT * FROM session_tokens'));

/**
 * The tasks of the session tokens the store `root` keeps, sorted.
 * @param root The store's root folder.
 */
export const sessionTokenTasks = (root: string) =>
  Effect.runSync(keyspaceNow(root).rows.all<{ readonly task: string }>('SELECT task FROM session_tokens ORDER BY task')).map(
    (row) => row.task,
  );

/**
 * A standing token planted at the store `root`, as its row: the token itself, so a request may present it, and its record.
 * @param root The store's root folder.
 * @param token The token, presented as is.
 * @param record Its name, user, who minted it and its times.
 */
export const plantStandingToken = (root: string, token: string, record: StandingTokenFiled) =>
  Effect.runSync(
    keyspaceNow(root).within((tx) =>
      tx.rows.run(
        'INSERT OR REPLACE INTO standing_tokens (digest, name, user, minted_by, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?)',
        [tokenDigest(token), record.name, record.user, record.mintedBy, record.createdAt, record.expiresAt ?? null],
      ),
    ),
  );

/**
 * The names of the standing tokens the store `root` holds, sorted.
 * @param root The store's root folder.
 */
export const standingTokenNames = (root: string) =>
  Effect.runSync(keyspaceNow(root).rows.all<{ readonly name: string }>('SELECT name FROM standing_tokens ORDER BY name')).map(
    (row) => row.name,
  );

/**
 * The standing token named `name` taken away from the store `root`, as a person revokes it; one not there is passed over.
 * @param root The store's root folder.
 * @param name The token's name.
 */
export const dropStandingToken = (root: string, name: string) =>
  Effect.runSync(keyspaceNow(root).within((tx) => tx.rows.run('DELETE FROM standing_tokens WHERE name = ?', [name])));

/**
 * How many calls no role granted the store `root` holds.
 * @param root The store's root folder.
 */
export const ungrantedCount = (root: string) =>
  Effect.runSync(keyspaceNow(root).rows.all<{ readonly n: number }>('SELECT COUNT(*) AS n FROM ungranted_calls'))[0]?.n ?? 0;

/**
 * Every call no role granted taken away from the store `root`, as a person's `forgetRun` and the day sweep take them.
 * @param root The store's root folder.
 */
export const dropUngranted = (root: string) => Effect.runSync(keyspaceNow(root).within((tx) => tx.rows.run('DELETE FROM ungranted_calls')));

/**
 * A record of access control planted at the store `root` as the text given, unchecked: created where none is there, written over where one
 * is. A binding's subject rows are not written: a test that reads by subject writes the binding through the Role door. What a test plants
 * to see how the door reads a record that is no binding or no role.
 * @param root The store's root folder.
 * @param table The table: `roles`, `cluster_roles`, `role_bindings` or `cluster_role_bindings`.
 * @param namespace The record's namespace, empty for a store-wide one.
 * @param name The record's name.
 * @param text The record's text.
 */
export const plantAccess = (root: string, table: AccessTable, namespace: string, name: string, text: string) =>
  Effect.runSync(
    keyspaceNow(root).within((tx) =>
      Effect.gen(function* () {
        const there = yield* tx.rows.all(`SELECT 1 AS one FROM ${table} WHERE namespace = ? AND name = ?`, [namespace, name]);
        const bound = table === 'role_bindings' || table === 'cluster_role_bindings';
        yield* tx.put(table, {
          verb: there.length === 0 ? 'create' : 'update',
          namespace,
          name,
          expected: null,
          columns: { origin: 'user', ...(bound ? { role_kind: null, role_name: null } : {}), doc: text },
          files: [],
        });
      }),
    ),
  );
