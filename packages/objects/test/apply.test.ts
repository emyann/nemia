/**
 * What apply plans for each kind (`applyPlanOf`) and what an object sent reads as (`applyReadOf`): the endpoint a kind's write goes to,
 * with every parameter of its path and a body that endpoint takes; the endpoint that makes a definition; a card's `queued`; each reason an
 * object is not read; and that a list's copy is known for one. What is done with an object, and which one is whole, is proved by
 * `contracts/apply.contract.ts`, not restated here.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import {
  Api,
  APPLY_RULES,
  type ApplyObject,
  applyPlanOf,
  applyReadOf,
  asListed,
  KINDS,
  type Kind,
  kindRoutesOf,
  RESOURCE_PLURALS,
} from 'objects';
import { taken } from './served.ts';

/** The resource of each kind, as discovery lists it. */
const ROUTES = kindRoutesOf(Api, Object.values(RESOURCE_PLURALS));
const RESOURCES = KINDS.map((kind) => ({
  name: RESOURCE_PLURALS[kind],
  singularName: kind.toLowerCase(),
  namespaced: ROUTES.some((r) => r.plural === RESOURCE_PLURALS[kind] && r.namespaced),
  kind,
  verbs: [],
}));

const reviewer = { kind: 'User', name: 'scribe' } as const;

/** A local MCP server, as an add holds its copy. */
const FILES = {
  type: 'stdio',
  package: { registryType: 'npm', identifier: '@acme/files-server', version: '1.2.3' },
  args: ['--read-only'],
};

/** A spec served and the same with one change, of each kind apply writes. */
const CHANGES: { readonly [K in Kind]?: readonly [served: object, sent: object] } = {
  Card: [{ body: 'An idea.' }, { body: 'An idea.', from: ['r-1'] }],
  Factory: [
    { hires: {}, volumes: [] },
    { hires: { 'dev.build': 'scribe' }, volumes: [] },
  ],
  McpServer: [
    { type: 'http', url: 'https://example.com/a' },
    { type: 'http', url: 'https://example.com/b' },
  ],
  Schedule: [
    { cron: '0 9 * * *', brief: 'Look.' },
    { cron: '0 8 * * *', brief: 'Look.' },
  ],
  Trigger: [
    { when: { kind: 'cards', labelSelector: 'a=b' }, target: { kind: 'Workflow', name: 'dev' } },
    { when: { kind: 'cards', labelSelector: 'a=c' }, target: { kind: 'Workflow', name: 'dev' } },
  ],
  Hire: [
    { workflow: 'dev', step: 'build' },
    { workflow: 'dev', step: 'build', agent: 'scribe' },
  ],
  LibraryAdd: [
    { kind: 'McpServer', name: 'files' },
    { kind: 'McpServer', name: 'files', server: FILES },
  ],
  SkillUse: [{ gets: 'named' }, { gets: 'every-run' }],
  Volume: [
    { path: '/srv/a', readOnly: true },
    { path: '/srv/a', readOnly: false },
  ],
  Workflow: [
    { description: 'Tidy.', nodes: [] },
    { description: 'Tidy it.', nodes: [] },
  ],
  Agent: [
    { description: 'A.', instructions: 'Do.' },
    { description: 'A.', instructions: 'Do it.' },
  ],
  Skill: [
    { description: 'S.', body: 'Do.' },
    { description: 'S.', body: 'Do it.' },
  ],
  Subscription: [
    { task: 't-1', selectors: ['a=b'], digestEvery: 10 },
    { task: 't-1', selectors: ['a=b'], digestEvery: 20, scope: { agent: 'scribe' } },
  ],
  Role: [{ rules: [] }, { rules: [{ resources: ['runs'], resourceNames: [], verbs: ['get'] }] }],
  ClusterRole: [{ rules: [] }, { rules: [{ resources: ['runs'], resourceNames: [], verbs: ['get'] }] }],
  RoleBinding: [
    { roleRef: { kind: 'Role', name: 'r' }, subjects: [] },
    { roleRef: { kind: 'Role', name: 'r' }, subjects: [reviewer] },
  ],
  ClusterRoleBinding: [
    { roleRef: { kind: 'ClusterRole', name: 'r' }, subjects: [] },
    { roleRef: { kind: 'ClusterRole', name: 'r' }, subjects: [reviewer] },
  ],
  Catalog: [
    { source: '/srv/c', trust: 'trusted' },
    { source: '/srv/c', trust: 'official' },
  ],
};

/** An object of `kind` named `x`, in the namespace `f` where its kind has one. */
const objectOf = (kind: Kind, spec: object, metadata: object = {}) => ({
  apiVersion: 'nemia/v1',
  kind,
  metadata: { name: 'x', ...(RESOURCES.find((r) => r.kind === kind)?.namespaced === true ? { namespace: 'f' } : {}), ...metadata },
  spec,
});

/** `object` read as one apply writes, which it is. */
const readOf = (object: unknown) => {
  const read = applyReadOf(object, RESOURCES, undefined);
  assert.equal(read.kind, 'read', JSON.stringify(read));
  return (read as { read: ApplyObject }).read;
};

