/**
 * The agents group's handlers (`objects`' `Api`): a namespace's agents as objects — the repository's and yours (`agents`, the table's
 * entry), and, in a factory made from a template, its tree's (`<tree>/workflows/agents`, origin `factory`) — each with the steps that name
 * it, the hires that fill a step with it and the factories that do (`inFactory`), and the revision it stands at.
 *
 * A factory's own agent is replaced in its namespace as an applied proposal its caller approves (`agentSaved`, `saveProgram`). Every other
 * write is yours, at the library (`writeGoes`): made, written at the `metadata.resourceVersion` it was read at (a `metadata.name`
 * other than the path's renames it) and removed at the `?resourceVersion=` it was read at, through `nemia apply` and `nemia delete`; a
 * removal of one a step still names is the package's `Conflict`, with its `users`. A try (`agents run`) starts a run of one of yours; the
 * repository's is refused with the copy that makes it yours. Its card is `agents card`'s.
 *
 * Beside the objects, each through its entry of the package's, called by type: where agent files are looked for (`sources`, `nemia agents
 * sources`), in no namespace; one copied into yours (`copy`, `nemia copy agents/<name> --file <file>`), in `default` alone;
 * and a person's custom instructions
 * for an agent (`instructions`, `nemia agents custom`), Nemia's among them, one record per agent's name, told to whichever agent of that
 * name a run finds: read — a file there that does not read answered with why, beside no words — and written, or cleared by null words,
 * at the library's one route. A run reads them once, at its start, so a write or a clear reaches only the runs started after it. A
 * name in a path is refused (400) before a file is read, so none reaches outside the folder; a name no place has is a 404.
 */
import path from 'node:path';
import { Effect } from 'effect';
import {
  agentTable,
  AGENT_CARD,
  AGENTS,
  AGENTS_COPY,
  AGENTS_CUSTOM,
  libraryUsers,
  AGENTS_REMOVE,
  AGENTS_SOURCES,
  AGENTS_TRY,
  agentPreviewed,
  agentRead,
  agentWouldBe,
  customInstructionsFile,
  customOf,
  definitionRevisionsNow,
  factoriesFilling,
  inFactory,
  listedAt,
  saveApprovedFor,
  saveProgram,
  stepsFilled,
  untriedOf,
  type AgentReading,
} from 'agent-orchestrator';
import {
  AGENTS_FOLDER,
  agentDraftOf as agentFileDraft,
  agentNameReason,
  agentNameRefusal,
  WorkflowError,
} from 'agent-orchestrator/workflow';
import {
  type Agent,
  type AgentSpec,
  type AgentWrite,
  Api,
  API_VERSION,
  BadRequest,
  DEFAULT_NAMESPACE,
  type DefinitionFiles,
  Invalid,
  type ProposedObject,
} from 'objects';
import type { Served } from '../layer.ts';
import { repoLayer } from '../factory/place.ts';
import { agentDraftOf, listingOf, saved, type LibraryAgent } from './agents.ts';
import { queryOf } from '../factory/parts/index.ts';
import { answered, answeredWriteIn } from '../objects/refused.ts';
import { wantsTable } from '../objects/table.ts';
import { markdownNamesIn } from '../workflows/builder.ts';
import {
  addsGated,
  listed,
  originIn,
  servedNamed,
  servedOf,
  thereOf,
  namespacedWriteRefused,
  writeGoes,
  writtenAt,
  type Held,
  type Origin,
} from '../definitions/served.ts';
import { readsBounded } from '../objects/answer-bound.ts';

/**
 * What a namespace serves of `held` once its factory's adds gate the library, but for a builtin agent that fills a step there, which comes
 * with its workflow rather than by an add.
 * @param s The request's services.
 * @param namespace The namespace read.
 * @param held What the namespace holds at each origin.
 */
const gated = (s: Served, namespace: string, held: readonly Held<LibraryAgent>[]) => {
  const kept = new Set(addsGated(s.home, namespace, 'agents', held));
  return held.filter((h) => kept.has(h) || (h.origin === 'builtin' && h.item.fills.length > 0));
};

