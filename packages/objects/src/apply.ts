/**
 * What applying one object does, the same at a shell (`nemia apply`) and on the MCP port (`apply`): the rule of each kind (`APPLY_RULES`,
 * total over `Kind`, so a kind added to the package fails the typecheck until it has one), the reading of an object sent (`applyReadOf`)
 * and the plan (`applyPlanOf`), which compares it with the object served and answers that nothing changes, why it is refused, or the one
 * write to send: an endpoint of the `Api` with its path, query and payload, typed as the `Api`'s own client takes them. Each seat reads
 * the object served, sends the write and words a refusal its own way; what is decided is decided here.
 *
 * A Workflow, an Agent and a Skill are made and written whole, in `default` through the library's own write. A Card, a Factory and a
 * Catalog are written and never made: each is made by a command of its own (`madeBy`). A Proposal is read and compared alone. The other
 * kinds with a write take a PUT that makes one where none is (`upsert`); the rest take none. Pure, over the Schemas.
 */
import { Option, Schema } from 'effect';
import { isObject } from 'effect/Predicate';
import type { ApplyOf, ApplyWrites, WholeOf } from '../contracts/apply.contract.ts';
import { AgentSpec } from './agent.ts';
import type { ApiClient } from './api-client.ts';
import { CardSpec } from './card.ts';
import { CatalogSpec } from './catalog.ts';
import { DRY_RUN_ALL } from './commands-flags.ts';
import type { APIResource } from './discovery.ts';
import { filesHeld, filesLeftOut, LISTED_WITHOUT } from './listed.ts';
import { API_VERSION, DEFAULT_NAMESPACE } from './meta.ts';
import type { Kind } from './words.ts';
import { FactorySpec } from './factory.ts';
import { HireSpec } from './hire.ts';
import { LibraryAddSpec } from './library.ts';
import { McpServerWrite } from './mcp-server.ts';
import { ProposalSpec } from './proposal.ts';
import { ClusterRoleBindingSpec, RoleBindingSpec, RoleSpec } from './role.ts';
import { ScheduleSpec } from './schedule.ts';
import { SkillSpec } from './skill.ts';
import { SkillUseSpec } from './skill-use.ts';
import { SubscriptionSpec } from './subscription.ts';
import { TriggerSpec } from './trigger.ts';
import { VolumeSpec } from './volume.ts';
import { WorkflowSpec, WorkflowWriteSpec } from './workflow.ts';

/**
 * What apply does with one object, by what its read found, what its kind takes, and whether it was sent whole
 * (`contracts/apply.contract.ts`).
 * @param found What the object's read found: whether it is served and, where it is, whether what was sent says what is served.
 * @param writes What the object's kind takes over the api: a create, an update, and whether its update makes one missing.
 * @param whole Whether the object was sent whole, its files' content in its spec: false for one copied from a list.
 * @public
 */
export const applyOf: ApplyOf = (found, writes, whole) => {
  if (!whole) return 'partial';
  if (!found.exists) return writes.create ? 'create' : writes.upsert && writes.update ? 'update' : 'no-create';
  if (found.same) return 'unchanged';
  return writes.update ? 'update' : 'no-update';
};

/**
 * Whether an object was sent whole: false only for one the api served without its files' content, a list's item or a write's answer,
 * whose write would lose or leave out a file (`contracts/apply.contract.ts`).
 * @param sent What the object sent says of its files' content.
 * @param served What the object served holds of it.
 * @public
 */
export const wholeOf: WholeOf = (sent, served) => !sent.status || !sent.lacks || sent.holds || served === 'none';

/** What the `Api`'s client takes for one call of the method `M`. */
type Asked<M extends (...args: never[]) => unknown> = Parameters<M>[0];

