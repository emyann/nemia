/**
 * What a request of the `Api` is judged as: the command entry its endpoint serves, read off the table's `served` links (the package's
 * `TABLE` and `CLI_VERBS`), the strictest for an agent where several link one endpoint, and, where none does, a read for a GET and out
 * of reach otherwise (`entryOf`), a write that reads under its dry-run flag a read where the request's query says a dry run
 * (`requestClassOf`, the package's one judgement of a class). And whether the person keeps such a request (`callKept`), which the wrapper
 * every group is built with (`readsBounded`, objects/answer-bound.ts) reads for every endpoint, and a caller that asks whether it may do a
 * call (`reviewedCallOf`, reviewed.ts) for the one it names.
 */
import { adminAlone, CLI_VERBS, heldBy, requestClassOf, TABLE, type AdmissionEntry } from 'agent-orchestrator';
import {
  ACCESS_RESOURCES,
  Api,
  endpointsOfVerbs,
  fieldsNamed,
  type GeneralVerb,
  kindRoutesOf,
  MACHINE_RESOURCES,
  REQUEST_ATTRIBUTES,
  type RequestAttributes,
  RESOURCE_PLURALS,
  ruleResourceOf,
} from 'objects';

/** A class of a command once a setter's is resolved for a request. */
type Resolved = 'read' | 'act' | 'ask' | 'answer' | 'none';

/** How far each class is from what runs unasked: the strictest of several entries is the one an agent's call is judged by. */
const STRICTNESS: Readonly<Record<Resolved, number>> = { read: 0, act: 1, answer: 2, ask: 3, none: 4 };

/** Every entry of the table, the CLI's verbs among them. */
const TABLED: ReadonlySet<AdmissionEntry & { readonly served?: readonly { readonly endpoint: string }[]; readonly general?: GeneralVerb }> =
  new Set([...TABLE, ...CLI_VERBS]);

/** The routes of the kinds the api serves, which a general verb finds its endpoint among. */
const ROUTES = kindRoutesOf(Api, Object.values(RESOURCE_PLURALS));

/** The verbs of discovery a general verb asks: `get` lists and reads one, every other its own. */
const askedBy = (verb: GeneralVerb) => (verb === 'get' ? (['list', 'get'] as const) : ([verb] as const));

/**
 * The endpoints a general verb reaches that an agent did as an act before the general verbs folded their commands (`inbox from`,
 * `inbox edit`, `unsubscribe`, `subscribe`, `agents write`, `skills write`, `workflows write` and `agents copy`), though their verb is
 * asked of the person: judged as an act still, so an agent keeps what it did. Every other endpoint
 * a general verb reaches is the verb's own class.
 */
const KEPT_ACTS: ReadonlySet<string> = new Set([
  'cards.update',
  'subscriptions.unsubscribe',
  'subscriptions.put',
  'agents.replaceLibrary',
  'skills.replaceLibrary',
  'workflows.replaceLibrary',
  'agents.copyLibrary',
]);

/**
 * The endpoints the person kept before a verb linked them, `proposals approve` and `proposals decline`, and an upload link's
 * (`upload link`), held as the upload it stands for is, which no verb links: judged out of an agent's reach
 * still, refused unless a role grants them at every access mode, so the tools and the shell lines that call them give an agent no
 * approval or upload it did not have. Their verbs' own class is what an agent's fence and the port's hints read.
 */
const KEPT_HELD: ReadonlySet<string> = new Set(['proposals.approve', 'proposals.decline', 'files.link']);

/**
 * The endpoints `apply` writes that a verb of their own links too, `library add`, `skills use` and `bind`, none of which types a dry
 * run: a request that says one writes nothing, so it is judged a read still, as `apply --dry-run` is, and any other is asked of the person.
 */
const KEPT_DRY_RUNS: ReadonlySet<string> = new Set(['libraryadds.put', 'skilluses.put', 'rolebindings.put', 'clusterrolebindings.put']);

/** The class of a write asked of the person that a dry run reads. */
const ASKED_BUT_DRY = { bare: 'ask', readsUnder: '--dry-run' } as const;

/**
 * `entry` as a request of `endpoint` is judged by: out of an agent's reach where the person kept the endpoint (`KEPT_HELD`), a read
 * where it says a dry run and asked otherwise for one `apply` writes too (`KEPT_DRY_RUNS`), else as it is.
 * @param endpoint The endpoint the entry links, its group and name joined by a dot.
 * @param entry The entry that links it.
 */
const keptOf = (endpoint: string, entry: AdmissionEntry) => {
  if (KEPT_HELD.has(endpoint)) return { ...entry, class: 'none' } satisfies AdmissionEntry;
  return KEPT_DRY_RUNS.has(endpoint) ? ({ ...entry, class: ASKED_BUT_DRY } satisfies AdmissionEntry) : entry;
};

