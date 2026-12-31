/**
 * How each read the api serves is bounded, so that no request makes the daemon build an answer it cannot hold. The numbers: a list's page
 * (`LIST_PAGE`), a conversation's (`TRANSCRIPT_PAGE`), a closeout's body's (`BODY_PAGE`), a step's files' (`STEP_FILES_PAGE`), a log's tail
 * (`LOG_TAIL`), a check's output's page (`CHECK_OUTPUT_PAGE`), a program's log's (`PROGRAM_LOG_PAGE`), the daemon's log's
 * (`DAEMON_LOG_PAGE`), the pages of a repository's files, lines, matches and commits (`REPOSITORY_FILES_PAGE` and its like), the output
 * field a closeout keeps when none is named (`SHORT_FIELD`), and the most any answer is, its JSON's length, before the api refuses to build
 * it (`ANSWER_MOST`). And `READS`, one entry for every GET endpoint of the `Api`: the shape of its read — a list's page (`page`), a read
 * from a cursor (`cursor`), a whole read by part (`part`), one object (`one`), a stream (`stream`), a file's bytes (`bytes`) — and the
 * query keys that narrow it, which the api's refusal of an answer past its bound names. Typed over every GET name, so a read the `Api`
 * gains with no entry does not compile, and held to each endpoint's query by `readsUnbounded`.
 */
import type { ApiGetName } from './api.ts';
import type { READ_SHAPES } from './words.ts';

/** What a read answers at most: `byDefault` where its count is not asked, and `most` whatever is asked, as Kubernetes' server may. */
export type PageBounds = { readonly byDefault: number; readonly most: number };

/** A list's page: 20 objects where no `limit` is asked, and never more than 500. */
export const LIST_PAGE: PageBounds = { byDefault: 20, most: 500 };

/** A step's conversation's page: 200 events where neither `limit` nor `last` is asked, and never more than 1,000. */
export const TRANSCRIPT_PAGE: PageBounds = { byDefault: 200, most: 1000 };

/** A page of a step's files: 100 where no `filesLimit` is asked, and never more than 500. */
export const STEP_FILES_PAGE: PageBounds = { byDefault: 100, most: 500 };

/** A closeout's body's page, in characters: 40,000 where no `bodyLimit` is asked, and never more than 400,000. */
export const BODY_PAGE: PageBounds = { byDefault: 40_000, most: 400_000 };

/** A step's session output's last lines: 200 where no `tail` is asked, and never more than 2,000. */
export const LOG_TAIL: PageBounds = { byDefault: 200, most: 2000 };

/** A page of a check's output, in lines: 200 where neither `limit` nor `last` is asked, and never more than 2,000. */
export const CHECK_OUTPUT_PAGE: PageBounds = { byDefault: 200, most: 2000 };

/** A page of what a program printed, in lines: 200 where no `limit` is asked, and never more than 2,000. */
export const PROGRAM_LOG_PAGE: PageBounds = { byDefault: 200, most: 2000 };

/** A page of the daemon's log, in lines: 200 where no `limit` is asked, and never more than 2,000. */
export const DAEMON_LOG_PAGE: PageBounds = { byDefault: 200, most: 2000 };

/** A page of a repository's files: 200 where no `limit` is asked, and never more than 1,000. */
export const REPOSITORY_FILES_PAGE: PageBounds = { byDefault: 200, most: 1000 };

/** A page of a repository's file, in lines: 200 where no `limit` is asked, and never more than 2,000. */
export const REPOSITORY_LINES_PAGE: PageBounds = { byDefault: 200, most: 2000 };

/** A page of a repository's lines that match: 100 where no `limit` is asked, and never more than 500. */
export const REPOSITORY_MATCHES_PAGE: PageBounds = { byDefault: 100, most: 500 };

/** A page of the lines of a factory's definitions that match: 100 where no `limit` is asked, and never more than 500. */
export const DEFINITION_MATCHES_PAGE: PageBounds = { byDefault: 100, most: 500 };

/** A page of a repository's commits: 20 where no `limit` is asked, and never more than 200. */
export const REPOSITORY_COMMITS_PAGE: PageBounds = { byDefault: 20, most: 200 };

/** The JSON length, in characters, of a closeout's output field kept where no `fields` is named: a longer one is named, to be asked. */
export const SHORT_FIELD = 2000;

/** The most an answer's JSON is, in characters (8 MiB), past which the api refuses it, naming how to narrow it, before building it. */
export const ANSWER_MOST = 8 * 1024 * 1024;

