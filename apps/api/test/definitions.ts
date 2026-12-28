/**
 * The definitions as the api's tests read them: a Workflow, an Agent or a Skill object (definitions/) laid out as the listing its tests
 * assert on — its name, its origin as `from`, its version, and its status beside its spec — so a test re-pointed from a retired route keeps
 * its assertions. Read over `on`, an app, in the namespace `ns` (`default` unless named). A list never carries a file's content
 * (`LISTED_WITHOUT`), and the retired listings did, so each object listed is read again by its get, with the list's query, and laid out
 * whole.
 */
type Requesting = { request: (url: string, init?: RequestInit) => Response | Promise<Response> };
type Obj = { metadata: { name: string; resourceVersion: string }; spec: Record<string, unknown>; status: Record<string, unknown> };

/** An object as its listing: its status, its spec, its name, `from` its origin, `version` its resourceVersion. */
const asListing = <T = Record<string, unknown>>(o: Obj) =>
  ({
    ...o.status,
    ...o.spec,
    name: o.metadata.name,
    from: o.status.origin,
    version: o.metadata.resourceVersion,
    steps: o.status.steps,
    body: o.spec.instructions ?? o.spec.body,
    schema: o.spec.output,
  }) as T;

/**
 * A Workflow as the listing the retired `GET /api/workflows` answered: the graph without the edges a `consumes:` draws, which `graphOf`
 * never drew.
 */
export const asWorkflowListing = (o: Obj) => {
  const s = o.status as Record<string, unknown> & { graph: { roots: unknown; nodes: unknown; edges: Array<{ kind?: string }> } };
  return {
    name: o.metadata.name,
    from: s.origin,
    dir: s.dir,
    description: o.spec.description ?? null,
    body: o.spec.body ?? null,
    steps: s.steps,
    graph: { roots: s.graph.roots, nodes: s.graph.nodes, edges: s.graph.edges.filter((e) => e.kind !== 'consumes') },
    schemas: s.schemas,
    files: o.spec.files ?? [],
    sources: s.sources,
    settings: s.settings,
    folderTeam: s.folderTeam,
    version: o.metadata.resourceVersion,
    error: s.error,
    unfilled: s.unfilled,
  };
};

/** An Agent as the listing the retired `GET /api/agents` answered (`LibraryAgent`): its spec's lines, and its status but the origin. */
export const asAgentListing = (o: Obj) => {
  const { origin, shadowedBy: _shadowedBy, revision: _revision, ...status } = o.status;
  const { instructions, output, view = null, gateView = null, ...lines } = o.spec;
  return {
    ...lines,
    ...status,
    name: o.metadata.name,
    from: origin,
    version: o.metadata.resourceVersion,
    body: instructions,
    beside: { output, view, gateView },
  };
};

/** The items of the page at `list`, each read whole by its get at `<list's path>/<name>` with the list's query. */
async function wholeItems(on: Requesting, list: string) {
  const res = await on.request(list);
  const body = (await res.json()) as { items?: Obj[]; message?: string };
  if (!body.items) return { ok: false as const, status: res.status, body };
  const [at = '', query] = list.split('?');
  const items: Obj[] = [];
  for (const listed of body.items) {
    const one = await on.request(`${at}/${encodeURIComponent(listed.metadata.name)}${query === undefined ? '' : `?${query}`}`);
    items.push(one.ok ? ((await one.json()) as Obj) : listed);
  }
  return { ok: true as const, status: res.status, items };
}

/** The objects of `plural` in `ns`, each read whole and as its listing, `query` the list's (`origin=user`, `repo=…`). */
export async function listedIn<T = Record<string, unknown>>(on: Requesting, plural: string, query = '', ns = 'default') {
  const read = await wholeItems(on, `/api/namespaces/${ns}/${plural}${query ? `?${query}` : ''}`);
  if (!read.ok) throw new Error(`GET ${plural} answered ${read.status}: ${read.body.message}`);
  return read.items.map(
    (o) => (plural === 'workflows' ? asWorkflowListing(o) : plural === 'agents' ? asAgentListing(o) : asListing(o)) as T,
  );
}

/** Every origin's of `plural` in `ns`, each listed whole, shadowed or not, in the lookup order. */
export async function everyOrigin<T = Record<string, unknown>>(on: Requesting, plural: string, ns = 'default', query = '') {
  const out: T[] = [];
  for (const origin of ['factory', 'repo', 'user', 'builtin'])
    out.push(...(await listedIn<T>(on, plural, `origin=${origin}${query ? `&${query}` : ''}`, ns)));
  return out;
}

/**
 * The workflows of the factory and the repository `query` names (`factory=<name>&repo=<path>`, the namespace and the `?repo=` of the
 * objects' path), laid out as the retired `GET /api/workflows` listed them: the tree's, the repository's and yours, each folder once but
 * the repository's a tree shadows. A refusal is answered as it is, its status and its body.
 */
export async function workflowsListed<T = ReturnType<typeof asWorkflowListing>>(on: Requesting, query = '') {
  const asked = new URLSearchParams(query);
  const ns = asked.get('factory') ?? 'default';
  const repo = asked.get('repo');
  const out: T[] = [];
  for (const origin of ['factory', 'repo', 'user']) {
    const read = await wholeItems(
      on,
      `/api/namespaces/${encodeURIComponent(ns)}/workflows?origin=${origin}${repo === null ? '' : `&repo=${encodeURIComponent(repo)}`}`,
    );
    if (!read.ok) return { status: read.status, body: read.body as never } satisfies { status: number; body: T[] };
    out.push(...read.items.filter((o) => o.status.shadowedBy !== 'factory').map((o) => asWorkflowListing(o) as T));
  }
  return { status: 200, body: out } satisfies { status: number; body: T[] };
}
