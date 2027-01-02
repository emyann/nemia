/**
 * The tools of the MCP port, generated (`portTools`): one per link of the command table and of the verbs the CLI runs by hand, each link
 * an endpoint of `objects`' `Api` read by reflection and none a stream; each tool's input a JSON Schema object of the endpoint's path,
 * query and payload; its hints its verb's class and its endpoint's method (`toolHints`, whose laws the contract proves); and no name
 * twice. Read off the tables as they are, so a link the table gains is held here with nothing to list.
 */
import '../../test/harness.ts';
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { Context, Option, Schema } from 'effect';
import { HttpApi, HttpApiEndpoint, HttpApiGroup, HttpApiSchema, OpenApi } from 'effect/http-api';
import { CLI_VERBS, TABLE, toolsOf } from 'agent-orchestrator';
import { Api, type ApiEndpointName, portInstructions, READS_BY_POST, toolDescriptionOf, toolWordsOf } from 'objects';
import { classWordOf, toolHints } from './hints.ts';
import { PORT_INSTRUCTIONS } from './instructions.ts';
import { portTools } from './tools.ts';

/** Every endpoint of the `Api` by its `<group>.<endpoint>` name. */
const ENDPOINTS = new Map(
  Object.values(Api.groups).flatMap((group) =>
    Object.values(group.endpoints).map((endpoint) => [`${group.identifier}.${endpoint.identifier}`, endpoint] as const),
  ),
);

/** Whether `schema`, or the schema it carries headers on, is a stream of server-sent events. */
const streams = (schema: unknown) => {
  const inner = HttpApiSchema.isWithHeaders(schema) ? schema.schema : schema;
  return typeof inner === 'object' && inner !== null && '_tag' in inner && inner._tag === 'StreamSse';
};

/**
 * The most tools the port lists, which only shrinks: the tool reduction brings the port down tool by tool (the general verbs fold the
 * per-kind ones), and a limit raised is a finding. Lower it with every tool taken off. Raised from 79 to 81 once, by the card that asked
 * the port for the approval and the decline of a proposal, which no tool served (`proposals_approve`, `proposals_decline`); and from 81 to
 * 82 once, for `upload_link`, a one-use link that uploads a file past what a call can carry: no general verb serves it, since asking for a
 * link neither reads nor writes an object of a kind. And from 82 to 93 once, for the CLI's last store verbs, each of which no general tool
 * serves: the six installs (`skills_add`, `skills_update`, `catalogs_add`, `catalogs_update`, `plugins_add`, `plugins_update`) fetch a
 * repository, where `apply` writes the object it is sent; `auth_can-i` and `audit` read what is no kind of the general tools;
 * `inbox_files` answers a file's bytes as a link, where `get` answers an object; and `factory_export` and `factory_import` are the two
 * halves of a move, a link asked for and a factory filed from a File. And from 93 to 97 once, for the reads of a factory's repository,
 * asked for as tools of the port so its code is read with no checkout: the four of `nemia repo` answer a listing, a page of lines, a
 * search and a log at one commit, none of them an object of a kind, so no general tool serves them. And from 97 to 98 once, for
 * `programs_log`: an operator with the port alone reads what a factory's program printed, lines of text a page at a time, where `get`
 * answers the Program and its status. And from 98 to 99 once, for `daemon_log`: an operator with the port alone reads the daemon's log,
 * lines of text that are no object of a kind, and granted apart from what the tool `daemon` reads, so no key of that tool serves them.
 * And from 99 to 100 once, for `factory_search`: a session finds the lines of a factory's own definitions to edit by `propose`, lines of
 * many objects of three kinds, where `get` answers one object whole, too long to send for a large workflow. And from 100 to 101 once, for
 * the view catalog's tool, which the owner asked for by name: the parts of a view and the shapes of a schema are Nemia's own words, no
 * object of a kind, so no general tool serves them. And from 101 to 102 once, for `retention`, which the owner asked for on the port by
 * name, with its dry run: how long a factory's runs keep their folders is a row beside the Factory and no field of its spec, so `apply`
 * does not write it. And from 102 to 103 once, for the restart of a program, which the owner asked for on the port as on the CLI: a restart
 * is an act on a program's process and no field of its object, so no general tool does it. And from 103 to 104 once, for the preview of a
 * view, which the owner asked for on the port by name: it fills a view sent with its schema, neither an object of a kind nor kept, so no
 * general tool answers it. And from 104 to 106 once, for the scan of what Nemia fills outside the store, started and stopped
 * (`server_scan`, `server_scan_stop`), by the owner's rule that the port does what the CLI does: a scan is work the server does, no
 * object of a kind, so no general tool starts or stops one.
 */