/** What each endpoint a planned write can name is sent: its path, its query and its payload, as the `Api`'s own client takes them. */
export type ApplyRequests = {
  readonly 'agents.create': Asked<ApiClient['agents']['create']>;
  readonly 'agents.replace': Asked<ApiClient['agents']['replace']>;
  readonly 'agents.replaceLibrary': Asked<ApiClient['agents']['replaceLibrary']>;
  readonly 'cards.update': Asked<ApiClient['cards']['update']>;
  readonly 'catalogs.put': Asked<ApiClient['catalogs']['put']>;
  readonly 'clusterrolebindings.put': Asked<ApiClient['clusterrolebindings']['put']>;
  readonly 'clusterroles.put': Asked<ApiClient['clusterroles']['put']>;
  readonly 'factories.put': Asked<ApiClient['factories']['put']>;
  readonly 'hires.put': Asked<ApiClient['hires']['put']>;
  readonly 'libraryadds.put': Asked<ApiClient['libraryadds']['put']>;
  readonly 'mcpservers.put': Asked<ApiClient['mcpservers']['put']>;
  readonly 'rolebindings.put': Asked<ApiClient['rolebindings']['put']>;
  readonly 'roles.put': Asked<ApiClient['roles']['put']>;
  readonly 'schedules.put': Asked<ApiClient['schedules']['put']>;
  readonly 'skills.create': Asked<ApiClient['skills']['create']>;
  readonly 'skills.replace': Asked<ApiClient['skills']['replace']>;
  readonly 'skills.replaceLibrary': Asked<ApiClient['skills']['replaceLibrary']>;
  readonly 'skilluses.put': Asked<ApiClient['skilluses']['put']>;
  readonly 'subscriptions.put': Asked<ApiClient['subscriptions']['put']>;
  readonly 'triggers.put': Asked<ApiClient['triggers']['put']>;
  readonly 'volumes.put': Asked<ApiClient['volumes']['put']>;
  readonly 'workflows.create': Asked<ApiClient['workflows']['create']>;
  readonly 'workflows.replace': Asked<ApiClient['workflows']['replace']>;
  readonly 'workflows.replaceLibrary': Asked<ApiClient['workflows']['replaceLibrary']>;
};

/** An endpoint a planned write can name. */
export type ApplyEndpoint = keyof ApplyRequests;

/** A planned write: the endpoint it is sent to, and what it is sent, one of `E`'s where it is given. */
export type ApplyWrite<E extends ApplyEndpoint = ApplyEndpoint> = {
  readonly [K in E]: { readonly endpoint: K; readonly request: ApplyRequests[K] };
}[E];

/** What a write is made of beside the spec: the object it names, whether it makes it, and what the caller asked of the write. */
type Target = {
  readonly name: string;
  readonly namespace: string;
  readonly making: boolean;
  readonly labels: Readonly<Record<string, string>> | undefined;
  readonly resourceVersion: string | undefined;
  readonly noTrust: boolean;
  readonly query: { readonly dryRun?: typeof DRY_RUN_ALL };
};

/** The object the api serves, as apply compares it: its metadata and its spec. */
export type ApplyServed = {
  readonly metadata: {
    readonly namespace?: string;
    readonly labels?: Readonly<Record<string, string>>;
    readonly resourceVersion?: string;
  };
  readonly spec?: unknown;
};

/** The command that makes an object of a kind apply does not make: its name, and the words after it. */
export type MadeBy = {
  readonly command: 'inbox add' | 'factory add' | 'factory secret set' | 'catalogs add' | 'propose';
  readonly words: string;
};

/** A spec sent, read as its kind's: the spec compared, and its write; none where the api makes no such object there. */
type Prepared = { readonly spec: unknown; readonly write: (at: Target) => ApplyWrite | 'step-file' };

/**
 * What apply does with a kind: what it takes (`create`, `update`, `upsert`), whether its write carries labels, the command that makes one
 * where apply cannot, whether the kind is read in `default`, never in the store's library, where no namespace is named, and how a spec sent
 * is read beside the object served, or the decoder's words where it is none.
 */
export type ApplyRule = ApplyWrites & {
  readonly labels: boolean;
  readonly madeBy?: MadeBy;
  readonly library: boolean;
  readonly prepared: (spec: unknown, served: ApplyServed | null) => Prepared | { readonly refused: string };
};

/** What the rules share: a kind that takes nothing of apply, until its rule says otherwise. */
const NOTHING = { create: false, update: false, upsert: false, labels: false, library: false } as const;

/** A kind made and written by its PUT, which makes one where none is. */
const UPSERTED = { ...NOTHING, update: true, upsert: true } as const;

/** A definition of the library: made and written whole, and read in `default` where no namespace is named. */
const DEFINED = { ...NOTHING, create: true, update: true, library: true } as const;

