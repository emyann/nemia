/**
 * What names a key of a factory's Secrets (`secretUsers`), the one list of it: each variable of a local server, and each header of a remote
 * one, that the factory records or added from the library, of a step or a check of a workflow it offers, and of a program it declares. What
 * else comes to name one is listed here too, so a read, a removal and the wait of a step cannot differ.
 */
import { Effect } from 'effect';
import type { SecretUse } from '../../contracts/secret-awaited.contract.ts';
import { StoreRoot } from '../config/root.store.ts';
import { FactoryDoor, factoryOrNone } from '../factory/door/factories.store.ts';
import { workedOn, type Factory } from '../factory/factory.ts';
import { FactoryName } from '../factory/factory.model.ts';
import { serverSecrets, type FactoryServers } from '../factory/servers/index.ts';
import { addedServerList } from '../library/library.verb.ts';
import { tried } from '../runtime-client.ts';
import { frontmatterValues } from '../frontmatter/frontmatter.ts';
import { stepFilled } from '../folder/folder.ts';
import { workflowSettings } from '../folder/folder.store.ts';
import { stepTextsIn, workflowsFilled } from '../roster/fills.store.ts';
import { splitFrontmatter } from '../step/step.ts';
import { programUses } from './program-uses.ts';
import { stepUses, type StepNaming } from './step-uses.ts';
import { mayNameSecrets } from './workflow-kept.store.ts';

/**
 * Each key of a Secret the servers `servers` name, by the server's name, then the variable's or the header's.
 * @param servers The servers a factory's sessions are handed, by name.
 */
export const serverUses = (servers: FactoryServers) =>
  Object.keys(servers)
    .sort()
    .flatMap((server) => {
      const recorded = servers[server];
      const named = recorded === undefined ? [] : serverSecrets(recorded);
      return named.map(({ name, key, as }) => ({ name, key, by: { kind: 'McpServer', name: server, as } }) satisfies SecretUse);
    });

/**
 * Each use the servers of a factory make of a key of its Secrets, the library's it added among them, its own winning a name.
 * @param factory The factory's name, `default` among them.
 */
export const factoryServerUses = Effect.fnUntraced(function* (factory: string) {
  const home = yield* StoreRoot;
  const own = yield* (yield* FactoryDoor).servers.read(FactoryName.read(factory));
  const added = yield* tried(() => addedServerList(home, factory));
  return serverUses({ ...Object.fromEntries(added.map(({ name, server }) => [name, server])), ...own });
});

/** The uses of the step `step` of the workflow in `dir`, its text filled with the factory's settings; none for one that does not read. */
const textUses = (workflow: string, dir: string, step: string, text: string, factory: Factory | undefined) => {
  try {
    const how = { repository: factory !== undefined && workedOn(factory)[0] !== undefined };
    const filled = stepFilled(step, text, workflowSettings(dir), factory?.settings ?? {}, how);
    const { block } = splitFrontmatter(step, filled);
    return block === null ? [] : stepUses(`${workflow}/${step}`, frontmatterValues(block) as StepNaming);
  } catch {
    return [];
  }
};

/**
 * Each use a step, or a check of one, of the workflows a factory offers makes of a key of its Secrets, in the order they are listed, read
 * from each step's own file, so a workflow that does not load is read as any other. A workflow a branch may write names none
 * (`mayNameSecrets`): no run of it starts.
 * @param home The store's root.
 * @param factory The factory, or undefined for the default one, whose workflows are the store's.
 */
export const workflowUses = (home: string, factory: Factory | undefined) =>
  workflowsFilled(factory && (workedOn(factory)[0] ?? factory.tree), home, factory)
    .filter(({ dir }) => mayNameSecrets(home, factory?.tree, dir))
    .flatMap(({ dir, workflow }) => stepTextsIn(dir).flatMap(({ step, text }) => textUses(workflow, dir, step, text, factory)));

/**
 * Each use of a key of the factory's Secrets: what names it, and the variable or header it is given as: its servers', then its workflows'
 * steps' and their checks', then its programs'. Fails where the factory's servers or its adds do not read, in their words, rather than say
 * that nothing names a key.
 * @param factory The factory's name, `default` among them.
 */
export const secretUsers = Effect.fn('secretUsers')(function* (factory: string) {
  const servers = yield* factoryServerUses(factory);
  const home = yield* StoreRoot;
  const filed = yield* factoryOrNone(factory);
  return [...servers, ...(yield* tried(() => workflowUses(home, filed))), ...programUses(filed?.programs)] satisfies SecretUse[];
});
