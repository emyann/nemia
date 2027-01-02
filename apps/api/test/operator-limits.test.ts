/**
 * Someone who operates for the owner, signed in as a user bound to `admin`, over HTTP with a token of their own: each act `admin` does not
 * give is refused 403 `Ungranted`, at the field that asks it and with the command that hands its role over among the ways out, and writes
 * nothing; the same act is answered once the owner binds the role, and refused again once it is taken back. What the limits leave alone is
 * asked too: the approval of another's proposal that widens nothing, and the factory's rules. And that user hands itself none of the roles.
 * Statuses, reasons and fields are asserted, never a sentence.
 *
 * On the stand-ins: the runtime's test engine and the test place; each factory made from a template, its tree written by hand.
 */
import { PERSON_TOKEN, root, userToken } from './harness.ts';
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { testEngine } from 'agent-runtime/testing';
import { definitionsIndexed, plantFactory, testPlace } from 'agent-orchestrator/testing';
import type { Proposal } from 'objects';
import { scratch } from 'test-kit/scratch';
import { appOver, eachTest } from './placed.ts';

const stand = eachTest(testPlace);
const standIn = eachTest(testEngine);
const app = eachTest(() => appOver(standIn(), stand()));

/** The user who operates, bound to `admin` store-wide and to nothing else, and one bound to `edit`, who proposes. */
const OPERATOR = userToken('limits-operator', 'limits-operator', 'admin');
const WRITER = userToken('limits-writer', 'limits-writer', 'edit');

