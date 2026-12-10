/**
 * The Proposal door's two layers held to its walks (`test/proposal-walks.ts`): the rooted door, each walk on the keyspace of a fresh
 * scratch store, and the memory stand-in, each on a keyspace in memory of its own — what the one says, the other says. And what only a
 * store's root can be asked: the import of the proposal files of before the keyspace, moved aside once imported, a key the keyspace holds
 * kept, a file that does not read left where it is.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { scratch } from 'test-kit/scratch';
import { acted, doorFrom, settled, walkedOn } from '../../test/door-walks.ts';
import { aProposal, DECLINED_BY, PROPOSAL_WALKS } from '../../test/proposal-walks.ts';
import { StoreRoot } from '../config/root.store.ts';
import { keyspaceAt, keyspaceFile } from '../keyspace/keyspace.store.ts';
import {
  ProposalDoor,
  proposalKeyspace,
  proposalsImported,
  proposalsMoved,
  proposalsRewritten,
  type ProposalDoorShape,
} from './proposal.store.ts';
import { proposalDoorMemory } from './memory.store.ts';

/** The rooted door at `root`: each method given the store's root, as a program composed at it is. */
function rootedAt(root: string) {
  const door = Effect.runSync(ProposalDoor);
  const given = Object.fromEntries(
    Object.entries(door.proposals).map(([name, method]) => [
      name,
      (...args: never[]) => Effect.provideService((method as (...a: never[]) => Effect.Effect<unknown>)(...args), StoreRoot, root),
    ]),
  );
  return { proposals: given } as unknown as ProposalDoorShape;
}

for (const [name, body] of walkedOn(PROPOSAL_WALKS, () => {
  const root = scratch('wf-proposal-door-');
  return { door: rootedAt(root), root, layer: 'keyspace' };
}))
  test(`keyspace: ${name}`, body);

for (const [name, body] of walkedOn(PROPOSAL_WALKS, () => {
  const root = scratch('wf-proposal-memory-');
  return { door: doorFrom(ProposalDoor, proposalDoorMemory(root)), root, layer: 'memory' };
}))
  test(`memory: ${name}`, body);

/** The file of the proposal `name` of `factory` in the store `root`, as stores before the keyspace kept it. */
const fileOf = (root: string, factory: string, name: string) => path.join(root, 'factories', factory, 'proposals', `${name}.json`);

/** `proposal` planted as a file of before the keyspace, with a digest for its version, as those stores stamped it. */
function planted(
  root: string,
  factory: string,
  name: string,
  text = JSON.stringify({
    ...aProposal(name, factory),
    metadata: { ...aProposal(name, factory).metadata, resourceVersion: 'sha256-0123' },
  }),
) {
  const file = fileOf(root, factory, name);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
  return file;
}

/** What is under `dir`, as paths from it, sorted; none where it is not there. */
const under = (dir: string) =>
  fs.existsSync(dir) ? (fs.readdirSync(dir, { recursive: true }) as string[]).filter((p) => p.endsWith('.json')).sort() : [];

test('a store’s proposal files are imported on the first open, each moved aside under imported/proposals/, and a second open makes none twice', async () => {
  const root = scratch('wf-proposal-import-');
  planted(root, 'acme', 'implementer-aaaaa');
  planted(root, 'acme', 'shipper-bbbbb');
  planted(root, 'zeta', 'implementer-ccccc');
  const door = rootedAt(root);
  assert.deepEqual(await settled(door.proposals.factories()), ['acme', 'zeta']);
  const read = await settled(door.proposals.read('acme', 'implementer-aaaaa'));
  assert.match(read?.metadata.resourceVersion ?? '', /^[1-9][0-9]*$/, 'read at its revision, not the digest of the file');
  assert.deepEqual(under(path.join(root, 'factories')), []);
  assert.deepEqual(under(path.join(root, 'imported', 'proposals')), [
    path.join('acme', 'implementer-aaaaa.json'),
    path.join('acme', 'shipper-bbbbb.json'),
    path.join('zeta', 'implementer-ccccc.json'),
  ]);
  planted(root, 'acme', 'implementer-aaaaa');
  assert.equal(await Effect.runPromise(proposalsImported(root, await Effect.runPromise(proposalKeyspace(root)))), 0, 'none made twice');
  assert.deepEqual(
    (await settled(rootedAt(root).proposals.list('acme'))).map((p) => p.metadata.name),
    ['implementer-aaaaa', 'shipper-bbbbb'],
  );
});

