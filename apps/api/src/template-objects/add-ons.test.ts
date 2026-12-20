/**
 * The builtin add-ons on the api, on a scratch builtin folder, never the package's own: listed and read as `AddOn`s, from `add-ons/`
 * beside the builtin templates, the list as a Table where the request asks for one, and an unknown add-on a 404.
 *
 * Over the stand-ins (`appOver`), the builtin folder given to the app's layer.
 */
import '../../test/harness.ts';
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Layer, Schema } from 'effect';
import { testEngine } from 'agent-runtime/testing';
import { BuiltinTemplates, testPlace } from 'agent-orchestrator/testing';
import { AddOn, AddOnList, TABLE_ACCEPT, Table } from 'objects';
import { appOver, eachTest } from '../../test/placed.ts';
import { scratch } from 'test-kit/scratch';

const write = (file: string, text: string) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
};

/** A builtin folder whose `add-ons/` holds `proof`, which brings the agent `proofer` and inserts the step `proof` into `press`. */
const folder = scratch('nemia-api-add-ons-');
const proof = path.join(folder, 'add-ons', 'proof');
write(
  path.join(proof, 'nemia.yaml'),
  [
    'apiVersion: nemia.dev/v1alpha1',
    'kind: AddOn',
    'metadata:',
    '  name: proof',
    '  description: A second reader of each draft.',
    'spec:',
    '  version: 1.0.0',
    '  needs: { template: { name: mill } }',
    '  hires: { press/proof: proofer }',
    '  insert:',
    '    - { workflow: [press], node: proof, after: draft }',
    '',
  ].join('\n'),
);
write(path.join(proof, 'steps', 'proof.md'), '---\nkind: step\nplace: git\n---\nProof the draft.\n');
write(
  path.join(proof, 'agents', 'proofer', 'agent.yaml'),
  'apiVersion: nemia.dev/v1alpha1\nkind: Agent\nmetadata:\n  name: proofer\nspec:\n  role: Proofer\n  description: Proofs a draft.\n  harness: claude\n',
);
write(path.join(proof, 'agents', 'proofer', 'instructions.md'), 'You proof.\n');

const stand = eachTest(testPlace);
const standIn = eachTest(testEngine);
const app = eachTest(() => appOver(standIn(), stand(), Layer.succeed(BuiltinTemplates)(folder)));

/** The api's answer to a GET of `url`: its status and its body. */
async function get(url: string, headers?: Record<string, string>) {
  const res = await app().request(url, headers === undefined ? undefined : { headers });
  return { status: res.status, body: await res.json() };
}

test('the builtin add-ons are listed and read as AddOns', async () => {
  const list = await get('/api/addons');
  assert.equal(list.status, 200);
  assert.deepEqual(
    Schema.decodeUnknownSync(AddOnList)(list.body).items.map((o) => o.metadata.name),
    ['proof'],
  );
  const one = await get('/api/addons/proof');
  assert.equal(one.status, 200);
  const read = Schema.decodeUnknownSync(AddOn)(one.body);
  assert.equal(read.spec.version, '1.0.0');
  assert.equal(read.spec.description, 'A second reader of each draft.');
  assert.deepEqual(read.status.agents, ['proofer']);
  assert.equal(read.status.problems, undefined, 'the scratch add-on passes its check');
});

test('the list is a Table where the request asks for one', async () => {
  const table = await get('/api/addons', { accept: TABLE_ACCEPT });
  assert.equal(table.status, 200);
  const rows = Schema.decodeUnknownSync(Table)(table.body).rows;
  assert.deepEqual(
    rows.map((row) => row.cells.slice(0, 2)),
    [['proof', '1.0.0']],
  );
});

test('an add-on Nemia does not build in is a 404', async () => {
  assert.equal((await get('/api/addons/nowhere')).status, 404);
});