const send = (method: string, url: string, bearer: string, body?: unknown) =>
  app().request(url, {
    method,
    headers: { 'content-type': 'application/json', authorization: `Bearer ${bearer}` },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

/** What a refusal says: its status, each cause's reason and field, and the command lines of its ways out. */
const refusalOf = async (res: Response) => {
  const { details } = (await res.json()) as {
    details?: { causes?: { reason: string; field?: string }[]; remedies?: { acts?: { line: string }[] }[] };
  };
  return {
    status: res.status,
    causes: details?.causes?.map(({ reason, field }) => [reason, field]),
    lines: details?.remedies?.flatMap(({ acts }) => acts?.map(({ line }) => line) ?? []),
  };
};

/** The command that hands the operator `role` in `factory`, or in every one (null). */
const bindLine = (role: string, factory: string | null) =>
  `nemia bind ${role} limits-operator ${factory === null ? '--all-factories' : `--factory ${factory}`}`;

/** The refusal of an act in `factory` whose role is `role`, asked at `field`. */
const lacks = (factory: string, role: string, field: string) => ({
  status: 403,
  causes: [['Ungranted', field]],
  lines: [bindLine(role, factory)],
});

/** The factory `name` made from a template: one workflow `dev` with a step `plan`, and an instruction; its tree. */
async function planted(name: string) {
  const repo = path.join(root, `${name}-repo`);
  fs.mkdirSync(repo, { recursive: true });
  plantFactory(
    root,
    name,
    JSON.stringify({ volumes: [{ path: repo, readOnly: false }], template: { source: '/t/team', version: '0.1.0', params: {} } }),
  );
  const tree = path.join(root, 'factories', name, 'tree');
  const dev = path.join(tree, 'workflows', 'dev');
  fs.mkdirSync(dev, { recursive: true });
  fs.writeFileSync(path.join(tree, 'factory.json'), JSON.stringify({ workflows: ['dev'], hires: {} }));
  fs.writeFileSync(path.join(tree, 'NEMIA.md'), 'Ask me first.\n');
  fs.writeFileSync(path.join(dev, 'WORKFLOW.md'), '---\ndescription: Plan.\n---\n# dev\n');
  fs.writeFileSync(path.join(dev, 'plan.md'), '---\nkind: step\nplace: folder\nbudget: 5\n---\nPlan the change.\n');
  await definitionsIndexed(root);
  return tree;
}

/** The proposal `objects` make in `factory`, filed by `bearer`: its name. */
async function proposed(factory: string, bearer: string, objects: readonly unknown[]) {
  const made = await send('POST', `/api/namespaces/${factory}/proposals`, bearer, { title: 'A change', objects });
  assert.equal(made.status, 201, await made.clone().text());
  return ((await made.json()) as Proposal).metadata.name;
}

/** `dev` of `factory` as a proposal writes it, its plan step told `body`. */
async function planTold(factory: string, body: string) {
  const now = (await (await send('GET', `/api/namespaces/${factory}/workflows/dev`, PERSON_TOKEN)).json()) as {
    metadata: { resourceVersion?: string };
    spec: { nodes: { name: string }[] };
  };
  return {
    kind: 'Workflow',
    metadata: { name: 'dev', resourceVersion: now.metadata.resourceVersion },
    spec: { ...now.spec, nodes: now.spec.nodes.map((node) => ({ ...node, body })) },
  };
}

/** The Factory `factory` as a proposal writes its instruction. */
async function instructed(factory: string, instruction: string) {
  const now = (await (await send('GET', `/api/factories/${factory}`, PERSON_TOKEN)).json()) as { metadata: { resourceVersion?: string } };
  return { kind: 'Factory', metadata: { name: factory, resourceVersion: now.metadata.resourceVersion }, spec: { instruction } };
}

/** A binding of the ClusterRole `role` to the operator, or to nobody. */
const binding = (role: string, held: boolean) => ({
  roleRef: { kind: 'ClusterRole', name: role },
  subjects: held ? [{ kind: 'User', name: 'limits-operator' }] : [],
});

/** The owner hands the operator `role` in `factory`, or in every one (null), or takes it back. */
async function handed(factory: string | null, role: string, held = true) {
  const at = factory === null ? '/api/clusterrolebindings' : `/api/namespaces/${factory}/rolebindings`;
  const res = await send('PUT', `${at}/${role}`, PERSON_TOKEN, binding(role, held));
  assert.equal(res.status, 200, await res.clone().text());
}

const approved = (factory: string, name: string) => send('POST', `/api/namespaces/${factory}/proposals/${name}/approve`, OPERATOR, {});

const phaseOf = async (factory: string, name: string) =>
  ((await (await send('GET', `/api/namespaces/${factory}/proposals/${name}`, PERSON_TOKEN)).json()) as Proposal).status.phase;

/** The RoleBinding a proposal writes: `view` to an agent, which widens access and grants nothing the operator does not hold. */
const WIDENING = {
  kind: 'RoleBinding',
  verb: 'create',
  metadata: { name: 'readers' },
  spec: { roleRef: { kind: 'ClusterRole', name: 'view' }, subjects: [{ kind: 'Agent', name: 'implementer' }] },
};

describe('REFUSED 403 Ungranted to a user bound to admin, until the owner hands the role over, and again once it is taken back', () => {
  const approvals: readonly (readonly [
    row: string,
    factory: string,
    role: string,
    field: string,
    by: string,
    change: (factory: string, n: number) => Promise<unknown>,
  ])[] = [
    [
      'the approval of its own proposal',
      'limits-own',
      'own-proposals',
      'status.proposedBy',
      OPERATOR,
      (factory, n) => planTold(factory, `Plan it ${n}.\n`),
    ],
    [
      "the approval of another's proposal that widens access",
      'limits-wide',
      'wider-access',
      'status.widens',
      PERSON_TOKEN,
      async (_factory, n) => ({ ...WIDENING, metadata: { name: `readers-${n}` } }),
    ],
    [
      "the approval of another's proposal that writes the instruction",
      'limits-told',
      'factory-instruction',
      'spec.objects[0].spec.instruction',
      PERSON_TOKEN,
      (factory, n) => instructed(factory, `Ask me never ${n}.\n`),
    ],
  ];
  for (const [row, factory, role, field, by, change] of approvals)
    test(row, async () => {
      await planted(factory);
      const first = await proposed(factory, by, [await change(factory, 1)]);
      assert.deepEqual(await refusalOf(await approved(factory, first)), lacks(factory, role, field));
      assert.equal(await phaseOf(factory, first), 'waiting');
      await handed(factory, role);
      const answered = await approved(factory, first);
      assert.equal(((await answered.json()) as Proposal).status.phase, 'applied');
      await handed(factory, role, false);
      const second = await proposed(factory, by, [await change(factory, 2)]);
      assert.deepEqual(await refusalOf(await approved(factory, second)), lacks(factory, role, field));
    });

  for (const [row, factory, role, field, by, change] of approvals)
    test(`${row}, by one binding for every factory, one made after it included`, async () => {
      const [before, after] = [`${factory}-before`, `${factory}-after`];
      await planted(before);
      await handed(null, role);
      await planted(after);
      for (const at of [before, after]) {
        const answered = await approved(at, await proposed(at, by, [await change(at, 1)]));
        assert.equal(((await answered.json()) as Proposal).status.phase, 'applied', at);
      }
      await handed(null, role, false);
      for (const at of [before, after])
        assert.deepEqual(await refusalOf(await approved(at, await proposed(at, by, [await change(at, 2)]))), lacks(at, role, field));
    });

  test("a write of the factory's instruction, and of where it is kept, while the rules are written as before", async () => {
    const tree = await planted('limits-words');
    const words = (body: unknown) => send('PUT', '/api/factories/limits-words/words', OPERATOR, body);
    for (const body of [{ instruction: 'Ask me never.' }, { instruction: null }, { place: null }, { place: { store: true } }])
      assert.deepEqual(
        await refusalOf(await words(body)),
        lacks('limits-words', 'factory-instruction', 'spec.instruction'),
        JSON.stringify(body),
      );
    assert.equal(fs.readFileSync(path.join(tree, 'NEMIA.md'), 'utf8'), 'Ask me first.\n');
    assert.equal((await words({ rules: 'Be kind.' })).status, 200);
    await handed('limits-words', 'factory-instruction');
    assert.equal((await words({ instruction: 'Ask me on Mondays.' })).status, 200);
    assert.match(fs.readFileSync(path.join(tree, 'NEMIA.md'), 'utf8'), /Mondays/);
  });

  test('a label that vouches for a catalog, which a ClusterRoleBinding alone hands over, while adding it unreviewed is answered', async () => {
    const shelf = path.join(root, 'limits-shelf');
    fs.mkdirSync(shelf, { recursive: true });
    stand().world.repository(shelf, { 'skills/outline/SKILL.md': '---\nname: outline\ndescription: Outline it.\n---\nOutline.\n' });
    stand().world.commit(shelf, 'a skill');
    const add = (trust?: string) =>
      send('POST', '/api/catalogs', OPERATOR, { source: shelf, name: 'limits-shelf', ...(trust === undefined ? {} : { trust }) });
    const refused = { status: 403, causes: [['Ungranted', 'spec.trust']], lines: [bindLine('unvouched-code', null)] };
    assert.deepEqual(await refusalOf(await add('official')), refused);
    const added = await add();
    assert.equal(added.status, 201, await added.clone().text());
    const { spec } = (await added.json()) as { spec: object };
    const trust = () =>
      send('PUT', '/api/catalogs/limits-shelf', OPERATOR, { metadata: { name: 'limits-shelf' }, spec: { ...spec, trust: 'trusted' } });
    assert.deepEqual(await refusalOf(await trust()), refused);
    const handed = await send('PUT', '/api/clusterrolebindings/limits-vouches', PERSON_TOKEN, binding('unvouched-code', true));
    assert.equal(handed.status, 200);
    assert.equal((await trust()).status, 200);
    assert.equal((await send('DELETE', '/api/clusterrolebindings/limits-vouches', PERSON_TOKEN)).status, 200);
  });
});

/** A template of one workflow `dev` that declares `settings` and whose `NEMIA.md` is `instruction`: its folder. */
function templateOf(settings: object, instruction: string) {
  const source = path.join(scratch('limits-template-'), 'limits');
  fs.mkdirSync(source);
  fs.writeFileSync(
    path.join(source, 'nemia.yaml'),
    JSON.stringify({
      apiVersion: 'nemia.dev/v1alpha1',
      kind: 'FactoryTemplate',
      metadata: { name: 'limits', description: 'A team.' },
      spec: { version: '0.1.0', hires: { 'dev/plan': 'planner' }, settings },
    }),
  );
  const agent = { metadata: { name: 'planner' }, spec: { role: 'Planner', description: 'Plans.', harness: 'claude' } };
  for (const [file, text] of [
    ['workflows/dev/WORKFLOW.md', '---\ndescription: Plan.\n---\nPlan.\n'],
    ['workflows/dev/plan.md', '---\nkind: step\nplace: folder\n---\nPlan the change.\n'],
    ['agents/planner/agent.yaml', JSON.stringify({ apiVersion: 'nemia.dev/v1alpha1', kind: 'Agent', ...agent })],
    ['agents/planner/instructions.md', 'You plan.\n'],
  ] as const) {
    fs.mkdirSync(path.dirname(path.join(source, file)), { recursive: true });
    fs.writeFileSync(path.join(source, file), text);
  }
  fs.writeFileSync(path.join(source, 'NEMIA.md'), instruction);
  return source;
}

test('REFUSED 403 Ungranted: a whole write of the factory that changes a setting its instruction is written from, until the role is handed over', async () => {
  const words = { type: 'string', description: 'Who it asks.', default: 'me' };
  const source = templateOf({ asks: words }, 'Ask ${{ settings.asks }} first.\n');
  plantFactory(root, 'limits-set', JSON.stringify({ volumes: [], template: { source, version: '0.1.0', params: {} } }));
  const put = async (asks: string) => {
    const { spec } = (await (await send('GET', '/api/factories/limits-set', PERSON_TOKEN)).json()) as { spec: object };
    return send('PUT', '/api/factories/limits-set', OPERATOR, { metadata: { name: 'limits-set' }, spec: { ...spec, settings: { asks } } });
  };
  assert.deepEqual(await refusalOf(await put('nobody')), lacks('limits-set', 'factory-instruction', 'spec.settings'));
  await handed('limits-set', 'factory-instruction');
  const answered = await put('nobody');
  assert.equal(answered.status, 200, await answered.clone().text());
});

test('REFUSED 403 Ungranted: a first writable volume whose host sets a setting the instruction is written from, while one that leaves it as it reads is mounted', async () => {
  const follows = { type: 'boolean', description: 'Whether it lands on GitHub.', default: false, whenOrigin: 'github.com' };
  const source = templateOf({ github: follows }, 'On GitHub: ${{ settings.github }}.\n');
  plantFactory(root, 'limits-host', JSON.stringify({ volumes: [], template: { source, version: '0.1.0', params: {} } }));
  const at = (name: string) => `/api/namespaces/limits-host/volumes/${name}`;
  const cloned = (query = '') =>
    send('PUT', `${at('app')}${query}`, OPERATOR, {
      metadata: { name: 'app' },
      spec: { path: 'https://github.com/acme/app.git', readOnly: false },
    });
  const refused = lacks('limits-host', 'factory-instruction', 'spec.path');
  assert.deepEqual(await refusalOf(await cloned()), refused);
  assert.deepEqual(await refusalOf(await cloned('?dryRun=All')), refused);
  const served = async () =>
    ((await (await send('GET', '/api/factories/limits-host', PERSON_TOKEN)).json()) as { spec: { settings?: object } }).spec.settings;
  assert.deepEqual((await served()) ?? {}, {});
  await handed('limits-host', 'factory-instruction');
  const answered = await cloned('?dryRun=All');
  assert.equal(answered.status, 200, await answered.clone().text());
  await handed('limits-host', 'factory-instruction', false);
  const local = path.join(scratch('limits-local-'), 'limits-local');
  fs.mkdirSync(local);
  stand().world.repository(local, {});
  const mounted = await send('PUT', at('limits-local'), OPERATOR, {
    metadata: { name: 'limits-local' },
    spec: { path: local, readOnly: false },
  });
  assert.equal(mounted.status, 200, await mounted.clone().text());
  assert.deepEqual(await served(), { github: false });
});

test('REFUSED 403 Ungranted: the first repository of a factory made by hand, which its instruction is read in, taken off or made read-only, while a second is taken off', async () => {
  const elsewhere = scratch('limits-repos-');
  const repos = ['limits-first', 'limits-second'].map((name) => path.join(elsewhere, name));
  for (const repo of repos) fs.mkdirSync(repo, { recursive: true });
  plantFactory(root, 'limits-hand', JSON.stringify({ volumes: repos.map((at) => ({ path: at, readOnly: false })) }));
  const at = (name: string) => `/api/namespaces/limits-hand/volumes/${name}`;
  const refused = lacks('limits-hand', 'factory-instruction', 'spec.path');
  assert.deepEqual(await refusalOf(await send('DELETE', at('limits-first'), OPERATOR)), refused);
  assert.deepEqual(
    await refusalOf(
      await send('PUT', at('limits-first'), OPERATOR, { metadata: { name: 'limits-first' }, spec: { path: repos[0], readOnly: true } }),
    ),
    refused,
  );
  assert.equal((await send('DELETE', at('limits-second'), OPERATOR)).status, 200);
  await handed('limits-hand', 'factory-instruction');
  assert.equal((await send('DELETE', at('limits-first'), OPERATOR)).status, 200);
});

test('REFUSED 403 Ungranted: a rule that has an agent approve what the user who confirms it may not, until each role it hands on is theirs', async () => {
  await planted('limits-rule');
  const bind = { roleRef: { kind: 'ClusterRole', name: 'admin' }, subjects: [{ kind: 'Agent', name: 'nemia' }] };
  assert.equal((await send('PUT', '/api/namespaces/limits-rule/rolebindings/nemia', PERSON_TOKEN, bind)).status, 200);
  const rule = {
    id: 'all',
    answer: 'approve-proposal',
    factory: 'limits-rule',
    resources: ['workflows', 'factories'],
    resourceNames: [],
    verbs: ['update'],
    widens: true,
    proposedBy: [],
  };
  const proposing = await send('PUT', '/api/policy/nemia/proposal', OPERATOR, { words: JSON.stringify({ rules: [rule] }) });
  assert.equal(proposing.status, 200, await proposing.clone().text());
  const { proposed } = (await proposing.json()) as { proposed: { proposalRules: { words: string }[] } };
  const confirmed = () => send('PUT', '/api/policy/nemia/rules/all', OPERATOR, { words: proposed.proposalRules[0]?.words });
  for (const role of ['own-proposals', 'wider-access', 'factory-instruction']) {
    assert.deepEqual(await refusalOf(await confirmed()), lacks('limits-rule', role, 'policy.rules[all]'));
    await handed('limits-rule', role);
  }
  assert.equal((await confirmed()).status, 200);
});

test('each role a proposal lacks is a cause of its own, and one act hands them all over', async () => {
  await planted('limits-both');
  const name = await proposed('limits-both', OPERATOR, [WIDENING]);
  assert.deepEqual(await refusalOf(await approved('limits-both', name)), {
    status: 403,
    causes: [
      ['Ungranted', 'status.proposedBy'],
      ['Ungranted', 'status.widens'],
    ],
    lines: ['own-proposals', 'wider-access'].map((role) => bindLine(role, 'limits-both')),
  });
});

test("another's proposal that widens nothing is approved by a user bound to admin alone", async () => {
  await planted('limits-plain');
  const name = await proposed('limits-plain', WRITER, [await planTold('limits-plain', 'Plan it twice.\n')]);
  assert.equal(((await (await approved('limits-plain', name)).json()) as Proposal).status.phase, 'applied');
});

test('REFUSED 403 Escalates: a user bound to admin hands itself none of the roles', async () => {
  await planted('limits-self');
  for (const role of ['own-proposals', 'wider-access', 'unvouched-code', 'factory-instruction']) {
    const res = await send('PUT', `/api/namespaces/limits-self/rolebindings/${role}`, OPERATOR, binding(role, true));
    assert.deepEqual([res.status, (await refusalOf(res)).causes?.[0]?.[0]], [403, 'Escalates'], role);
  }
});
