/**
 * Which reads of the `Api` a verb links, so that her shell and the MCP port reach each one a person or she would ask for. A read is
 * linked by a verb's `served` link (or reached by the general `get`, which reads every kind's list and one object of it), is a stream
 * (`READS` shape `stream`), which no tool can serve, or is named in `UNLINKED_READS` with the reason it has no verb. `readsUnlinked`
 * judges the rule on plain data, and `unlinkedReadsOf` applies it to an `Api` and a table's entries, each break a sentence naming its
 * fix. Pure.
 */
import { RESOURCE_PLURALS, type ApiGetName } from './api.ts';
import { routeOf } from './discovery.ts';
import { READS } from './reads.ts';

/** A GET endpoint of the `Api`, as `<group>.<endpoint>`, and whether it answers a stream (`READS` shape `stream`). */
export type GetRead = { readonly read: string; readonly stream: boolean };

/** Why a read has no verb, in a sentence a person reads, by the read it names. */
export type ReadReason = { readonly read: string; readonly why: string };

/** Why a read or a reason breaks the rule. */
export type UnlinkedBreakReason = 'unlinked' | 'linked' | 'stream' | 'none' | 'unsaid';

/** A break of the rule: the read it names, and why. */
export type UnlinkedBreak = { readonly read: string; readonly reason: UnlinkedBreakReason };

/**
 * Each break of the rule, in the reads' order and then the reasons': a read no stream, no verb links and no reason names (`unlinked`);
 * and of each reason, one naming no GET endpoint (`none`), a stream (`stream`), a read a verb links (`linked`), and one that says
 * nothing (`unsaid`).
 * @param reads Every GET endpoint of the `Api`, each with whether it is a stream.
 * @param linked The endpoints the verbs link, by their `served` links.
 * @param reasons Why each read with no verb has none.
 */
export const readsUnlinked = (reads: readonly GetRead[], linked: readonly string[], reasons: readonly ReadReason[]) => {
  const named = new Set(reasons.map((x) => x.read));
  const links = new Set(linked);
  const unlinked: UnlinkedBreak[] = reads
    .filter((r) => !r.stream && !links.has(r.read) && !named.has(r.read))
    .map((r) => ({ read: r.read, reason: 'unlinked' }));
  const reasonBreaks = reasons.flatMap((x) => {
    const read = reads.find((r) => r.read === x.read);
    const breaks: UnlinkedBreakReason[] = [];
    if (read === undefined) breaks.push('none');
    else if (read.stream) breaks.push('stream');
    else if (links.has(x.read)) breaks.push('linked');
    if (x.why.length === 0) breaks.push('unsaid');
    return breaks.map((reason) => ({ read: x.read, reason }) satisfies UnlinkedBreak);
  });
  return [...unlinked, ...reasonBreaks];
};

/** What an Api is read as here: its groups, each its endpoints by name, with their method. */
type ApiRead = {
  readonly groups: Readonly<
    Record<
      string,
      { readonly identifier: string; readonly endpoints: Readonly<Record<string, { readonly method: string; readonly path: string }>> }
    >
  >;
};

/** An entry of a table as the rule reads it: its name and the endpoints it links. */
type LinkingEntry = {
  readonly name: string;
  readonly served?: readonly { readonly endpoint: string }[];
  readonly general?: string;
};

/**
 * Every GET endpoint of `api`, as `<group>.<endpoint>`, each a stream where `READS` reads it as one.
 * @param api The Api whose GET endpoints are read.
 */
export const getReadsOf = (api: ApiRead) =>
  Object.values(api.groups).flatMap((group) =>
    Object.entries(group.endpoints)
      .filter(([, endpoint]) => endpoint.method === 'GET')
      .map(([name]) => {
        const read = `${group.identifier}.${name}`;
        const bound = (READS as Readonly<Record<string, { readonly shape: string }>>)[read];
        return { read, stream: bound?.shape === 'stream' } satisfies GetRead;
      }),
  );

/** A template's document as the board previews it. */
const TEMPLATE_PREVIEW =
  "the board's preview of a template rendered with its defaults: a verb waits on the template verbs leaving this machine (`template` is a machine verb), and `nemia get templates <name>` reads the template itself";

/** A factory's applied template, as the board reads it. */
const APPLIED_TEMPLATE =
  "the board's view of the template a factory applied, at the version it applied: `nemia get factories <name>` reads the factory itself";

/** A skill's files, which the skill object serves already. */
const SKILL_FILES =
  "a skill's files by path, which the skill object already serves (`SkillSpec.files`) through `nemia get skills <name> -n <factory> -o yaml` and `nemia get skills <name> -A -o yaml`";

/**
 * Why each read of the `Api` that no verb links has none, by its `<group>.<endpoint>` name: a stream needs no reason, and a read given a
 * verb takes its reason out. Typed over every GET name, so a reason for a read the `Api` no longer has does not compile.
 */
