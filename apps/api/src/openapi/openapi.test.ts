/**
 * The objects' OpenAPI 3.1 document on its route, `OpenApi.fromApi(Api)`: an OpenAPI 3.1.0 document whose `components.schemas` hold
 * `Run`, which imports back through Effect's own JSON Schema into a Schema that decodes the object the package builds of a run — the
 * route a client generator of the board's mirror rests on — and each of KINDS its get path and its component, each kind's List, the
 * builtin servers and a factory's commands.
 */
import { root } from '../../test/harness.ts';
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect, JsonSchema, Schema, SchemaRepresentation } from 'effect';
import { testEngine } from 'agent-runtime/testing';
import { keepSteps, plantRun, runsNow, testPlace } from 'agent-orchestrator/testing';
import { runObject } from 'agent-orchestrator';
import { OpenApi } from 'effect/http-api';
import { Api, KINDS } from 'objects';
import { appOver, beforeEachTest, eachTest, engineFor, runOver } from '../../test/placed.ts';
import { EQUIVALENTS_HEADING, NO_EQUIVALENT, NO_TOOL } from './openapi.ts';

const stand = eachTest(testPlace);
const standIn = eachTest(testEngine);
const engine = () => engineFor(standIn());
const app = eachTest(() => appOver(standIn(), stand()));
const runWith = runOver(() => stand().layer);

const R = 'r-openapi';
fs.mkdirSync(path.join(root, 'runs'), { recursive: true });
plantRun(
  root,
  R,
  JSON.stringify({
    id: R,
    repo: '/code/app',
    workspace: '/code/app',
    baseRef: 'abc123',
    branch: 'main',
    isolate: true,
    brief: 'The document',
    workflowDir: path.join(root, 'no-such-workflow'),
    createdAt: '2026-11-02T06:00:00.000Z',
    stepsFiles: keepSteps(root, [
      { name: 'design', after: [], produces: 'spec', body: 'Design it.', harness: 'claude' },
      { name: 'implement', after: ['design'], consumes: ['spec'], body: 'Implement it.', harness: 'claude' },
    ]),
    steps: { design: { taskId: 't-design' } },
  }),
);
beforeEachTest(() => {
  Effect.runSync(engine().file({ id: 't-design', brief: 'Do it.', cwd: '/code/app', harness: 'claude' }));
  standIn().settle('t-design', 'succeeded', {
    exitCode: 0,
    closeout: { outcome: 'done', summary: 'Designed it.', needs: null, artifacts: [] },
  });
});

/** The schema of a read that answers the component `name`, or a `PartialAnswer` where `keys` are asked. */
const narrowable = (name: string) => ({
  anyOf: [{ $ref: '#/components/schemas/PartialAnswer' }, { $ref: `#/components/schemas/${name}` }],
});

test('the OpenAPI document is 3.1.0, defines `Run`, and imports back into a Schema that decodes a run object', async () => {
  const res = await app().request('/openapi/v3/nemia/v1');
  assert.equal(res.status, 200);
  const doc = (await res.json()) as {
    openapi: string;
    paths: Record<string, unknown>;
    components: { schemas: Record<string, JsonSchema.JsonSchema> };
  };
  assert.equal(doc.openapi, '3.1.0');
  assert.ok(doc.components.schemas.Run, 'the document defines Run');
  assert.ok(doc.paths['/api/runs/{runId}/steps/{step}'], "it names the step's route");
  assert.deepEqual(
    (doc.paths['/api/runs/{name}'] as { get?: { responses: Record<string, { content: unknown }> } } | undefined)?.get?.responses['200']
      ?.content,
    { 'application/json': { schema: narrowable('Run') } },
    "the run's own path answers the run object, or the keys of it asked alone",
  );
  const back = SchemaRepresentation.fromJsonSchemaDocument(
    JsonSchema.fromSchemaOpenApi3_1({ $ref: '#/components/schemas/Run', $defs: doc.components.schemas }),
  ) as Schema.Decoder<unknown>;
  const object = await runWith(engine(), runObject(runsNow(root).runs.read(R), { memo: { said: new Map() } }));
  assert.ok(!('unjudged' in object), 'the run is judged');
  assert.deepEqual(Schema.decodeUnknownSync(back)(object), object, "the imported Schema decodes the package's object of the run");
  assert.ok(
    object.status.graph.edges.some((e) => e.kind === 'consumes'),
    'the object carries the `consumes` edge the record declares',
  );
  assert.equal(Schema.decodeUnknownResult(back)({ ...object, kind: 'Step' })._tag, 'Failure', 'the imported Schema keeps the kind closed');
});