/** The agents of the factory's tree, read as the repository's are, then told apart by their origin. */
const treeAgents = (s: Served) =>
  Effect.gen(function* () {
    const tree = s.factory?.tree;
    if (tree === undefined) return [];
    const dir = path.join(tree, 'workflows', AGENTS_FOLDER);
    const read: AgentReading[] = [];
    const revisions = yield* definitionRevisionsNow();
    for (const name of markdownNamesIn(dir)) {
      const one = yield* agentRead('repo', dir, name, { repo: repoLayer(s), home: s.home, namespace: s.factory?.name, revisions });
      if (one) read.push(one);
    }
    return read;
  });

/** What the namespace's agents are told apart by: the steps each file fills (`stepsFilled`) and the factories that fill one with it. */
const fillsIn = async (s: Served) => ({
  filled: stepsFilled(repoLayer(s), s.home, s.factory),
  byFile: factoriesFilling(await s.inRequest(listedAt(s.home)), s.home),
});

/**
 * The agents of the factory's tree (`<tree>/workflows/agents`), each held at `origin` — `factory` in a namespace, `builtin` for a
 * template's render — read now with its users and fills, whether or not a step names it, since they are the factory's own; none where the
 * factory has no tree. The one reader of a tree's agents.
 * @param s The request's services, its caller and the place it is answered in.
 * @param origin The origin each agent is held at.
 * @param given What fills each agent's lines, read from the request's services where none is given.
 */
export async function treeAgentsHeld(s: Served, origin: Origin, given?: Awaited<ReturnType<typeof fillsIn>>) {
  const fills = given ?? (await fillsIn(s));
  const tree = await s.inRequest(treeAgents(s));
  const listings = await s.inRequest(Effect.forEach(tree, (one) => listingOf(one, repoLayer(s), s.home, s.factory?.tree)));
  return inFactory(listings, fills.filled, fills.byFile).map((item) => ({ name: item.name, origin, item })) satisfies Held<LibraryAgent>[];
}

/**
 * Every agent the namespace holds, at each origin, read now with its users and fills: the factory's tree's (`treeAgentsHeld`); every
 * other only where it fills a step there (`inFactory`).
 */
async function heldAll(s: Served) {
  const repo = repoLayer(s);
  const { agents } = await s.inRequest(AGENTS.handler({ repo }));
  const fills = await fillsIn(s);
  const own = await treeAgentsHeld(s, 'factory', fills);
  const trees = new Set(own.map(({ item }) => item.file));
  const listings = await s.inRequest(
    Effect.forEach(
      agents.filter((one) => !trees.has(one.file)),
      (one) => listingOf(one, repo, s.home),
    ),
  );
  const elsewhere = inFactory(listings, fills.filled, fills.byFile, s.factory);
  return [...own, ...elsewhere.map((item) => ({ name: item.name, origin: item.from, item }))] satisfies Held<LibraryAgent>[];
}

/**
 * What the namespace lists: `heldAll`, but in the default factory, which attaches nothing, none of Nemia's builtin agents, which the
 * library lists and a single read finds by name.
 * @param s The request's services, its caller and the place it is answered in.
 */
const listedIn = async (s: Served) => (await heldAll(s)).filter((h) => s.factory !== undefined || h.origin !== 'builtin');

/**
 * The object of one agent served, and the file of its custom instructions in the store `home`; with no namespace for a template's.
 */
const agentObject = (home: string, namespace: string | undefined, origin: Origin, shadowedBy: Origin | null, a: LibraryAgent) =>
  ({
    apiVersion: API_VERSION,
    kind: 'Agent',
    metadata: {
      name: a.name,
      ...(namespace !== undefined && { namespace }),
      creationTimestamp: writtenAt(a.file),
      resourceVersion: a.version,
    },
    spec: {
      role: a.role,
      description: a.description,
      keys: a.keys,
      skills: a.skills,
      harnessPrompt: a.harnessPrompt,
      mcp: a.mcp,
      overridable: a.overridable,
      ...a.beside,
      instructions: a.body,
    },
    status: {
      origin,
      ...(shadowedBy !== null && { shadowedBy }),
      dir: a.dir,
      file: a.file,
      source: a.source,
      usedBy: a.usedBy,
      fills: a.fills,
      factories: a.factories,
      given: a.given,
      copied: a.copied,
      untried: a.untried,
      card: a.card,
      cardError: a.cardError,
      error: a.error,
      custom: customOf(home, a.name),
    },
  }) satisfies Agent;

