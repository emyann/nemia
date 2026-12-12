/**
 * The Workflow (`src/workflow.ts`): a workflow and a page of them as the Api's endpoints answer them, every key kept; its graph typed,
 * every node with its kind, its nodes always there; its origin one of the four words; and the write bodies the Api takes.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { Schema } from 'effect';
import { API_VERSION, DEFINITION_ORIGINS, EDGE_KINDS, GraphEdge, Workflow, WorkflowCreate, LISTED_WITHOUT } from 'objects';
import { answered, listedPage, taken } from './served.ts';

const step = {
  name: 'design',
  spec: { harness: 'claude', after: [], agent: 'architect', routes: null },
  body: 'Write the spec.',
  own: { keys: ['agent'], body: '' },
  hired: null,
  layers: null,
  mcp: [],
  output: {
    file: 'route.schema.json',
    schema: { type: 'object', properties: { title: { type: 'string' }, handsOver: { type: 'string' } }, required: ['title', 'handsOver'] },
    owners: {
      title: { by: 'agent', name: 'architect', file: 'architect.schema.json' },
      handsOver: { by: 'step', name: 'design', file: 'route.schema.json' },
    },
  },
};

const workflow = {
  apiVersion: API_VERSION,
  kind: 'Workflow',
  metadata: { name: 'dev', namespace: 'acme', creationTimestamp: '2026-11-05T00:00:00.000Z', resourceVersion: 'sha256:1' },
  spec: { description: 'An intent to main.', needs: [], body: null, nodes: [{ name: 'design', keys: { agent: 'architect' }, body: '' }] },
  status: {
    origin: 'factory',
    dir: '/store/factories/acme/tree/workflows/dev',
    graph: {
      roots: ['triage'],
      edges: [{ from: 'triage', to: 'design', kind: 'route', route: 'dev' }],
      nodes: [
        { name: 'triage', kind: 'condition', ends: ['drop'] },
        { name: 'design', kind: 'step' },
        { name: 'handoff', kind: 'workflow', workflow: 'dev' },
      ],
    },
    steps: [step],
    schemas: ['design.json'],
    sources: [{ path: 'WORKFLOW.md', text: '---\ndescription: An intent to main.\n---\n' }],
    settings: { lightMemoryRequest: { type: 'string', description: 'The memory a light step asks.', default: '1Gi' } },
    folderTeam: false,
    error: null,
    unfilled: null,
  },
} as const;

const shadowed = { ...workflow, status: { ...workflow.status, origin: 'user', shadowedBy: 'repo' } };

test("the Api's get answers a workflow and its list a page of them, every key kept, absent keys left absent; another kind refused", () => {
  assert.deepEqual(answered('workflows', 'get', workflow), workflow);
  assert.deepEqual(answered('workflows', 'get', shadowed), shadowed);
  const page = { apiVersion: API_VERSION, kind: 'WorkflowList', metadata: {}, items: [workflow, shadowed] };
  assert.deepEqual(answered('workflows', 'list', page), listedPage(LISTED_WITHOUT.Workflow, page));
  assert.equal(answered('workflows', 'get', { ...workflow, kind: 'Agent' }), undefined);
  assert.equal(answered('workflows', 'list', { ...page, kind: 'AgentList' }), undefined);
});

test("a workflow's spec holds its description, needs and body, and neither it nor its status holds a README, a README body or a description or needs of the status", () => {
  const spec = Object.keys(Workflow.fields.spec.fields);
  for (const key of ['description', 'needs', 'body']) assert.ok(spec.includes(key), `spec.${key}`);
  assert.equal(spec.includes('readme'), false, 'spec.readme');
  const status = Object.keys(Workflow.fields.status.fields);
  for (const key of ['readmeBody', 'description', 'needs']) assert.equal(status.includes(key), false, `status.${key}`);
});

test('REFUSED: a node without its kind, a kind outside the words, a graph without nodes, an origin outside the four words', () => {
  const graph = workflow.status.graph;
  const withGraph = (g: unknown) => ({ ...workflow, status: { ...workflow.status, graph: g } });
  const decode = Schema.decodeUnknownSync(Workflow);
  assert.throws(() => decode(withGraph({ ...graph, nodes: [{ name: 'design' }] })), 'a node says its kind');
  assert.throws(() => decode(withGraph({ ...graph, nodes: [{ name: 'design', kind: 'gate' }] })), 'a kind is one of NODE_KINDS');
  assert.throws(() => decode(withGraph({ roots: graph.roots, edges: graph.edges })), "a workflow's graph always has its nodes");
  assert.throws(() => decode({ ...workflow, status: { ...workflow.status, origin: 'tree' } }), 'the tree is the origin `factory`');
  assert.deepEqual(DEFINITION_ORIGINS, ['factory', 'repo', 'user', 'builtin']);
});

test('every edge kind of EDGE_KINDS is one GraphEdge reads, and no other', () => {
  const edge = (kind: string) => ({ from: 'a', to: 'b', kind, rounds: 2, route: 'r', thing: 't' });
  for (const kind of EDGE_KINDS) assert.doesNotThrow(() => Schema.decodeUnknownSync(GraphEdge)(edge(kind)), kind);
  assert.throws(() => Schema.decodeUnknownSync(GraphEdge)(edge('gate')));
});

test('the write bodies: a whole spec with the version it was read at, and a create of one step by its name', () => {
  const write = { metadata: { resourceVersion: 'sha256:1' }, spec: workflow.spec, schemas: [{ file: 'design.json', text: '{}' }] };
  assert.deepEqual(taken('workflows', 'replace', write), write);
  const create = { metadata: { name: 'mine' }, spec: { nodes: [{ name: 'only', keys: { harness: 'claude' }, body: 'Do it.' }] } };
  assert.deepEqual(taken('workflows', 'create', create), create);
  assert.throws(() => Schema.decodeUnknownSync(WorkflowCreate)({ spec: create.spec }), 'a create names its workflow');
  assert.equal(taken('workflows', 'create', write), undefined, 'a whole write is no create');
});

test("a spec carries the folder's other text files, each a path and its text; a file without its text refused", () => {
  const spec = { ...workflow.spec, files: [{ path: 'check.ts', text: 'export {};\n' }] };
  const write = { metadata: { resourceVersion: 'sha256:1' }, spec };
  assert.deepEqual(taken('workflows', 'replace', write), write);
  assert.deepEqual(answered('workflows', 'get', { ...workflow, spec }), { ...workflow, spec });
  const decode = Schema.decodeUnknownSync(Workflow);
  assert.throws(() => decode({ ...workflow, spec: { ...workflow.spec, files: [{ path: 'check.ts' }] } }), 'a file carries its text');
  assert.equal(taken('workflows', 'replace', { ...write, spec: { ...spec, files: [{ path: 1, text: '' }] } }), undefined);
});

test("a status serves each step's output with who declares each field, the folder's markdown and its settings; a declarer, a setting type or a source without its text refused", () => {
  const decode = Schema.decodeUnknownSync(Workflow);
  const withStatus = (status: object) => ({ ...workflow, status: { ...workflow.status, ...status } });
  const output = step.output;
  assert.doesNotThrow(() => decode(withStatus({ steps: [{ ...step, output: null }] })), 'a step that declares none');
  const owner = (by: string) => ({ ...output, owners: { ...output.owners, title: { by, name: 'x', file: 'x.json' } } });
  assert.throws(() => decode(withStatus({ steps: [{ ...step, output: owner('person') }] })), 'a declarer is the agent or the step');
  assert.throws(
    () => decode(withStatus({ settings: { when: { type: 'date', description: 'When.' } } })),
    'a setting type is one of SETTING_TYPES',
  );
  assert.throws(() => decode(withStatus({ sources: [{ path: 'WORKFLOW.md' }] })), 'a source holds its text');
});