/** The write of a kind that takes none, which no plan reaches. */
const noWrite = () => {
  throw new Error('a kind that takes no write was planned one: applyOf answers no-create or no-update for it');
};

/** A kind the api takes no write of: what was sent is compared as it is, and changed or missing is refused. */
const UNWRITTEN: ApplyRule = { ...NOTHING, prepared: (spec) => ({ spec, write: noWrite }) };

/**
 * A kind's rule from its spec's Schema: a spec sent is read by `schema`, then `kept` fills what it leaves to the object served, and
 * `write` makes the kind's write of it.
 */
const ruleOf = <S>(
  takes: Omit<ApplyRule, 'prepared'>,
  schema: Schema.Codec<S, unknown>,
  write: (spec: S, at: Target) => ApplyWrite | 'step-file',
  kept: (spec: S, served: ApplyServed | null) => S = (spec) => spec,
) => {
  const decode = Schema.decodeUnknownSync(schema);
  return {
    ...takes,
    prepared: (raw, served) => {
      try {
        const spec = kept(decode(raw), served);
        return { spec, write: (at) => write(spec, at) };
      } catch (err) {
        return { refused: err instanceof Error ? err.message : String(err) };
      }
    },
  } satisfies ApplyRule as ApplyRule;
};

/** The path of an object in its namespace. */
const inNamespace = ({ namespace, name }: Target) => ({ namespace, name });

/** The metadata a write carries: the version it was read at, where one is known and the write makes nothing. */
const versioned = ({ making, resourceVersion }: Target) => (making || resourceVersion === undefined ? {} : { resourceVersion });

/**
 * A card's spec with its `queued` as it was sent, or, where it was left out, as the api serves it: the queue is `inbox queue`'s and the
 * tick's, so another time is sent as it is and refused by the api, and a card sent with none keeps its own.
 */
const queuedAsServed = (spec: CardSpec, served: ApplyServed | null) => {
  const was = isObject(served?.spec) ? served.spec.queued : undefined;
  return (spec.queued === undefined && typeof was === 'string' ? { ...spec, queued: was } : spec) satisfies CardSpec;
};