/**
 * The objects of the agents `served`, in `namespace` where one is given; with none for a template's documents.
 * @param home The store's root.
 * @param served The agents to answer, each with its origin and what shadows it.
 * @param namespace The namespace the objects are in; none for a template's documents.
 */
export const agentObjectsOf = (home: string, served: ReturnType<typeof servedOf<LibraryAgent>>, namespace?: string) =>
  served.map(({ origin, shadowedBy, item }) => agentObject(home, namespace, origin, shadowedBy, item)) satisfies Agent[];

const listPath = (namespace: string) => `GET /api/namespaces/${namespace}/agents`;

/** The agent `name` the namespace serves (from `asked`, where one is), read now. */
async function agentAt(s: Served, namespace: string, name: string, asked?: Origin) {
  const [one] = agentObjectsOf(
    s.home,
    [servedNamed(gated(s, namespace, await heldAll(s)), name, asked, listPath(namespace), 'Agent')],
    namespace,
  );
  if (one === undefined) throw new Error(`${name} was served and then not read.`);
  return one satisfies Agent;
}

/**
 * The agent `name` a namespace serves, and, where it is a factory's own, whether the caller's save of it would be approved by the caller
 * (`status.savesApproved`), judged as `agentSaved` is.
 */
async function agentGot(s: Served, namespace: string, name: string, asked: Origin | undefined) {
  const one = await agentAt(s, namespace, name, asked);
  if (one.status.origin !== 'factory') return one;
  const savesApproved = await s.inRequest(saveApprovedFor(s.caller, namespace, 'Agent', name, { home: s.home }));
  return { ...one, status: { ...one.status, savesApproved } } satisfies Agent as Agent;
}

/**
 * The factory's own agent of the write `object`, sent at `version`, as its save would leave it: its lines, its instructions and what they
 * give, worked out from the door's dry write, beside what the save does not move.
 */
async function savePreviewed(s: Served, namespace: string, object: ProposedObject, version: string) {
  const { name } = object.metadata;
  const would = await s.inRequest(agentWouldBe({ home: s.home }, namespace, object));
  const reading = await s.inRequest(
    agentPreviewed(would.dir, name, { agent: would.agent, text: would.text, version }, { repo: s.repo, home: s.home }),
  );
  const listing = await s.inRequest(listingOf(reading, repoLayer(s), s.home, s.factory?.tree));
  const served = servedNamed(await treeAgentsHeld(s, 'factory'), name, 'factory', listPath(namespace), 'Agent');
  const { from: _from, file: _file, usedBy: _usedBy, untried: _untried, copied: _copied, ...lines } = listing;
  const [one] = agentObjectsOf(s.home, [{ ...served, item: { ...served.item, ...lines } }], namespace);
  if (one === undefined) throw new Error(`${name} was judged and then not read.`);
  return one satisfies Agent as Agent;
}

/**
 * A factory's own agent `name` saved from `payload`: the change filed as a proposal and approved by the caller in one call
 * (`saveProgram`), judged whole before anything is written, and the agent answered as it is now, its `status.savedAs` naming the applied
 * proposal. Under `dryRun` every judgement is made and nothing is written: the answer is the agent as the save would leave it.
 */
async function agentSaved(s: Served, namespace: string, name: string, payload: AgentWrite, dryRun: boolean) {
  const route = `PUT /api/namespaces/${namespace}/agents/${name}`;
  const resourceVersion = versioned(route, payload.metadata.resourceVersion);
  if (payload.metadata.name !== undefined && payload.metadata.name !== name)
    throw new Invalid({
      message: `${route} saves ${name} and does not rename it: send its own name, or none, and propose a new agent under the other name (nemia propose -f <file> -n ${namespace}).`,
      details: { kind: 'Agent', name, causes: [{ reason: 'FieldValueInvalid', field: 'payload.metadata.name' }] },
    });
  const object: ProposedObject = { kind: 'Agent', verb: 'update', metadata: { name, resourceVersion }, spec: payload.spec };
  const body = { objects: [object], title: `Save ${name}` };
  const saved = await s.inRequest(saveProgram(s.caller, namespace, body, { home: s.home }, dryRun));
  if (dryRun) return savePreviewed(s, namespace, object, resourceVersion);
  const one = await agentAt(s, namespace, name, 'factory');
  return { ...one, status: { ...one.status, savedAs: saved.metadata.name } } satisfies Agent as Agent;
}