/** The shape of a read (`READ_SHAPES`). */
export type ReadShape = (typeof READ_SHAPES)[number];

/**
 * How one read is bounded: its shape, the query keys that narrow it (each a key its endpoint's query takes), and, for a read that takes
 * none and may still grow, why it is left whole.
 */
export type ReadBound = { readonly shape: ReadShape; readonly narrow?: readonly string[]; readonly why?: string };

/** A list's narrowing keys. */
const LIST: ReadBound = { shape: 'page', narrow: ['limit', 'continue', 'labelSelector'] };

/** A list's narrowing keys, with its `fieldSelector`. */
const LIST_BY_FIELD: ReadBound = { shape: 'page', narrow: ['limit', 'continue', 'labelSelector', 'fieldSelector'] };

/** The narrowing keys of a list whose objects carry no labels. */
const LIST_OF_FIELDS: ReadBound = { shape: 'page', narrow: ['limit', 'continue', 'fieldSelector'] };

/** One object, as small as what it holds. */
const ONE: ReadBound = { shape: 'one' };

/** A step read by part: its answer's keys by name, a closeout's output's fields by name, its body by page. */
const STEP: ReadBound = { shape: 'part', narrow: ['keys', 'fields', 'bodyFrom', 'bodyLimit', 'filesFrom', 'filesLimit'] };

/** One run judged, or the keys of it asked. */
const RUN: ReadBound = { shape: 'one', narrow: ['keys'] };