const PLAIN = { noTrust: false, dryRun: false };

/** The write planned for `object` beside the one served, and what it does. */
const plannedOf = (object: unknown, served: Parameters<typeof applyPlanOf>[1], options = PLAIN) => {
  const plan = applyPlanOf(readOf(object), served, options);
  if (plan.kind !== 'write') throw new Error(`a write is planned, not ${JSON.stringify(plan)}`);
  return { done: plan.done, endpoint: plan.write.endpoint, request: plan.write.request };
};

/** The parameters the path of `endpoint` names. */
const paramsOf = (endpoint: string) => {
  const [group, name] = endpoint.split('.');
  const endpoints: Record<string, { readonly path: string }> | undefined = Object.values(Api.groups).find(
    (g) => g.identifier === group,
  )?.endpoints;
  return [...(endpoints?.[name ?? '']?.path ?? '').matchAll(/:(\w+)/g)].map((m) => String(m[1]));
};

describe('a served object with one change plans a write its endpoint takes', () => {
  test('of every kind apply updates, and no other', () => {
    assert.deepEqual(Object.keys(CHANGES).sort(), KINDS.filter((kind) => APPLY_RULES[kind].update).sort());
  });
  for (const kind of KINDS) {
    const change = CHANGES[kind];
    if (change === undefined) continue;
    test(kind, () => {
      const [spec, sent] = change;
      const { metadata } = objectOf(kind, spec);
      const { done, endpoint, request } = plannedOf(objectOf(kind, sent), { metadata: { ...metadata, resourceVersion: '7' }, spec });
      assert.equal(done, 'configured');
      assert.deepEqual(Object.keys(request.params).sort(), paramsOf(endpoint).sort());
      const [group = '', name = ''] = endpoint.split('.');
      assert.deepEqual(taken(group, name, request.payload), JSON.parse(JSON.stringify(request.payload)));
    });
  }
});

test("an add's write carries the local server its manifest shows, and nothing where it shows none", () => {
  const sentOf = (spec: object) => plannedOf(objectOf('LibraryAdd', spec), null).request;
  const add = { kind: 'McpServer', name: 'files' };
  assert.deepEqual(sentOf({ ...add, server: FILES }), { params: { namespace: 'f', name: 'x' }, query: {}, payload: { server: FILES } });
  assert.deepEqual(sentOf(add), { params: { namespace: 'f', name: 'x' }, query: {}, payload: {} });
});

test('a missing definition is made by replaceLibrary in default and by create elsewhere, its dry run asked of each', () => {
  for (const kind of ['Workflow', 'Agent', 'Skill'] as const)
    for (const [namespace, name] of [
      ['default', 'replaceLibrary'],
      ['f', 'create'],
    ] as const) {
      const object = objectOf(kind, CHANGES[kind]?.[0] ?? {}, { namespace });
      const real = plannedOf(object, null);
      assert.deepEqual([real.done, real.endpoint, real.request.query], ['created', `${RESOURCE_PLURALS[kind]}.${name}`, {}]);
      assert.deepEqual(plannedOf(object, null, { noTrust: false, dryRun: true }).request.query, { dryRun: 'All' });
    }
});

test("a card sent without queued plans the served one, and one sent with another plans its own, which is the api's to refuse", () => {
  const served = { metadata: { namespace: 'f' }, spec: { body: 'An idea.', queued: '2026-11-01T10:00:00.000Z' } };
  const queued = (spec: object) => {
    const { request } = plannedOf(objectOf('Card', spec), served);
    return (request as { payload: { spec: { queued?: string } } }).payload.spec.queued;
  };
  assert.equal(queued({ body: 'Another.' }), '2026-11-01T10:00:00.000Z');
  assert.equal(queued({ body: 'An idea.', queued: '2026-12-01T10:00:00.000Z' }), '2026-12-01T10:00:00.000Z');
});

test('REFUSED: what is no object of nemia/v1 with a kind, a name and one namespace, each by its reason', () => {
  const card = objectOf('Card', {});
  for (const [reason, object] of [
    ['no-object', 'kind: Card'],
    ['no-object', [card]],
    ['version', { ...card, apiVersion: 'nemia.dev/v1alpha1' }],
    ['kind', { ...card, kind: 'Pod' }],
    ['name', { ...card, metadata: {} }],
    ['namespace', card],
  ] as const) {
    const read = applyReadOf(object, RESOURCES, 'other');
    assert.deepEqual([read.kind, read.kind === 'refused' ? read.reason : undefined], ['refused', reason]);
  }
});

test("REFUSED: an object as a list answers it, its status beside it, is partial; without its status it is a person's own, and written", () => {
  const spec = { description: 'A.', instructions: 'Do it.' };
  const served = { ...objectOf('Agent', spec), status: {} };
  const copy = asListed(served) as typeof served;
  const plan = applyPlanOf(readOf(copy), served, PLAIN);
  assert.deepEqual([plan.kind, plan.kind === 'refused' ? plan.reason : undefined], ['refused', 'partial']);
  const { status: _status, ...own } = copy;
  assert.equal(plannedOf(own, served).done, 'configured');
});
