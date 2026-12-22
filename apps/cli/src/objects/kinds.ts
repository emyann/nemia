/**
 * How each kind the api serves is called (`KIND_CALLS`), total over `objects`' `KINDS`: a kind added to the package fails this client's
 * typecheck until it is mapped here, and an endpoint renamed fails it too, each call being the typed client's (`src/objects.ts`). Each
 * entry holds closures over the client: its list, in a namespace or across all where the api has one, every page of it read as one
 * (`everyPage`); its read of one, in a namespace
 * or across all by its store-wide name (the Run's, the Card's, the Event's) where the api has one; and, for a kind `nemia apply` writes,
 * how the spec a file holds is read (`prepared`) and made the payload of its create and its update.
 *
 * What apply can write: a Workflow, an Agent and a Skill are made and written whole; a McpServer, a Schedule, a Hire, a Volume and a
 * Subscription are written by a PUT that makes one where none is (`upsert`); a Factory is written whole and never made here, `nemia factory
 * add` making it; a Card is written whole and never made here, the api naming a filed card from its idea
 * (`nemia inbox add`); a Role, a ClusterRole, a RoleBinding and a ClusterRoleBinding are written by a PUT that makes one
 * where none is, as a McpServer; a Proposal is read here and made
 * by `nemia propose` alone, which reads the objects as they are served and asks the api to judge them. The Run,
 * the Template, the AddOn, the Event, the UngrantedCall and the User take no write, and the last two no watch. Under `--dry-run` each
 * write is sent as a dry run (`dryRun=All`): the api checks it as it would write it and writes nothing.
 */
import { Effect, Schema } from 'effect';
import {
  AgentSpec,
  CardSpec,
  ClusterRoleBindingSpec,
  FactorySpec,
  HireSpec,
  type Kind,
  type LabelEdit,
  type Labelled,
  LibraryAddSpec,
  McpServerSpec,
  SkillUseSpec,
  RoleBindingSpec,
  RoleSpec,
  DEFAULT_NAMESPACE,
  NotFound,
  type ObjectMeta,
  type Table,
  ProposalSpec,
  ScheduleSpec,
  TriggerSpec,
  SkillSpec,
  SubscriptionSpec,
  VolumeSpec,
  WorkflowSpec,
  WorkflowWriteSpec,
  DRY_RUN_ALL,
  wholeOf,
} from 'objects';
import { Refused } from '../refused.ts';
import { everyPage, type ObjectsClient, type ObjectsUrls, type PageAsked } from '../objects.ts';

/** What every kind's metadata carries: a Run served before it had one carries no `resourceVersion`. */
type ServedMeta = Pick<ObjectMeta, 'name' | 'namespace' | 'labels' | 'creationTimestamp'> & {
  readonly resourceVersion?: string;
};

/** An object as any kind serves it: its kind, its metadata, its spec and its status. */
export type Served = {
  readonly apiVersion: string;
  readonly kind: string;
  readonly metadata: ServedMeta;
  readonly spec?: unknown;
  readonly status?: unknown;
};

/** A page of a list of any kind. */
type Page = { readonly items: readonly Served[] };

/** What a call asks of the client. */
export type Call<A> = (client: ObjectsClient) => Effect.Effect<A, unknown>;

/** An object of a file as a write reads it: its name, its namespace, its labels and the version it was read at, where it says them. */
type Applied = {
  readonly name: string;
  readonly namespace: string;
  readonly labels: Readonly<Record<string, string>> | undefined;
  readonly resourceVersion: string | undefined;
  /** Whether `--no-trust` was given: a writable volume it makes is left untrusted. */
  readonly noTrust?: boolean;
  /** Whether `--dry-run` was given: each write is sent as a dry run, which checks it and writes nothing. */
  readonly dryRun?: boolean;
};

/**
 * The query a write of `applied` adds: `dryRun=All` under `--dry-run`, nothing otherwise.
 * @param applied The object a write is made of.
 */
const dry = (applied: Applied) => (applied.dryRun === true ? ({ dryRun: DRY_RUN_ALL } as const) : {});

/** The spec of a file read as the kind's own (`spec`, what apply compares), and its writes, each of the object it names. */
export type Prepared = {
  readonly spec: unknown;
  readonly create?: (applied: Applied) => Call<unknown>;
  readonly update?: (applied: Applied) => Call<unknown>;
};

