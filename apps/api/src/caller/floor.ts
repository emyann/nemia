/**
 * What the floor of an agent's standing token judges a request of the `Api` as: the command entry its endpoint serves, read off the
 * table's `served` links (the package's `TABLE` and `CLI_VERBS`), the strictest for an agent where several link one endpoint, and, where
 * none does, a read for a GET and out of reach otherwise (`floorEntryOf`), a write that reads under its dry-run flag a read where the
 * request's query says a dry run (`requestClassOf`, the package's one judgement of a class, which the token's floor reads alike); and
 * the words of a refusal of the floor, each naming what the
 * person types or clicks instead (`floorWords`). The judgement is the package's (`tokenFloor`), run for every endpoint by the wrapper
 * every group is built with (`readsBounded`, objects/answer-bound.ts).
 */
import {
  CLI_VERBS,
  requestClassOf,
  TABLE,
  TOKEN_LEAST,
  type AdmissionEntry,
  type FloorRefusal,
  type ProposalCaller,
} from 'agent-orchestrator';
import { Api, DEFAULT_NAMESPACE, endpointsOfVerbs, fieldsNamed, type GeneralVerb, kindRoutesOf, RESOURCE_PLURALS } from 'objects';

/** A class of a command once a setter's is resolved for a request, as the floor reads it. */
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

/** Each endpoint the table's entries link (`<group>.<endpoint>`), with every entry that links it. */
const LINKED: ReadonlyMap<string, readonly AdmissionEntry[]> = (() => {
  const linked = new Map<string, AdmissionEntry[]>();
  for (const entry of TABLED)
    for (const link of entry.served ?? []) linked.set(link.endpoint, [...(linked.get(link.endpoint) ?? []), entry]);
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
 * The command entry the endpoint `endpoint` (`<group>.<endpoint>`) serves, as the floor judges a request of it by `method`: the strictest
 * for an agent of the entries that link it; where none does, one named for the endpoint, of its class in `UNLINKED`, else a read for a
 * GET and out of reach otherwise; a read where the request asks none of the part that keeps the entry's class (`KEPT_PART`).
 * @param endpoint The endpoint, its group and name joined by a dot.
 * @param method The request's HTTP method: a GET no entry links is a read.
 * @param query The request's query, whose `include` names the parts it asks of an endpoint that serves several.
 */
export function floorEntryOf(endpoint: string, method: string, query?: unknown) {
  if (method === 'GET' && !asksKeptPart(endpoint, query)) return { name: endpoint, class: 'read' as Resolved };
  const linked = LINKED.get(endpoint) ?? [];
  const [first, ...rest] = linked;
  if (first === undefined) return { name: endpoint, class: method === 'GET' ? 'read' : (UNLINKED[endpoint] ?? 'none') };
  const strictest = rest.reduce(
    (held, entry) => (STRICTNESS[requestClassOf(entry, method, query)] > STRICTNESS[requestClassOf(held, method, query)] ? entry : held),
    first,
  );
  const dryRun = typeof strictest.class === 'object' && 'readsUnder' in strictest.class;
  return dryRun && requestClassOf(strictest, method, query) === 'read' ? { name: strictest.name, class: 'read' as Resolved } : strictest;
}

/** How the person raises the factory `factory` to `least`, as admission says it: the store's for the default factory, else its own. */
const raiseWords = (factory: string | undefined, least: string) =>
  factory === undefined || factory === DEFAULT_NAMESPACE ? `nemia level ${least}` : `nemia level ${least} --factory ${factory}`;

/**
 * The words of the floor's refusal of `route` (`<METHOD> <path>`), served as `entry`, under the agent's standing token `caller`, for
 * `reason`: what reached past the floor, and what the person types or clicks instead. `factory` is the factory the request names, where
 * it names one.
 * @param route The request's method and path.
 * @param entry The command entry the endpoint serves (floorEntryOf).
 * @param caller The agent whose standing token the request carries.
 * @param reason Why the floor refused it.
 * @param factory The factory the request names, or undefined where it names none.
 */
export function floorWords(
  route: string,
  entry: AdmissionEntry,
  caller: Extract<ProposalCaller, { kind: 'agent' }>,
  reason: FloorRefusal,
  factory: string | undefined,
) {
  const held = `the token ${caller.token ?? ''} that ${caller.agent} holds`;
  const command = ![...TABLED].includes(entry)
    ? `the board, or their own nemia`
    : `\`nemia ${entry.name}\` with their own nemia, or the board`;
  const mint = `\`nemia token add <name> --agent ${caller.agent}${factory === undefined ? '' : ` --factory ${factory}`}\``;
  switch (reason) {
    case 'out-of-reach':
      return `${route} is out of an agent's reach, and this request carries ${held}: the person does it through ${command}.`;
    case 'asks-the-person':
      return `${route} is asked of the person every time, and the api has no prompt to ask it at: the person does it through ${command}.`;
    case 'narrowed':
      return `${route} reaches past ${held}, narrowed to ${caller.narrowed ?? 'less'} when it was minted: the person does it through ${command}, or mints a token that reaches it, ${mint}.`;
    case 'other-factory':
      return `${route} acts in a factory other than ${caller.factory ?? 'its own'}, the one ${held} is bound to: the person does it through ${command}, or mints a token for this factory, ${mint}.`;
    case 'below-level':
      return `${route} acts in the factory ${factory ?? DEFAULT_NAMESPACE}, below ${TOKEN_LEAST}, which an agent's call leaves alone: raising it is the person's, \`${raiseWords(factory, TOKEN_LEAST)}\`, or the person does it through ${command}.`;
    case 'waits-on-person':
      return `${route} answers what waits on the person, and no rule they confirmed for ${caller.agent} lets it through: the person answers it through ${command}, or confirms a rule for it (\`nemia policy ${caller.agent}\`).`;
  }
}
