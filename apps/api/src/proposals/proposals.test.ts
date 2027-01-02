/**
 * A factory's Proposals served (src/proposals/), and who calls (src/caller/caller.ts): a forged bearer, or a header that is
 * not one, refused 401 on any route; a live session's token naming its agent, run and step in the proposal it files; the person's approval
 * applying the proposal into the factory's tree; the list asked
 * as a Table answers a row per proposal and none of its objects, so it opens where proposals too large for the answer's bound refuse
 * the list of objects. The guard before
 * every write is `test/guarded.test.ts`'s. Kinds, statuses and reasons are asserted, never a sentence.
 *
 * On the stand-ins: the runtime's test engine, the session's task filed on it and left working, and the test place; the factory `pmill`
 * made from a template, its tree written by hand, and the run its session's token names planted as a record (`pr-run`, its one step
 * `design` running as the engine's task `TASK`).
 */
import { causeOf, root, userToken } from '../../test/harness.ts';
import { beforeAll, describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect, Layer } from 'effect';
import { testEngine } from 'agent-runtime/testing';
import { definitionsIndexed, keepSteps, plantRun, testPlace, plantFactory } from 'agent-orchestrator/testing';
import { TokenDoor, tokenDoorAt } from 'agent-orchestrator';
import { DECLINE_WORDS_MOST, LISTED_WITHOUT, TABLE_ACCEPT, filesHeld, objectLines, type Proposal, type Table } from 'objects';
import { AnswerBound } from '../layer.ts';
import { appOver, eachTest, engineFor } from '../../test/placed.ts';

const stand = eachTest(testPlace);
const standIn = eachTest(testEngine);
const engine = () => engineFor(standIn());
const app = eachTest(() => appOver(standIn(), stand()));
/** The most characters of JSON the bounded app answers: less than one large proposal, more than a Table of several. */
const BOUND = 7_000;
const bounded = eachTest(() => appOver(standIn(), stand(), Layer.succeed(AnswerBound)(BOUND)));

const FACTORY = 'pmill';
const RUN = 'pr-run';
const TASK = 't-pr-design';
const STEP = '---\nkind: step\nplace: folder\nbudget: 5\n---\nPlan the change.\n';

/**
 * The workflow `fenced` and the agents it runs, by file (an agent's under the tree's `workflows/agents/`): `design` names `writer`,
 * whose own denies its step adds one to, and `review` is filled by the factory's hire of `reader`, its own deny beside the agent's. Served,
 * each step's spec carries what its file writes alone, and its status the agent's denies with its own and `review` its hired agent.
 */
const FENCED: Readonly<Record<string, string>> = {
  'workflows/agents/writer.md':
    '---\nrole: Writer\ndescription: Writes the change.\nclaude:\n  fence:\n    permissionMode: auto\n    disallowedTools: Bash(git push:*), Bash(gh:*)\n---\nWrite it.\n',
  'workflows/agents/reader.md':
    '---\nrole: Reader\ndescription: Reads the change.\nclaude:\n  fence:\n    disallowedTools: Bash(git push:*), Bash(git commit:*)\n---\nRead it.\n',
  'WORKFLOW.md': '---\ndescription: Write, then read.\n---\n',
  'design.md':
    '---\nkind: step\nplace: folder\nagent: writer\nbudget: 5\nclaude:\n  fence:\n    disallowedTools: Bash(rm:*)\n---\nDesign it.\n',
  'review.md':
    '---\nkind: step\nafter: design\nplace: folder\nbudget: 3\nclaude:\n  fence:\n    disallowedTools: Bash(curl:*)\n---\nReview it.\n',
};

/** `dev`'s README: a frontmatter with a comment and a need, then the instruction. */
const DEV_PAGE =
  '---\n# what a run of it needs\ndescription: Plan and ship.\nneeds:\n  - name: shell\n    message: a shell\n    check: "true"\n---\n# dev\n\nPlan.\n';

/** The factory `pmill`, made from a template: its tree one workflow `dev` with a step `plan`, attached. */
const TREE = (() => {
  const repo = path.join(root, 'pr-repo');
  fs.mkdirSync(repo, { recursive: true });
  const factories = path.join(root, 'factories');
  plantFactory(
    root,
    FACTORY,
    JSON.stringify({ volumes: [{ path: repo, readOnly: false }], template: { source: '/t/team', version: '0.1.0', params: {} } }),
  );
  const tree = path.join(factories, FACTORY, 'tree');
  fs.mkdirSync(path.join(tree, 'workflows', 'dev'), { recursive: true });
  fs.writeFileSync(path.join(tree, 'factory.json'), JSON.stringify({ workflows: ['dev', 'fenced'], hires: { 'fenced/review': 'reader' } }));
  fs.writeFileSync(path.join(tree, 'workflows', 'dev', 'WORKFLOW.md'), DEV_PAGE);
  fs.writeFileSync(path.join(tree, 'workflows', 'dev', 'plan.md'), STEP);
  const fenced = path.join(tree, 'workflows', 'fenced');
  const agents = path.join(tree, 'workflows', 'agents');
  fs.mkdirSync(fenced, { recursive: true });
  fs.mkdirSync(agents, { recursive: true });
  for (const [file, text] of Object.entries(FENCED)) fs.writeFileSync(path.join(file.includes('/') ? tree : fenced, file), text);
  return tree;
})();

