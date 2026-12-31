/**
 * How each kind the api serves is called (`KIND_CALLS`), total over `objects`' `KINDS`: a kind added to the package fails this client's
 * typecheck until it is mapped here, and an endpoint renamed fails it too, each call being the typed client's (`src/objects.ts`). Each
 * entry holds closures over the client: its list, in a namespace or across all where the api has one, every page of it read as one
 * (`everyPage`), and that list's watch; its read of one, in a namespace or across all by its store-wide name (the Run's, the Card's, the
 * Event's) where the api has one; and its delete, its labels and its copy where it has them. What apply writes of a kind is `objects`' rule
 * (`APPLY_RULES`), which the MCP port reads too, and `writes.ts` sends it.
 */
import { Effect } from 'effect';
import {
  DEFAULT_NAMESPACE,
  type deleteSwitchesOf,
  factoryDeleteQuery,
  type Kind,
  type LabelEdit,
  type Labelled,
  NotFound,
  type ObjectMeta,
  runDeleteQuery,
  type Table,
  wholeOf,
} from 'objects';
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

/**
 * What `nemia delete` was told of its choices: a run's branches, merged into the base or not, a factory's unfinished runs, and what
 * becomes of the files their steps produced.
 */
export type DeleteFlags = Parameters<typeof deleteSwitchesOf>[1];

/** What `nemia copy` of an Agent names: the file it is copied from, a path on the daemon's machine, and the files it keeps as they are. */
type CopyOptions = { readonly file: string | undefined; readonly keep: readonly string[] };

/**
 * How a kind is called: listed (its page, or its `Table` where the request asks one: `AS_TABLE`) and read, in a namespace and across
 * all where the api has each. What apply writes of a kind is `objects`' rule (`APPLY_RULES`), sent by `writes.ts`.
 */