const TOOL_CEILING = 106;

/** The tools, as the port serves them. */
const TOOLS = portTools(TABLE, CLI_VERBS, Api);

/** The tools that call one endpoint each, a link's. */
const LINKED = TOOLS.filter((t) => t.kind === 'link');
const tool = (name: string) => {
  const found = LINKED.find((t) => t.name === name);
  assert.ok(found, `the port serves a tool ${name}`);
  return found;
};

test('every link of the command table and of the verbs the CLI runs by hand is an endpoint of the Api, and none is a stream', () => {
  const links = [...TABLE, ...CLI_VERBS].flatMap((entry) => toolsOf(entry));
  assert.ok(links.length > 50, `${links.length} links read off the tables`);
  for (const link of links) {
    const endpoint = ENDPOINTS.get(link.endpoint);
    assert.ok(endpoint, `${link.tool}'s link ${link.endpoint} is an endpoint of the Api`);
    assert.ok(![...endpoint.success].some(streams), `${link.tool}'s endpoint ${link.endpoint} answers no stream`);
  }
  assert.deepEqual(
    LINKED.map((t) => t.name),
    links.map((l) => l.tool),
    'one tool per link, in the tables order',
  );
});

test('the port lists no more tools than its ceiling, which only shrinks', () => {
  assert.ok(
    TOOLS.length <= TOOL_CEILING,
    `${TOOLS.length} tools listed, the ceiling ${TOOL_CEILING}: fold one into a general verb, or lower the ceiling`,
  );
});

test('each general verb is one tool, whatever kinds the Api serves, hinted by the method of its verb', () => {
  const general = TOOLS.filter((t) => t.kind === 'general');
  assert.deepEqual(
    general.map((t) => [t.name, t.annotations.readOnlyHint]),
    [
      ['get', true],
      ['apply', false],
      ['delete', false],
      ['label', false],
      ['copy', false],
    ],
  );
  for (const t of general)
    assert.ok(t.inputSchema.required?.includes(t.name === 'apply' ? 'object' : 'resource'), `${t.name} takes a resource, or an object`);
});

test('no tool name is served twice', () => {
  const names = TOOLS.map((t) => t.name);
  assert.deepEqual(
    names.filter((n, i) => names.indexOf(n) !== i),
    [],
  );
});

test("every tool's input is a JSON Schema object, and it says what it calls and how the CLI says it", () => {
  for (const t of TOOLS) {
    assert.equal(t.inputSchema.type, 'object', t.name);
    assert.equal(typeof t.inputSchema.properties, 'object', t.name);
    assert.ok(t.description.includes('nemia '), `${t.name}'s description names its CLI usage`);
    assert.ok(!('watch' in t.inputSchema.properties), `${t.name} takes no watch: a call answers once`);
  }
});

test("hold takes the run's path, required, and the payload's until", () => {
  const hold = tool('hold');
  assert.deepEqual([...(hold.inputSchema.required ?? [])].sort(), ['name', 'namespace']);
  assert.ok('until' in hold.inputSchema.properties, 'the payload key until');
  assert.equal(hold.method, 'POST');
});

test('factory_add is a tool that POSTs its volumes, each a path or a git URL the server clones, and its template and parameters', () => {
  const t = tool('factory_add');
  assert.equal(t.method, 'POST');
  for (const key of ['volumes', 'template', 'sets']) assert.ok(key in t.inputSchema.properties, `factory_add takes ${key}`);
  assert.ok(t.description.includes('--volume <path|url>:ro|:rw'), "factory_add's description names a --volume by its URL");
});

test('factory_upgrade and factory_adopt take dryRun, the preview that writes nothing', () => {
  for (const name of ['factory_upgrade', 'factory_adopt']) assert.ok('dryRun' in tool(name).inputSchema.properties, `${name} takes dryRun`);
});

test("inbox_resend POSTs a started card to resend, the card's path required and the workflow left to choose", () => {
  const resend = tool('inbox_resend');
  assert.equal(resend.method, 'POST');
  assert.deepEqual([...(resend.inputSchema.required ?? [])].sort(), ['name', 'namespace']);
  assert.ok('workflow' in resend.inputSchema.properties, 'the payload key workflow');
});

test('wait takes the query of GET /api/feed/wait', () => {
  const wait = tool('wait');
  for (const key of ['labelSelector', 'from', 'for']) assert.ok(key in wait.inputSchema.properties, key);
  assert.equal(wait.method, 'GET');
});