fs.mkdirSync(path.join(root, 'runs'), { recursive: true });
plantRun(
  root,
  RUN,
  JSON.stringify({
    id: RUN,
    repo: path.join(root, 'pr-repo'),
    workspace: path.join(root, 'pr-repo'),
    baseRef: 'abc123',
    branch: 'main',
    isolate: true,
    brief: 'Plan it',
    workflowDir: path.join(TREE, 'workflows', 'dev'),
    createdAt: '2026-11-05T06:00:00.000Z',
    stepsFiles: keepSteps(root, [{ name: 'design', after: [], body: 'Design it.' }]),
    steps: { design: { taskId: TASK } },
    factory: FACTORY,
  }),
);

/** A session's token for the step `design` of the run, its try the live one while `TASK` is filed and unsettled. */
const token = Effect.runSync(
  Effect.gen(function* () {
    return yield* (yield* TokenDoor).tokens.mint({
      agent: 'implementer',
      holds: 'agent',
      factory: FACTORY,
      run: RUN,
      workflow: null,
      step: 'design',
      attempt: 1,
      task: TASK,
    });
  }).pipe(Effect.provide(tokenDoorAt(root))),
);

/** The session's task filed on the stand-in and left working: its token is live. */
const sessionRunning = () => {
  Effect.runSync(engine().file({ id: TASK, brief: 'Design it.', cwd: path.join(root, 'pr-repo'), harness: 'claude' }));
  standIn().settle(TASK, 'working');
};

/** What the board sends: JSON, same-origin. */
const BOARD = { 'content-type': 'application/json', 'sec-fetch-site': 'same-origin' };

const ns = `/api/namespaces/${FACTORY}`;

/** A request of the app, as the board makes it, a session's where `bearer` is given. */
const ask = (url: string, method: string, body?: unknown, bearer?: string) =>
  app().request(url, {
    method,
    headers: { ...BOARD, ...(bearer !== undefined && { authorization: `Bearer ${bearer}` }) },
    ...(body !== undefined && { body: JSON.stringify(body) }),
  });

/** The `dev` workflow as the namespace serves it, its plan step's body replaced by `body`, at the version it was read. */
async function devChanged(body: string) {
  await definitionsIndexed(root);
  const res = await app().request(`${ns}/workflows/dev`);
  assert.equal(res.status, 200, 'the workflow reads');
  const now = (await res.json()) as {
    metadata: { resourceVersion?: string };
    spec: { readme?: string | null; nodes: { name: string; keys: Record<string, unknown>; body: string }[] };
  };
  return {
    kind: 'Workflow',
    metadata: { name: 'dev', resourceVersion: now.metadata.resourceVersion },
    spec: { ...now.spec, nodes: now.spec.nodes.map((s) => (s.name === 'plan' ? { ...s, body } : s)) },
  };
}

/** A step of a Workflow as the namespace serves it: its name, the keys it sets, and its note. */
type ServedStep = { name: string; keys: Record<string, unknown>; body: string };

/**
 * The `fenced` workflow as the namespace serves it (`nemia get workflow fenced -o json`), each step changed by `change`, at the version
 * it was read.
 */
async function fencedChanged(change: (step: ServedStep) => ServedStep) {
  await definitionsIndexed(root);
  const res = await app().request(`${ns}/workflows/fenced`);
  assert.equal(res.status, 200, 'the workflow reads');
  const now = (await res.json()) as { metadata: { resourceVersion?: string }; spec: { nodes: ServedStep[] } };
  return {
    kind: 'Workflow',
    metadata: { name: 'fenced', resourceVersion: now.metadata.resourceVersion },
    spec: { ...now.spec, nodes: now.spec.nodes.map(change) },
  };
}

const planText = () => fs.readFileSync(path.join(TREE, 'workflows', 'dev', 'plan.md'), 'utf8');

test('REFUSED: a forged bearer, and an Authorization that is no bearer, are 401 on any route, before it answers', async () => {
  for (const url of ['/api/health', `${ns}/proposals`, '/api/runs']) {
    const forged = await app().request(url, { headers: { authorization: 'Bearer not-a-minted-token' } });
    assert.equal(forged.status, 401, `${url}: a forged token`);
    assert.equal(
      ((await forged.json()) as { details?: { causes?: { reason?: string; field?: string }[]; users?: string[]; exposed?: boolean } })
        .details?.causes?.[0]?.reason,
      'UnknownToken',
    );
    const shaped = await app().request(url, { headers: { authorization: 'Basic dXNlcjpwYXNz' } });
    assert.equal(shaped.status, 401, `${url}: no bearer`);
  }
  assert.equal((await app().request('/api/health')).status, 200, "the person's token, the test seat's, passes");
});