test('the document is the one Effect writes of the Api, and holds, for each of KINDS, its get path and its component', async () => {
  const doc = (await (await app().request('/openapi/v3/nemia/v1')).json()) as {
    paths: Record<string, { get?: unknown; post?: unknown; put?: unknown }>;
    components: { schemas: Record<string, unknown> };
  };
  const unworded = (document: unknown) => {
    const copy = structuredClone(document) as { paths: Record<string, Record<string, { summary?: string; description?: string }>> };
    for (const item of Object.values(copy.paths))
      for (const op of Object.values(item)) {
        delete op.summary;
        delete op.description;
      }
    return copy;
  };
  assert.deepEqual(
    unworded(doc),
    unworded(JSON.parse(JSON.stringify(OpenApi.fromApi(Api)))),
    'the document is OpenApi.fromApi(Api), as JSON, but for what each operation is said as',
  );
  const GET_PATHS = {
    Run: '/api/runs/{name}',
    Card: '/api/namespaces/{namespace}/cards/{name}',
    Factory: '/api/factories/{name}',
    McpServer: '/api/namespaces/{namespace}/mcpservers/{name}',
    Schedule: '/api/namespaces/{namespace}/schedules/{name}',
    Trigger: '/api/namespaces/{namespace}/triggers/{name}',
    Hire: '/api/namespaces/{namespace}/hires/{name}',
    Volume: '/api/namespaces/{namespace}/volumes/{name}',
    Product: '/api/namespaces/{namespace}/products/{name}',
    Program: '/api/namespaces/{namespace}/programs/{name}',
    Workflow: '/api/namespaces/{namespace}/workflows/{name}',
    Agent: '/api/namespaces/{namespace}/agents/{name}',
    Skill: '/api/namespaces/{namespace}/skills/{name}',
    Template: '/api/templates/{name}',
    AddOn: '/api/addons/{name}',
    Place: '/api/places/{name}',
    Subscription: '/api/subscriptions/{name}',
    Event: '/api/events/{name}',
    UngrantedCall: '/api/ungrantedcalls/{name}',
    User: '/api/users/{name}',
    Proposal: '/api/namespaces/{namespace}/proposals/{name}',
    Role: '/api/namespaces/{namespace}/roles/{name}',
    ClusterRole: '/api/clusterroles/{name}',
    RoleBinding: '/api/namespaces/{namespace}/rolebindings/{name}',
    ClusterRoleBinding: '/api/clusterrolebindings/{name}',
    Catalog: '/api/catalogs/{name}',
    LibraryAdd: '/api/namespaces/{namespace}/libraryadds/{name}',
    Secret: '/api/namespaces/{namespace}/secrets/{name}',
    SkillUse: '/api/namespaces/{namespace}/skilluses/{name}',
  } as const;
  for (const kind of KINDS) {
    assert.ok(doc.paths[GET_PATHS[kind]]?.get, `${kind} is got at ${GET_PATHS[kind]}`);
    assert.ok(doc.components.schemas[kind], `${kind} is a component`);
  }
  assert.ok(doc.paths['/api/cards']?.get, 'the cards are listed across namespaces');
  assert.ok(doc.paths['/api/namespaces/{namespace}/cards']?.get, 'and in one');
  assert.ok(doc.paths['/api/namespaces/{namespace}/cards/{name}']?.put, 'a card is written whole');
  assert.ok(doc.paths['/api/cards/{name}']?.get, 'and read by its name in any namespace');
  assert.ok(doc.components.schemas['CardList'], 'CardList is a component');
  for (const kind of ['Factory', 'McpServer', 'Schedule', 'Hire', 'Volume', 'Workflow', 'Agent', 'Skill', 'Proposal'])
    assert.ok(doc.components.schemas[`${kind}List`], `${kind}List is a component`);
  assert.ok(doc.paths['/api/factories']?.get, 'the factories are listed, cluster-scoped');
  for (const plural of [
    'mcpservers',
    'schedules',
    'triggers',
    'hires',
    'volumes',
    'programs',
    'workflows',
    'agents',
    'skills',
    'proposals',
  ])
    assert.ok(doc.paths[`/api/namespaces/{namespace}/${plural}`]?.get, `the ${plural} are listed in a factory's namespace`);
  for (const plural of ['mcpservers', 'workflows', 'agents', 'skills'])
    assert.ok(doc.paths[`/api/${plural}`]?.get, `the store's library of ${plural} is listed, in no namespace`);
  assert.equal(doc.paths['/api/builtin/mcpservers'], undefined, "Nemia's builtin servers are the library's, at /api/mcpservers");
  assert.ok(doc.paths['/api/agents/{name}/try']?.post, 'an agent of the library is tried');
  assert.ok(doc.paths['/api/namespaces/{namespace}/agents/{name}/card']?.get, 'and its card read');
  assert.ok(doc.paths['/api/skills/{name}/copy']?.post, 'a builtin skill is copied');
  assert.ok(doc.paths['/api/namespaces/{namespace}/proposals']?.post, 'a proposal is filed');
  assert.ok(doc.paths['/api/namespaces/{namespace}/proposals/{name}/approve']?.post, 'and approved');
  assert.ok(doc.paths['/api/namespaces/{namespace}/proposals/{name}/decline']?.post, 'or declined');
  assert.ok(doc.paths['/api/namespaces/{namespace}/skills/{name}/files']?.get, "and a skill's files listed");
  assert.ok(doc.paths['/api/factorycommands']?.get, "every factory's command lines are got in one read");
  assert.ok(doc.paths['/api/factories/{name}/commands']?.get, "a factory's command lines are got");
  assert.ok(doc.components.schemas['FactoryCommands'], 'FactoryCommands is a component');
  assert.match(JSON.stringify(doc.paths['/api']?.get), /APIResourceList/, 'GET /api is discovery, answering the APIResourceList');
  assert.ok(doc.components.schemas['APIResourceList'], 'APIResourceList is a component');
  assert.match(JSON.stringify(doc.paths['/api/cards']?.get), /"name":"watch"/, 'a list takes `watch`');
});

