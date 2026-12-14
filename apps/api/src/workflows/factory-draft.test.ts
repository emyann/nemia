/**
 * A draft of a factory's own workflow read for that factory (`POST /api/workflows/read?factory=`), as `nemia apply -f workflow.yaml`
 * sends it: each step the factory hires an agent into is read as if its file named that agent, as a run's start reads it, so a step
 * with `skills:` and no `agent:` line of its own reads; and the draft then proposed and approved writes the tree. A step the factory hires
 * no one into keeps its refusal, and so does the hired step read with no factory named.
 *
 * Each refusal asserts its status and the step it names, never its sentence.
 */
import { root } from '../../test/harness.ts';
import { definitionsIndexed } from 'agent-orchestrator/testing';
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { Proposal, Workflow, WorkflowCreate } from 'objects';
import { app } from '../app.ts';

const FACTORY = 'hirer';
/** The hired step as the writer renders it, so a write of it unchanged leaves its file as it was. */
const STEP = '---\nkind: step\nplace: git\nskills: tidy\n---\nDo it.\n';

/**
 * The factory `name`, made from a template on the repositories `repos`, the first holding the skill `tidy`: its tree the workflow
 * `hired`, its step `noted` filled by the agent `scribe` it hires. The folder of `hired` in its tree.
 */
function planted(name: string, repos: readonly string[]) {
  for (const repo of repos) fs.mkdirSync(repo, { recursive: true });
  const skill = path.join(repos[0] ?? root, '.claude', 'skills', 'tidy');
  fs.mkdirSync(skill, { recursive: true });
  fs.writeFileSync(path.join(skill, 'SKILL.md'), '---\nname: tidy\ndescription: Tidy a folder.\n---\nTidy it.\n');
  const factories = path.join(root, 'factories');
  fs.mkdirSync(factories, { recursive: true });
  fs.writeFileSync(
    path.join(factories, `${name}.json`),
    JSON.stringify({
      volumes: repos.map((at) => ({ path: at, readOnly: false })),
      template: { source: '/t/team', version: '0.1.0', params: {} },
    }),
  );
  const tree = path.join(factories, name, 'tree');
  fs.mkdirSync(path.join(tree, 'workflows', 'hired'), { recursive: true });
  fs.mkdirSync(path.join(tree, 'workflows', 'agents'), { recursive: true });
  fs.writeFileSync(
    path.join(tree, 'workflows', 'agents', 'scribe.md'),
    '---\ndescription: Use this when a change needs its notes written.\nmodel: sonnet\n---\nWrite the notes.\n',
  );
  fs.writeFileSync(path.join(tree, 'factory.json'), JSON.stringify({ workflows: ['hired'], hires: { 'hired/noted': 'scribe' } }));
  fs.writeFileSync(path.join(tree, 'workflows', 'hired', 'WORKFLOW.md'), '---\ndescription: Notes.\n---\n# hired\n\nNotes.\n');
  fs.writeFileSync(path.join(tree, 'workflows', 'hired', 'noted.md'), STEP);
  return path.join(tree, 'workflows', 'hired');
}

const TREE = planted(FACTORY, [path.join(root, 'hirer-repo')]);

/** The factory `twofold`, on two repositories, which a request that names no `?repo=` leaves open between them. */
const TWOFOLD = planted('twofold', [path.join(root, 'twofold-a'), path.join(root, 'twofold-b')]);

/** What the board and the client send: JSON, same-origin. */
const HEADERS = { 'content-type': 'application/json', 'sec-fetch-site': 'same-origin' };

const post = (url: string, body: unknown) => app.request(url, { method: 'POST', headers: HEADERS, body: JSON.stringify(body) });

/** Each file directly in the folder `dir`, by its name, with its text, `over` in place of those it names: what the client sends. */
const filesOf = (over: Readonly<Record<string, string>> = {}, dir = TREE) => {
  const files = Object.fromEntries(fs.readdirSync(dir).map((name) => [name, fs.readFileSync(path.join(dir, name), 'utf8')]));
  return Object.entries({ ...files, ...over })
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([name, text]) => ({ path: name, text }));
};