/** The rule of each kind the api serves. */
export const APPLY_RULES: { readonly [K in Kind]: ApplyRule } = {
  Run: UNWRITTEN,
  Card: ruleOf(
    { ...NOTHING, update: true, labels: true, madeBy: { command: 'inbox add', words: '"<idea>"' } },
    CardSpec,
    (spec, at) => ({
      endpoint: 'cards.update',
      request: {
        params: inNamespace(at),
        query: at.query,
        payload: { metadata: { ...(at.labels === undefined ? {} : { labels: at.labels }), ...versioned(at) }, spec },
      },
    }),
    queuedAsServed,
  ),
  Factory: ruleOf({ ...NOTHING, update: true, madeBy: { command: 'factory add', words: '<name>' } }, FactorySpec, (spec, at) => ({
    endpoint: 'factories.put',
    request: { params: { name: at.name }, query: at.query, payload: { metadata: versioned(at), spec } },
  })),
  McpServer: ruleOf({ ...UPSERTED, library: true }, McpServerWrite, (payload, at) => ({
    endpoint: 'mcpservers.put',
    request: { params: inNamespace(at), query: at.query, payload },
  })),
  Schedule: ruleOf(UPSERTED, ScheduleSpec, (payload, at) => ({
    endpoint: 'schedules.put',
    request: { params: inNamespace(at), query: at.query, payload },
  })),
  Trigger: ruleOf(UPSERTED, TriggerSpec, (payload, at) => ({
    endpoint: 'triggers.put',
    request: { params: inNamespace(at), query: at.query, payload },
  })),
  Hire: ruleOf(UPSERTED, HireSpec, (spec, at) => ({
    endpoint: 'hires.put',
    request: { params: inNamespace(at), query: at.query, payload: { agent: spec.agent ?? '' } },
  })),
  LibraryAdd: ruleOf(UPSERTED, LibraryAddSpec, (spec, at) => ({
    endpoint: 'libraryadds.put',
    request: { params: inNamespace(at), query: at.query, payload: spec.server === undefined ? {} : { server: spec.server } },
  })),
  SkillUse: ruleOf(UPSERTED, SkillUseSpec, (payload, at) => ({
    endpoint: 'skilluses.put',
    request: { params: inNamespace(at), query: at.query, payload },
  })),
  Volume: ruleOf(UPSERTED, VolumeSpec, (spec, at) => ({
    endpoint: 'volumes.put',
    request: { params: inNamespace(at), query: { ...(at.noTrust ? { noTrust: 'true' } : {}), ...at.query }, payload: { spec } },
  })),
  Workflow: ruleOf(DEFINED, WorkflowWriteSpec, (spec, at) => {
    const payload = { metadata: versioned(at), spec };
    if (at.namespace === DEFAULT_NAMESPACE)
      return { endpoint: 'workflows.replaceLibrary', request: { params: { name: at.name }, query: at.query, payload } };
    if (!at.making) return { endpoint: 'workflows.replace', request: { params: inNamespace(at), query: at.query, payload } };
    const plain = Schema.decodeUnknownOption(WorkflowSpec)(spec);
    if (Option.isNone(plain)) return 'step-file';
    return {
      endpoint: 'workflows.create',
      request: { params: { namespace: at.namespace }, query: at.query, payload: { metadata: { name: at.name }, spec: plain.value } },
    };
  }),
  Agent: ruleOf(DEFINED, AgentSpec, (spec, at) => {
    const payload = { metadata: versioned(at), spec };
    if (at.namespace === DEFAULT_NAMESPACE)
      return { endpoint: 'agents.replaceLibrary', request: { params: { name: at.name }, query: at.query, payload } };
    if (!at.making) return { endpoint: 'agents.replace', request: { params: inNamespace(at), query: at.query, payload } };
    return {
      endpoint: 'agents.create',
      request: { params: { namespace: at.namespace }, query: at.query, payload: { metadata: { name: at.name }, spec } },
    };
  }),
  Skill: ruleOf(DEFINED, SkillSpec, (spec, at) => {
    const payload = { metadata: versioned(at), spec };
    if (at.namespace === DEFAULT_NAMESPACE)
      return { endpoint: 'skills.replaceLibrary', request: { params: { name: at.name }, query: at.query, payload } };
    if (!at.making) return { endpoint: 'skills.replace', request: { params: inNamespace(at), query: at.query, payload } };
    return {
      endpoint: 'skills.create',
      request: { params: { namespace: at.namespace }, query: at.query, payload: { metadata: { name: at.name }, spec } },
    };
  }),
  Secret: { ...UNWRITTEN, madeBy: { command: 'factory secret set', words: '<factory> <secret> <key>, the value on stdin' } },
  Template: UNWRITTEN,
  AddOn: UNWRITTEN,
  Place: UNWRITTEN,
  Program: UNWRITTEN,
  Product: UNWRITTEN,
  UngrantedCall: UNWRITTEN,
  User: UNWRITTEN,
  Event: UNWRITTEN,
  Subscription: ruleOf(UPSERTED, SubscriptionSpec, ({ task, selectors, digestEvery, scope }, at) => ({
    endpoint: 'subscriptions.put',
    request: {
      params: { name: at.name },
      query: at.query,
      payload: { task, selectors, digestEvery, ...(scope === undefined ? {} : { agent: scope.agent }) },
    },
  })),
  Proposal: ruleOf({ ...NOTHING, madeBy: { command: 'propose', words: '-f <file> --title <line>' } }, ProposalSpec, noWrite),
  Role: ruleOf(UPSERTED, RoleSpec, (payload, at) => ({
    endpoint: 'roles.put',
    request: { params: inNamespace(at), query: at.query, payload },
  })),
  ClusterRole: ruleOf(UPSERTED, RoleSpec, (payload, at) => ({
    endpoint: 'clusterroles.put',
    request: { params: { name: at.name }, query: at.query, payload },
  })),
  RoleBinding: ruleOf(UPSERTED, RoleBindingSpec, (payload, at) => ({
    endpoint: 'rolebindings.put',
    request: { params: inNamespace(at), query: at.query, payload },
  })),
  ClusterRoleBinding: ruleOf(UPSERTED, ClusterRoleBindingSpec, (payload, at) => ({
    endpoint: 'clusterrolebindings.put',
    request: { params: { name: at.name }, query: at.query, payload },
  })),
  Catalog: ruleOf({ ...NOTHING, update: true, madeBy: { command: 'catalogs add', words: '<source>' } }, CatalogSpec, (spec, at) => ({
    endpoint: 'catalogs.put',
    request: { params: { name: at.name }, query: at.query, payload: { metadata: versioned(at), spec } },
  })),
};