/** What `nemia apply` can do with a kind: read a file's spec as its own, or say why it cannot. */
type Writes = {
  /** Whether it makes an object (`create`), writes one (`update`), and whether the write makes a missing one (`upsert`). */
  readonly create: boolean;
  readonly update: boolean;
  readonly upsert: boolean;
  /** Whether its write carries the object's labels: only then are they compared, and written. */
  readonly labels: boolean;
  /** The command that makes one where apply cannot: the Card's `nemia inbox add`. */
  readonly madeBy?: string;
  /** The file's spec read as the kind's, beside the object served (null for none), and its writes; a string where it is not one. */
  readonly prepared: (spec: unknown, served: Served | null) => Prepared | string;
};

/**
 * What `nemia delete` of a Run adds to its delete: its branches merged into the base deleted too, and the unmerged ones with
 * their work.
 */
type DeleteFlags = { readonly deleteBranches: boolean; readonly forceUnmerged: boolean };

/** What `nemia copy` of an Agent names: the file it is copied from, a path on the daemon's machine, and the files it keeps as they are. */
type CopyOptions = { readonly file: string | undefined; readonly keep: readonly string[] };

/**
 * How a kind is called: listed (its page, or its `Table` where the request asks one: `AS_TABLE`) and read, in a namespace and across
 * all where the api has each, and written where it takes a write.
 */
export type KindCalls = {
  readonly list: {
    readonly in?: (namespace: string, labelSelector: readonly string[], fieldSelector?: string) => Call<Page | Table>;
    readonly all?: (labelSelector: readonly string[], fieldSelector?: string) => Call<Page | Table>;
    /** The store's library of a definition kind, in no namespace, which `-A` reads. */
    readonly library?: (labelSelector: readonly string[]) => Call<Page | Table>;
  };
  /** The URL of each list's watch (`?watch=true`), keyed as `list` is, built by the same `Api`'s `urlBuilder`. */
  readonly watch: {
    readonly in?: (namespace: string, labelSelector: readonly string[], fieldSelector?: string) => (urls: ObjectsUrls) => string;
    readonly all?: (labelSelector: readonly string[], fieldSelector?: string) => (urls: ObjectsUrls) => string;
    readonly library?: (labelSelector: readonly string[]) => (urls: ObjectsUrls) => string;
  };
  readonly get: {
    readonly in?: (namespace: string, name: string) => Call<Served>;
    readonly all?: (name: string) => Call<Served>;
    /** One item of the store's library, which `-A` reads. */
    readonly library?: (name: string) => Call<Served>;
  };
  readonly writes?: Writes;
  readonly delete?: {
    readonly in?: (namespace: string, name: string, flags: DeleteFlags) => Call<unknown>;
    readonly all?: (name: string, flags: DeleteFlags) => Call<unknown>;
  };
  readonly label?: { readonly in: (namespace: string, name: string, edit: LabelEdit) => Call<Labelled> };
  readonly copy?: { readonly all: (name: string, options: CopyOptions) => Call<unknown> };
};

/** A list's query: the page asked, and the selectors, sent as `labelSelector` where any was given. */
const query = (labelSelector: readonly string[], page: PageAsked) => (labelSelector.length ? { ...page, labelSelector } : page);

/** A list's watch query: `watch=true`, and the selectors where any was given. */
const watching = (labelSelector: readonly string[]) => ({ watch: 'true', ...(labelSelector.length ? { labelSelector } : {}) });

/** The Run list's watch query: a list's, and `fieldSelector` where one was given. */
const runWatching = (labelSelector: readonly string[], fieldSelector: string | undefined) => ({
  ...watching(labelSelector),
  ...(fieldSelector === undefined ? {} : { fieldSelector }),
});

/** The Run list's query: a list's, and `fieldSelector` where one was given. */
const runQuery = (labelSelector: readonly string[], fieldSelector: string | undefined, page: PageAsked) => ({
  ...query(labelSelector, page),
  ...(fieldSelector === undefined ? {} : { fieldSelector }),
});

/** `spec` read by `decode`, or why it is not one: the decoder's own words. */
function decoded<S>(decode: (spec: unknown) => S, spec: unknown) {
  try {
    return { spec: decode(spec) };
  } catch (err) {
    return err instanceof Error ? err.message : String(err);
  }
}