test('each operation is named by its id, says what it does in its own words, and under them its CLI and MCP equivalents', async () => {
  type Said = { operationId?: string; summary?: string; description?: string };
  const doc = (await (await app().request('/openapi/v3/nemia/v1')).json()) as { paths: Record<string, Record<string, Said>> };
  const bare = OpenApi.fromApi(Api) as unknown as { paths: Record<string, Record<string, Said>> };
  const byId = (document: { paths: Record<string, Record<string, Said>> }) =>
    new Map(Object.values(document.paths).flatMap((item) => Object.values(item).map((op) => [op.operationId ?? '?', op] as const)));
  const ops = byId(doc);
  const own = byId(bare);
  assert.ok(ops.size > 100, 'the document holds every operation');
  for (const [id, op] of ops) {
    assert.equal(op.summary, id, `${id} is named by its id, never a command's line`);
    const words = own.get(id)?.description ?? '';
    assert.ok(words.length > 0 && op.description?.startsWith(words), `${id} opens on what the endpoint says of itself`);
    assert.ok(op.description?.includes(EQUIVALENTS_HEADING), `${id} has its CLI and MCP section`);
  }
  const section = (id: string) => ops.get(id)?.description?.split(EQUIVALENTS_HEADING)[1] ?? '';
  assert.ok(section('runs.record').includes('`nemia record'), 'a command that links the endpoint is named');
  assert.ok(section('runs.record').includes('`record`'), 'with its tool on the MCP port');
  assert.ok(section('runs.record').includes('an agent reads it'), 'and who answers for it when an agent calls it');
  assert.equal(section('runs.listAll').trim(), NO_EQUIVALENT, 'a list the general get reads, no command linking it, says so');
  assert.equal(section('factories.listAll').trim(), NO_EQUIVALENT, 'the factories list is read by the general get, no command linking it');
  assert.ok(section('runs.unhold').includes('`nemia hold'), "a command's second tool names the command");
  assert.ok(section('runs.unhold').includes('`unhold`'), 'and the tool it is');
  assert.ok(!section('runs.hold').includes('`unhold`'), 'and only on its own endpoint');
  assert.ok(section('factories.export').includes('`nemia factory move'), 'a command whose link is no tool is named all the same');
  assert.ok(section('factories.export').includes(`**MCP tool** ${NO_TOOL}`), 'with no tool in its place');
  assert.ok(
    section('catalogs.put').includes('**MCP tool** `apply`'),
    'an endpoint a command reaches through a general tool names that tool',
  );
  assert.equal(section('runs.list').trim(), NO_EQUIVALENT, 'an endpoint no command links says so, in one line');
});

