/**
 * A waiting proposal judged over the MCP port (`mcpPort`), spoken to by the SDK's own `Client`: the port lists `proposals_approve` and
 * `proposals_decline`, each with what it does, to a caller whose roles grant them; the person approves one and declines another through
 * them, each answered as the api answers; and a caller whose roles do not grant the approval is offered neither, and refused a call of
 * either, the proposal left waiting; and a caller finds lines of the factory's definitions by `factory_search` and proposes edits of them
 * by `propose`, seven lines of three definitions in a call under 4,000 characters. Phases, statuses and whether an error is answered are
 * asserted, never a sentence.
 *
 * On the stand-ins: the runtime's test engine and the test place; the factory `pport` made from a template, its tree written by hand.
 */
import { root, userToken } from '../../test/harness.ts';
import { beforeAll, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { testEngine } from 'agent-runtime/testing';
import { definitionsIndexed, testPlace, plantFactory } from 'agent-orchestrator/testing';
import type { DefinitionMatches, Proposal } from 'objects';
import { appOver, eachTest } from '../../test/placed.ts';

const stand = eachTest(testPlace);
const standIn = eachTest(testEngine);
const app = eachTest(() => appOver(standIn(), stand()));

const FACTORY = 'pport';
const ns = `/api/namespaces/${FACTORY}`;

/** The factory `pport`, made from a template: its tree one workflow `dev` with a step `plan`. */
const filedFactory = () => {
  const repo = path.join(root, 'pport-repo');
  fs.mkdirSync(repo, { recursive: true });
  const factories = path.join(root, 'factories');
  plantFactory(
    root,
    FACTORY,
    JSON.stringify({ volumes: [{ path: repo, readOnly: false }], template: { source: '/t/team', version: '0.1.0', params: {} } }),
  );
  const dev = path.join(factories, FACTORY, 'tree', 'workflows', 'dev');
  fs.mkdirSync(dev, { recursive: true });
  fs.writeFileSync(path.join(factories, FACTORY, 'tree', 'factory.json'), JSON.stringify({ workflows: ['dev'], hires: {} }));
  fs.writeFileSync(path.join(dev, 'WORKFLOW.md'), '---\ndescription: Plan.\n---\n# dev\n');
  fs.writeFileSync(path.join(dev, 'plan.md'), '---\nkind: step\nplace: folder\nbudget: 5\n---\nPlan the change.\n');
};

beforeAll(filedFactory);

/** Past the 200,000 characters a session can neither read whole nor send back. */
const LONG = Array.from({ length: 4_000 }, (_, i) => `Line ${i}: read the code this change is about, then plan.\n`).join('');

/** Two workflows and a skill that name a site to be renamed, on seven lines in all: each file's path in the tree, and its text. */
const NAMING: Readonly<Record<string, string>> = {
  'workflows/press/WORKFLOW.md': '---\ndescription: Press.\n---\n# press\n',
  'workflows/mend/WORKFLOW.md': '---\ndescription: Mend.\n---\n# mend\n',
  'workflows/press/plan.md': `---\nkind: step\nplace: folder\n---\nRead the page at docs.old-mill.example/plan first.\nThen say what docs.old-mill.example/plan leaves out.\n${LONG}`,
  'workflows/press/ship.md': '---\nkind: step\nplace: folder\nafter: [plan]\n---\nShip it, and link docs.old-mill.example/ship.\n',
  'workflows/mend/fix.md':
    '---\nkind: step\nplace: folder\n---\nFix what docs.old-mill.example/fix lists.\nClose the row at docs.old-mill.example/rows.\n',
  'workflows/skills/write-docs/SKILL.md':
    '---\nname: write-docs\ndescription: Write a page of docs.old-mill.example.\n---\nPublish it on docs.old-mill.example.\n',
};

/** The tree of `pport`. */
const tree = path.join(root, 'factories', FACTORY, 'tree');

beforeAll(() => {
  for (const [file, text] of Object.entries(NAMING)) {
    fs.mkdirSync(path.dirname(path.join(tree, file)), { recursive: true });
    fs.writeFileSync(path.join(tree, file), text);
  }
});

/**
 * The person's token, bound to admin store-wide, whose rules grant the approval and the decline, and to own-proposals, since it approves
 * what it filed.
 */
const personToken = userToken('pport-person', 'pport-person', 'admin');
userToken('pport-person-own', 'pport-person', 'own-proposals');

/** A token bound to edit store-wide: its roles grant a proposal, not its approval nor its decline. */
const editToken = userToken('pport-editor', 'pport-editor', 'edit');

/** A proposal filed by the person that changes `dev`'s plan step to `body`, waiting. */
async function proposed(body: string) {
  await definitionsIndexed(root);
  const read = await app().request(`${ns}/workflows/dev`);
  assert.equal(read.status, 200, 'the workflow reads');
  const now = (await read.json()) as {
    metadata: { resourceVersion?: string };
    spec: { nodes: { name: string; body: string }[] };
  };
  const workflow = {
    kind: 'Workflow',
    metadata: { name: 'dev', resourceVersion: now.metadata.resourceVersion },
    spec: { ...now.spec, nodes: now.spec.nodes.map((s) => (s.name === 'plan' ? { ...s, body } : s)) },
  };
  const made = await app().request(`${ns}/proposals`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${personToken}` },
    body: JSON.stringify({ title: 'A change', objects: [workflow] }),
  });
  assert.equal(made.status, 201, await made.clone().text());
  const proposal = (await made.json()) as Proposal;
  assert.equal(proposal.status.phase, 'waiting');
  return proposal.metadata.name;
}

/** The proposal `name` as the api reads it whole now. */
const readOf = async (name: string) => {
  const read = await app().request(`${ns}/proposals/${name}`, { headers: { authorization: `Bearer ${personToken}` } });
  return (await read.json()) as Proposal;
};

/** The phase the api reads `name` at now. */
const phaseOf = async (name: string) => (await readOf(name)).status.phase;

/** The SDK's client connected to `/mcp`, presenting `token`. */
async function connected(token: string) {
  const client = new Client({ name: 'proposals-port-test', version: '0.0.0' });
  await client.connect(
    new StreamableHTTPClientTransport(new URL('http://127.0.0.1:8787/mcp'), {
      fetch: async (url: string | URL, init?: RequestInit) => app().request(url, init),
      requestInit: { headers: { authorization: `Bearer ${token}` } },
    }),
  );
  return client;
}

test('tools/list offers proposals_approve and proposals_decline, each saying what it does, to a caller whose roles grant them', async () => {
  const client = await connected(personToken);
  const { tools } = await client.listTools();
  await client.close();
  for (const name of ['proposals_approve', 'proposals_decline']) {
    const tool = tools.find((t) => t.name === name);
    assert.ok(tool !== undefined, `${name} is listed`);
    assert.ok((tool.description ?? '').trim().length > 0, `${name} says what it does`);
    assert.deepEqual(tool.inputSchema.required?.slice().sort(), ['name', 'namespace'], `${name} takes the factory and the proposal`);
  }
});

test('the person approves one waiting proposal and declines another through the tools, each answered as the api answers it', async () => {
  const [approving, declining] = [await proposed('Plan it twice.\n'), await proposed('Plan it thrice.\n')];
  const client = await connected(personToken);
  const approved = await client.callTool({ name: 'proposals_approve', arguments: { namespace: FACTORY, name: approving } });
  const decline = (message: string) =>
    client.callTool({ name: 'proposals_decline', arguments: { namespace: FACTORY, name: declining, message } });
  const blank = await decline(' ');
  const waits = await phaseOf(declining);
  const declined = await decline('Twice is enough.');
  await client.close();
  assert.deepEqual([blank.isError, waits], [true, 'waiting'], 'blank words are refused and nothing is declined');
  assert.notEqual(approved.isError, true, 'the approval is answered');
  assert.notEqual(declined.isError, true, 'the decline is answered');
  assert.equal((approved.structuredContent as Proposal | undefined)?.status.phase, 'applied');
  assert.equal((declined.structuredContent as Proposal | undefined)?.status.phase, 'declined');
  assert.equal((await readOf(declining)).status.declinedBy?.message, 'Twice is enough.');
  assert.deepEqual([await phaseOf(approving), await phaseOf(declining)], ['applied', 'declined'], 'the store holds what each answered');
});

test('REFUSED: a caller whose roles do not grant the approval is offered neither tool, and a call of either is an error, the proposal left waiting', async () => {
  const name = await proposed('Plan it once more.\n');
  const client = await connected(editToken);
  const names = (await client.listTools()).tools.map((t) => t.name);
  const approve = await client.callTool({ name: 'proposals_approve', arguments: { namespace: FACTORY, name } });
  const decline = await client.callTool({ name: 'proposals_decline', arguments: { namespace: FACTORY, name } });
  await client.close();
  assert.ok(names.includes('propose'), 'the caller may propose');
  assert.ok(!names.includes('proposals_approve') && !names.includes('proposals_decline'), 'it is offered neither judgement');
  assert.equal(approve.isError, true, 'the approval is refused');
  assert.equal(decline.isError, true, 'the decline is refused');
  assert.equal(await phaseOf(name), 'waiting');
});

test('a line found by factory_search is proposed by an edit of it alone, proposed by its caller, and approved leaves every other file as it was', async () => {
  await definitionsIndexed(root);
  const press = path.join(tree, 'workflows', 'press');
  const [plan, ship] = ['plan.md', 'ship.md'].map((file) => fs.readFileSync(path.join(press, file), 'utf8'));
  const editor = await connected(editToken);
  const found = await editor.callTool({
    name: 'factory_search',
    arguments: { name: FACTORY, pattern: '^Then say what', kind: 'Workflow' },
  });
  assert.notEqual(found.isError, true, JSON.stringify(found.content));
  const [line] = (found.structuredContent as DefinitionMatches).items;
  assert.ok(line?.step !== undefined);
  const object = {
    kind: line.kind,
    metadata: { name: line.name, resourceVersion: line.resourceVersion },
    edits: [{ step: line.step, old: 'Then say', new: 'Then write' }],
  };
  const made = await editor.callTool({ name: 'propose', arguments: { namespace: FACTORY, title: 'Write it', objects: [object] } });
  await editor.close();
  assert.notEqual(made.isError, true, JSON.stringify(made.content));
  const proposal = made.structuredContent as Proposal;
  assert.equal(proposal.status.proposedBy.user, 'pport-editor');
  const [held] = (await readOf(proposal.metadata.name)).spec.objects;
  assert.ok(held?.spec !== undefined && !('edits' in held), 'the proposal holds the whole object, and no edit');
  const person = await connected(personToken);
  const approved = await person.callTool({ name: 'proposals_approve', arguments: { namespace: FACTORY, name: proposal.metadata.name } });
  await person.close();
  assert.equal((approved.structuredContent as Proposal | undefined)?.status.phase, 'applied', JSON.stringify(approved.content));
  assert.equal(fs.readFileSync(path.join(press, 'plan.md'), 'utf8'), plan?.replace('Then say', 'Then write'));
  assert.equal(fs.readFileSync(path.join(press, 'ship.md'), 'utf8'), ship);
});

test('a name said on seven lines of two workflows and a skill is found in one call and renamed by another, under 4,000 characters', async () => {
  await definitionsIndexed(root);
  const client = await connected(editToken);
  const old = 'docs.old-mill.example';
  const found = await client.callTool({ name: 'factory_search', arguments: { name: FACTORY, pattern: old, fixed: 'true' } });
  const { items } = found.structuredContent as DefinitionMatches;
  assert.equal(items.length, 7, JSON.stringify(found.content));
  const named = [...new Set(items.map(({ kind, name }) => `${kind}/${name}`))];
  const definitions = named.map((one) => items.filter(({ kind, name }) => `${kind}/${name}` === one));
  const objects = definitions.map((lines) => ({
    kind: lines[0]?.kind,
    metadata: { name: lines[0]?.name, resourceVersion: lines[0]?.resourceVersion },
    edits: lines.map(({ step, text }) => ({
      ...(step !== undefined && { step }),
      old: text,
      new: text.replaceAll(old, 'docs.mill.example'),
    })),
  }));
  const call = { name: 'propose', arguments: { namespace: FACTORY, title: 'The docs have moved', objects } };
  assert.ok(JSON.stringify(call).length < 4_000, String(JSON.stringify(call).length));
  const made = await client.callTool(call);
  await client.close();
  assert.notEqual(made.isError, true, JSON.stringify(made.content));
  assert.ok(JSON.stringify(made.content).length < 4_000, 'nor is the whole workflow sent back');
  const { spec, status } = await readOf((made.structuredContent as Proposal).metadata.name);
  assert.deepEqual([status.phase, status.widens, spec.objects.length], ['waiting', false, 3]);
  const said = JSON.stringify(spec);
  assert.deepEqual([said.includes(old), said.split('docs.mill.example').length - 1], [false, 7], 'each line says the new name');
});