/** A kind's writes from its spec's Schema: `writesOf` makes its create and update of the spec read. */
function writable<S>(
  decode: (spec: unknown) => S,
  how: Omit<Writes, 'prepared'>,
  writesOf: (spec: S) => Omit<Prepared, 'spec'>,
  kept: (spec: S, served: Served | null) => S = (spec) => spec,
) {
  return {
    ...how,
    prepared: (raw, served) => {
      const read = decoded(decode, raw);
      if (typeof read === 'string') return read;
      const spec = kept(read.spec, served);
      return { spec, ...writesOf(spec) };
    },
  } satisfies Writes as Writes;
}

/**
 * A card's spec with its `queued` as the file says it, or, where the file leaves the key out, as the api serves it: the queue is `nemia
 * inbox queue`'s and the tick's, so a file that says another time is sent as it is and refused by the api, naming that command, and a
 * file written by hand with no `queued` keeps the card's.
 */
const queuedAsServed = (spec: CardSpec, served: Served | null) => {
  if (spec.queued !== undefined) return spec satisfies CardSpec;
  const was = typeof served?.spec === 'object' && served.spec !== null && 'queued' in served.spec ? served.spec.queued : undefined;
  return (typeof was === 'string' ? { ...spec, queued: was } : spec) satisfies CardSpec;
};

/** A namespace's object by its name, and the list of a namespace's. */
const params = ({ namespace, name }: Applied) => ({ params: { namespace, name } });