/** An object sent, read: its resource, its name, its metadata, its spec, whether it carries a `status`, and the namespace it names. */
export type ApplyObject = {
  readonly resource: APIResource;
  readonly name: string;
  readonly meta: Readonly<Record<string, unknown>>;
  readonly spec: unknown;
  readonly served: boolean;
  /** The namespace the object names, else the one the caller does; undefined where neither does. */
  readonly where: string | undefined;
};

/**
 * What an object sent reads as: the object, or why it is none apply writes. `no-object`: no record of keys; `version`: an `apiVersion`
 * that is not served; `kind`: a kind the api serves none of; `name`: no `metadata.name`; `namespace`: a namespace of its own that is not
 * the caller's. Each carries what its message needs.
 */
type ApplyRead =
  | { readonly kind: 'read'; readonly read: ApplyObject }
  | { readonly kind: 'refused'; readonly reason: 'no-object' }
  | { readonly kind: 'refused'; readonly reason: 'version' | 'kind'; readonly said: string }
  | { readonly kind: 'refused'; readonly reason: 'name'; readonly resource: APIResource }
  | {
      readonly kind: 'refused';
      readonly reason: 'namespace';
      readonly resource: APIResource;
      readonly name: string;
      readonly filed: string;
      readonly asked: string;
    };

/** A refusal of `applyReadOf`. */
export type ApplyUnread = Extract<ApplyRead, { kind: 'refused' }>;

/**
 * `object` read as one apply writes, or why it is none.
 * @param object The object sent, as parsed.
 * @param resources The resources discovery lists, its kind's found among them.
 * @param namespace The namespace the caller names beside it, undefined where it names none.
 */
export function applyReadOf(object: unknown, resources: readonly APIResource[], namespace: string | undefined) {
  if (!isObject(object)) return { kind: 'refused', reason: 'no-object' } satisfies ApplyRead as ApplyRead;
  const { apiVersion, kind, metadata, spec, status } = object;
  if (apiVersion !== API_VERSION) return { kind: 'refused', reason: 'version', said: String(apiVersion) } satisfies ApplyRead as ApplyRead;
  const resource = resources.find((r) => r.kind === kind && !r.name.includes('/'));
  if (resource === undefined) return { kind: 'refused', reason: 'kind', said: String(kind) } satisfies ApplyRead as ApplyRead;
  const meta = isObject(metadata) ? metadata : {};
  const { name } = meta;
  if (typeof name !== 'string' || name === '') return { kind: 'refused', reason: 'name', resource } satisfies ApplyRead as ApplyRead;
  const filed = typeof meta.namespace === 'string' ? meta.namespace : undefined;
  if (resource.namespaced && filed !== undefined && namespace !== undefined && filed !== namespace)
    return { kind: 'refused', reason: 'namespace', resource, name, filed, asked: namespace } satisfies ApplyRead as ApplyRead;
  return {
    kind: 'read',
    read: { resource, name, meta, spec, served: isObject(status), where: filed ?? namespace },
  } satisfies ApplyRead as ApplyRead;
}

/**
 * What apply does with an object read: nothing (`unchanged`); a refusal; or the one `write` to send, and what it does (`created` where
 * nothing was served, else `configured`). Refused: `partial`, served without its files' content, at the paths `lacks` names; `spec`, not
 * its kind's, in the decoder's words; `no-create` and `no-update`, missing or changed of a kind that takes neither, with the command that
 * makes one where there is one; `step-file`, a missing workflow of a factory with a step sent as its file.
 * @public
 */
export type ApplyPlan =
  | { readonly kind: 'unchanged' }
  | { readonly kind: 'refused'; readonly reason: 'partial'; readonly lacks: readonly string[] }
  | { readonly kind: 'refused'; readonly reason: 'spec'; readonly message: string }
  | { readonly kind: 'refused'; readonly reason: 'no-create' | 'no-update'; readonly madeBy: MadeBy | undefined }
  | { readonly kind: 'refused'; readonly reason: 'step-file'; readonly namespace: string }
  | { readonly kind: 'write'; readonly done: 'created' | 'configured'; readonly write: ApplyWrite };