test('a file whose key the keyspace holds is moved aside, and the keyspace keeps its own record', async () => {
  const root = scratch('wf-proposal-import-');
  const door = rootedAt(root);
  const made = await settled(door.proposals.create(aProposal('implementer-aaaaa')));
  const { phase: _phase, ...status } = made.status;
  await settled(door.proposals.move(made, 'decline', { ...status, declinedBy: DECLINED_BY }));
  planted(root, 'acme', 'implementer-aaaaa');
  const keyspace = await Effect.runPromise(proposalKeyspace(root));
  assert.equal(await Effect.runPromise(proposalsImported(root, keyspace)), 0);
  assert.equal((await settled(door.proposals.read('acme', 'implementer-aaaaa')))?.status.phase, 'declined');
  assert.deepEqual(under(path.join(root, 'factories')), []);
  assert.deepEqual(under(path.join(root, 'imported', 'proposals')), [path.join('acme', 'implementer-aaaaa.json')]);
});

test('a file that does not read stays where it is, and the rest are imported', async () => {
  const root = scratch('wf-proposal-import-');
  const bad = planted(root, 'acme', 'implementer-aaaaa', '{');
  planted(root, 'acme', 'shipper-bbbbb');
  const door = rootedAt(root);
  assert.deepEqual(
    (await settled(door.proposals.list('acme'))).map((p) => p.metadata.name),
    ['shipper-bbbbb'],
  );
  assert.equal(fs.existsSync(bad), true);
});

test('REFUSED: a file larger than a record holds stops the import before anything moves, Invalid', async () => {
  const root = scratch('wf-proposal-import-');
  const small = planted(root, 'acme', 'implementer-aaaaa');
  const p = aProposal('shipper-bbbbb');
  planted(root, 'acme', 'shipper-bbbbb', JSON.stringify({ ...p, status: { ...p.status, message: 'x'.repeat(1_572_864) } }));
  assert.deepEqual(await acted(rootedAt(root).proposals.list('acme')), { refused: 'Invalid' });
  assert.equal(fs.existsSync(small), true);
  assert.deepEqual(under(path.join(root, 'imported')), []);
});

test('a store with no keyspace and no proposal file is read as holding no proposal, and the read makes no file', async () => {
  const root = scratch('wf-proposal-unmade-');
  const door = rootedAt(root);
  assert.deepEqual(await settled(door.proposals.listed('acme')), { items: [], revision: 0 });
  assert.deepEqual(await settled(door.proposals.factories()), []);
  assert.equal(await settled(door.proposals.read('acme', 'implementer-aaaaa')), undefined);
  assert.deepEqual(fs.readdirSync(root), []);
});

test('a read by phase reads the phase column: the Files of the proposals outside the phases are not read', async () => {
  const root = scratch('wf-proposal-phases-');
  const door = rootedAt(root);
  const names = ['implementer-aaaaa', 'implementer-bbbbb', 'implementer-ccccc'];
  for (const name of names) await settled(door.proposals.create(aProposal(name)));
  const made = await settled(door.proposals.read('acme', 'implementer-aaaaa'));
  assert.ok(made);
  await settled(door.proposals.move(made, 'approve', { ...made.status }));
  const keyspace = await Effect.runPromise(keyspaceAt(keyspaceFile(root)));
  const named = await Effect.runPromise(
    keyspace.rows.all<{ readonly name: string; readonly objects_file: string }>('SELECT name, objects_file FROM proposals ORDER BY name'),
  );
  for (const row of named) if (row.name !== 'implementer-aaaaa') fs.rmSync(path.join(root, 'files', 'acme', row.objects_file));
  assert.deepEqual(
    (await settled(door.proposals.inPhases('acme', ['approved']))).map((p) => p.metadata.name),
    ['implementer-aaaaa'],
  );
});

test('a second open moves nothing: the records Kine held are rows of the tables, and Kine holds none', async () => {
  const root = scratch('wf-proposal-moved-');
  const raw = await Effect.runPromise(keyspaceAt(keyspaceFile(root)));
  await Effect.runPromise(
    raw.write('/registry/proposals/acme/implementer-aaaaa', {
      verb: 'create',
      expected: null,
      value: JSON.stringify({
        ...aProposal('implementer-aaaaa'),
        metadata: { ...aProposal('implementer-aaaaa').metadata, resourceVersion: undefined },
      }),
    }),
  );
  const held = await Effect.runPromise(raw.get('/registry/proposals/acme/implementer-aaaaa'));
  assert.ok(held);
  assert.equal(await Effect.runPromise(proposalsMoved(root, raw)), 1);
  assert.equal(await Effect.runPromise(proposalsMoved(root, raw)), 0);
  assert.deepEqual((await Effect.runPromise(raw.list('/registry/proposals/'))).records, []);
  const read = await settled(rootedAt(root).proposals.read('acme', 'implementer-aaaaa'));
  assert.equal(read?.metadata.resourceVersion, String(held.revision), 'a moved proposal keeps its revision');
  assert.equal(read?.spec.objects.length, 1);
});

