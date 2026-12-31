/**
 * What a tool of the MCP port says, written once for both of Nemia's seats: one tool for each endpoint a verb of the command table links
 * (`served`, named by `toolsOf`), its words its verb's help, its endpoint's own description (`OpenApi.Description`), its CLI usage, the
 * call, what each key of its input says it takes and how the port answers it (`toolWordsOf`, `toolLinesOf`); its input the JSON Schema of
 * the endpoint's path, query and payload joined into one object, read off the `Api` by reflection; and what the port needs to call it:
 * the endpoint's method and path, which keys fill the path and the query, whether the endpoint answers a `Table`, and the query values its
 * link sends where a call gives none (`defaults`). The api's MCP port describes each tool by these words (`toolDescriptionOf`), and
 * Nemia's verbs skill says them to her shell seat, so the two cannot drift. A link to a stream, a method that is not a call, a key two of
 * the three say, a default for a key the query has not, or an endpoint that says nothing of what it does is thrown as the words are read,
 * and so is a link's task the port could not answer (`taskOf`).
 * Pure, over the Schemas.
 */
import { Context, Option, Schema, SchemaAST } from 'effect';
import { OpenApi } from 'effect/http-api';
import type { ApiEndpointName } from './api.ts';
import { type AskedAgainTask, CLI, type CommandWords, type FollowedTask, type LinkTask } from './command.ts';
import { type EndpointShape, keysOfEndpoint, streamsOf } from './endpoint-keys.ts';
import { INBOX_SORTS } from './inbox-sorts.ts';
import { FACTORY_INCLUDES } from './words.ts';
import { PRODUCT_FATES } from './words-deletion.ts';
import type { KindVerb } from './kind-route.ts';
import { READS } from './reads.ts';
import { Table } from './table.ts';

/** The page a list tool asks for where its call gives no `limit`. */
export const PORT_PAGE = 20;

/** A verb of a table as its tools are read: its name, its usage and help, and the endpoints it links. */
export type ToolVerb = Pick<CommandWords, 'name' | 'usage' | 'help' | 'served' | 'general'>;

/** An endpoint of an `Api`, as it is read by reflection with its annotations, which carry what it does (`OpenApi.Description`). */
export type DescribedEndpoint = EndpointShape & { readonly annotations: Context.Context<never> };

/** An `Api`, as its tools read it: its groups, each its endpoints with their annotations. */
export type DescribedApi = {
  readonly groups: Readonly<
    Record<string, { readonly identifier: string; readonly endpoints: Readonly<Record<string, DescribedEndpoint>> }>
  >;
};

/** The methods a tool calls by: every one but those that answer no body to read. */
type ToolMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

/** A JSON Schema, as `Schema.toJsonSchemaDocument` writes it. */
type JsonSchema = Readonly<Record<string, unknown>>;

/** A tool's input: a JSON Schema object, its keys, those it requires, and the definitions its keys refer to. */
type ToolInput = {
  readonly type: 'object';
  readonly properties: Readonly<Record<string, JsonSchema>>;
  readonly required?: readonly string[];
  readonly anyOf?: readonly JsonSchema[];
  readonly additionalProperties?: boolean;
  readonly $defs?: Readonly<Record<string, JsonSchema>>;
};

/** A key of a tool's input that says what it takes, with its words. */
type KeySaid = { readonly key: string; readonly words: string };

/**
 * How a tool answers as an MCP task, as its link says it (`LinkTask`): a followed task carries, besides, the path of its read and the one
 * key of that path its id fills.
 */
type ToolTask = AskedAgainTask | (FollowedTask & { readonly path: string; readonly pathKey: string });

/**
 * A way to another page of a read: the `field` of its answer that names the page, a dotted path from its root, the `key` of its query
 * that takes it, and which way it reads (`way`).
 */
type PageWay = { readonly field: string; readonly key: string; readonly way: 'on' | 'back' };

/**
 * The words of a tool that calls one endpoint: its name, the entry whose link it is, the endpoint it calls, its method and path, the keys
 * that fill the path and the query, its input, whether it answers a `Table`, the ways to its other pages (`pages`, none for a read that
 * takes no `limit`), the defaults its link sends, what the endpoint says it does (`said`), each key of its input that says what it takes,
 * and how it answers as an MCP task (`task`, null where its link says none).
 */