test('the hints: record is read-only, cancel is destructive, each tool its class and method as toolHints says', () => {
  assert.equal(tool('record').annotations.readOnlyHint, true);
  assert.equal(tool('record').annotations.destructiveHint, false);
  assert.equal(tool('auth_can-i').annotations.readOnlyHint, true, 'a POST that only reads');
  assert.equal(tool('cancel').annotations.destructiveHint, true);
  assert.equal(tool('cancel').annotations.readOnlyHint, false);
  const entries = new Map([...TABLE, ...CLI_VERBS].map((e) => [e.name, e] as const));
  for (const t of TOOLS) {
    const entry = entries.get(t.entry);
    assert.ok(entry, t.name);
    const reads = t.kind === 'link' && READS_BY_POST.includes(t.endpoint);
    assert.deepEqual(t.annotations, toolHints(classWordOf(entry.class), reads ? 'GET' : t.method), t.name);
  }
});

/** An api of one endpoint whose path and payload both say `name`. */
const TWICE = HttpApi.make('twice').add(
  HttpApiGroup.make('probe').add(
    HttpApiEndpoint.post('twice', '/api/probe/:name', {
      params: Schema.Struct({ name: Schema.String }),
      payload: Schema.Struct({ name: Schema.String }),
      success: Schema.Struct({}),
    }).annotate(OpenApi.Description, 'A probe.'),
  ),
);

test('REFUSED: a link to an endpoint that streams, and a key the path, the query and the payload say twice', () => {
  const entry = { name: 'probe', usage: '', help: ['a probe'], class: 'read' as const };
  assert.throws(() => portTools([], [{ ...entry, served: [{ endpoint: 'server.feed' }] }], Api), /stream/);
  assert.throws(() => portTools([], [{ ...entry, served: [{ endpoint: 'probe.twice' as ApiEndpointName }] }], TWICE), /name/);
});

test('step and decide send their narrowing defaults; no tool is named ls, inbox, or one of the library, agents, skills and factory lists', () => {
  const plural = ['agents', 'mcpservers', 'workflows', 'adds'].map((kind) => `library_${kind}`);
  const single = ['skill', 'agent', 'mcpserver', 'workflow'].map((kind) => `library_${kind}`);
  for (const gone of ['ls', 'inbox', 'agents', 'skills', 'factory', ['factory', 'ls'].join('_'), 'library', ...plural, ...single])
    assert.equal(
      TOOLS.some((t) => t.name === gone),
      false,
      `${gone} is read by get`,
    );
  for (const narrow of ['step']) assert.deepEqual(tool(narrow).defaults, { fields: '' }, `${narrow} reads a closeout narrowly`);
  assert.deepEqual(tool('decide').defaults, { diffs: '' }, "decide answers each diff's path and counts");
});

test('REFUSED: a link that sends by default a key its endpoint’s query does not take', () => {
  const entry = { name: 'probe', usage: '', help: ['a probe'], class: 'read' as const };
  assert.throws(() => portTools([], [{ ...entry, served: [{ endpoint: 'cards.getAll', query: { fieldSelector: 'x' } }] }], Api), Error);
  assert.doesNotThrow(() => portTools([], [{ ...entry, served: [{ endpoint: 'cards.listAll', query: { fieldSelector: 'x' } }] }], Api));
});

/** The keys a tool's description says, each the word before a key line's first colon, read off the lines `keysSaid` writes. */
const keysSaidBy = (description: string, keys: readonly string[]) =>
  new Set(
    description
      .split('\n')
      .map((line) => line.split(':')[0] ?? '')
      .filter((key) => keys.includes(key)),
  );

/** Every key of a tool's input: its own, and each key of a member of its `anyOf`. */
const inputKeys = (input: (typeof TOOLS)[number]['inputSchema']) => [
  ...new Set([
    ...Object.keys(input.properties),
    ...(input.anyOf ?? []).flatMap((member) => Object.keys((member.properties ?? {}) as Record<string, unknown>)),
  ]),
];

test('every tool says every key of its input, with its words', () => {
  for (const each of TOOLS) {
    const keys = inputKeys(each.inputSchema).filter((key) => key !== 'answerPart');
    assert.deepEqual([...keysSaidBy(each.description, keys)].sort(), [...keys].sort(), `${each.name} says each key it takes`);
  }
});