/** The draft read for the factory, proposed to it at the version the workflow is read at now, and approved: the proposal approved. */
async function writtenBack(files: ReturnType<typeof filesOf>) {
  const read = await post(`/api/workflows/read?factory=${FACTORY}`, { name: 'hired', files });
  const drafted = (await read.json()) as WorkflowCreate;
  assert.equal(read.status, 200, JSON.stringify(drafted));
  await definitionsIndexed(root);
  const now = (await (await app.request(`/api/namespaces/${FACTORY}/workflows/hired`)).json()) as Workflow;
  const ns = `/api/namespaces/${FACTORY}`;
  const made = await post(`${ns}/proposals`, {
    title: 'Hire the drafted workflow',
    objects: [
      {
        apiVersion: 'nemia/v1',
        kind: 'Workflow',
        metadata: { name: 'hired', namespace: FACTORY, resourceVersion: now.metadata.resourceVersion },
        spec: drafted.spec,
      },
    ],
  });
  const proposal = (await made.json()) as Proposal;
  assert.equal(made.status, 201, JSON.stringify(proposal));
  const approved = await post(`${ns}/proposals/${proposal.metadata.name}/approve`, {});
  assert.equal(approved.status, 200);
  return (await approved.json()) as Proposal;
}

describe("a factory's own workflow, its step filled by a hire, read for the factory and written back: unchanged, then one line changed", () => {
  test('read for the factory, the hired step with `skills:` and no `agent:` line reads as the factory serves it', async () => {
    const res = await post(`/api/workflows/read?factory=${FACTORY}`, { name: 'hired', files: filesOf() });
    const answer = (await res.json()) as WorkflowCreate;
    assert.equal(res.status, 200, JSON.stringify(answer));
    const served = (await (await app.request(`/api/namespaces/${FACTORY}/workflows/hired`)).json()) as Workflow;
    assert.equal(served.status.error, null, 'the tree reads in its factory');
    assert.deepEqual(answer.spec, served.spec, 'the spec a GET of the same folder in the factory answers');
  });
  test('written back unchanged, the proposal is applied and the step file is as it was', async () => {
    const applied = await writtenBack(filesOf());
    assert.equal(applied.status.phase, 'applied', applied.status.message);
    assert.equal(fs.readFileSync(path.join(TREE, 'noted.md'), 'utf8'), STEP);
  });
  test('written back with one line changed, the tree holds that line', async () => {
    const changed = STEP.replace('Do it.', 'Do it twice.');
    const applied = await writtenBack(filesOf({ 'noted.md': changed }));
    assert.equal(applied.status.phase, 'applied', applied.status.message);
    assert.equal(fs.readFileSync(path.join(TREE, 'noted.md'), 'utf8'), changed);
  });
});

test('REFUSED: a step the factory hires no one into, with `skills:`; and the hired step read with no factory named', async () => {
  for (const [what, url, files, names] of [
    ['a step with no hire', `/api/workflows/read?factory=${FACTORY}`, filesOf({ 'loose.md': STEP }), 'loose'],
    ['no factory named', '/api/workflows/read', filesOf(), 'noted'],
  ] as const) {
    const res = await post(url, { name: 'hired', files });
    const { message: error } = (await res.json()) as { message: string };
    assert.ok([400, 422].includes(res.status), `${what}: ${res.status} ${error}`);
    assert.ok(error.includes(names), `${what}: ${JSON.stringify(error)} names the step ${names}`);
  }
});

test('a factory on two repositories reads its draft with no `?repo=`, as `nemia apply -f workflow.yaml` sends it, which takes none', async () => {
  const res = await post('/api/workflows/read?factory=twofold', { name: 'hired', files: filesOf({}, TWOFOLD) });
  const answer = (await res.json()) as WorkflowCreate;
  assert.equal(res.status, 200, JSON.stringify(answer));
  assert.deepEqual(answer.spec.nodes.find((s) => s.name === 'noted')?.keys.skills, ['tidy'], 'the hired step reads, its skill found');
});

describe('a factory that lists the workflow Nemia ships serves it, at origin builtin, from the package', () => {
  test('GET /api/namespaces/<factory>/workflows?origin=builtin lists stats-review, and the default namespace lists none', async () => {
    const repo = path.join(root, 'lister-repo');
    fs.mkdirSync(repo, { recursive: true });
    fs.writeFileSync(
      path.join(root, 'factories', 'lister.json'),
      JSON.stringify({ volumes: [{ path: repo, readOnly: false }], workflows: ['stats-review'] }),
    );
    const names = async (namespace: string) => {
      const res = await app.request(`/api/namespaces/${namespace}/workflows?origin=builtin`);
      assert.equal(res.status, 200);
      return ((await res.json()) as { items: { metadata: { name: string } }[] }).items.map((item) => item.metadata.name);
    };
    assert.deepEqual(await names('lister'), ['stats-review']);
    assert.deepEqual(await names('default'), []);
  });
});