export type LinkWords = {
  readonly kind: 'link';
  readonly name: string;
  readonly entry: string;
  readonly endpoint: ApiEndpointName;
  readonly method: ToolMethod;
  readonly path: string;
  readonly pathKeys: readonly string[];
  readonly queryKeys: readonly string[];
  readonly inputSchema: ToolInput;
  readonly table: boolean;
  readonly pages: readonly PageWay[];
  readonly defaults: Readonly<Record<string, string>>;
  readonly said: string;
  readonly keys: readonly KeySaid[];
  readonly task: ToolTask | null;
};

/**
 * The words of a general tool, `get`, `apply`, `delete`, `label` or `copy`: the verb it is, the method of its verb's shape of route (the
 * port's hints read it), its fixed input, what it does and what each key of its input says. It calls no one endpoint: the endpoint is
 * found for the kind a call names, at call time (`kindRouteOf`), and the call is that endpoint's own tool (`routeToolOf`).
 */
export type GeneralWords = {
  readonly kind: 'general';
  readonly name: string;
  readonly entry: string;
  readonly verb: GeneralVerb;
  readonly method: ToolMethod;
  readonly inputSchema: ToolInput;
  readonly said: string;
  readonly keys: readonly KeySaid[];
  readonly task: null;
};

/** A tool's words: those of a link to one endpoint (`LinkWords`) or of a general verb (`GeneralWords`). */
export type ToolWords = LinkWords | GeneralWords;

/** A general verb of the port: a verb of `KindVerb` that finds the object a call names, not the collection (`list` is `get` of no name). */
export type GeneralVerb = Exclude<KindVerb, 'list'>;

/**
 * A tool of the MCP port: the endpoint it calls, its name, the entry whose link it is, the query its link sends by default, and how it
 * answers as an MCP task (null where its link says none).
 */
export type LinkedTool = {
  readonly endpoint: ApiEndpointName;
  readonly tool: string;
  readonly entry: string;
  readonly query: Readonly<Record<string, string>>;
  readonly task: LinkTask | null;
};

/**
 * The tools of `entry`'s links (`served`), in order: each named by its `as`, and the first, where it says none, by the verb, each space
 * `_` (`inbox add` is the tool inbox_add); a later link with no `as` gives no tool, which the orchestrator's `commandBreaks` refuses. A
 * link that says `tool: false` gives none, and the first of the others takes the verb's name.
 * @param entry The entry: its name and its links.
 */
export const toolsOf = (entry: Pick<CommandWords, 'name' | 'served'>) =>
  (entry.served ?? [])
    .filter((link) => link.tool !== false)
    .flatMap((link, i) => {
      const tool = link.as ?? (i === 0 ? entry.name.replaceAll(' ', '_') : undefined);
      return tool === undefined
        ? []
        : [{ endpoint: link.endpoint, tool, entry: entry.name, query: link.query ?? {}, task: link.task ?? null } satisfies LinkedTool];
    });

/** The methods a tool calls by. */
const METHODS: readonly ToolMethod[] = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'];

/** `method` as a tool's, or thrown where it is none: the port reads an answer's body. */
const methodOf = (endpoint: string, method: string) => {
  const found = METHODS.find((m) => m === method);
  if (found === undefined)
    throw new Error(`${endpoint} answers ${method}, which no tool calls: link a GET, POST, PUT, PATCH or DELETE endpoint`);
  return found;
};

/** Whether `value` is a record: of JSON Schemas, as a document writes one, or of an Effect Schema's own parts, as it is reflected. */
const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  (typeof value === 'object' || typeof value === 'function') && value !== null;

/**
 * Whether a success of an endpoint is `Table`, or a union holding it among its members: read through the schema the endpoint carries it
 * on (its status or headers), as `HttpApiEndpoint` keeps each success.
 */
const printsTable = (success: Schema.Top) => {
  const schema: unknown = 'schema' in success ? success.schema : success;
  return (
    schema === Table ||
    ((typeof schema === 'object' || typeof schema === 'function') &&
      schema !== null &&
      'members' in schema &&
      Array.isArray(schema.members) &&
      schema.members.includes(Table))
  );
};

/** The ways a paged read of the `Api` names another page: a list's token, a log's positions either way, a conversation's cursor. */
const PAGE_WAYS: readonly PageWay[] = [
  { field: 'metadata.continue', key: 'continue', way: 'on' },
  { field: 'next', key: 'from', way: 'on' },
  { field: 'cursor', key: 'after', way: 'on' },
  { field: 'before', key: 'before', way: 'back' },
];