export type KindCalls = {
  readonly list: {
    readonly in?: (
      namespace: string,
      labelSelector: readonly string[],
      fieldSelector?: string,
      page?: Partial<PageAsked>,
    ) => Call<Page | Table>;
    readonly all?: (labelSelector: readonly string[], fieldSelector?: string, page?: Partial<PageAsked>) => Call<Page | Table>;
    /** The store's library of a definition kind, in no namespace, which `-A` reads. */
    readonly library?: (labelSelector: readonly string[]) => Call<Page | Table>;
  };
  /**
   * The URL of each list's watch (`?watch=true`), none for a kind the api lets nobody watch, keyed as `list` is, built by the same `Api`'s
   * `urlBuilder`.
   */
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

/** The Product list's query: the one page asked, since a store keeps too many files to print them all, and `fieldSelector` where given. */
const productQuery = (fieldSelector: string | undefined, page: Partial<PageAsked> | undefined) => ({
  ...page,
  ...(fieldSelector === undefined ? {} : { fieldSelector }),
});

/** How each kind is called. */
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
      in: (namespace, name, flags) => (c) =>
        c.runs.delete({ params: { namespace, name }, query: runDeleteQuery(flags) }).pipe(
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
  },
  Factory: {
    list: { all: (s) => (c) => everyPage((page) => c.factories.listAll({ query: query(s, page) })) },
    watch: { all: (s) => (u) => u.factories.listAll({ query: watching(s) }) },
    get: { all: (name) => (c) => c.factories.get({ params: { name }, query: {} }) },
    delete: { all: (name, flags) => (c) => c.factories.delete({ params: { name }, query: factoryDeleteQuery(flags) }) },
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
  },
  Schedule: {
    list: { in: (namespace, s) => (c) => everyPage((page) => c.schedules.list({ params: { namespace }, query: query(s, page) })) },
    watch: { in: (namespace, s) => (u) => u.schedules.list({ params: { namespace }, query: watching(s) }) },
    get: { in: (namespace, name) => (c) => c.schedules.get({ params: { namespace, name } }) },
    delete: { in: (namespace, name) => (c) => c.schedules.delete({ params: { namespace, name } }) },
  },
  Trigger: {
    list: { in: (namespace, s) => (c) => everyPage((page) => c.triggers.list({ params: { namespace }, query: query(s, page) })) },
    watch: { in: (namespace, s) => (u) => u.triggers.list({ params: { namespace }, query: watching(s) }) },
    get: { in: (namespace, name) => (c) => c.triggers.get({ params: { namespace, name } }) },
    delete: { in: (namespace, name) => (c) => c.triggers.delete({ params: { namespace, name } }) },
  },
  Hire: {
    list: { in: (namespace, s) => (c) => everyPage((page) => c.hires.list({ params: { namespace }, query: query(s, page) })) },
    watch: { in: (namespace, s) => (u) => u.hires.list({ params: { namespace }, query: watching(s) }) },
    get: { in: (namespace, name) => (c) => c.hires.get({ params: { namespace, name } }) },
    delete: { in: (namespace, name) => (c) => c.hires.delete({ params: { namespace, name } }) },
  },
  LibraryAdd: {
    list: { in: (namespace, s) => (c) => everyPage((page) => c.libraryadds.list({ params: { namespace }, query: query(s, page) })) },
    watch: { in: (namespace, s) => (u) => u.libraryadds.list({ params: { namespace }, query: watching(s) }) },
    get: { in: (namespace, name) => (c) => c.libraryadds.get({ params: { namespace, name } }) },
    delete: { in: (namespace, name) => (c) => c.libraryadds.delete({ params: { namespace, name } }) },
  },
  Secret: {
    list: { in: (namespace, s) => (c) => everyPage((page) => c.secrets.list({ params: { namespace }, query: query(s, page) })) },
    watch: { in: (namespace, s) => (u) => u.secrets.list({ params: { namespace }, query: watching(s) }) },
    get: { in: (namespace, name) => (c) => c.secrets.get({ params: { namespace, name } }) },
    delete: { in: (namespace, name) => (c) => c.secrets.delete({ params: { namespace, name } }) },
  },
  SkillUse: {
    list: { in: (namespace, s) => (c) => everyPage((page) => c.skilluses.list({ params: { namespace }, query: query(s, page) })) },
    watch: { in: (namespace, s) => (u) => u.skilluses.list({ params: { namespace }, query: watching(s) }) },
    get: { in: (namespace, name) => (c) => c.skilluses.get({ params: { namespace, name } }) },
    delete: { in: (namespace, name) => (c) => c.skilluses.delete({ params: { namespace, name } }) },
  },
  Volume: {
    list: { in: (namespace, s) => (c) => everyPage((page) => c.volumes.list({ params: { namespace }, query: query(s, page) })) },
    watch: { in: (namespace, s) => (u) => u.volumes.list({ params: { namespace }, query: watching(s) }) },
    get: { in: (namespace, name) => (c) => c.volumes.get({ params: { namespace, name } }) },
    delete: { in: (namespace, name) => (c) => c.volumes.delete({ params: { namespace, name } }) },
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
  Place: {
    list: { all: (s) => (c) => everyPage((page) => c.places.listAll({ query: query(s, page) })) },
    watch: { all: (s) => (u) => u.places.listAll({ query: watching(s) }) },
    get: { all: (name) => (c) => c.places.get({ params: { name } }) },
  },
  Subscription: {
    list: { all: (s) => (c) => everyPage((page) => c.subscriptions.listAll({ query: query(s, page) })) },
    watch: { all: (s) => (u) => u.subscriptions.listAll({ query: watching(s) }) },
    get: { all: (name) => (c) => c.subscriptions.get({ params: { name } }) },
    delete: { all: (name) => (c) => c.subscriptions.unsubscribe({ params: { name } }) },
  },
  Proposal: {
    list: { in: (namespace, s) => (c) => everyPage((page) => c.proposals.list({ params: { namespace }, query: query(s, page) })) },
    watch: { in: (namespace, s) => (u) => u.proposals.list({ params: { namespace }, query: watching(s) }) },
    get: { in: (namespace, name) => (c) => c.proposals.get({ params: { namespace, name } }) },
  },
  Role: {
    list: { in: (namespace, s) => (c) => everyPage((page) => c.roles.list({ params: { namespace }, query: query(s, page) })) },
    watch: { in: (namespace, s) => (u) => u.roles.list({ params: { namespace }, query: watching(s) }) },
    get: { in: (namespace, name) => (c) => c.roles.get({ params: { namespace, name } }) },
    delete: { in: (namespace, name) => (c) => c.roles.delete({ params: { namespace, name } }) },
  },
  ClusterRole: {
    list: { all: (s) => (c) => everyPage((page) => c.clusterroles.listAll({ query: query(s, page) })) },
    watch: { all: (s) => (u) => u.clusterroles.listAll({ query: watching(s) }) },
    get: { all: (name) => (c) => c.clusterroles.get({ params: { name } }) },
    delete: { all: (name) => (c) => c.clusterroles.delete({ params: { name } }) },
  },
  RoleBinding: {
    list: { in: (namespace, s) => (c) => everyPage((page) => c.rolebindings.list({ params: { namespace }, query: query(s, page) })) },
    watch: { in: (namespace, s) => (u) => u.rolebindings.list({ params: { namespace }, query: watching(s) }) },
    get: { in: (namespace, name) => (c) => c.rolebindings.get({ params: { namespace, name } }) },
    delete: { in: (namespace, name) => (c) => c.rolebindings.delete({ params: { namespace, name } }) },
  },
  ClusterRoleBinding: {
    list: { all: (s) => (c) => everyPage((page) => c.clusterrolebindings.listAll({ query: query(s, page) })) },
    watch: { all: (s) => (u) => u.clusterrolebindings.listAll({ query: watching(s) }) },
    get: { all: (name) => (c) => c.clusterrolebindings.get({ params: { name } }) },
    delete: { all: (name) => (c) => c.clusterrolebindings.delete({ params: { name } }) },
  },
  Catalog: {
    list: { all: (s) => (c) => everyPage((page) => c.catalogs.listAll({ query: query(s, page) })) },
    watch: { all: (s) => (u) => u.catalogs.listAll({ query: watching(s) }) },
    get: { all: (name) => (c) => c.catalogs.get({ params: { name } }) },
    delete: { all: (name) => (c) => c.catalogs.delete({ params: { name } }) },
  },
  Product: {
    watch: {},
    list: {
      in: (namespace, _s, f, page) => (c) => c.products.list({ params: { namespace }, query: productQuery(f, page) }),
      all: (_s, f, page) => (c) => c.products.listAll({ query: productQuery(f, page) }),
    },
    get: {
      in: (namespace, name) => (c) => c.products.get({ params: { namespace, name } }),
      all: (name) => (c) => c.products.getAll({ params: { name } }),
    },
    delete: { in: (namespace, name) => (c) => c.products.delete({ params: { namespace, name } }) },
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
