import { queryOptions } from '@tanstack/react-query';
import { LOCAL_TRANSPORT, type AgentList, type AgentSource, type McpServer, type SkillList, type WorkflowList } from 'objects';
import type { BuiltinServer } from './factories.ts';
import { library, libraryAdds } from './objects.ts';

/** The kinds the store's library holds, in the order its page draws them. */
const LIBRARY_KINDS = ['Skill', 'Agent', 'McpServer', 'Workflow'] as const;

/** One kind of `LIBRARY_KINDS`. */
export type LibraryKind = (typeof LIBRARY_KINDS)[number];

/**
 * One item of the store's library, as its page draws it: its kind and name, what it says it is for (`null` where it says nothing, and
 * for an MCP server, which says nothing), whose it is (the user library's or Nemia's builtin), the factories that use it, whether the
 * builtin it was copied from has changed since, and, for a builtin, whether a copy in the user library of the same name is used instead.
 */
export type LibraryItem = {
  kind: LibraryKind;
  name: string;
  description: string | null;
  origin: 'user' | 'builtin';
  factories: readonly string[];
  builtinChanged: boolean;
  shadowed: boolean;
};

/** The library's items in its two groups: the user library's, then what Nemia comes with. */
export type LibraryGroups = { user: LibraryItem[]; builtin: LibraryItem[] };

/** The parts of a definition's status the library's page reads: its description, on its spec. */
type Held = {
  metadata: { name: string };
  spec?: { description?: string | null };
  status: { origin: string; factories?: readonly string[]; builtinChanged?: boolean };
};

/** `one` of `kind` as a library item, the builtin's origin kept and every other said the user library's. */
const itemOf = (kind: LibraryKind) => (one: Held) =>
  ({
    kind,
    name: one.metadata.name,
    description: one.spec?.description ?? null,
    origin: one.status.origin === 'builtin' ? 'builtin' : 'user',
    factories: one.status.factories ?? [],
    builtinChanged: one.status.builtinChanged === true,
    shadowed: false,
  }) satisfies LibraryItem;

/** A library server as a library item: its origin and factories read off its status, the user library's where none is said. */
const serverItem = (one: McpServer) =>
  itemOf('McpServer')({
    metadata: one.metadata,
    status: { origin: one.status?.origin ?? 'user', factories: one.status?.factories },
  }) satisfies LibraryItem;

/** What the library's lists answer, kind by kind. */
type Lists = {
  skills: readonly SkillList['items'][number][];
  agents: readonly AgentList['items'][number][];
  servers: readonly McpServer[];
  workflows: readonly WorkflowList['items'][number][];
};

/** The items of `lists`, each kind in its order (`LIBRARY_KINDS`) and each item by name. */
const itemsOf = ({ skills, agents, servers, workflows }: Lists) => {
  const byName = (a: LibraryItem, b: LibraryItem) => a.name.localeCompare(b.name);
  return [
    ...skills.map(itemOf('Skill')).sort(byName),
    ...agents.map(itemOf('Agent')).sort(byName),
    ...servers.map(serverItem).sort(byName),
    ...workflows.map(itemOf('Workflow')).sort(byName),
  ] satisfies LibraryItem[];
};

/**
 * The store's library in its two groups: what the lists serve that is not a builtin is the user library's, and every builtin comes from
 * the lists read at `?origin=builtin`, each kind in its order (`LIBRARY_KINDS`) and each item by name. A builtin whose name the user
 * library holds too is said `shadowed`; a server is a builtin where it is served as one.
 *
 * @param served what the library's lists serve, the user's copy of a name first
 * @param builtins the same lists read at `?origin=builtin`: each builtin, shadowed or not; the servers are those served
 */
export function libraryItemsOf(served: Lists, builtins: Omit<Lists, 'servers'>) {
  const user = itemsOf(served).filter((one) => one.origin === 'user');
  const held = new Set(user.map((one) => `${one.kind}.${one.name}`));
  const builtin = itemsOf({ ...builtins, servers: served.servers })
    .filter((one) => one.origin === 'builtin')
    .map((one) => ({ ...one, shadowed: held.has(`${one.kind}.${one.name}`) }));
  return { user, builtin } satisfies LibraryGroups;
}

/** The store's library, every kind, read once for the Library page. */
export const libraryQuery = () =>
  queryOptions({
    queryKey: ['library'],
    queryFn: async () => {
      const [skills, agents, servers, workflows, builtinSkills, builtinAgents, builtinWorkflows] = await Promise.all([
        library.skills(),
        library.agents(),
        library.mcpServers(),
        library.workflows(),
        library.skills('builtin'),
        library.agents('builtin'),
        library.workflows('builtin'),
      ]);
      return libraryItemsOf(
        { skills, agents, servers: servers.items, workflows },
        { skills: builtinSkills, agents: builtinAgents, workflows: builtinWorkflows },
      ) satisfies LibraryGroups;
    },
  });