/** The schemas the field `key` of `schema` may be, a union's members each read, through the schema a success carries its own on. */
const fieldIn = (schema: unknown, key: string) => {
  const inner = isRecord(schema) && 'schema' in schema ? schema.schema : schema;
  const members = isRecord(inner) && Array.isArray(inner.members) ? inner.members : [inner];
  return members.flatMap((member: unknown) => {
    const fields = isRecord(member) ? member.fields : undefined;
    return isRecord(fields) && fields[key] !== undefined ? [fields[key]] : [];
  });
};

/**
 * The ways to another page `endpoint` really has: each of `PAGE_WAYS` whose key its query takes and whose field its answer holds, for a
 * read that takes a `limit`.
 */
const pagesOf = (endpoint: EndpointShape, queryKeys: readonly string[]) =>
  queryKeys.includes('limit')
    ? PAGE_WAYS.filter(
        ({ field, key }) =>
          queryKeys.includes(key) &&
          field.split('.').reduce<readonly unknown[]>((at, name) => at.flatMap((schema) => fieldIn(schema, name)), [...endpoint.success])
            .length > 0,
      )
    : [];

/** A JSON Schema's object part: its keys and those it requires, resolved through a root `$ref` into `definitions`. */
type ObjectPart = { readonly properties: Record<string, JsonSchema>; readonly required: readonly string[] };

/** `schema` with a root `$ref` into `definitions` taken to what it refers to. */
function resolved(schema: JsonSchema, definitions: Readonly<Record<string, unknown>>) {
  const ref = schema.$ref;
  if (typeof ref !== 'string' || !ref.startsWith('#/$defs/')) return schema;
  const target = definitions[ref.slice('#/$defs/'.length)];
  return isRecord(target) ? target : schema;
}

/** The object part of `schema`, or none where it is no object of named keys (a union, a scalar). */
function objectPart(schema: JsonSchema) {
  const properties = schema.properties;
  if (schema.type !== 'object' || !isRecord(properties)) return undefined;
  const required = Array.isArray(schema.required) ? schema.required.filter((k): k is string => typeof k === 'string') : [];
  return { properties: Object.fromEntries(Object.entries(properties).filter((e): e is [string, JsonSchema] => isRecord(e[1]))), required };
}

/** One document of `schema`: its root schema, and its definitions merged into `defs`, thrown where one name means two schemas. */
function documentOf(schema: Schema.Top, defs: Record<string, JsonSchema>, endpoint: string) {
  const doc = Schema.toJsonSchemaDocument(schema);
  for (const [name, definition] of Object.entries(doc.definitions)) {
    const had = defs[name];
    if (had !== undefined && JSON.stringify(had) !== JSON.stringify(definition))
      throw new Error(`${endpoint} defines ${name} twice, as two schemas: give one of them another identifier in objects`);
    defs[name] = definition;
  }
  return resolved(doc.schema, doc.definitions);
}

/**
 * The input of `endpoint`: the keys of its path and its query (but `watch`) and its JSON payload's, in one object, each required as its
 * part requires it; a payload that is a union of objects is the input's `anyOf`, each member's keys beside the path's and the query's. A
 * `null` beside them says the body may be left out, and adds nothing.
 * Thrown where a key is said by two parts, since a call could not tell where it goes.
 */