/** The namespace the library is read in: the default factory with no repository, whose agents are the person's and the builtins. */
const LIBRARY = 'default';

/** The library's list, as a refusal names it. */
const LIBRARY_PATH = 'GET /api/agents';

/** The agents the library holds: the person's and the builtins, at each origin. */
const libraryHeld = async (s: Served) => (await heldAll(s)).filter((h) => h.origin === 'user' || h.origin === 'builtin');

/** The library's objects of the agents `served`, in no namespace, each with the factories that add it. */
const libraryObjectsOf = async (s: Served, served: ReturnType<typeof servedOf<LibraryAgent>>) =>
  Promise.all(
    agentObjectsOf(s.home, served).map(async (one) => ({
      ...one,
      status: {
        ...one.status,
        factories: [
          ...new Set([
            ...(one.status.origin === 'builtin' ? one.status.factories : []),
            ...(await s.inRequest(libraryUsers(s.home, { kind: 'Agent', name: one.metadata.name }))),
          ]),
        ].sort(),
      },
    })),
  ) satisfies Promise<Agent[]>;

/** The library's agent `name` (from `asked`, where one is), read now. */
async function libraryAt(s: Served, name: string, asked?: Origin) {
  const [one] = await libraryObjectsOf(s, [servedNamed(await libraryHeld(s), name, asked, LIBRARY_PATH, 'Agent')]);
  if (one === undefined) throw new Error(`${name} was served and then not read.`);
  return one satisfies Agent as Agent;
}

/** A write's spec as the draft the package writes: `instructions` its body, its schema and views the files beside it. */
const draftBodyOf = ({ output, view, gateView, instructions, ...lines }: AgentSpec) => ({
  ...lines,
  ...(instructions !== undefined && { body: instructions }),
  beside: {
    ...(output !== undefined && { output }),
    ...(view !== undefined && { view }),
    ...(gateView !== undefined && { gateView }),
  },
});

/** `name` as an agent's, or `Invalid` in the package's words. */
const named = (route: string, name: string | undefined) => {
  if (name === undefined)
    throw new Invalid({
      message: `${route} takes the agent's name, as \`metadata.name\`.`,
      details: { causes: [{ reason: 'FieldValueRequired', field: 'payload.metadata.name' }] },
    });
  const wrong = agentNameRefusal(name);
  if (wrong !== undefined)
    throw new Invalid({
      message: `${route}: ${wrong}`,
      details: { kind: 'Agent', name, causes: [{ reason: agentNameReason(name), field: 'payload.metadata.name' }] },
    });
  return name;
};

/** The `resourceVersion` a write carries, or `Invalid` saying why it must. */
const versioned = (route: string, version: string | undefined) => {
  if (version === undefined)
    throw new Invalid({
      message: `${route} takes the resourceVersion the Agent was read at, so an agent changed since is not written over.`,
      details: { causes: [{ reason: 'FieldValueRequired', field: 'payload.metadata.resourceVersion' }] },
    });
  return version;
};

/** `name` as an agent's, or a 400 (`BadRequest`) in the package's words, before any file is read. */
const agentNamed = (route: string, name: string) => {
  const wrong = agentNameRefusal(name);
  if (wrong !== undefined)
    throw new BadRequest({
      message: `${route}: ${wrong}`,
      details: { kind: 'Agent', name, causes: [{ reason: agentNameReason(name), field: 'params.name' }] },
    });
  return name;
};

/**
 * The custom instructions for the agent `name`, read through `nemia agents custom`'s entry on the request's repository: a file there the
 * package refuses — a link, a frontmatter block, not a file — answered with its words in `error`, beside no words, since it stops every
 * run naming the agent until it is cleared or written again; a name no place has is the package's `NotFound`.
 */
async function instructionsRead(s: Served, name: string, repo: string | undefined) {
  try {
    return await s.inRequest(AGENTS_CUSTOM.handler({ name, repo }));
  } catch (err) {
    if (!(err instanceof WorkflowError)) throw err;
    return { name, file: customInstructionsFile(s.home, name), words: null, error: err.message };
  }
}