test('REFUSED: a token whose session no longer runs is 401 SessionEnded', async () => {
  sessionRunning();
  standIn().settle(TASK, 'succeeded', { exitCode: 0, closeout: { outcome: 'done', summary: 'Done.', needs: null, artifacts: [] } });
  const res = await ask(`${ns}/proposals`, 'GET', undefined, token);
  assert.equal(res.status, 401);
  assert.equal(
    ((await res.json()) as { details?: { causes?: { reason?: string; field?: string }[]; users?: string[]; exposed?: boolean } }).details
      ?.causes?.[0]?.reason,
    'SessionEnded',
  );
});

describe('a proposal filed by a live session names its agent, run and step; the person approves it and it is applied into the tree', () => {
  let was!: string;
  let created!: Response;
  let proposal!: Proposal;
  beforeAll(async () => {
    sessionRunning();
    was = planText();
    created = await ask(`${ns}/proposals`, 'POST', { title: 'A change', objects: [await devChanged('Plan it twice.\n')] }, token);
    assert.equal(created.status, 201);
    proposal = (await created.json()) as Proposal;
  });
  test('filed waiting, proposed by the session, nothing written yet', () => {
    assert.equal(proposal.kind, 'Proposal');
    assert.equal(proposal.status.phase, 'waiting');
    assert.deepEqual(proposal.status.proposedBy, { agent: 'implementer', run: RUN, step: 'design' });
    assert.equal(planText(), was);
  });
  test('listed and read in its namespace', async () => {
    const list = (await (await app().request(`${ns}/proposals`)).json()) as { kind: string; items: Proposal[] };
    assert.equal(list.kind, 'ProposalList');
    assert.deepEqual(
      list.items.map((p) => p.metadata.name),
      [proposal.metadata.name],
    );
    const waiting = (await (await app().request(`${ns}/proposals?fieldSelector=status.phase%3Dwaiting`)).json()) as { items: Proposal[] };
    assert.deepEqual(
      waiting.items.map((p) => p.metadata.name),
      [proposal.metadata.name],
    );
    assert.equal((await app().request(`${ns}/proposals/${proposal.metadata.name}`)).status, 200);
    assert.equal((await app().request(`${ns}/proposals/nothing-here`)).status, 404);
  });
  test('REFUSED: the session declining it, which is the person alone, is 403 ungranted', async () => {
    const res = await ask(`${ns}/proposals/${proposal.metadata.name}/decline`, 'POST', {}, token);
    assert.equal(res.status, 403);
    assert.equal(
      ((await res.json()) as { details?: { causes?: { reason?: string; field?: string }[]; users?: string[]; exposed?: boolean } }).details
        ?.causes?.[0]?.reason,
      'Ungranted',
    );
  });
  test("the person's approval answers 200 applied, and the tree holds the change", async () => {
    const res = await ask(`${ns}/proposals/${proposal.metadata.name}/approve`, 'POST', {});
    assert.equal(res.status, 200);
    const applied = (await res.json()) as Proposal;
    assert.equal(applied.status.phase, 'applied', applied.status.message);
    assert.equal(applied.status.approvedBy?.by, 'person');
    assert.match(planText(), /Plan it twice\./);
  });
  test('a proposal of the person is proposed by no one, and declined by them', async () => {
    const res = await ask(`${ns}/proposals`, 'POST', { title: 'A change', objects: [await devChanged('Again.\n')] });
    assert.equal(res.status, 201);
    const mine = (await res.json()) as Proposal;
    assert.deepEqual(mine.status.proposedBy, { user: 'owner' });
    const declined = await ask(`${ns}/proposals/${mine.metadata.name}/decline`, 'POST', {});
    assert.equal(declined.status, 200);
    const read = (await declined.json()) as Proposal;
    assert.equal(read.status.phase, 'declined');
    assert.equal(read.status.declinedBy?.user, 'owner', 'a decline records its caller');
    assert.match(read.status.declinedBy?.at ?? '', /^\d{4}-\d\d-\d\dT/);
  });
  test('listed by phase: ?fieldSelector=status.phase keeps the proposals in it, or in every other by !=', async () => {
    const phases = async (selector: string) => {
      const res = await app().request(`${ns}/proposals?fieldSelector=${encodeURIComponent(selector)}`);
      assert.equal(res.status, 200, selector);
      return ((await res.json()) as { items: Proposal[] }).items.map((p) => p.status.phase);
    };
    assert.deepEqual(await phases('status.phase=waiting'), []);
    assert.deepEqual(await phases('status.phase==applied'), ['applied']);
    assert.deepEqual(await phases('status.phase!=applied'), ['declined']);
    assert.deepEqual((await phases('')).sort(), ['applied', 'declined']);
  });
  test("a list's resourceVersion is the store's revision it was read at: digits, at least each item's, with and without a fieldSelector", async () => {
    for (const query of ['', `?fieldSelector=${encodeURIComponent('status.phase=applied')}`]) {
      const res = await app().request(`${ns}/proposals${query}`);
      assert.equal(res.status, 200, query);
      const list = (await res.json()) as { metadata: { resourceVersion?: string }; items: Proposal[] };
      assert.match(list.metadata.resourceVersion ?? '', /^\d+$/, query);
      assert.ok(list.items.length > 0, query);
      for (const item of list.items)
        assert.ok(Number(list.metadata.resourceVersion) >= Number(item.metadata.resourceVersion), `${query} ${item.metadata.name}`);
    }
  });
  test('REFUSED: a fieldSelector that names no phase, or another field, is 422', async () => {
    for (const selector of ['status.phase=pending', 'status.state=waiting'])
      assert.equal((await app().request(`${ns}/proposals?fieldSelector=${encodeURIComponent(selector)}`)).status, 422, selector);
  });
  test('a listed applied proposal carries the lines of its spec against before, and a declined one carries none', async () => {
    const list = (await (await app().request(`${ns}/proposals`)).json()) as { items: Proposal[] };
    const applied = list.items.find((p) => p.status.phase === 'applied');
    const declined = list.items.find((p) => p.status.phase === 'declined');
    assert.ok(applied && declined);
    const whole = (await (await app().request(`${ns}/proposals/${applied.metadata.name}`)).json()) as Proposal;
    const object = whole.spec.objects[0];
    const before = whole.status.before?.[0]?.spec;
    assert.ok(object && before !== undefined);
    const expected = objectLines(object.kind, object.metadata.name, 'update', before, object.spec);
    assert.ok(expected.added > 0 && expected.removed > 0);
    assert.deepEqual(
      applied.status.changes.map((c) => (c as { lines?: unknown }).lines),
      [expected],
    );
    assert.deepEqual(
      declined.status.changes.map((c) => 'lines' in c),
      declined.status.changes.map(() => false),
    );
  });
  test("a listed waiting proposal's lines are counted against the definition as it stands now, as the page diffs it against the definition served", async () => {
    const res = await ask(`${ns}/proposals`, 'POST', { title: 'A change', objects: [await devChanged('Plan it thrice.\n')] });
    assert.equal(res.status, 201);
    const made = (await res.json()) as Proposal;
    const list = (await (await app().request(`${ns}/proposals?fieldSelector=status.phase%3Dwaiting`)).json()) as { items: Proposal[] };
    const waiting = list.items.find((p) => p.metadata.name === made.metadata.name);
    await definitionsIndexed(root);
    const dev = (await (await app().request(`${ns}/workflows/dev`)).json()) as { spec: unknown };
    const whole = (await (await app().request(`${ns}/proposals/${made.metadata.name}`)).json()) as Proposal;
    const expected = objectLines('Workflow', 'dev', 'update', dev.spec, whole.spec.objects[0]?.spec);
    assert.ok(expected.added > 0 && expected.removed > 0);
    assert.deepEqual(
      waiting?.status.changes.map((c) => (c as { lines?: unknown }).lines),
      [expected],
    );
  });
});