export const KIND_CALLS: { readonly [K in Kind]: KindCalls } = {
  Run: {
    list: {
      in: (namespace, s, f) => (c) => everyPage((page) => c.runs.list({ params: { namespace }, query: runQuery(s, f, page) })),
      all: (s, f) => (c) => everyPage((page) => c.runs.listAll({ query: runQuery(s, f, page) })),
    },
    watch: {
      in: (namespace, s, f) => (u) => u.runs.list({ params: { namespace }, query: runWatching(s, f) }),
      all: (s, f) => (u) => u.runs.listAll({ query: runWatching(s, f) }),
    },
    get: {
      in: (namespace, name) => (c) => c.runs.get({ params: { namespace, name }, query: {} }).pipe(Effect.map(wholeOf)),
      all: (name) => (c) => c.runs.show({ params: { name }, query: {} }).pipe(Effect.map(wholeOf)),
    },
    delete: {
      in:
        (namespace, name, { deleteBranches, forceUnmerged }) =>
        (c) =>
          c.runs
            .delete({
              params: { namespace, name },
              query: {
                whole: 'true',
                ...(deleteBranches ? { deleteBranches: 'true' as const } : {}),
                ...(forceUnmerged ? { forceUnmerged: 'true' as const } : {}),
              },
            })
            .pipe(
              Effect.catchIf(
                (err): err is NotFound => err instanceof NotFound,
                (missing) => Effect.succeed({ missing: missing.message }),
              ),
            ),
    },
    label: { in: (namespace, name, payload) => (c) => c.runs.labels({ params: { namespace, name }, payload }) },
  },
  Card: {
    list: {
      in: (namespace, s) => (c) => everyPage((page) => c.cards.list({ params: { namespace }, query: query(s, page) })),
      all: (s) => (c) => everyPage((page) => c.cards.listAll({ query: query(s, page) })),
    },
    watch: {
      in: (namespace, s) => (u) => u.cards.list({ params: { namespace }, query: watching(s) }),
      all: (s) => (u) => u.cards.listAll({ query: watching(s) }),
    },
    get: {
      in: (namespace, name) => (c) => c.cards.get({ params: { namespace, name } }),
      all: (name) => (c) => c.cards.getAll({ params: { name } }),
    },
    delete: { in: (namespace, name) => (c) => c.cards.delete({ params: { namespace, name } }) },
    label: { in: (namespace, name, payload) => (c) => c.cards.labels({ params: { namespace, name }, payload }) },
    writes: writable(
      Schema.decodeUnknownSync(CardSpec),
      { create: false, update: true, upsert: false, labels: true, madeBy: 'nemia inbox add "<idea>"' },
      (spec) => ({
        update: (a) => (c) =>
          c.cards.update({
            ...params(a),
            query: dry(a),
            payload: {
              metadata: {
                ...(a.labels !== undefined ? { labels: a.labels } : {}),
                ...(a.resourceVersion !== undefined ? { resourceVersion: a.resourceVersion } : {}),
              },
              spec,
            },
          }),
      }),
      queuedAsServed,
    ),
  },
  Factory: {
    list: { all: (s) => (c) => everyPage((page) => c.factories.listAll({ query: query(s, page) })) },
    watch: { all: (s) => (u) => u.factories.listAll({ query: watching(s) }) },
    get: { all: (name) => (c) => c.factories.get({ params: { name } }) },
    delete: { all: (name) => (c) => c.factories.delete({ params: { name } }) },
    writes: writable(
      Schema.decodeUnknownSync(FactorySpec),
      { create: false, update: true, upsert: false, labels: false, madeBy: 'nemia factory add <name>' },
      (spec) => ({
        update: (a) => (c) => c.factories.put({ params: { name: a.name }, query: dry(a), payload: { metadata: versioned(a), spec } }),
      }),
    ),
  },
  McpServer: {
    list: {
      in: (namespace, s) => (c) => everyPage((page) => c.mcpservers.list({ params: { namespace }, query: query(s, page) })),
      library: (s) => (c) => everyPage((page) => c.mcpservers.listLibrary({ query: query(s, page) })),
    },
    watch: {
      in: (namespace, s) => (u) => u.mcpservers.list({ params: { namespace }, query: watching(s) }),
      library: (s) => (u) => u.mcpservers.listLibrary({ query: watching(s) }),
    },
    get: {
      in: (namespace, name) => (c) => c.mcpservers.get({ params: { namespace, name } }),
      library: (name) => (c) => c.mcpservers.getLibrary({ params: { name } }),
    },
    delete: {
      in: (namespace, name) => (c) =>
        namespace === DEFAULT_NAMESPACE
          ? c.mcpservers.deleteLibrary({ params: { name } })
          : c.mcpservers.delete({ params: { namespace, name } }),
    },
    writes: writable(Schema.decodeUnknownSync(McpServerSpec), { create: false, update: true, upsert: true, labels: false }, (spec) => ({
      update: (a) => (c) => c.mcpservers.put({ ...params(a), query: dry(a), payload: spec }),
    })),
  },
  Schedule: {
    list: { in: (namespace, s) => (c) => everyPage((page) => c.schedules.list({ params: { namespace }, query: query(s, page) })) },
    watch: { in: (namespace, s) => (u) => u.schedules.list({ params: { namespace }, query: watching(s) }) },
    get: { in: (namespace, name) => (c) => c.schedules.get({ params: { namespace, name } }) },
    delete: { in: (namespace, name) => (c) => c.schedules.delete({ params: { namespace, name } }) },
    writes: writable(Schema.decodeUnknownSync(ScheduleSpec), { create: false, update: true, upsert: true, labels: false }, (spec) => ({
      update: (a) => (c) => c.schedules.put({ ...params(a), query: dry(a), payload: spec }),
    })),
  },
  Trigger: {
    list: { in: (namespace, s) => (c) => everyPage((page) => c.triggers.list({ params: { namespace }, query: query(s, page) })) },
    watch: { in: (namespace, s) => (u) => u.triggers.list({ params: { namespace }, query: watching(s) }) },
    get: { in: (namespace, name) => (c) => c.triggers.get({ params: { namespace, name } }) },
    delete: { in: (namespace, name) => (c) => c.triggers.delete({ params: { namespace, name } }) },
    writes: writable(Schema.decodeUnknownSync(TriggerSpec), { create: false, update: true, upsert: true, labels: false }, (spec) => ({
      update: (a) => (c) => c.triggers.put({ ...params(a), query: dry(a), payload: spec }),
    })),
  },
  Hire: {
    list: { in: (namespace, s) => (c) => everyPage((page) => c.hires.list({ params: { namespace }, query: query(s, page) })) },
    watch: { in: (namespace, s) => (u) => u.hires.list({ params: { namespace }, query: watching(s) }) },
    get: { in: (namespace, name) => (c) => c.hires.get({ params: { namespace, name } }) },
    delete: { in: (namespace, name) => (c) => c.hires.delete({ params: { namespace, name } }) },
    writes: writable(Schema.decodeUnknownSync(HireSpec), { create: false, update: true, upsert: true, labels: false }, (spec) => ({
      update: (a) => (c) => c.hires.put({ ...params(a), query: dry(a), payload: { agent: spec.agent ?? '' } }),
    })),
  },
  LibraryAdd: {
    list: { in: (namespace, s) => (c) => everyPage((page) => c.libraryadds.list({ params: { namespace }, query: query(s, page) })) },
    watch: { in: (namespace, s) => (u) => u.libraryadds.list({ params: { namespace }, query: watching(s) }) },
    get: { in: (namespace, name) => (c) => c.libraryadds.get({ params: { namespace, name } }) },
    delete: { in: (namespace, name) => (c) => c.libraryadds.delete({ params: { namespace, name } }) },
    writes: writable(Schema.decodeUnknownSync(LibraryAddSpec), { create: false, update: true, upsert: true, labels: false }, () => ({
      update: (a) => (c) => c.libraryadds.put({ params: { namespace: a.namespace, name: a.name }, query: dry(a) }),
    })),
  },
  SkillUse: {
    list: { in: (namespace, s) => (c) => everyPage((page) => c.skilluses.list({ params: { namespace }, query: query(s, page) })) },
    watch: { in: (namespace, s) => (u) => u.skilluses.list({ params: { namespace }, query: watching(s) }) },
    get: { in: (namespace, name) => (c) => c.skilluses.get({ params: { namespace, name } }) },
    delete: { in: (namespace, name) => (c) => c.skilluses.delete({ params: { namespace, name } }) },
    writes: writable(Schema.decodeUnknownSync(SkillUseSpec), { create: false, update: true, upsert: true, labels: false }, (spec) => ({
      update: (a) => (c) => c.skilluses.put({ params: { namespace: a.namespace, name: a.name }, query: dry(a), payload: spec }),
    })),
  },
  Volume: {
    list: { in: (namespace, s) => (c) => everyPage((page) => c.volumes.list({ params: { namespace }, query: query(s, page) })) },
    watch: { in: (namespace, s) => (u) => u.volumes.list({ params: { namespace }, query: watching(s) }) },
    get: { in: (namespace, name) => (c) => c.volumes.get({ params: { namespace, name } }) },
    delete: { in: (namespace, name) => (c) => c.volumes.delete({ params: { namespace, name } }) },
    writes: writable(Schema.decodeUnknownSync(VolumeSpec), { create: false, update: true, upsert: true, labels: false }, (spec) => ({
      update: (a) => (c) =>
        c.volumes.put({
          ...params(a),
          query: { ...(a.noTrust === true ? { noTrust: 'true' as const } : {}), ...dry(a) },
          payload: { spec },
        }),
    })),
  },
  Program: {
    list: { in: (namespace, s) => (c) => everyPage((page) => c.programs.list({ params: { namespace }, query: query(s, page) })) },
    watch: { in: (namespace, s) => (u) => u.programs.list({ params: { namespace }, query: watching(s) }) },
    get: { in: (namespace, name) => (c) => c.programs.get({ params: { namespace, name } }) },
  },
  Workflow: {
    list: {
      in: (namespace, s) => (c) => everyPage((page) => c.workflows.list({ params: { namespace }, query: query(s, page) })),
      library: (s) => (c) => everyPage((page) => c.workflows.listLibrary({ query: query(s, page) })),
    },
    watch: {
      in: (namespace, s) => (u) => u.workflows.list({ params: { namespace }, query: watching(s) }),
      library: (s) => (u) => u.workflows.listLibrary({ query: watching(s) }),
    },
    get: {
      in: (namespace, name) => (c) => c.workflows.get({ params: { namespace, name }, query: {} }),
      library: (name) => (c) => c.workflows.getLibrary({ params: { name }, query: {} }),
    },
    delete: {
      in: (namespace, name) => (c) =>
        c.workflows.get({ params: { namespace, name }, query: {} }).pipe(
          Effect.flatMap((was) => {
            const query = { resourceVersion: was.metadata.resourceVersion };
            return namespace === DEFAULT_NAMESPACE
              ? c.workflows.deleteLibrary({ params: { name }, query })
              : c.workflows.delete({ params: { namespace, name }, query });
          }),
        ),
    },
    writes: writable(Schema.decodeUnknownSync(WorkflowWriteSpec), { create: true, update: true, upsert: false, labels: false }, (spec) => ({
      create: (a) => (c) =>
        a.namespace === DEFAULT_NAMESPACE
          ? c.workflows.replaceLibrary({ params: { name: a.name }, query: dry(a), payload: { metadata: {}, spec } })
          : Effect.flatMap(
              Effect.try({
                try: () => Schema.decodeUnknownSync(WorkflowSpec)(spec),
                catch: () =>
                  new Refused(
                    `nemia apply: a workflow is not made in a factory's namespace, and a step sent as its file is no step of a new one: propose it, nemia propose -f <file> -n ${a.namespace} --title '<one line>'`,
                  ),
              }),
              (plain) =>
                c.workflows.create({
                  params: { namespace: a.namespace },
                  query: dry(a),
                  payload: { metadata: { name: a.name }, spec: plain },
                }),
            ),
      update: (a) => (c) =>
        a.namespace === DEFAULT_NAMESPACE
          ? c.workflows.replaceLibrary({ params: { name: a.name }, query: dry(a), payload: { metadata: versioned(a), spec } })
          : c.workflows.replace({ ...params(a), query: dry(a), payload: { metadata: versioned(a), spec } }),
    })),
  },
  Agent: {
    list: {
      in: (namespace, s) => (c) => everyPage((page) => c.agents.list({ params: { namespace }, query: query(s, page) })),
      library: (s) => (c) => everyPage((page) => c.agents.listLibrary({ query: query(s, page) })),
    },
    watch: {
      in: (namespace, s) => (u) => u.agents.list({ params: { namespace }, query: watching(s) }),
      library: (s) => (u) => u.agents.listLibrary({ query: watching(s) }),
    },
    get: {
      in: (namespace, name) => (c) => c.agents.get({ params: { namespace, name }, query: {} }),
      library: (name) => (c) => c.agents.getLibrary({ params: { name }, query: {} }),
    },
    copy: {
      all:
        (name, { file, keep }) =>
        (c) =>
          c.agents.copyLibrary({ params: { name }, payload: { file: file ?? '', ...(keep.length > 0 ? { keep: [...keep] } : {}) } }),
    },
    delete: {
      in: (namespace, name) => (c) =>
        c.agents.get({ params: { namespace, name }, query: {} }).pipe(
          Effect.flatMap((was) => {
            const query = { resourceVersion: was.metadata.resourceVersion };
            return namespace === DEFAULT_NAMESPACE
              ? c.agents.deleteLibrary({ params: { name }, query })
              : c.agents.delete({ params: { namespace, name }, query });
          }),
        ),
    },
    writes: writable(Schema.decodeUnknownSync(AgentSpec), { create: true, update: true, upsert: false, labels: false }, (spec) => ({
      create: (a) => (c) =>
        a.namespace === DEFAULT_NAMESPACE
          ? c.agents.replaceLibrary({ params: { name: a.name }, query: dry(a), payload: { metadata: {}, spec } })
          : c.agents.create({ params: { namespace: a.namespace }, query: dry(a), payload: { metadata: { name: a.name }, spec } }),
      update: (a) => (c) =>
        a.namespace === DEFAULT_NAMESPACE
          ? c.agents.replaceLibrary({ params: { name: a.name }, query: dry(a), payload: { metadata: versioned(a), spec } })
          : c.agents.replace({ ...params(a), query: dry(a), payload: { metadata: versioned(a), spec } }),
    })),
  },
  Skill: {
    list: {
      in: (namespace, s) => (c) => everyPage((page) => c.skills.list({ params: { namespace }, query: query(s, page) })),
      library: (s) => (c) => everyPage((page) => c.skills.listLibrary({ query: query(s, page) })),
    },
    watch: {
      in: (namespace, s) => (u) => u.skills.list({ params: { namespace }, query: watching(s) }),
      library: (s) => (u) => u.skills.listLibrary({ query: watching(s) }),
    },
    get: {
      in: (namespace, name) => (c) => c.skills.get({ params: { namespace, name }, query: {} }),
      library: (name) => (c) => c.skills.getLibrary({ params: { name }, query: {} }),
    },
    copy: { all: (name) => (c) => c.skills.copyLibrary({ params: { name } }) },
    writes: writable(Schema.decodeUnknownSync(SkillSpec), { create: true, update: true, upsert: false, labels: false }, (spec) => ({
      create: (a) => (c) =>
        a.namespace === DEFAULT_NAMESPACE
          ? c.skills.replaceLibrary({ params: { name: a.name }, query: dry(a), payload: { metadata: {}, spec } })
          : c.skills.create({ params: { namespace: a.namespace }, query: dry(a), payload: { metadata: { name: a.name }, spec } }),
      update: (a) => (c) =>
        a.namespace === DEFAULT_NAMESPACE
          ? c.skills.replaceLibrary({ params: { name: a.name }, query: dry(a), payload: { metadata: versioned(a), spec } })
          : c.skills.replace({ ...params(a), query: dry(a), payload: { metadata: versioned(a), spec } }),
    })),
  },
  Template: {
    list: { all: (s) => (c) => everyPage((page) => c.templates.listAll({ query: query(s, page) })) },
    watch: { all: (s) => (u) => u.templates.listAll({ query: watching(s) }) },
    get: { all: (name) => (c) => c.templates.get({ params: { name } }) },
  },
  AddOn: {
    list: { all: (s) => (c) => everyPage((page) => c.addOns.listAll({ query: query(s, page) })) },
    watch: { all: (s) => (u) => u.addOns.listAll({ query: watching(s) }) },
    get: { all: (name) => (c) => c.addOns.get({ params: { name } }) },
  },
  Subscription: {
    list: { all: (s) => (c) => everyPage((page) => c.subscriptions.listAll({ query: query(s, page) })) },
    watch: { all: (s) => (u) => u.subscriptions.listAll({ query: watching(s) }) },
    get: { all: (name) => (c) => c.subscriptions.get({ params: { name } }) },
    delete: { all: (name) => (c) => c.subscriptions.unsubscribe({ params: { name } }) },
    writes: writable(Schema.decodeUnknownSync(SubscriptionSpec), { create: false, update: true, upsert: true, labels: false }, (spec) => ({
      update: (a) => (c) => {
        const sent = c.subscriptions.put({
          params: { name: a.name },
          query: dry(a),
          payload: {
            task: spec.task,
            selectors: [...spec.selectors],
            digestEvery: spec.digestEvery,
            ...(spec.scope === undefined ? {} : { agent: spec.scope.agent }),
          },
        });
        return a.dryRun === true ? sent : sent.pipe(Effect.flatMap(() => c.subscriptions.get({ params: { name: a.name } })));
      },
    })),
  },
  Proposal: {
    list: { in: (namespace, s) => (c) => everyPage((page) => c.proposals.list({ params: { namespace }, query: query(s, page) })) },
    watch: { in: (namespace, s) => (u) => u.proposals.list({ params: { namespace }, query: watching(s) }) },
    get: { in: (namespace, name) => (c) => c.proposals.get({ params: { namespace, name } }) },
    writes: writable(
      Schema.decodeUnknownSync(ProposalSpec),
      { create: false, update: false, upsert: false, labels: false, madeBy: 'nemia propose -f <file> --title <line>' },
      () => ({}),
    ),
  },
  Role: {
    list: { in: (namespace, s) => (c) => everyPage((page) => c.roles.list({ params: { namespace }, query: query(s, page) })) },
    watch: { in: (namespace, s) => (u) => u.roles.list({ params: { namespace }, query: watching(s) }) },
    get: { in: (namespace, name) => (c) => c.roles.get({ params: { namespace, name } }) },
    delete: { in: (namespace, name) => (c) => c.roles.delete({ params: { namespace, name } }) },
    writes: writable(Schema.decodeUnknownSync(RoleSpec), { create: false, update: true, upsert: true, labels: false }, (spec) => ({
      update: (a) => (c) => c.roles.put({ ...params(a), query: dry(a), payload: spec }),
    })),
  },
  ClusterRole: {
    list: { all: (s) => (c) => everyPage((page) => c.clusterroles.listAll({ query: query(s, page) })) },
    watch: { all: (s) => (u) => u.clusterroles.listAll({ query: watching(s) }) },
    get: { all: (name) => (c) => c.clusterroles.get({ params: { name } }) },
    delete: { all: (name) => (c) => c.clusterroles.delete({ params: { name } }) },
    writes: writable(Schema.decodeUnknownSync(RoleSpec), { create: false, update: true, upsert: true, labels: false }, (spec) => ({
      update: (a) => (c) => c.clusterroles.put({ params: { name: a.name }, query: dry(a), payload: spec }),
    })),
  },
  RoleBinding: {
    list: { in: (namespace, s) => (c) => everyPage((page) => c.rolebindings.list({ params: { namespace }, query: query(s, page) })) },
    watch: { in: (namespace, s) => (u) => u.rolebindings.list({ params: { namespace }, query: watching(s) }) },
    get: { in: (namespace, name) => (c) => c.rolebindings.get({ params: { namespace, name } }) },
    delete: { in: (namespace, name) => (c) => c.rolebindings.delete({ params: { namespace, name } }) },
    writes: writable(Schema.decodeUnknownSync(RoleBindingSpec), { create: false, update: true, upsert: true, labels: false }, (spec) => ({
      update: (a) => (c) => c.rolebindings.put({ ...params(a), query: dry(a), payload: spec }),
    })),
  },
  ClusterRoleBinding: {
    list: { all: (s) => (c) => everyPage((page) => c.clusterrolebindings.listAll({ query: query(s, page) })) },
    watch: { all: (s) => (u) => u.clusterrolebindings.listAll({ query: watching(s) }) },
    get: { all: (name) => (c) => c.clusterrolebindings.get({ params: { name } }) },
    delete: { all: (name) => (c) => c.clusterrolebindings.delete({ params: { name } }) },
    writes: writable(
      Schema.decodeUnknownSync(ClusterRoleBindingSpec),
      { create: false, update: true, upsert: true, labels: false },
      (spec) => ({
        update: (a) => (c) => c.clusterrolebindings.put({ params: { name: a.name }, query: dry(a), payload: spec }),
      }),
    ),
  },
  Catalog: {
    list: { all: (s) => (c) => everyPage((page) => c.catalogs.listAll({ query: query(s, page) })) },
    watch: { all: (s) => (u) => u.catalogs.listAll({ query: watching(s) }) },
    get: { all: (name) => (c) => c.catalogs.get({ params: { name } }) },
    delete: { all: (name) => (c) => c.catalogs.delete({ params: { name } }) },
  },
  UngrantedCall: {
    watch: {},
    list: {
      in: (namespace, s) => (c) => everyPage((page) => c.ungrantedcalls.list({ params: { namespace }, query: query(s, page) })),
      all: (s) => (c) => everyPage((page) => c.ungrantedcalls.listAll({ query: query(s, page) })),
    },
    get: {
      in: (namespace, name) => (c) => c.ungrantedcalls.get({ params: { namespace, name } }),
      all: (name) => (c) => c.ungrantedcalls.getAll({ params: { name } }),
    },
  },
  User: {
    watch: {},
    list: { all: (s) => (c) => everyPage((page) => c.users.listAll({ query: query(s, page) })) },
    get: { all: (name) => (c) => c.users.get({ params: { name } }) },
  },
  Event: {
    list: {
      in: (namespace, s) => (c) => everyPage((page) => c.events.list({ params: { namespace }, query: query(s, page) })),
      all: (s) => (c) => everyPage((page) => c.events.listAll({ query: query(s, page) })),
    },
    watch: {
      in: (namespace, s) => (u) => u.events.list({ params: { namespace }, query: watching(s) }),
      all: (s) => (u) => u.events.listAll({ query: watching(s) }),
    },
    get: {
      in: (namespace, name) => (c) => c.events.get({ params: { namespace, name } }),
      all: (name) => (c) => c.events.getAll({ params: { name } }),
    },
  },
};

/** The version a write was read at, where the file says one: a write of a stale one is refused. */
const versioned = (a: Applied) => (a.resourceVersion !== undefined ? { resourceVersion: a.resourceVersion } : {});

/**
 * `call` answering null where the api has no such object (`NotFound`), for apply's read before its write.
 * @param call What is asked of the typed client for the object.
 */
export const orNone = <A>(call: Call<A>) =>
  ((client) =>
    call(client).pipe(
      Effect.catchIf(
        (err): err is NotFound => err instanceof NotFound,
        () => Effect.succeed(null),
      ),
    )) satisfies Call<A | null>;