const A2A_WHY = (name: string) =>
  `Nothing here serves ${name} over A2A: this card describes the agent, and declares no interfaces and no security schemes. A2A marks \`supportedInterfaces\` REQUIRED, so it is not a card a client could call.`;

/** The agent `name` tried on `brief` (`nemia agents run`'s entry): one of the user library alone, any other refused with how to copy it. */
async function triedIn(s: Served, name: string, brief: string | undefined) {
  const route = `POST /api/agents/${name}/try`;
  const held = await libraryHeld(s);
  const there = thereOf(held, name);
  writeGoes({ kind: 'Agent', name }, 'library', 'act', there);
  if (there !== 'user') {
    const agent = servedNamed(held, name, undefined, LIBRARY_PATH, 'Agent').item;
    const untried = agent.untried ?? untriedOf({ from: 'repo', name, file: agent.file, keys: {}, schemaFile: null }, s.home, []);
    throw new Invalid({
      message: `${route}: ${untried?.why ?? 'only an agent of the user library is tried.'}${untried?.copy ? ` \`${untried.copy}\`` : ''}`,
      details: { kind: 'Agent', name },
    });
  }
  const { id } = await s.inRequest(AGENTS_TRY.handler({ from: 'user', name, brief, repo: s.repo }));
  return { id };
}

/** The A2A card of the agent `name` from `origin` (`nemia agents card`'s entry), beside why nothing serves it over A2A. */
async function cardIn(s: Served, namespace: string, name: string, origin: string | undefined) {
  const served = servedNamed(gated(s, namespace, await heldAll(s)), name, originIn(s, origin), listPath(namespace), 'Agent');
  if (served.item.error !== null) throw new Invalid({ message: served.item.error, details: { kind: 'Agent', name } });
  if (served.origin === 'factory')
    throw new Invalid({
      message: `${name} is the factory's own agent, whose card is not drawn here: its skills are \`status.card\` of GET /api/namespaces/${namespace}/agents/${name}?origin=factory.`,
      details: { kind: 'Agent', name },
    });
  const from: 'user' | 'repo' | 'builtin' = served.origin === 'user' ? 'user' : served.origin === 'builtin' ? 'builtin' : 'repo';
  const { card } = await s.inRequest(AGENT_CARD.handler({ name, repo: s.repo, from }));
  return { card, servedOverA2A: false as const, why: A2A_WHY(name), from };
}

const READ_ROUTE = 'POST /api/agents/read';

/**
 * An agent's files read into its spec, as a GET of the same files written to yours answers it, writing nothing: the first file the
 * agent's, read by the package's reader (`agentDraftOf`), named `name`, else by its file without `.md`; the schema and views its
 * `output:`, `view:` and `gateView:` name read from the files sent beside it. Refused `Invalid`, naming the file, for a file that does not
 * read and for one named and not sent.
 */
function agentReadOf({ name, files }: DefinitionFiles) {
  const [file, ...beside] = files;
  if (file === undefined)
    throw new Invalid({
      message: `${READ_ROUTE} reads an agent's file: send it first in \`files\`, then the files its output:, view: and gateView: name.`,
      details: { causes: [{ reason: 'FieldValueRequired', field: 'payload.files' }] },
    });
  const agent = name ?? path.basename(file.path, '.md');
  const wrong = agentNameRefusal(agent);
  if (wrong !== undefined)
    throw new Invalid({
      message: `${READ_ROUTE}: ${wrong}`,
      details: { kind: 'Agent', name: agent, causes: [{ reason: agentNameReason(agent), field: 'payload.name' }] },
    });
  const sent = (named: string) => beside.find((f) => f.path === named)?.text;
  let draft: ReturnType<typeof agentFileDraft>;
  try {
    draft = agentFileDraft(agent, file.text, sent);
  } catch (err) {
    if (!(err instanceof WorkflowError)) throw err;
    throw new Invalid({
      message: `${READ_ROUTE}: ${file.path} does not read: ${err.message}`,
      details: { kind: 'Agent', name: agent, causes: [{ reason: 'FieldValueInvalid', field: 'payload.files' }] },
    });
  }
  const besideAt = (key: 'output' | 'view' | 'gateView') => {
    const named = draft.keys[key] ?? null;
    if (named === null) return null;
    const text = sent(named);
    if (text === undefined)
      throw new Invalid({
        message: `${READ_ROUTE}: ${file.path} names ${named} as its ${key}:, which was not sent: send ${named} beside it in \`files\`.`,
        details: { kind: 'Agent', name: agent, causes: [{ reason: 'FieldValueNotFound', field: 'payload.files' }] },
      });
    return { file: named, text };
  };
  const { role, description, keys, skills, harnessPrompt, mcp, overridable, body } = draft;
  const named = { output: besideAt('output'), view: besideAt('view'), gateView: besideAt('gateView') };
  return {
    metadata: { name: agent },
    spec: { role, description, keys, skills, harnessPrompt, mcp, overridable, ...named, instructions: body },
  };
}