describe("a Workflow proposed as the namespace serves it reports what its own files change of access, its agents' denies and hire never read as a change", () => {
  const accessOf = async (change: (step: ServedStep) => ServedStep) => {
    const res = await ask(`${ns}/proposals`, 'POST', { title: 'A change', objects: [await fencedChanged(change)] });
    assert.equal(res.status, 201, await res.clone().text());
    const proposal = (await res.json()) as Proposal;
    return { access: proposal.status.changes.map((c) => c.access), widens: proposal.status.widens };
  };
  test('as served, unchanged: same', async () => {
    assert.deepEqual(await accessOf((s) => s), { access: ['same'], widens: false });
  });
  test("a step's body changed: same", async () => {
    assert.deepEqual(await accessOf((s) => (s.name === 'review' ? { ...s, body: 'Review it twice.\n' } : s)), {
      access: ['same'],
      widens: false,
    });
  });
  test("a step's own deny taken off: widens", async () => {
    const taken = (s: ServedStep) => (s.name === 'design' ? { ...s, keys: { ...s.keys, disallowedTools: [] } } : s);
    assert.deepEqual(await accessOf(taken), { access: ['widens'], widens: true });
  });
});

/** Every file of the workflow `name`'s folder in the tree, by name, with its bytes. */
const folderBytes = (name: string) => {
  const dir = path.join(TREE, 'workflows', name);
  return Object.fromEntries(
    fs
      .readdirSync(dir)
      .sort()
      .map((file) => [file, fs.readFileSync(path.join(dir, file)).toString('base64')]),
  );
};