/** How each read of the `Api` is bounded, by its `<group>.<endpoint>` name. */
export const READS: { readonly [K in ApiGetName]: ReadBound } = {
  'runs.listAll': LIST_BY_FIELD,
  'runs.list': LIST_BY_FIELD,
  'runs.get': RUN,
  'runs.show': RUN,
  'runs.record': {
    shape: 'one',
    why: "the run's record as it is on disk, with the lines it keeps and what it concludes: no step writes into it what grows with its life",
  },
  'runs.decision': { shape: 'part', narrow: ['diffs'] },
  'steps.step': STEP,
  'steps.checkOutput': { shape: 'part', narrow: ['from', 'before', 'limit', 'last', 'match'] },
  'steps.log': { shape: 'part', narrow: ['tail'] },
  'steps.file': { shape: 'bytes', why: 'a file a step wrote, served as its bytes, never as JSON' },
  'runs.baseFile': { shape: 'bytes', why: "a file of the run's repository at its base, served as its bytes, never as JSON" },
  'runs.changedFile': { shape: 'bytes', why: 'a picture a run changed, served as its bytes at one commit, never as JSON' },
  'files.content': { shape: 'bytes', why: 'a kept file, served as its bytes, never as JSON' },
  'steps.gateFile': { shape: 'bytes', why: 'a file a gate asks about, served as its bytes at one commit, never as JSON' },
  'steps.transcript': { shape: 'cursor', narrow: ['after', 'limit', 'last', 'kinds'] },
  'steps.transcriptStream': { shape: 'stream', why: 'sent one event at a time, never built as one answer' },
  'cards.listAll': LIST_BY_FIELD,
  'cards.list': LIST_BY_FIELD,
  'cards.get': ONE,
  'cards.getAll': ONE,
  'factories.listAll': LIST,
  'factories.get': ONE,
  'factories.words': ONE,
  'factories.deletion': ONE,
  'factories.commands': ONE,
  'factories.commandsAll': {
    shape: 'one',
    why: "every factory's command lines: a handful of lines for each factory the store holds",
  },
  'factories.export': {
    shape: 'one',
    narrow: ['cards'],
    why: 'one factory whole, its folder packed: a tree of words as small as the factory, its runs left out',
  },
  'factories.permissions': {
    shape: 'one',
    why: "one factory's permissions whole: as many rows as its settings files and workflow steps hold",
  },
  'factories.search': { shape: 'cursor', narrow: ['kind', 'limit', 'continue'] },
  'factories.home': {
    shape: 'one',
    why: "one factory's home whole: the files its sessions start among, words and small scripts as small as the home",
  },
  'mcpservers.list': LIST,
  'mcpservers.get': ONE,
  'mcpservers.signInState': ONE,
  'mcpservers.listLibrary': LIST,
  'mcpservers.getLibrary': ONE,
  'schedules.list': LIST,
  'schedules.get': ONE,
  'triggers.list': LIST,
  'triggers.get': ONE,
  'hires.list': LIST,
  'hires.get': ONE,
  'libraryadds.list': LIST,
  'libraryadds.get': ONE,
  'skilluses.list': LIST,
  'skilluses.get': ONE,
  'secrets.list': LIST,
  'secrets.get': ONE,
  'volumes.list': LIST,
  'volumes.get': ONE,
  'volumes.files': { shape: 'cursor', narrow: ['path', 'match', 'limit', 'continue'] },
  'volumes.lines': { shape: 'cursor', narrow: ['from', 'limit'] },
  'volumes.content': { shape: 'bytes', why: "a file of a factory's repository at one commit, served as its bytes, never as JSON" },
  'volumes.search': { shape: 'cursor', narrow: ['match', 'limit', 'continue'] },
  'volumes.commits': { shape: 'cursor', narrow: ['path', 'limit', 'continue'] },
  'programs.list': LIST,
  'programs.get': ONE,
  'programs.log': { shape: 'cursor', narrow: ['attempt', 'from', 'before', 'limit'] },
  'workflows.list': LIST,
  'workflows.get': ONE,
  'workflows.step': ONE,
  'workflows.keys': ONE,
  'views.catalog': ONE,
  'workflows.listLibrary': LIST,
  'workflows.getLibrary': ONE,
  'agents.list': LIST,
  'agents.get': ONE,
  'agents.card': ONE,
  'agents.sources': ONE,
  'agents.instructions': ONE,
  'agents.listLibrary': LIST,
  'agents.getLibrary': ONE,
  'skills.list': LIST,
  'skills.get': ONE,
  'skills.files': { shape: 'one', why: "a skill's files by path, as many as its folder holds" },
  'skills.listLibrary': LIST,
  'skills.getLibrary': ONE,
  'skills.filesLibrary': { shape: 'one', why: "a skill's files by path, as many as its folder holds" },
  'addOns.listAll': LIST,
  'addOns.get': ONE,
  'addOns.icon': { shape: 'bytes', why: "an add-on's picture, of 64 KiB at most, served as its bytes, never as JSON" },
  'places.listAll': LIST,
  'places.get': ONE,
  'templates.listAll': LIST,
  'templates.get': ONE,
  'templates.workflows': LIST,
  'templates.workflow': ONE,
  'templates.agents': LIST,
  'templates.agent': ONE,
  'templates.skills': LIST,
  'templates.skill': ONE,
  'templates.programs': LIST,
  'templates.program': ONE,
  'factoryTemplate.get': ONE,
  'factoryTemplate.workflows': LIST,
  'factoryTemplate.workflow': ONE,
  'factoryTemplate.agents': LIST,
  'factoryTemplate.agent': ONE,
  'factoryTemplate.skills': LIST,
  'factoryTemplate.skill': ONE,
  'factoryTemplate.programs': LIST,
  'factoryTemplate.program': ONE,
  'factoryTemplate.files': { shape: 'one', why: "one factory's template whole: its files, as many as a template holds" },
  'subscriptions.listAll': LIST,
  'subscriptions.get': ONE,
  'products.listAll': LIST_OF_FIELDS,
  'products.list': LIST_OF_FIELDS,
  'products.getAll': ONE,
  'products.get': ONE,
  'products.content': { shape: 'bytes', why: 'a file a step wrote, served as its bytes, never as JSON' },
  'ungrantedcalls.listAll': LIST,
  'ungrantedcalls.list': LIST,
  'ungrantedcalls.getAll': ONE,
  'ungrantedcalls.get': ONE,
  'users.listAll': LIST,
  'users.get': ONE,
  'events.listAll': LIST,
  'events.list': LIST,
  'events.getAll': ONE,
  'events.get': ONE,
  'proposals.list': LIST_BY_FIELD,
  'proposals.get': ONE,
  'roles.list': LIST,
  'roles.get': ONE,
  'catalogs.listAll': LIST,
  'catalogs.get': ONE,
  'clusterroles.listAll': LIST,
  'clusterroles.get': ONE,
  'rolebindings.list': LIST,
  'rolebindings.get': ONE,
  'clusterrolebindings.listAll': LIST,
  'clusterrolebindings.get': ONE,
  'discovery.resources': { shape: 'one', narrow: ['resource'] },
  'server.health': ONE,
  'server.series': { shape: 'part', narrow: ['range'] },
  'server.metrics': ONE,
  'server.server': ONE,
  'server.daemon': ONE,
  'server.daemonLog': { shape: 'cursor', narrow: ['from', 'before', 'limit'] },
  'server.models': ONE,
  'server.stats': { shape: 'part', narrow: ['view', 'from', 'to'] },
  'server.paused': ONE,
  'server.wall': ONE,
  'server.wait': ONE,
  'server.feed': { shape: 'stream', why: 'sent one line at a time, never built as one answer' },
  'nemia.status': ONE,
  'nemia.memory': { shape: 'one', why: "Nemia's memory, its facts' names, or one fact read with its words" },
  'nemia.policy': ONE,
  'nemia.reach': ONE,
  'nemia.chat': { shape: 'cursor', narrow: ['before', 'limit'] },
  'nemia.chatStream': { shape: 'stream', why: 'sent one message at a time, never built as one answer' },
  'readiness.read': { shape: 'one', why: 'one piece per area and per need the machine and its factories declare' },
  'readiness.fixOf': { shape: 'one', why: 'its output is the tail the orchestrator keeps of it (FIX_TAIL_BYTES), never the whole' },
  'readiness.fixOutput': { shape: 'stream', why: 'sent one chunk at a time, never built as one answer' },
  'readiness.turnOf': ONE,
  'readiness.signInState': ONE,
  'folders.list': { shape: 'one', why: 'at most 50 folder names of one folder (FOLDER_NAMES_MOST)' },
  'upgrades.upgradeOf': { shape: 'one', why: 'its output is the tail the orchestrator keeps of it, never the whole' },
  'upgrades.output': { shape: 'stream', why: 'sent one chunk at a time, never built as one answer' },
  'pairings.list': { shape: 'one', why: 'the tickets a person asked for, each short-lived: a handful at once' },
  'tokens.list': { shape: 'one', why: 'the tokens the owner minted, each named by hand or for a client it paired: a handful' },
  'auth.whoami': { shape: 'one', why: 'one name and its groups' },
  'audit.list': { shape: 'cursor', narrow: ['limit', 'continue', 'user', 'since'] },
};