/**
 * The library's agent `name` as a dry write would leave it: its reading worked out from what the write answered, as a read would serve
 * it, with the revision it was sent at (none for an agent made).
 * @param s The request's services.
 * @param name The agent's name once written.
 * @param wrote What the dry write answered.
 */
async function libraryPreviewed(s: Served, name: string, wrote: Awaited<ReturnType<typeof saved>>) {
  const reading = await s.inRequest(
    agentPreviewed(wrote.dir, name, { agent: wrote.agent, text: wrote.text, version: wrote.version }, { repo: s.repo, home: s.home }),
  );
  const listing = await s.inRequest(listingOf(reading, repoLayer(s), s.home));
  const fills = await fillsIn(s);
  const [item] = inFactory([listing], fills.filled, fills.byFile, s.factory);
  if (item === undefined) throw new Error(`${name} was judged and then not read.`);
  const [one] = await libraryObjectsOf(s, servedOf([{ name, origin: 'user' as const, item }], undefined));
  if (one === undefined) throw new Error(`${name} was judged and then not read.`);
  return one satisfies Agent as Agent;
}

/**
 * The library's agent `name` written over from `payload`, or made where nothing holds the name, read back. Under `dryRun` every check is
 * made and nothing is written: the answer is the agent as it would read.
 */
async function libraryReplaced(s: Served, name: string, payload: AgentWrite, dryRun: boolean) {
  const route = `PUT /api/agents/${name}`;
  const there = thereOf(await libraryHeld(s), name);
  if (there === 'none') {
    writeGoes({ kind: 'Agent', name }, 'library', 'create', there);
    const made = agentDraftOf(draftBodyOf(payload.spec), named(route, name));
    const wrote = await saved(s, { ...made, dryRun });
    return dryRun ? libraryPreviewed(s, name, wrote) : libraryAt(s, name, 'user');
  }
  writeGoes({ kind: 'Agent', name }, 'library', 'replace', there);
  const version = versioned(route, payload.metadata.resourceVersion);
  const to = payload.metadata.name === undefined ? name : named(route, payload.metadata.name);
  const given = agentDraftOf(draftBodyOf(payload.spec), to);
  const wrote = await saved(s, { ...given, version, name, dryRun });
  return dryRun ? libraryPreviewed(s, to, wrote) : libraryAt(s, to, 'user');
}

/** The library's agent `name` removed at the `resourceVersion` the query says it was read at, read back as it was. */
async function libraryRemoved(
  s: Served,
  name: string,
  query: { readonly resourceVersion?: string | undefined; readonly repo?: string | undefined },
) {
  const route = `DELETE /api/agents/${name}`;
  const read = versioned(route, query.resourceVersion);
  writeGoes(
    { kind: 'Agent', name },
    'library',
    'remove',
    thereOf(await libraryHeld(s), name),
    await s.inRequest(libraryUsers(s.home, { kind: 'Agent', name })),
  );
  const before = await libraryAt(s, name, 'user');
  const { removed } = await s.inRequest(AGENTS_REMOVE.handler({ from: 'user', name, version: read, repo: query.repo }));
  return { ...before, status: { ...before.status, removed } };
}

/**
 * How many agents the namespace's list answers: the count `GET /api/namespaces/:namespace/agents` makes of them.
 * @param s What the request is served with.
 * @param namespace The namespace the agents are in.
 */