function inputOf(endpoint: EndpointShape, name: string) {
  const defs: Record<string, JsonSchema> = {};
  const partOf = (schema: Schema.Top | undefined, what: string) => {
    if (schema === undefined) return { properties: {}, required: [] };
    const part = objectPart(documentOf(schema, defs, name));
    if (part === undefined) throw new Error(`${name}'s ${what} is no object of named keys: declare it a Struct in objects`);
    return part;
  };
  const path = partOf(endpoint.params, 'path');
  const query = partOf(endpoint.query, 'query');
  const { pathKeys, queryKeys } = keysOfEndpoint(endpoint);
  const payloads = [...endpoint.payload.values()]
    .flatMap((p) => p.schemas)
    .filter((s) => !SchemaAST.isNull(s.ast))
    .map((s) => documentOf(s, defs, name));
  const members = payloads.flatMap((p) => {
    const anyOf = p.anyOf ?? p.oneOf;
    return Array.isArray(anyOf) ? anyOf.filter(isRecord).map((m) => resolved(m, defs)) : [p];
  });
  const parts = members.map((m) => {
    const part = objectPart(m);
    if (part === undefined)
      throw new Error(`${name}'s payload is no object of named keys: declare it a Struct, or a union of them, in objects`);
    return part;
  });
  const said = new Map<string, string>();
  const say = (keys: readonly string[], where: string) => {
    for (const key of keys) {
      const before = said.get(key);
      if (before !== undefined && before !== where)
        throw new Error(`${name}'s input says ${key} in its ${before} and its ${where}: rename one of them in objects' Api`);
      said.set(key, where);
    }
  };
  say(Object.keys(path.properties), 'path');
  say(queryKeys, 'query');
  for (const part of parts) say(Object.keys(part.properties), 'payload');
  const own = (part: ObjectPart, keys: readonly string[]) =>
    Object.fromEntries(
      keys.flatMap((k) => {
        const value = part.properties[k];
        return value === undefined ? [] : [[k, value] as const];
      }),
    );
  const single = parts.length === 1 ? parts[0] : undefined;
  const required = [...path.required, ...query.required.filter((k) => queryKeys.includes(k)), ...(single?.required ?? [])];
  return {
    inputSchema: {
      type: 'object',
      properties: { ...path.properties, ...own(query, queryKeys), ...single?.properties },
      ...(required.length > 0 ? { required } : {}),
      ...(parts.length > 1 ? { anyOf: members } : {}),
      ...(Object.keys(defs).length > 0 ? { $defs: defs } : {}),
    },
    pathKeys,
    queryKeys,
  } satisfies Pick<LinkWords, 'inputSchema' | 'pathKeys' | 'queryKeys'>;
}

/** What `schema` says it takes: its own `description`, or, where it is a definition whole (a bare `$ref` into `$defs`), that one's. */
const saidOf = (schema: JsonSchema, defs: Readonly<Record<string, JsonSchema>>) => {
  const own = schema.description;
  if (typeof own === 'string' && own.trim()) return own;
  const ref = schema.$ref;
  const referred = typeof ref === 'string' ? defs[ref.split('/').at(-1) ?? '']?.description : undefined;
  return typeof referred === 'string' && referred.trim() ? referred : undefined;
};

/**
 * Each key of `input` whose schema says what it takes (its JSON Schema `description`, as `objects` annotates it, or that of the
 * definition it is whole), with that: its own keys, then each key of a member of its `anyOf` it has not, the first member that says it.
 */
const keysSaid = (input: ToolInput) => {
  const defs = input.$defs ?? {};
  const members = (input.anyOf ?? []).flatMap((member) => {
    const properties = member.properties;
    return typeof properties === 'object' && properties !== null ? Object.entries(properties as Record<string, JsonSchema>) : [];
  });
  const said = new Map<string, string>();
  for (const [key, schema] of [...Object.entries(input.properties), ...members]) {
    const words = said.has(key) ? undefined : saidOf(schema, defs);
    if (words !== undefined) said.set(key, words);
  }
  return [...said].map(([key, words]) => ({ key, words }) satisfies KeySaid);
};

/** What `endpoint` says it does (`OpenApi.Description`, as `objects` annotates it), thrown where it says nothing. */
const endpointSaid = (name: string, endpoint: DescribedEndpoint) => {
  const said = Context.getOption(endpoint.annotations, OpenApi.Description).pipe(Option.filter((words) => words.trim().length > 0));
  if (Option.isNone(said))
    throw new Error(
      `${name} says nothing of what it does: describe it in objects, \`.annotate(OpenApi.Description, '…')\` where its group defines it`,
    );
  return said.value;
};

/** The defaults `link` sends, thrown where one names a key `queryKeys` has not: a call could never send it. */
const defaultsOf = (tool: string, query: Readonly<Record<string, string>>, queryKeys: readonly string[]) => {
  for (const key of Object.keys(query))
    if (!queryKeys.includes(key))
      throw new Error(`${tool}'s link sends ${key} by default, which its endpoint's query does not take: drop it from the link's query`);
  return { ...query };
};

/** The endpoints of an `Api`, by their names (`<group>.<endpoint>`). */
type Endpoints = ReadonlyMap<string, DescribedEndpoint>;