/** The Workflow `name` as the namespace serves it. */
const served = async (name: string) => {
  await definitionsIndexed(root);
  const res = await app().request(`${ns}/workflows/${name}`);
  assert.equal(res.status, 200, 'the workflow reads');
  return (await res.json()) as import('objects').Workflow;
};

describe('a Workflow is served as its files hold it, what the store works out under status', () => {
  test("fenced's spec is its files': each step's own keys, in file-name order, no agent's denies nor hire", async () => {
    const fenced = await served('fenced');
    assert.deepEqual(
      fenced.spec.nodes.map((s) => s.name),
      ['design', 'review'],
    );
    const keys = Object.fromEntries(fenced.spec.nodes.map((s) => [s.name, s.keys as Record<string, unknown>]));
    assert.deepEqual(keys.design?.disallowedTools, ['Bash(rm:*)'], 'the design step its own deny alone');
    assert.equal('agent' in (keys.review ?? {}), false, 'the review step without the agent hired into it');
    const status = Object.fromEntries(fenced.status.steps.map((s) => [s.name, s]));
    assert.equal(status.review?.hired, 'reader', 'the hire is read under status');
    assert.deepEqual(
      status.design?.spec.disallowedTools,
      ['Bash(rm:*)', 'Bash(git push:*)', 'Bash(gh:*)'],
      "the agent's denies after the step's own are read under status",
    );
  });
  test("dev's page in spec: its description, needs and body, and no readme", async () => {
    const dev = await served('dev');
    assert.equal('readme' in dev.spec, false);
    assert.deepEqual(dev.spec.needs, [{ name: 'shell', message: 'a shell', check: 'true' }]);
    assert.equal(dev.spec.body, '# dev\n\nPlan.\n');
    assert.equal(dev.spec.description, 'Plan and ship.');
  });
});

describe('a Workflow proposed exactly as it reads changes nothing: every change same, applied, its files byte for byte and its version kept', () => {
  for (const name of ['dev', 'fenced']) {
    test(name, async () => {
      const before = await served(name);
      const bytes = folderBytes(name);
      const object = {
        kind: 'Workflow',
        metadata: { name, resourceVersion: before.metadata.resourceVersion },
        spec: before.spec,
      };
      const res = await ask(`${ns}/proposals`, 'POST', { title: 'A change', objects: [object] });
      assert.equal(res.status, 201, await res.clone().text());
      const proposal = (await res.json()) as Proposal;
      assert.deepEqual(
        proposal.status.changes.map((c) => c.access),
        ['same'],
      );
      const approved = await ask(`${ns}/proposals/${proposal.metadata.name}/approve`, 'POST', {});
      assert.equal(approved.status, 200, await approved.clone().text());
      assert.equal(((await approved.json()) as Proposal).status.phase, 'applied');
      assert.deepEqual(folderBytes(name), bytes, 'every file of the folder as it was');
      const after = await served(name);
      assert.equal(after.metadata.resourceVersion, before.metadata.resourceVersion, 'the version as it was');
      assert.deepEqual(after.spec, before.spec);
    });
  }
});