/** Each endpoint the table's entries link (`<group>.<endpoint>`), with every entry that links it. */
const LINKED: ReadonlyMap<string, readonly AdmissionEntry[]> = (() => {
  const linked = new Map<string, AdmissionEntry[]>();
  for (const entry of TABLED)
    for (const link of entry.served ?? []) linked.set(link.endpoint, [...(linked.get(link.endpoint) ?? []), keptOf(link.endpoint, entry)]);
  for (const entry of TABLED)
    if (entry.general !== undefined)
      for (const endpoint of endpointsOfVerbs(ROUTES, askedBy(entry.general)))
        linked.set(endpoint, [...(linked.get(endpoint) ?? []), KEPT_ACTS.has(endpoint) ? { ...entry, class: 'act' } : entry]);
  return linked;
})();

/**
 * The endpoints no command links whose write is in an agent's reach, each with its class: words sent to Nemia's chat (`nemia.chatSend`),
 * which an agent's standing token sends as that agent since `nemia say --as` retired, an act.
 */
const UNLINKED: Readonly<Record<string, Resolved>> = { 'nemia.chatSend': 'act' };

/**
 * The endpoints that read more than one part by `?include=`, each with the part that keeps the entry's own class: `GET /api/daemon`
 * answers the daemon's own state by default (an act at the command line, which starts it where none ticks), and the quota, the run
 * slots and the recent passes beside it, which were reads before they were parts of it. A request that asks none of the kept part is
 * judged a read, so no token reaches a part it could not read, and none loses one it could.
 */
const KEPT_PART: Readonly<Record<string, { readonly part: string; readonly default: boolean }>> = {
  'server.daemon': { part: 'daemon', default: true },
};

/**
 * Whether a request of `endpoint` asks the part that keeps its entry's class: the default part where `include` is absent, else only
 * where it names it.
 * @param endpoint The endpoint, its group and name joined by a dot.
 * @param query The request's query, whose `include` lists the parts asked.
 */
const asksKeptPart = (endpoint: string, query: unknown) => {
  const kept = KEPT_PART[endpoint];
  if (kept === undefined) return true;
  const include = typeof query === 'object' && query !== null ? (query as { include?: unknown }).include : undefined;
  const named = typeof include === 'string' ? fieldsNamed(include) : [];
  if (named.length === 0) return kept.default;
  return named.includes(kept.part);
};

/**
 * The command entry the endpoint `endpoint` (`<group>.<endpoint>`) serves, as a request of it by `method` is judged: the strictest
 * for an agent of the entries that link it, out of reach for one the person kept (`KEPT_HELD`); where none does, one named for the
 * endpoint, of its class in `UNLINKED`, else a read for a GET and out of reach otherwise; a read where the request asks none of the
 * part that keeps the entry's class (`KEPT_PART`).
 * @param endpoint The endpoint, its group and name joined by a dot.
 * @param request The request: its HTTP method (a GET no entry links is a read), its query, whose `include` names the parts it asks of an
 *   endpoint that serves several, and its body, whose fields tell a write an agent proposes instead from one it asks.
 */
export function entryOf(endpoint: string, request: { readonly method: string; readonly query?: unknown; readonly payload?: unknown }) {
  const { method, query } = request;
  if (method === 'GET' && !asksKeptPart(endpoint, query)) return { name: endpoint, class: 'read' as Resolved };
  const linked = LINKED.get(endpoint) ?? [];
  const [first, ...rest] = linked;
  if (first === undefined) return { name: endpoint, class: method === 'GET' ? 'read' : (UNLINKED[endpoint] ?? 'none') };
  const strictest = rest.reduce(
    (held, entry) => (STRICTNESS[requestClassOf(entry, request)] > STRICTNESS[requestClassOf(held, request)] ? entry : held),
    first,
  );
  return strictest;
}

/**
 * Whether the person keeps a request of `endpoint`, refused then to a caller no role grants it, at every access mode: its command is asked
 * of the person or out of an agent's reach (`heldBy` of its class), or `admin` alone holds it (`adminAlone`).
 * @param endpoint The endpoint, its group and name joined by a dot.
 * @param request The request, as `entryOf` reads it: its HTTP method, its query and its body.
 */
export const callKept = (endpoint: string, request: { readonly method: string; readonly query?: unknown; readonly payload?: unknown }) => {
  if (heldBy(requestClassOf(entryOf(endpoint, request), request))) return true;
  const row = (REQUEST_ATTRIBUTES as Readonly<Record<string, RequestAttributes | undefined>>)[endpoint];
  return row !== undefined && adminAlone(ruleResourceOf(row), row.verb, ACCESS_RESOURCES, MACHINE_RESOURCES);
};