/**
 * How `link`'s tool answers as a task, thrown where the port could not answer it: a followed task whose read is no GET of the `Api`, one
 * that streams, or one whose path takes other than one key; a task asked again of a tool that is no GET, or whose `from` or
 * `check` its query does not take.
 */
const taskOf = (link: LinkedTool, method: ToolMethod, queryKeys: readonly string[], endpoints: Endpoints) => {
  const task = link.task;
  if (task === null) return null;
  if (task.kind === 'again') {
    if (method !== 'GET')
      throw new Error(`${link.tool}'s link asks its task again, which the port does on a GET alone: drop the task from the link`);
    if (!queryKeys.includes(task.from))
      throw new Error(`${link.tool}'s task reads on from ${task.from}, which its endpoint's query does not take: name a key it takes`);
    if (!queryKeys.includes(task.check.key))
      throw new Error(
        `${link.tool}'s task is checked first by ${task.check.key}, which its endpoint's query does not take: name a key it takes`,
      );
    return task satisfies ToolTask as ToolTask;
  }
  const read = endpoints.get(task.read);
  if (read === undefined) throw new Error(`${link.tool}'s task reads ${task.read}, no endpoint of the Api: name a GET it declares`);
  if (read.method !== 'GET' || [...read.success].some(streamsOf))
    throw new Error(`${link.tool}'s task reads ${task.read}, which is no GET answered once: name a GET that answers once`);
  const { pathKeys } = keysOfEndpoint(read);
  const [pathKey, ...more] = pathKeys;
  if (pathKey === undefined || more.length > 0)
    throw new Error(`${link.tool}'s task reads ${task.read}, whose path takes other than one key: name a read of one thing by its id`);
  return { ...task, path: read.path, pathKey } satisfies ToolTask as ToolTask;
};

/** The words of the tool `link` names, its endpoint `endpoint` read by reflection; thrown where it streams or says nothing. */
function wordsOfLink(link: LinkedTool, endpoint: DescribedEndpoint, endpoints: Endpoints) {
  if ([...endpoint.success].some(streamsOf))
    throw new Error(`${link.tool} links ${link.endpoint}, which answers a stream: a tool answers once, so link an endpoint that does`);
  const method = methodOf(link.endpoint, endpoint.method);
  const input = inputOf(endpoint, link.tool);
  return {
    kind: 'link',
    name: link.tool,
    entry: link.entry,
    endpoint: link.endpoint,
    method,
    path: endpoint.path,
    ...input,
    table: [...endpoint.success].some(printsTable),
    pages: pagesOf(endpoint, input.queryKeys),
    defaults: defaultsOf(link.tool, link.query, input.queryKeys),
    said: endpointSaid(link.endpoint, endpoint),
    keys: keysSaid(input.inputSchema),
    task: taskOf(link, method, input.queryKeys, endpoints),
  } satisfies LinkWords;
}

/** The keys every general tool takes: the kind, the object and where it is. */
const WHERE_KEYS = {
  resource: {
    type: 'string',
    description: 'The kind to act on, by its plural as `explain` lists them: runs, cards, factories, skills, subscriptions, and the rest.',
  },
  name: { type: 'string', description: "The object's name." },
  namespace: {
    type: 'string',
    description:
      "The namespace the object is in: the name of its factory. Left out, a call asks outside a namespace first where the kind has a read there (a run's or a card's name or list, the library, a subscription), then in default.",
  },
  allNamespaces: {
    type: 'boolean',
    description:
      "Ask outside a namespace: every namespace for a list, the store-wide name for one object, the store's library for a skill, an agent, an MCP server or a workflow.",
  },
} satisfies Record<string, JsonSchema>;

/**
 * The fixed input of each general tool: its keys, which are required, and whether any other key is the call's body or query; `apply`'s is
 * closed, since what it writes is under `object` alone.
 */