/** A refusal of `applyPlanOf`. */
export type ApplyUnplanned = Extract<ApplyPlan, { kind: 'refused' }>;

/**
 * A value as JSON with its keys in order and a key that holds null left out, so two objects that say the same compare equal: an object
 * that leaves out a key the api serves as null (a workflow's `body`) says what it says.
 */
const canonical = (value: unknown) =>
  JSON.stringify(value, (_key, v: unknown) =>
    isObject(v)
      ? Object.fromEntries(
          Object.entries(v)
            .filter(([, inner]) => inner !== null)
            .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
        )
      : v,
  );

/** A record of strings, or undefined where `value` is none. */
const stringsOf = (value: unknown) =>
  isObject(value) && Object.values(value).every((v) => typeof v === 'string')
    ? Object.fromEntries(Object.entries(value).map(([k, v]) => [k, String(v)]))
    : undefined;

/** Whether the spec and, where the kind's write carries them, the labels sent are those served. */
const sameAs = (spec: unknown, labels: Readonly<Record<string, string>> | undefined, served: ApplyServed) =>
  canonical(spec) === canonical(served.spec) && (labels === undefined || canonical(labels) === canonical(served.metadata.labels ?? {}));

/** The paths of a file's content the object sent lacks, and whether it was sent whole beside the one served (`wholeOf`). */
const contentOf = ({ resource, spec, served: status }: ApplyObject, served: ApplyServed | null) => {
  const paths = LISTED_WITHOUT[resource.kind].filter((path) => path.startsWith('spec.'));
  const lacks = filesLeftOut(paths, { spec });
  const kept = served === null ? 'missing' : filesHeld(paths, { spec: served.spec }).length > 0 ? 'some' : 'none';
  return { lacks, whole: wholeOf({ status, lacks: lacks.length > 0, holds: filesHeld(paths, { spec }).length > 0 }, kept) };
};

/**
 * What apply does with `read`, beside the object served: the version its write carries is the one it says it was read at, else the one
 * just read, so with none of its own the last writer wins, as `kubectl apply`'s.
 * @param read The object sent, as `applyReadOf` read it.
 * @param served The object of its name as it is served, null where none is.
 * @param options What the caller asks of the write: `noTrust`, a writable Volume it makes left untrusted; `dryRun`, every check run and
 *   nothing written.
 */
export function applyPlanOf(
  read: ApplyObject,
  served: ApplyServed | null,
  options: { readonly noTrust: boolean; readonly dryRun: boolean },
) {
  const { lacks, whole } = contentOf(read, served);
  if (!whole) return { kind: 'refused', reason: 'partial', lacks } satisfies ApplyPlan as ApplyPlan;
  const rule = APPLY_RULES[read.resource.kind];
  const prepared = rule.prepared(read.spec, served);
  if ('refused' in prepared) return { kind: 'refused', reason: 'spec', message: prepared.refused } satisfies ApplyPlan as ApplyPlan;
  const labels = stringsOf(read.meta.labels);
  const found =
    served === null
      ? { exists: false as const }
      : { exists: true as const, same: sameAs(prepared.spec, rule.labels ? labels : undefined, served) };
  const action = applyOf(found, rule, whole);
  if (action === 'unchanged') return { kind: 'unchanged' } satisfies ApplyPlan as ApplyPlan;
  if (action === 'partial') return { kind: 'refused', reason: 'partial', lacks } satisfies ApplyPlan as ApplyPlan;
  if (action === 'no-create' || action === 'no-update')
    return { kind: 'refused', reason: action, madeBy: rule.madeBy } satisfies ApplyPlan as ApplyPlan;
  const namespace = served?.metadata.namespace ?? read.where ?? DEFAULT_NAMESPACE;
  const write = prepared.write({
    name: read.name,
    namespace,
    making: action === 'create',
    labels,
    resourceVersion: typeof read.meta.resourceVersion === 'string' ? read.meta.resourceVersion : served?.metadata.resourceVersion,
    noTrust: options.noTrust,
    query: options.dryRun ? { dryRun: DRY_RUN_ALL } : {},
  });
  if (write === 'step-file') return { kind: 'refused', reason: 'step-file', namespace } satisfies ApplyPlan as ApplyPlan;
  return { kind: 'write', done: served === null ? 'created' : 'configured', write } satisfies ApplyPlan as ApplyPlan;
}