/** The query keys an endpoint takes, read off its query Schema's fields; none for one with no query. */
const queryKeys = (endpoint: { readonly query?: unknown }) => {
  const query = endpoint.query as { readonly schema?: { readonly fields?: object }; readonly fields?: object } | undefined;
  return Object.keys(query?.schema?.fields ?? query?.fields ?? {});
};

/** What an Api is read as here: its groups, each its endpoints by name, with their method and query. */
type ApiRead = {
  readonly groups: Readonly<
    Record<
      string,
      { readonly identifier: string; readonly endpoints: Readonly<Record<string, { readonly method: string; readonly query?: unknown }>> }
    >
  >;
};

/**
 * Each GET endpoint of `api` whose read `reads` does not bound, in words: one with no entry, a `page` whose query takes no `limit` or no
 * `continue`, an entry naming a narrowing key its endpoint's query does not take, and a `one` or `part` read that names neither a key nor
 * why it is left whole is allowed only as `one`. Empty for an Api every read of which is bounded. Pure.
 * @param api The Api whose GET endpoints are read.
 * @param reads How each read is bounded, by group and endpoint name; READS by default.
 */
export const readsUnbounded = (api: ApiRead, reads: Readonly<Record<string, ReadBound>> = READS) =>
  Object.values(api.groups).flatMap((group) =>
    Object.entries(group.endpoints)
      .filter(([, endpoint]) => endpoint.method === 'GET')
      .flatMap(([name, endpoint]) => {
        const read = `${group.identifier}.${name}`;
        const bound = reads[read];
        if (bound === undefined) return [`${read} has no entry in READS: say how it is bounded`];
        const keys = queryKeys(endpoint);
        const lacking = (bound.shape === 'page' ? ['limit', 'continue'] : []).filter((key) => !keys.includes(key));
        const unknown = (bound.narrow ?? []).filter((key) => !keys.includes(key));
        return [
          ...lacking.map((key) => `${read} is a page whose query takes no \`${key}\`: give it \`listQuery\``),
          ...unknown.map((key) => `${read} names \`${key}\` to narrow it, which its query does not take`),
          ...(bound.shape !== 'one' && bound.narrow === undefined && bound.why === undefined
            ? [`${read} is read as \`${bound.shape}\` with no key to narrow it and no why`]
            : []),
        ];
      }),
  );