const GENERAL_INPUTS = {
  get: {
    type: 'object',
    properties: {
      ...WHERE_KEYS,
      name: { type: 'string', description: "The object's name; left out, the kind's objects are listed." },
      limit: { type: 'string', description: 'The most items a list page holds, a whole number from 1.' },
      continue: { type: 'string', description: 'The token of the next page, as the last page named it.' },
      labelSelector: { type: 'string', description: 'The labels the items must hold, comma-joined: team=core,tier!=gold.' },
      fieldSelector: {
        type: 'string',
        description:
          "The fields the items must hold, in the kind's own terms: status.state!=finished for runs, status.inPlay=true or status.phase=<phase> for cards.",
      },
      keys: {
        type: 'string',
        description:
          'Of one run by its name: the keys of it to answer alone, comma-separated, each a dotted path from its root, a list read through to each item: status.phase, status.steps.check.',
      },
      include: {
        type: 'string',
        description: `Of one factory by its name: a part to answer beside it, ${FACTORY_INCLUDES.join(', ')}: each setting it declares, with its value and what reads it, in status.settings; or what its runs hold on the disk, in status.storage.`,
      },
      search: { type: 'string', description: "Cards only: the words a card's title or name must hold." },
      orderBy: { type: 'string', description: `Cards only: the order of the list: ${Object.values(INBOX_SORTS).join(', ')}.` },
    },
    required: ['resource'],
    additionalProperties: true,
  },
  apply: {
    type: 'object',
    properties: {
      object: {
        type: 'object',
        description:
          'The object whole, as get answers one: apiVersion, kind, metadata (its name, and its namespace where its kind has one) and spec.',
      },
      namespace: {
        type: 'string',
        description: 'The namespace of an object whose metadata names none: the name of its factory. default where neither does.',
      },
      dryRun: {
        type: 'boolean',
        description:
          'Check the write without making it: every check runs, nothing is written, and the answer is the object as it would be, or the refusal the write would get.',
      },
      noTrust: {
        type: 'boolean',
        description: 'Leave a writable Volume it makes untrusted, as the harness asks; it can be trusted later.',
      },
    },
    required: ['object'],
    additionalProperties: false,
  },
  delete: {
    type: 'object',
    properties: {
      ...WHERE_KEYS,
      products: {
        type: 'string',
        enum: [...PRODUCT_FATES],
        description:
          "Runs and factories only: what becomes of the files the steps produced, keep or delete. Left out, a run's go with it and a factory's are kept.",
      },
      cancelRuns: {
        type: 'boolean',
        description: 'Factories only: cancel its runs that are not finished first; without it, one refuses the delete.',
      },
      deleteBranches: { type: 'boolean', description: "Runs only: delete the run's branches merged into its base too." },
      forceUnmerged: {
        type: 'boolean',
        description: 'Runs only, beside deleteBranches: delete the unmerged ones too, with their work.',
      },
    },
    required: ['resource', 'name'],
    additionalProperties: true,
  },
  label: {
    type: 'object',
    properties: {
      ...WHERE_KEYS,
      labels: {
        type: 'array',
        items: { type: 'string' },
        description: "The edits, in kubectl's words: key=value to set a label, key- to remove one.",
      },
      overwrite: { type: 'boolean', description: 'Whether a set may change a value the label already has; left out, it may not.' },
    },
    required: ['resource', 'name', 'labels'],
  },
  copy: {
    type: 'object',
    properties: {
      ...WHERE_KEYS,
      file: {
        type: 'string',
        description: "Agents only, and needed there: the agent file to copy, a path on the daemon's machine as `agents_sources` lists it.",
      },
      keep: {
        type: 'array',
        items: { type: 'string' },
        description: "Agents only: each skill, schema or view of the copy whose library's version stays, by name.",
      },
    },
    required: ['resource', 'name'],
    additionalProperties: true,
  },
} as const satisfies Record<GeneralVerb, ToolInput>;

/** What each general tool does, as the port says it after its verb's help. */
const GENERAL_SAID: Readonly<Record<GeneralVerb, string>> = {
  get: "Reads the objects of a kind, or one by its name: the kind's own list or read, found through discovery and called as its endpoint, so a list is a page and a line an item.",
  apply: [
    'Writes one object whole, given under object as get answers it: made where it is missing and its kind allows it, written where it changes what is served, left alone where it does not. To change one, get it, edit it and send it back whole, a card for instance as',
    '{ "object": { "apiVersion": "nemia/v1", "kind": "Card", "metadata": { "name": "my-card", "namespace": "default" }, "spec": { "body": "The idea.", "from": ["a-run"] } }, "dryRun": true }.',
    "The spec replaces the one served, so send every field you mean to keep. status may stay in and is ignored. metadata.resourceVersion, where it is there, refuses the write if another changed the object since. An object of a list, or a write's answer, lacks its files' content and is refused: get it by its name. A kind's fields are read with explain (resource: \"card.spec\").",
    'The last line of the answer says what was done, <plural>/<name> created, configured or unchanged, ending (dry run) where nothing was written.',
  ].join(' '),
  delete:
    "Removes one object of a kind, by its name: the kind's own delete, found through discovery. A run is forgotten whole, whatever started it. A factory is deleted with its runs, over time: the call answers removing; the same call again answers how far it is, with the files kept and the transcripts left so far, and NotFound once it is over. Its kept files are then listed by get products in the default namespace. To remove a single try, a run started from an agent's page, name that run: it is a run of its own, and no other goes with it. One try of a step is not removed alone.",
  label: "Edits the labels of a run or a card, in kubectl's words: the kind's own labels route, found through discovery.",
  copy: "Copies a library item of a kind, by its name: the kind's own copy route, found through discovery.",
};