test("the card's labels are a POST whose body is a LabelEdit and whose answer a Labelled, and a run's labels an object of strings", async () => {
  type Op = {
    requestBody: { content: { 'application/json': { schema: unknown } } };
    responses: Record<string, { content: { 'application/json': { schema: unknown } } }>;
  };
  const doc = (await (await app().request('/openapi/v3/nemia/v1')).json()) as {
    paths: Record<string, { post?: Op }>;
    components: { schemas: Record<string, { properties?: Record<string, unknown> }> };
  };
  const post = doc.paths['/api/namespaces/{namespace}/cards/{name}/labels']?.post;
  assert.ok(post, "a card's labels are written with POST");
  assert.deepEqual(post.requestBody.content['application/json'].schema, { $ref: '#/components/schemas/LabelEdit' }, 'sent a LabelEdit');
  assert.deepEqual(
    post.responses['200']?.content['application/json'].schema,
    { $ref: '#/components/schemas/Labelled' },
    'answers a Labelled',
  );
  const { description: said, ...labels } = (doc.components.schemas['RunMetadata']?.properties?.['labels'] ?? {}) as {
    description?: string;
  };
  assert.deepEqual(
    labels,
    { type: 'object', additionalProperties: { type: 'string' } },
    "a run's labels are a map of strings, the one index of extra keys the document allows",
  );
  assert.ok(typeof said === 'string' && said.length > 0, 'and the field says what it is, for a client that reads the schema alone');
});

/** Each of the run's named actions in the document: its method on its path, the status it answers, and the component its body is. */
const RUN_ACTIONS = [
  ['post', '/api/namespaces/{namespace}/runs', '201', 'RunStart'],
  ['delete', '/api/namespaces/{namespace}/runs/{name}', '200', null],
  ['post', '/api/namespaces/{namespace}/runs/{name}/refresh', '202', 'RunRefresh'],
  ['post', '/api/namespaces/{namespace}/runs/{name}/prune', '200', 'RunPrune'],
  ['post', '/api/namespaces/{namespace}/runs/{name}/labels', '200', 'LabelEdit'],
  ['post', '/api/namespaces/{namespace}/runs/{name}/hold', '200', 'RunHold'],
  ['delete', '/api/namespaces/{namespace}/runs/{name}/hold', '200', null],
  ['post', '/api/namespaces/{namespace}/runs/{name}/cancel', '200', null],
  ['post', '/api/namespaces/{namespace}/runs/{name}/steps/{step}/retry', '202', 'RunRetry'],
  ['post', '/api/namespaces/{namespace}/runs/{name}/steps/{step}/approve', '202', 'RunApprove'],
  ['post', '/api/namespaces/{namespace}/runs/{name}/steps/{step}/say', '202', 'RunSay'],
] as const;