test('inbox_add says its body keys, and agents_custom_put its path, query and body keys', () => {
  const inbox = tool('inbox_add');
  assert.deepEqual([...keysSaidBy(inbox.description, inputKeys(inbox.inputSchema))].sort(), [
    'after',
    'body',
    'factory',
    'files',
    'from',
    'label',
    'namespace',
    'repo',
    'workflow',
  ]);
  const put = tool('agents_custom_put');
  const said = keysSaidBy(put.description, inputKeys(put.inputSchema));
  for (const key of [...put.pathKeys, ...put.queryKeys, ...inputKeys(put.inputSchema)])
    assert.ok(said.has(key), `agents_custom_put says ${key}`);
  assert.ok(put.queryKeys.includes('repo'), 'agents_custom_put takes a query key');
});

const Weight = Schema.Struct({ grams: Schema.String }).annotate({ identifier: 'Weight', description: 'How heavy it is.' });
const PLANTED = HttpApi.make('planted').add(
  HttpApiGroup.make('probe').add(
    HttpApiEndpoint.post('weigh', '/api/probe/weigh', {
      payload: Schema.Struct({ weight: Weight }),
      success: Schema.Struct({}),
    }).annotate(OpenApi.Description, 'A probe.'),
    HttpApiEndpoint.post('either', '/api/probe/either', {
      payload: Schema.Union([
        Schema.Struct({ left: Schema.String.annotate({ description: 'The left way.' }) }),
        Schema.Struct({ right: Schema.String.annotate({ description: 'The right way.' }) }),
      ]),
      success: Schema.Struct({}),
    }).annotate(OpenApi.Description, 'A probe.'),
  ),
);

test('a key that is an identified schema whole is said by its words, and each member of a union payload by its own', () => {
  const entry = { usage: '', help: ['a probe'], class: 'read' as const };
  const [weigh, either] = portTools(
    [],
    [
      { ...entry, name: 'weigh', served: [{ endpoint: 'probe.weigh' as ApiEndpointName }] },
      { ...entry, name: 'either', served: [{ endpoint: 'probe.either' as ApiEndpointName }] },
    ],
    PLANTED,
  );
  assert.ok(weigh && either, 'both planted tools are served');
  assert.deepEqual([...keysSaidBy(weigh.description, ['weight'])], ['weight']);
  assert.deepEqual([...keysSaidBy(either.description, ['left', 'right'])].sort(), ['left', 'right']);
});

/** The description `name` carries on its endpoint (`OpenApi.Description`), read off the `Api` as the API page reads it. */
const saidOfEndpoint = (name: ApiEndpointName) => {
  const endpoint = ENDPOINTS.get(name);
  assert.ok(endpoint, `${name} is an endpoint of the Api`);
  const said = Context.getOption(endpoint.annotations, OpenApi.Description);
  assert.ok(Option.isSome(said), `${name} says what it does`);
  return said.value;
};

test("every tool says its endpoint's description as a paragraph of its own, after its verb's help and before its usage line", () => {
  const entries = new Map([...TABLE, ...CLI_VERBS].map((e) => [e.name, e] as const));
  for (const t of LINKED) {
    const entry = entries.get(t.entry);
    assert.ok(entry, t.name);
    const lines = t.description.split('\n');
    const at = entry.help.length;
    assert.deepEqual(lines.slice(0, at), [...entry.help], `${t.name} opens with its verb's help`);
    assert.deepEqual(
      lines.slice(at, at + 3),
      ['', saidOfEndpoint(t.endpoint), ''],
      `${t.name} says ${t.endpoint}'s description between blank lines after the help`,
    );
    assert.ok(lines[at + 3]?.startsWith('nemia '), `${t.name}'s usage line follows the description`);
  }
});

test('a tool of an endpoint two tools link carries the sentence of its own endpoint', () => {
  assert.equal(tool('hold').endpoint, 'runs.hold');
  assert.equal(tool('unhold').endpoint, 'runs.unhold');
  assert.ok(tool('hold').description.includes(`\n\n${saidOfEndpoint('runs.hold')}\n\n`), "hold says runs.hold's sentence");
  assert.ok(tool('unhold').description.includes(`\n\n${saidOfEndpoint('runs.unhold')}\n\n`), "unhold says runs.unhold's sentence");
  assert.ok(!tool('hold').description.includes(saidOfEndpoint('runs.unhold')), "hold says not runs.unhold's sentence");
});

/** An api of one endpoint that says nothing of what it does. */
const UNSAID = HttpApi.make('unsaid').add(
  HttpApiGroup.make('probe').add(HttpApiEndpoint.get('mute', '/api/probe/mute', { success: Schema.Struct({}) })),
);

test('REFUSED: a link to an endpoint with no description, naming the endpoint', () => {
  const entry = { name: 'mute', usage: '', help: ['a probe'], class: 'read' as const };
  assert.throws(() => portTools([], [{ ...entry, served: [{ endpoint: 'probe.mute' as ApiEndpointName }] }], UNSAID), /probe\.mute/);
});