/** The method of the route each general verb calls, which says what its hints are. */
const GENERAL_METHODS: Readonly<Record<GeneralVerb, ToolMethod>> = {
  get: 'GET',
  apply: 'PUT',
  delete: 'DELETE',
  label: 'POST',
  copy: 'POST',
};

/** The words of the general tool `entry` is: its fixed input, its verb's method, and what it and each of its keys say. */
function generalWordsOf(entry: Pick<CommandWords, 'name'>, verb: GeneralVerb) {
  const inputSchema: ToolInput = GENERAL_INPUTS[verb];
  return {
    kind: 'general',
    name: entry.name.replaceAll(' ', '_'),
    entry: entry.name,
    verb,
    method: GENERAL_METHODS[verb],
    inputSchema,
    said: GENERAL_SAID[verb],
    keys: keysSaid(inputSchema),
    task: null,
  } satisfies GeneralWords;
}

/** The endpoints of an `Api`, by their names (`<group>.<endpoint>`). */
const endpointsOf = (api: DescribedApi) =>
  new Map<string, DescribedEndpoint>(
    Object.values(api.groups).flatMap((group) =>
      Object.values(group.endpoints).map((endpoint) => [`${group.identifier}.${endpoint.identifier}`, endpoint] as const),
    ),
  );

/**
 * The tools of the port, each with its words: one per link of `table`'s verbs then of `verbs`', in their order, each its endpoint of
 * `api` read by reflection, and one for a verb that is a general verb (`general`), beside the verb it is. Thrown where a link names no
 * endpoint of `api`, one that streams, or one that says nothing of what it does.
 * @param table The command table's verbs, each with its links.
 * @param verbs The verbs the CLI runs by hand, listed after the table's.
 * @param api The Api whose endpoints the links name.
 */
export function toolWordsOf<V extends ToolVerb>(table: readonly V[], verbs: readonly V[], api: DescribedApi) {
  const endpoints = endpointsOf(api);
  return [...table, ...verbs].flatMap((verb) => {
    const linked = toolsOf(verb).map((link) => {
      const endpoint = endpoints.get(link.endpoint);
      if (endpoint === undefined) throw new Error(`${link.tool} links ${link.endpoint}, no endpoint of the Api: link one it declares`);
      return { verb, words: wordsOfLink(link, endpoint, endpoints) satisfies ToolWords };
    });
    const general =
      verb.general === undefined ? [] : [{ verb, words: generalWordsOf(verb, verb.general) satisfies ToolWords as ToolWords }];
    return [...linked, ...general];
  });
}

/** Whether `name` is an endpoint of `api`, as the links name them: a type guard, so a route's endpoint is read as one. */
const isEndpointOf = (api: DescribedApi, name: string): name is ApiEndpointName => endpointsOf(api).has(name);

/**
 * The words of the tool that calls `endpoint`, an endpoint of `api` a general verb found (`kindRouteOf`): the same words a link to it
 * would have, none of its verb's. Thrown where `endpoint` is none of `api`'s, streams, or says nothing of what it does.
 * @param api The Api whose endpoint is read.
 * @param endpoint The endpoint, as `<group>.<endpoint>`.
 */
export function routeToolOf(api: DescribedApi, endpoint: string) {
  const endpoints = endpointsOf(api);
  const found = endpoints.get(endpoint);
  if (found === undefined || !isEndpointOf(api, endpoint)) throw new Error(`${endpoint} is no endpoint of the Api: name one it declares`);
  return wordsOfLink({ endpoint, tool: endpoint, entry: endpoint, query: {}, task: null }, found, endpoints);
}