/** Each kind's word for one item and for several, as a count says it. */
const COUNT_WORDS: Record<LibraryKind, readonly [string, string]> = {
  Skill: ['skill', 'skills'],
  Agent: ['agent', 'agents'],
  McpServer: ['MCP server', 'MCP servers'],
  Workflow: ['workflow', 'workflows'],
};

/**
 * The library's items counted in words, each kind it holds in its order (`2 skills, 1 agent`), `nothing yet` for none.
 *
 * @param items the library's items
 */
export function libraryCount(items: readonly LibraryItem[]) {
  const said = LIBRARY_KINDS.flatMap((kind) => {
    const n = items.filter((one) => one.kind === kind).length;
    return n === 0 ? [] : [`${n} ${COUNT_WORDS[kind][n === 1 ? 0 : 1]}`];
  });
  return said.length === 0 ? 'nothing yet' : said.join(', ');
}

/** An agent file a harness keeps for its user, offered to import: its name, its file, what it is for, and whether it reads. */
export type Importable = { name: string; file: string; description: string | null; error: string | null; held: boolean };

/**
 * The agent files a harness keeps for its user (`place: 'harness'`) among `sources`, each said held where the library has an agent of its
 * name already, so its import would be refused; the store's own places left out, the library holding them already or a repository's.
 *
 * @param sources the agent files the store knows of
 * @param items the library's items
 */
export function importablesOf(sources: readonly AgentSource[], items: readonly LibraryItem[]) {
  const held = new Set(items.filter((one) => one.kind === 'Agent').map((one) => one.name));
  return sources
    .filter((one) => one.place === 'harness')
    .map((one) => ({ name: one.name, file: one.file, description: one.description, error: one.error, held: held.has(one.name) }));
}

/** The agent files the store knows of, to copy into its library, those a harness keeps for its user among them. */
export const agentSourcesQuery = () =>
  queryOptions({
    queryKey: ['library', 'agent-sources'],
    queryFn: async () => [...(await library.agentSources()).sources],
  });

/**
 * Copies the agent file `file` into the user library through the api's copy: the name it took.
 *
 * @param file the agent file, by its path as the sources list it
 */
export const importAgent = async (file: string) => {
  const name = (file.split('/').pop() ?? file).replace(/\.md$/, '');
  return (await library.copyAgent(name, file)).name;
};

/**
 * One thing a factory has added from the library, named `<kind>.<name>`: whether it resolves, is shadowed by the factory's own, is
 * missing or is behind the library, with the words that say why. `server` is the local MCP server the factory runs, copied at the add;
 * absent on an agent and on a remote server, which are read from the library.
 */
export type FactoryAdd = {
  name: string;
  kind: 'Agent' | 'McpServer';
  item: string;
  state: 'resolved' | 'shadowed' | 'missing' | 'behind';
  shadowedBy: string | null;
  message: string | null;
  server?: BuiltinServer;
};

/**
 * What the factory `factory` has added from the library: its agents and MCP servers, each with its state. Its skills are on its Skills
 * page.
 *
 * @param factory the factory's name
 */
export const libraryAddsQuery = (factory: string) =>
  queryOptions({
    queryKey: ['library-adds', factory],
    queryFn: async () => {
      const adds = await libraryAdds.list(factory);
      return adds.map((one) => ({
        name: one.metadata.name,
        kind: one.spec.kind,
        item: one.spec.name,
        state: one.status.state,
        shadowedBy: one.status.shadowedBy ?? null,
        message: one.status.message ?? null,
        ...(one.spec.server === undefined ? {} : { server: { name: one.spec.name, ...one.spec.server } }),
      })) satisfies FactoryAdd[];
    },
  });

/** A library item by its kind and its name: what an add is written and taken off by. */
type AddRef = { kind: 'Agent' | 'McpServer'; name: string };

/**
 * The add of `item` to `factory`, named `<kind>.<name>`.
 *
 * @param factory the factory the item is added to
 * @param item the library item added, by its kind and its name
 */
export const addToFactory = (factory: string, item: AddRef) => libraryAdds.add(factory, `${item.kind}.${item.name}`);

/**
 * The add of the MCP server `shown` to `factory`, or its update, sent as the person was shown it, so the api refuses the add where the
 * library holds a local server nobody was shown by now. A remote one is added as a link: its address alone is sent, no header.
 *
 * @param factory the factory the server is added to
 * @param shown the library's server, as the box drew it
 */
export const addServerToFactory = (factory: string, shown: BuiltinServer) => {
  const { name, ...server } = shown;
  return libraryAdds.add(factory, `McpServer.${name}`, {
    server: server.type === LOCAL_TRANSPORT ? server : { type: server.type, url: server.url },
  });
};

/**
 * The add of `item` taken off the factory `factory`.
 *
 * @param factory the factory the add is taken off
 * @param item the library item, by its kind and its name
 */
export const removeFromFactory = (factory: string, item: AddRef) => libraryAdds.remove(factory, `${item.kind}.${item.name}`);