export const UNLINKED_READS: { readonly [K in ApiGetName]?: string } = {
  'server.health': 'a liveness probe, no kind: `nemia server --include version` reads that the api answers, and its release',
  'server.models': "no kind: the board's agent form picks a model from it, and no verb reads it yet",
  'server.metrics':
    "no kind, the runtime's raw instruments by name and attributes: a person's questions of the daemon are answered by `nemia daemon --include passes`, `nemia series` and `nemia stats`",
  'readiness.fixOf': 'a fix read by the id its start answered: `nemia doctor fix` follows its own, and the result shows in `nemia doctor`',
  'upgrades.upgradeOf':
    'no kind, an upgrade read by the id its start answered: `nemia server upgrade` follows its own, and the result shows in `nemia server --include upgrades`',
  'readiness.turnOf': 'a check turn read by the id `readiness.turn` answered, and no verb starts one',
  'readiness.signInState':
    "a harness's account sign-in is the board's alone, kept from the MCP port and the command table so that no agent is handed a sign-in or a code",
  'factories.commandsAll':
    "every factory's command lines at once, for the board's Home: `nemia factory commands <factory>` reads one factory's, which is the same lines",
  'factories.deletion':
    "how far a factory's delete is, which its ask answered first: `nemia delete factories/<name>` follows its own, and asked again it answers the one under way",
  'runs.baseFile':
    "a file of a run's repository at its base, for a page to set beside what the run made of it: a session or a person with the repository reads it there, at the base `nemia record` names",
  'runs.changedFile':
    'a picture a branch of a run changed, before or after, for a page to set side by side: a session or a person with the repository reads it there, at the commits `nemia record <run> --include changed` names',
  'volumes.content':
    "a file of a factory's repository as its bytes, for a client that mounts or downloads it: `nemia repo lines` prints its lines",
  'steps.gateFile':
    "a file a gate asks a yes for, before or after, for a page to set side by side: a session or a person with the repository reads it there, at the commits the run's `gate.files` names",
  'addOns.icon': "an add-on's picture, for a page to draw: `nemia get addons <name> -o yaml` names its file and says its type and size",
  'folders.list': "no kind, the person's alone, as its endpoint says: the board's folder picker",
  'nemia.chat': "Nemia's chat with the person, which her own session is the other side of",
  'skills.files': SKILL_FILES,
  'skills.filesLibrary': SKILL_FILES,
  'templates.workflows': TEMPLATE_PREVIEW,
  'templates.workflow': TEMPLATE_PREVIEW,
  'templates.agents': TEMPLATE_PREVIEW,
  'templates.agent': TEMPLATE_PREVIEW,
  'templates.skills': TEMPLATE_PREVIEW,
  'templates.skill': TEMPLATE_PREVIEW,
  'templates.programs': TEMPLATE_PREVIEW,
  'templates.program': TEMPLATE_PREVIEW,
  'factoryTemplate.get': APPLIED_TEMPLATE,
  'factoryTemplate.workflows': APPLIED_TEMPLATE,
  'factoryTemplate.workflow': APPLIED_TEMPLATE,
  'factoryTemplate.agents': APPLIED_TEMPLATE,
  'factoryTemplate.agent': APPLIED_TEMPLATE,
  'factoryTemplate.skills': APPLIED_TEMPLATE,
  'factoryTemplate.skill': APPLIED_TEMPLATE,
  'factoryTemplate.programs': APPLIED_TEMPLATE,
  'factoryTemplate.program': APPLIED_TEMPLATE,
  'factoryTemplate.files': APPLIED_TEMPLATE,
};

/** The plural of each kind the api serves: the resources a general verb reaches. */
const PLURALS: readonly string[] = Object.values(RESOURCE_PLURALS);

/**
 * The reads of `api` the general `get` reaches: each GET of a kind's collection or of one object of it, by `routeOf`, which discovery
 * lists as the kind's `list` and `get`, so a kind added to the Api is read the day its routes are served.
 */
const readByGet = (api: ApiRead) =>
  Object.values(api.groups).flatMap((group) =>
    Object.entries(group.endpoints).flatMap(([name, endpoint]) => {
      const route = endpoint.method === 'GET' ? routeOf(endpoint.method, endpoint.path) : null;
      return route !== null && route.sub === null && PLURALS.includes(route.plural) ? [`${group.identifier}.${name}`] : [];
    }),
  );

/** The fix of each break, said after the read it names. */
const FIX: { readonly [R in UnlinkedBreakReason]: string } = {
  unlinked:
    'is a read no verb links, so neither her shell nor the MCP port reaches it: link it from the verb that prints it (`served`), or say why it has none in UNLINKED_READS',
  linked: 'is linked by a verb and still has a reason in UNLINKED_READS: take the reason out',
  stream: 'is a stream, which no tool can serve, and needs no reason: take it out of UNLINKED_READS',
  none: 'is no GET endpoint of the Api and has a reason in UNLINKED_READS: take the reason out',
  unsaid: 'has a reason in UNLINKED_READS that says nothing: say why it has no verb',
};

/**
 * Each read of `api` that breaks the rule, a sentence each naming the read and its fix: one no verb of `entries` links that is no
 * stream and has no reason, and each reason that names a linked read, a stream, no read, or nothing. Empty where every read is linked,
 * a stream, or excused in words.
 * @param api The Api whose GET endpoints are judged.
 * @param entries The verbs whose `served` links count: those her shell's fence and the MCP port read.
 * @param reasons Why each unlinked read has no verb, by its name; UNLINKED_READS by default.
 */
export const unlinkedReadsOf = (
  api: ApiRead,
  entries: readonly LinkingEntry[],
  reasons: Readonly<Record<string, string | undefined>> = UNLINKED_READS,
) => {
  const linked = [
    ...entries.flatMap((e) => (e.served ?? []).map((link) => link.endpoint)),
    ...(entries.some((e) => e.general === 'get') ? readByGet(api) : []),
  ];
  const given = Object.entries(reasons).flatMap(([read, why]) => (why === undefined ? [] : [{ read, why } satisfies ReadReason]));
  return readsUnlinked(getReadsOf(api), linked, given).map((b) => `${b.read} ${FIX[b.reason]}`);
};