test("the port says nothing of a tool, nor of itself, beyond the words objects writes once for both of Nemia's seats", () => {
  const words = toolWordsOf(TABLE, CLI_VERBS, Api);
  assert.deepEqual(
    TOOLS.map((t) => [t.name, t.description]),
    words.map(({ verb, words: w }) => [w.name, toolDescriptionOf(verb, w)]),
  );
  assert.equal(PORT_INSTRUCTIONS, portInstructions());
});

test('upgrade follows the upgrade it starts through GET /api/upgrades/:id, and wait is asked again from its cursor', () => {
  const upgrade = tool('upgrade').task;
  assert.equal(upgrade?.kind, 'follow');
  assert.deepEqual(upgrade.kind === 'follow' ? [upgrade.read, upgrade.path, upgrade.pathKey] : [], [
    'upgrades.upgradeOf',
    '/api/upgrades/:id',
    'id',
  ]);
  assert.deepEqual(tool('wait').task, {
    kind: 'again',
    cursor: 'cursor',
    from: 'from',
    until: { key: 'ended', value: 'matched' },
    check: { key: 'dryRun', value: 'All' },
  });
  assert.equal(tool('record').task, null, 'a link that says no task has none');
});

test("REFUSED: a link's task the port could not answer: a follow of a POST, a stream or a read of no id; an again with no from, or whose check its query lacks", () => {
  const entry = { name: 'probe', usage: '', help: ['a probe'], class: 'read' as const };
  const follow = { kind: 'follow', idKey: 'id', phaseKey: 'phase', sinceKey: 'startedAt', succeeded: ['succeeded'], failed: [] } as const;
  for (const read of ['upgrades.start', 'upgrades.output', 'server.server'] as const)
    assert.throws(
      () => portTools([], [{ ...entry, served: [{ endpoint: 'upgrades.start', task: { ...follow, read } }] }], Api),
      Error,
      read,
    );
  const again = {
    kind: 'again',
    cursor: 'cursor',
    until: { key: 'ended', value: 'matched' },
    check: { key: 'dryRun', value: 'All' },
  } as const;
  const unchecked = { ...again, from: 'from', check: { key: 'preview', value: 'All' } } as const;
  assert.throws(() => portTools([], [{ ...entry, served: [{ endpoint: 'server.wait', task: unchecked }] }], Api), Error);
  assert.throws(() => portTools([], [{ ...entry, served: [{ endpoint: 'server.wait', task: { ...again, from: 'since' } }] }], Api), Error);
  assert.throws(
    () => portTools([], [{ ...entry, served: [{ endpoint: 'upgrades.start', task: { ...again, from: 'from' } }] }], Api),
    Error,
  );
  assert.doesNotThrow(() => portTools([], [{ ...entry, served: [{ endpoint: 'server.wait', task: { ...again, from: 'from' } }] }], Api));
});

/** An api of one read whose query already takes the key the port keeps for a long answer's parts. */
const TAKEN = HttpApi.make('taken').add(
  HttpApiGroup.make('probe').add(
    HttpApiEndpoint.get('part', '/api/probe/part', {
      query: Schema.Struct({ answerPart: Schema.optional(Schema.String) }),
      success: Schema.Struct({}),
    }).annotate(OpenApi.Description, 'A probe.'),
  ),
);

test('REFUSED: a read whose endpoint already takes answerPart, which the port keeps for a long answer', () => {
  const entry = { name: 'part', usage: '', help: ['a probe'], class: 'read' as const };
  assert.throws(() => portTools([], [{ ...entry, served: [{ endpoint: 'probe.part' as ApiEndpointName }] }], TAKEN), /answerPart/);
});

test('every read of text and every write with a dry run lists answerPart, and no other write and no file read does', () => {
  const lists = (t: (typeof TOOLS)[number]) => 'answerPart' in t.inputSchema.properties;
  const reads = TOOLS.filter(lists);
  assert.ok(
    reads.some((t) => t.kind === 'general' && t.name === 'get'),
    'get lists it',
  );
  assert.ok(
    reads.some((t) => t.name === 'workflows_step'),
    'workflows_step lists it',
  );
  for (const t of TOOLS) {
    if (t.method !== 'GET') assert.equal(lists(t), 'dryRun' in t.inputSchema.properties, `${t.name}: a part is of its dry run alone`);
    if (t.kind === 'link' && (t.endpoint === 'steps.file' || t.endpoint === 'files.content'))
      assert.ok(!lists(t), `${t.name} hands over a file`);
  }
});