/** A record of a proposal as an older release wrote it: no title, and the reason it may carry as `why`. */
const oldRecord = (name: string, phase: string, spec: object, status: object = {}) =>
  JSON.stringify({
    apiVersion: 'nemia/v1',
    kind: 'Proposal',
    metadata: { name, namespace: 'acme', creationTimestamp: '2026-11-01T00:00:00.000Z' },
    spec: { objects: [{ kind: 'Workflow', metadata: { name: 'dev', resourceVersion: 'abc' }, spec: { steps: [] } }], ...spec },
    status: {
      phase,
      proposedBy: { agent: 'implementer' },
      changes: [{ resource: 'workflows', name: 'dev', verb: 'update', access: 'same' }],
      widens: false,
      ...status,
    },
  });

test('records of before titles fail to list, are rewritten once the store is opened through the door, and a second open writes nothing', async () => {
  const root = scratch('wf-proposal-rewrite-');
  const raw = await Effect.runPromise(keyspaceAt(keyspaceFile(root)));
  const approvedBy = { by: 'person', user: 'owner', at: '2026-11-02T00:00:00.000Z' };
  const records: [string, string][] = [
    [
      'acme/applied-aaaaa',
      oldRecord('applied-aaaaa', 'applied', { why: 'Plan it. Then write it.' }, { approvedBy, before: [], revisions: ['workflow dev 2'] }),
    ],
    ['acme/declined-bbbbb', oldRecord('declined-bbbbb', 'declined', {})],
    ['acme/failed-ccccc', oldRecord('failed-ccccc', 'failed', { why: 'A reason' }, { approvedBy, written: ['workflow dev'] })],
    ['zeta/waiting-ddddd', oldRecord('waiting-ddddd', 'waiting', { why: 'First line\nSecond line' })],
    ['zeta/titled-eeeee', oldRecord('titled-eeeee', 'waiting', { title: 'Already titled' })],
  ];
  for (const [key, value] of records)
    await Effect.runPromise(raw.write(`/registry/proposals/${key}`, { verb: 'create', expected: null, value }));
  const before = await Effect.runPromise(raw.get('/registry/proposals/zeta/titled-eeeee'));

  const door = rootedAt(root);
  const acme = await settled(door.proposals.list('acme'));
  assert.deepEqual(Object.fromEntries(acme.map((p) => [p.metadata.name, [p.spec.title, p.spec.body]])), {
    'applied-aaaaa': ['Plan it.', 'Then write it.'],
    'declined-bbbbb': ['Change Workflow dev', undefined],
    'failed-ccccc': ['A reason', undefined],
  });
  const applied = acme.find((p) => p.metadata.name === 'applied-aaaaa');
  assert.deepEqual(applied?.status.approvedBy, approvedBy);
  const zeta = await settled(door.proposals.list('zeta'));
  assert.deepEqual(zeta.map((p) => p.spec.title).sort(), ['Already titled', 'First line']);
  const after = zeta.find((p) => p.metadata.name === 'titled-eeeee');
  assert.equal(after?.metadata.resourceVersion, String(before?.revision), 'a record with a title keeps its revision');
  assert.deepEqual((await Effect.runPromise(raw.list('/registry/proposals/'))).records, [], 'every record moved out of Kine');

  assert.equal(await Effect.runPromise(proposalsRewritten(raw)), 0, 'a second open writes nothing');
});

test('a proposal file of before the keyspace that holds a why is imported titled', async () => {
  const root = scratch('wf-proposal-import-');
  const old = JSON.parse(oldRecord('implementer-aaaaa', 'waiting', { why: 'Tidy up. Because.' }));
  planted(root, 'acme', 'implementer-aaaaa', JSON.stringify({ ...old, metadata: { ...old.metadata, resourceVersion: 'sha256-0123' } }));
  const read = await settled(rootedAt(root).proposals.read('acme', 'implementer-aaaaa'));
  assert.equal(read?.spec.title, 'Tidy up.');
  assert.equal(read?.spec.body, 'Because.');
});

test('REFUSED: a decline whose status names no one is Invalid, and the proposal stays as it was', async () => {
  const root = scratch('wf-proposal-decline-');
  const door = rootedAt(root);
  const made = await settled(door.proposals.create(aProposal('implementer-aaaaa')));
  const { phase: _phase, ...status } = made.status;
  assert.deepEqual(await acted(door.proposals.move(made, 'decline', status)), { refused: 'Invalid' });
  assert.equal((await settled(door.proposals.read('acme', 'implementer-aaaaa')))?.status.phase, 'waiting');
});