test("a skill the factory's home holds is served heldIn home, and a proposal at its served version is accepted", async () => {
  const dir = path.join(TREE, 'home', '.claude', 'skills', 'homeboard');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'SKILL.md'), '---\nname: homeboard\ndescription: Home one.\n---\nBody.\n');
  try {
    await definitionsIndexed(root);
    const res = await app().request(`${ns}/skills/homeboard`);
    assert.equal(res.status, 200);
    const read = (await res.json()) as { metadata: { resourceVersion: string }; spec: object; status: { heldIn?: string } };
    assert.equal(read.status.heldIn, 'home');
    const object = { kind: 'Skill', metadata: { name: 'homeboard', resourceVersion: read.metadata.resourceVersion }, spec: read.spec };
    const filed = await ask(`${ns}/proposals`, 'POST', { title: 'A change', objects: [object] });
    assert.equal(filed.status, 201);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('REFUSED stale: a Workflow proposed at a version read before its files moved is 409, naming the read that serves its files', async () => {
  const read = await served('dev');
  const plan = path.join(TREE, 'workflows', 'dev', 'plan.md');
  const was = fs.readFileSync(plan, 'utf8');
  fs.writeFileSync(plan, `${was}Moved.\n`);
  try {
    const object = { kind: 'Workflow', metadata: { name: 'dev', resourceVersion: read.metadata.resourceVersion }, spec: read.spec };
    const res = await ask(`${ns}/proposals`, 'POST', { title: 'A change', objects: [object] });
    assert.equal(res.status, 409);
    const { remedies, ...said } = ((await res.json()) as { details: { remedies?: readonly unknown[] } }).details;
    assert.equal(remedies?.length, 1, 'it carries the way out');
    assert.deepEqual(said, {
      kind: 'Workflow',
      name: 'dev',
      causes: [{ reason: 'FieldValueInvalid', field: 'metadata.resourceVersion' }],
    });
  } finally {
    fs.writeFileSync(plan, was);
  }
});

test('a proposal asked with ?dryRun=All is judged whole and files nothing: 201 with the proposal, 422 for a step file with a problem, and the list stays empty', async () => {
  const before = ((await (await app().request(`${ns}/proposals`)).json()) as { items: unknown[] }).items.length;
  const object = await devChanged('Plan it again.');
  const dry = await ask(`${ns}/proposals?dryRun=All`, 'POST', { title: 'A change', objects: [object] });
  assert.equal(dry.status, 201);
  assert.equal(((await dry.json()) as Proposal).kind, 'Proposal');
  const broken = {
    ...object,
    spec: { ...object.spec, nodes: object.spec.nodes.map((s) => ({ name: s.name, file: '---\nkind: step\nnoSuchKey: 1\n---\nPlan.\n' })) },
  };
  const refused = await ask(`${ns}/proposals?dryRun=All`, 'POST', { title: 'A change', objects: [broken] });
  assert.equal(refused.status, 422);
  const causes = ((await refused.json()) as { details?: { causes?: unknown[] } }).details?.causes ?? [];
  assert.ok(causes.length > 0, 'one cause for each problem');
  const after = ((await (await app().request(`${ns}/proposals`)).json()) as { items: unknown[] }).items.length;
  assert.equal(after, before, 'a dry run files nothing');
});

test("roles and their bindings are the person's: written, read, listed and removed by them, refused a session's token 403, and Nemia's built-in roles read-only", async () => {
  sessionRunning();
  const role = { rules: [{ resources: ['runs'], resourceNames: [], verbs: ['get', 'list'], ownRun: true }] };
  const refused = await ask(`${ns}/roles/reader`, 'PUT', role, token);
  assert.equal(refused.status, 403);
  assert.equal(
    ((await refused.json()) as { details?: { causes?: { reason?: string; field?: string }[]; users?: string[]; exposed?: boolean } })
      .details?.causes?.[0]?.reason,
    'Ungranted',
  );
  assert.equal((await app().request(`${ns}/roles/reader`)).status, 404, 'nothing was written');
  const broken = await ask(`${ns}/roles/reader`, 'PUT', { rules: [{ resources: ['runs/frobnicate'], resourceNames: [], verbs: ['get'] }] });
  assert.ok(broken.status >= 400 && broken.status < 500, 'a rule naming no served resource is refused');
  assert.equal((await ask(`${ns}/roles/reader`, 'PUT', role)).status, 200);
  const list = (await (await app().request(`${ns}/roles`)).json()) as { kind: string; items: { metadata: { name: string } }[] };
  assert.equal(list.kind, 'RoleList');
  assert.deepEqual(
    list.items.map((r) => r.metadata.name),
    ['reader'],
  );
  const binding = { roleRef: { kind: 'Role', name: 'reader' }, subjects: [{ kind: 'Agent', name: 'implementer' }] };
  assert.equal((await ask(`${ns}/rolebindings/readers`, 'PUT', binding)).status, 200);
  assert.equal((await ask(`${ns}/rolebindings/readers`, 'PUT', binding, token)).status, 403);
  const clusters = (await (await app().request('/api/clusterroles')).json()) as {
    items: { metadata: { name: string }; status: { origin: string } }[];
  };
  assert.deepEqual(
    clusters.items.map((r) => [r.metadata.name, r.status.origin]),
    [
      ['admin', 'builtin'],
      ['edit', 'builtin'],
      ['factory-instruction', 'builtin'],
      ['own-proposals', 'builtin'],
      ['system:discovery', 'builtin'],
      ['system:gates', 'builtin'],
      ['unvouched-code', 'builtin'],
      ['view', 'builtin'],
      ['wider-access', 'builtin'],
    ],
  );
  assert.equal((await ask('/api/clusterroles/view', 'PUT', role)).status, 422, 'a built-in role is read-only');
  assert.equal((await ask('/api/clusterroles/view', 'DELETE', {})).status, 422);
  const everywhere = { roleRef: { kind: 'ClusterRole', name: 'view' }, subjects: [{ kind: 'Program', name: 'sweeper' }] };
  assert.equal((await ask('/api/clusterrolebindings/sweepers', 'PUT', everywhere)).status, 200);
  assert.equal((await ask('/api/clusterrolebindings/sweepers', 'DELETE', {}, token)).status, 403);
  assert.equal((await ask('/api/clusterrolebindings/sweepers', 'DELETE', {})).status, 200);
  assert.equal((await ask(`${ns}/rolebindings/readers`, 'DELETE', {})).status, 200);
  const removed = await ask(`${ns}/roles/reader`, 'DELETE', {});
  assert.equal(removed.status, 200);
  assert.equal(((await removed.json()) as { metadata: { name: string } }).metadata.name, 'reader', 'the removal answers what it removed');
});

describe('the proposals asked as a Table: a row per proposal, none of its objects, answered where the list of objects passes the bound', () => {
  const names: string[] = [];
  beforeAll(async () => {
    for (const body of ['a'.repeat(BOUND), 'b'.repeat(BOUND)]) {
      const res = await ask(`${ns}/proposals`, 'POST', { objects: [await devChanged(body)], title: 'Plan at length.', body: 'More.' });
      assert.equal(res.status, 201);
      names.push(((await res.json()) as Proposal).metadata.name);
    }
  });
  const asTable = (where: string, from = app) => from().request(`${ns}/proposals${where}`, { headers: { accept: TABLE_ACCEPT } });
  test('the waiting ones as a Table, a row each, its cells by the columns', async () => {
    const res = await asTable(`?fieldSelector=${encodeURIComponent('status.phase=waiting')}`);
    assert.equal(res.status, 200);
    const table = (await res.json()) as Table;
    assert.equal(table.kind, 'Table');
    const at = (column: string) => table.columnDefinitions.findIndex((c) => c.name === column);
    for (const row of table.rows) assert.equal(row.cells[at('Phase')], 'waiting');
    const mine = table.rows.filter((row) => names.includes(String(row.cells[at('Name')])));
    assert.equal(mine.length, names.length);
    for (const row of mine) assert.equal(row.cells[at('Title')], 'Plan at length.');
  });
  test('REGRESSION: proposals each past the bound are listed 200, each without its objects, and as a Table 200 with every row; a read of one whole is what passes the bound, 422', async () => {
    const listed = await bounded().request(`${ns}/proposals`);
    assert.equal(listed.status, 200, 'a list carries no proposed object, so it stays under the bound');
    const page = (await listed.json()) as { items: unknown[] };
    const mine = page.items.filter((item) => names.includes((item as Proposal).metadata.name));
    assert.equal(mine.length, names.length);
    for (const item of mine) assert.deepEqual(filesHeld(LISTED_WITHOUT.Proposal, item), [], 'each listed without its objects');
    const res = await asTable('', bounded);
    assert.equal(res.status, 200);
    const table = (await res.json()) as Table;
    const at = table.columnDefinitions.findIndex((c) => c.name === 'Name');
    for (const name of names)
      assert.ok(
        table.rows.some((row) => row.cells[at] === name),
        name,
      );
    for (const name of names) {
      assert.equal((await bounded().request(`${ns}/proposals/${name}`)).status, 422, `${name} read whole passes the bound`);
      const whole = await app().request(`${ns}/proposals/${name}`);
      assert.equal(whole.status, 200);
      assert.ok(
        filesHeld(LISTED_WITHOUT.Proposal, await whole.json()).includes('spec.objects[].spec'),
        'and, unbounded, carries its proposed objects whole',
      );
    }
  });
});

describe('an applied proposal is undone by a new proposal of the caller, which waits for approval as any other', () => {
  let applied!: Proposal;
  let undone!: Proposal;
  let after!: string;
  beforeAll(async () => {
    sessionRunning();
    const made = await ask(`${ns}/proposals`, 'POST', { title: 'A change', objects: [await devChanged('Plan it twice.\n')] });
    assert.equal(made.status, 201);
    const name = ((await made.json()) as Proposal).metadata.name;
    const approved = await ask(`${ns}/proposals/${name}/approve`, 'POST', {});
    applied = (await approved.json()) as Proposal;
    assert.equal(applied.status.phase, 'applied', applied.status.message);
    after = planText();
    const res = await ask(`${ns}/proposals/${name}/undo`, 'POST', {}, token);
    assert.equal(res.status, 201);
    undone = (await res.json()) as Proposal;
  });
  test('waiting, titled for the proposal, proposed by the session, its object the one before at the version served now', async () => {
    assert.equal(undone.status.phase, 'waiting');
    assert.equal(undone.spec.title, `Undo ${applied.metadata.name}`);
    assert.deepEqual(undone.status.proposedBy, { agent: 'implementer', run: RUN, step: 'design' });
    assert.deepEqual(undone.spec.objects[0]?.spec, applied.status.before?.[0]?.spec);
    const now = (await (await app().request(`${ns}/workflows/dev`)).json()) as { metadata: { resourceVersion?: string } };
    assert.equal(undone.spec.objects[0]?.metadata.resourceVersion, now.metadata.resourceVersion);
    assert.equal(planText(), after, 'nothing is written until it is approved');
  });
  test("a title and a body given are the new proposal's", async () => {
    const res = await ask(`${ns}/proposals/${applied.metadata.name}/undo`, 'POST', { title: 'Put dev back', body: 'Why.' });
    assert.equal(res.status, 201);
    const made = (await res.json()) as Proposal;
    assert.equal(made.spec.title, 'Put dev back');
    assert.equal(made.spec.body, 'Why.');
  });
  test('REFUSED: an undo of a proposal that is waiting is 409', async () => {
    const res = await ask(`${ns}/proposals/${undone.metadata.name}/undo`, 'POST', {});
    assert.equal(res.status, 409);
  });
});

describe('who may ask an undo is who may propose, no wider', () => {
  test('REFUSED 403 ungranted: a user bound to view is refused create and undo alike; a user bound to edit passes both gates', async () => {
    const view = userToken('proposals-view', 'proposals-view', 'view');
    const edit = userToken('proposals-edit', 'proposals-edit', 'edit');
    const create = { title: 'A change', objects: [await devChanged('Gated.\n')] };
    const answers = async (bearer: string) => [
      (await ask(`${ns}/proposals`, 'POST', create, bearer)).status,
      (await ask(`${ns}/proposals/nothing-here/undo`, 'POST', {}, bearer)).status,
    ];
    assert.deepEqual(await answers(view), [403, 403]);
    assert.deepEqual(await answers(edit), [201, 404]);
    const refused = await ask(`${ns}/proposals/nothing-here/undo`, 'POST', {}, view);
    assert.equal(
      ((await refused.json()) as { details?: { causes?: { reason?: string; field?: string }[]; users?: string[]; exposed?: boolean } })
        .details?.causes?.[0]?.reason,
      'Ungranted',
    );
  });
});

test('declined with words, they are kept with who declined; words the api refuses leave it waiting', async () => {
  const made = await ask(`${ns}/proposals`, 'POST', { title: 'A change', objects: [await devChanged('Again.\n')] });
  const { name } = ((await made.json()) as Proposal).metadata;
  const decline = `${ns}/proposals/${name}/decline`;
  for (const message of ['  \n', 'x'.repeat(DECLINE_WORDS_MOST + 1)]) {
    const refused = await ask(decline, 'POST', { message });
    assert.equal(refused.status, 400);
    const { details } = (await refused.json()) as { details?: { causes?: { reason?: string; field?: string }[] } };
    assert.deepEqual([details?.causes?.[0]?.reason, details?.causes?.[0]?.field], ['FieldValueInvalid', 'payload.message']);
  }
  const still = (await (await app().request(`${ns}/proposals/${name}`)).json()) as Proposal;
  assert.equal(still.status.phase, 'waiting');
  const declined = await ask(decline, 'POST', { message: 'Not now.' });
  assert.equal(declined.status, 200);
  assert.equal(((await declined.json()) as Proposal).status.declinedBy?.message, 'Not now.');
});
test('whose decision an answer was is kept where who answered said; an approval with no body is taken and says nothing', async () => {
  const filed = async (body: string) => {
    const made = await ask(`${ns}/proposals`, 'POST', { title: 'A change', objects: [await devChanged(body)] });
    return ((await made.json()) as Proposal).metadata.name;
  };
  const answer = async (name: string, verb: 'approve' | 'decline', body: string) => {
    const res = await app().request(`${ns}/proposals/${name}/${verb}`, { method: 'POST', headers: BOARD, body });
    return { status: res.status, body: (await res.json()) as Proposal };
  };
  const unsaid = await answer(await filed('Unsaid.\n'), 'approve', '');
  assert.equal(unsaid.status, 200, JSON.stringify(unsaid.body));
  assert.ok(unsaid.body.status.approvedBy && !('decided' in unsaid.body.status.approvedBy));
  const own = await answer(await filed('Own.\n'), 'approve', JSON.stringify({ decided: { how: 'own' } }));
  assert.deepEqual(own.body.status.approvedBy?.decided, { how: 'own' });
  const waiting = await filed('Relayed.\n');
  const refused = await answer(waiting, 'decline', JSON.stringify({ decided: { how: 'relayed', of: 'owner' } }));
  assert.equal(refused.status, 422);
  const cause = causeOf(refused.body);
  assert.deepEqual([cause?.reason, cause?.field], ['FieldValueInvalid', 'payload.decided']);
  const relayed = await answer(waiting, 'decline', JSON.stringify({ decided: { how: 'relayed', of: 'ann' } }));
  assert.deepEqual(relayed.body.status.declinedBy?.decided, { how: 'relayed', of: 'ann' });
});
test('a decline whose JSON body is empty is taken, and keeps no words', async () => {
  const made = await ask(`${ns}/proposals`, 'POST', { title: 'A change', objects: [await devChanged('Again.\n')] });
  const { name } = ((await made.json()) as Proposal).metadata;
  const declined = await app().request(`${ns}/proposals/${name}/decline`, { method: 'POST', headers: BOARD, body: '' });
  assert.equal(declined.status, 200);
  const read = (await declined.json()) as Proposal;
  assert.equal(read.status.phase, 'declined');
  assert.equal(read.status.declinedBy?.message, undefined);
});