/**
 * Whether the port asks a page of `PORT_PAGE` of the endpoint `endpoint` where a call gives no `limit`: a list's, or a read from a
 * cursor's, or a read `READS` does not bound; never a read by part, whose `limit` is its own.
 */
const portPaged = (endpoint: ApiEndpointName) => {
  const shape = Object.entries(READS).find(([name]) => name === endpoint)?.[1].shape;
  return shape === undefined || shape === 'page' || shape === 'cursor';
};

/** What names the next page of a list answered as its lines (`Table`), whose `metadata` no line shows. */
const LAST_LINE_TOKEN = 'the token its last line names';

/** How the port answers a general tool, where it says anything beyond what the endpoint it finds does. */
const generalAnswers = (verb: GeneralVerb) =>
  verb === 'get'
    ? [
        'Answers a line per item, as `get -o wide` prints them.',
        `Answers ${PORT_PAGE} at most unless limit is given; to read on, give ${LAST_LINE_TOKEN} as continue.`,
      ]
    : [];

/**
 * How the port pages `tool`: the page a call that gives no count is answered, its link's own `limit` or else `PORT_PAGE`, then each way to
 * another page by the field of the answer that names it, a `Table`'s in its last line, since it is answered as lines. A read that takes a
 * `last` is sent no `limit` beside it.
 */
const pageSaid = (tool: LinkWords) => {
  const counts = tool.queryKeys.includes('last') ? 'limit or last' : 'limit';
  const ways = tool.pages.map(
    ({ field, key, way }) => `to read ${way}, give ${tool.table ? LAST_LINE_TOKEN : `its answer's ${field}`} as ${key}`,
  );
  return [`Answers ${tool.defaults.limit ?? PORT_PAGE} at most unless ${counts} is given`, ...ways].join('; ').concat('.');
};

/**
 * A tool's description in its parts: its verb's help, what its endpoint says it does, how the CLI says it, the endpoint it calls, what each
 * key of its input says it takes (since the help is the command line's and its forms are not the input's), and how the port answers it — a
 * `Table` as its lines, the page and the ways to the others of a read the port pages (`portPaged`, `pageSaid`), and each default its link
 * sends that no line said.
 * @param verb The verb the tool is a link of.
 * @param tool The tool's words (`toolWordsOf`).
 */
export function toolLinesOf(verb: Pick<ToolVerb, 'name' | 'usage' | 'help'>, tool: ToolWords) {
  const paged = tool.kind === 'link' && tool.queryKeys.includes('limit') && portPaged(tool.endpoint);
  return {
    help: verb.help,
    said: tool.said,
    usage: `${CLI} ${[verb.name, verb.usage].filter(Boolean).join(' ')}`,
    call:
      tool.kind === 'general'
        ? tool.verb === 'apply'
          ? "the endpoint that makes or writes the object's kind, found by its kind when it is called (`explain` lists the kinds)"
          : "the endpoint of the resource's kind, found through discovery when it is called (`explain` lists the resources)"
        : `${tool.method} ${tool.path}`,
    keys: tool.keys.map(({ key, words }) => `${key}: ${words}`),
    answers:
      tool.kind === 'general'
        ? generalAnswers(tool.verb)
        : [
            ...(tool.table ? [`Answers a line per item, as \`${verb.name} -o wide\` prints them.`] : []),
            ...(paged ? [pageSaid(tool)] : []),
            ...Object.entries(tool.defaults)
              .filter(([key]) => !(paged && key === 'limit'))
              .map(([key, value]) => `Sends ${key}=${value} where the call gives no ${key}: give it to ask otherwise.`),
          ],
  };
}

/**
 * A tool's description as the port lists it: its parts (`toolLinesOf`), the help, then what the endpoint does as a paragraph of its own,
 * then the usage, the call, each key's words and each answer line.
 * @param verb The verb the tool is a link of.
 * @param tool The tool's words (`toolWordsOf`).
 */
export function toolDescriptionOf(verb: Pick<ToolVerb, 'name' | 'usage' | 'help'>, tool: ToolWords) {
  const lines = toolLinesOf(verb, tool);
  return [...lines.help, '', lines.said, '', lines.usage, lines.call, ...lines.keys, ...lines.answers].join('\n');
}