test("the document holds the RunList, a run in its namespace, and each of the run's named actions with its body and its refusals", async () => {
  type Op = {
    requestBody?: { content: { 'application/json': { schema: unknown } } };
    responses: Record<string, { content?: { 'application/json': { schema: unknown } } }>;
  };
  const doc = (await (await app().request('/openapi/v3/nemia/v1')).json()) as {
    paths: Record<string, Partial<Record<'get' | 'post' | 'delete', Op>>>;
    components: { schemas: Record<string, unknown> };
  };
  assert.ok(doc.components.schemas['RunList'], 'RunList is a component');
  for (const path of ['/api/runs', '/api/namespaces/{namespace}/runs']) {
    const listed = doc.paths[path]?.get?.responses['200']?.content?.['application/json'].schema as
      | { anyOf?: { $ref?: string; properties?: { kind?: { enum?: unknown } } }[] }
      | undefined;
    assert.deepEqual(listed?.anyOf?.[0], { $ref: '#/components/schemas/RunList' }, `${path} answers a RunList`);
    assert.deepEqual(listed?.anyOf?.[1]?.properties?.kind?.enum, ['Table'], `${path} answers a Table where one is asked`);
  }
  const inNamespace = doc.paths['/api/namespaces/{namespace}/runs/{name}']?.get?.responses['200']?.content?.['application/json'].schema;
  assert.deepEqual(inNamespace, narrowable('Run'), 'the same components as /api/runs/{name} answers');
  for (const [method, path, status, body] of RUN_ACTIONS) {
    const op = doc.paths[path]?.[method];
    assert.ok(op, `${method.toUpperCase()} ${path} is in the document`);
    assert.ok(op.responses[status], `${method.toUpperCase()} ${path} answers ${status}`);
    for (const refused of ['400', '404', '409', '422', '502'])
      assert.ok(op.responses[refused], `${method.toUpperCase()} ${path} says its ${refused}`);
    if (body === null) assert.equal(op.requestBody, undefined, `${method.toUpperCase()} ${path} takes no body`);
    else {
      assert.deepEqual(op.requestBody?.content['application/json'].schema, { $ref: `#/components/schemas/${body}` }, `sent a ${body}`);
      assert.ok(doc.components.schemas[body], `${body} is a component`);
    }
  }
});

/** The components a read answers whole, or narrowed by its `keys`. */
const NARROWED: ReadonlySet<string> = new Set(['Run', 'StepRead']);

/** The component each read of a run and of its steps answers with, by its endpoint's group and name. */
const ANSWERS = {
  'runs.show': 'Run',
  'runs.record': 'RunRecordRead',
  'steps.step': 'StepRead',
  'steps.transcript': 'StepTranscript',
} as const;

test("each read of a run's path names its answer's component, which imports back and decodes what the route answers", async () => {
  const doc = (await (await app().request('/openapi/v3/nemia/v1')).json()) as {
    paths: Record<string, { get?: { operationId: string; responses: Record<string, { content?: unknown }> } }>;
    components: { schemas: Record<string, JsonSchema.JsonSchema> };
  };
  const asked = { name: R, runId: R, step: 'design', try: '1' };
  for (const [operation, name] of Object.entries(ANSWERS)) {
    const found = Object.entries(doc.paths).find(([, { get }]) => get?.operationId === operation);
    assert.ok(found, `the document has ${operation}`);
    const [path, { get }] = found;
    assert.deepEqual(
      get?.responses['200']?.content,
      { 'application/json': { schema: NARROWED.has(name) ? narrowable(name) : { $ref: `#/components/schemas/${name}` } } },
      `${path} answers ${name}`,
    );
    const back = SchemaRepresentation.fromJsonSchemaDocument(
      JsonSchema.fromSchemaOpenApi3_1({ $ref: `#/components/schemas/${name}`, $defs: doc.components.schemas }),
    ) as Schema.Decoder<unknown>;
    const res = await app().request(path.replace(/\{(\w+)\}/g, (_, key: keyof typeof asked) => asked[key]));
    assert.equal(res.status, 200, `${path} answers the fixture run`);
    const body: unknown = await res.json();
    assert.deepEqual(Schema.decodeUnknownSync(back)(body), body, `${name}, imported back, decodes what ${path} answers`);
  }
});