export async function agentCountOf(s: Served, namespace: string) {
  const placed: Served = { ...s, ...(await s.placedIn(namespace)) };
  const held = gated(placed, namespace, await listedIn(placed));
  return agentObjectsOf(placed.home, servedOf(held, originIn(placed, undefined)), namespace).length;
}

export const agentsHandlers = readsBounded(Api, 'agents', (handlers) =>
  handlers
    .handle('list', ({ params: { namespace }, query }) =>
      Effect.flatMap(wantsTable, (table) =>
        answeredWriteIn(namespace, async (s) => {
          const { origin, ...page } = query;
          const list = listed(
            'Agent',
            agentObjectsOf(s.home, servedOf(gated(s, namespace, await listedIn(s)), originIn(s, origin)), namespace),
            queryOf(page),
          );
          return table ? agentTable(list) : list;
        }),
      ),
    )
    .handle('get', ({ params: { namespace, name }, query }) =>
      answeredWriteIn(namespace, (s) => agentGot(s, namespace, name, originIn(s, query.origin))),
    )
    .handle('create', ({ params: { namespace }, payload }) =>
      answeredWriteIn(namespace, async (s) => {
        namespacedWriteRefused(
          { kind: 'Agent', name: payload.metadata.name ?? '' },
          namespace,
          'create',
          thereOf(await heldAll(s), payload.metadata.name ?? ''),
        );
      }),
    )
    .handle('replace', ({ params: { namespace, name }, payload, query }) =>
      answeredWriteIn(namespace, async (s) => {
        const there = thereOf(await heldAll(s), name);
        if (namespace === DEFAULT_NAMESPACE) namespacedWriteRefused({ kind: 'Agent', name }, namespace, 'replace', there);
        writeGoes({ kind: 'Agent', name }, 'factory', 'replace', there);
        return agentSaved(s, namespace, name, payload, query.dryRun === 'All');
      }),
    )
    .handle('delete', ({ params: { namespace, name } }) =>
      answeredWriteIn(namespace, async (s) => {
        namespacedWriteRefused({ kind: 'Agent', name }, namespace, 'remove', thereOf(await heldAll(s), name));
      }),
    )
    .handle('listLibrary', ({ query }) =>
      Effect.flatMap(wantsTable, (table) =>
        answeredWriteIn(LIBRARY, async (s) => {
          const { origin, ...page } = query;
          const list = listed('Agent', await libraryObjectsOf(s, servedOf(await libraryHeld(s), originIn(s, origin))), queryOf(page));
          return table ? agentTable(list) : list;
        }),
      ),
    )
    .handle('getLibrary', ({ params: { name }, query }) => answeredWriteIn(LIBRARY, (s) => libraryAt(s, name, originIn(s, query.origin))))
    .handle('replaceLibrary', ({ params: { name }, payload, query }) =>
      answeredWriteIn(LIBRARY, (s) => libraryReplaced(s, name, payload, query.dryRun === 'All')),
    )
    .handle('deleteLibrary', ({ params: { name }, query }) => answeredWriteIn(LIBRARY, (s) => libraryRemoved(s, name, query)))
    .handle('tryLibrary', ({ params: { name }, payload }) => answeredWriteIn(LIBRARY, (s) => triedIn(s, name, payload.brief)))
    .handle('copyLibrary', ({ params: { name }, payload }) => answered((s) => s.inRequest(AGENTS_COPY.handler({ ...payload, name }))))
    .handle('card', ({ params: { namespace, name }, query }) => answeredWriteIn(namespace, (s) => cardIn(s, namespace, name, query.origin)))
    .handle('read', ({ payload }) => answered(async () => agentReadOf(payload)))
    .handle('sources', ({ query }) => answered((s) => s.inRequest(AGENTS_SOURCES.handler(query))))
    .handle('instructions', ({ params: { name }, query }) =>
      answered((s) => instructionsRead(s, agentNamed(`GET /api/agents/${name}/instructions`, name), query.repo)),
    )
    .handle('putInstructions', ({ params: { name }, query, payload: { words } }) =>
      answered(async (s) => {
        const agent = agentNamed(`PUT /api/agents/${name}/instructions`, name);
        return await s.inRequest(
          AGENTS_CUSTOM.handler(words === null ? { name: agent, repo: query.repo, clear: true } : { name: agent, repo: query.repo, words }),
        );
      }),
    ),
);
