/**
 * The Proposal door's two layers held to its walks (`test/proposal-walks.ts`): the rooted door, each walk on the keyspace of a fresh
 * scratch store, and the memory stand-in, each on a keyspace in memory of its own — what the one says, the other says. And what only a
 * store's root can be asked: a read of a store with no keyspace makes no file, a read by phase reads the phase column, and a
 * move and its line in the feed are written together or not at all.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { scratch } from 'test-kit/scratch';
import { acted, doorFrom, settled, walkedOn } from '../../test/door-walks.ts';
import { aProposal, PROPOSAL_WALKS } from '../../test/proposal-walks.ts';
import { readFeed } from '../../test/feed-sync.ts';
import { StoreRoot } from '../config/root.store.ts';
import { keyspaceAt, keyspaceFile } from '../keyspace/keyspace.store.ts';
import { ProposalDoor, type ProposalDoorShape } from './proposal.store.ts';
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

test('a store with no keyspace is read as holding no proposal, and the read makes no file', async () => {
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

test('REFUSED: a decline whose status names no one is Invalid, and the proposal stays as it was', async () => {
  const root = scratch('wf-proposal-decline-');
  const door = rootedAt(root);
  const made = await settled(door.proposals.create(aProposal('implementer-aaaaa')));
  const { phase: _phase, ...status } = made.status;
  assert.deepEqual(await acted(door.proposals.move(made, 'decline', status)), { refused: 'Invalid' });
  assert.equal((await settled(door.proposals.read('acme', 'implementer-aaaaa')))?.status.phase, 'waiting');
});

/** The reasons of the lines the feed of the store `root` holds, in order. */
const reasonsAt = (root: string) => readFeed(root, 0).lines.map((line) => line.reason);

test('REFUSED: a move from a revision the proposal is no longer at is a Conflict, and the feed holds no line of it', async () => {
  const root = scratch('wf-proposal-line-stale-');
  const door = rootedAt(root);
  const made = await settled(door.proposals.create(aProposal('implementer-aaaaa')));
  await settled(door.proposals.move(made, 'approve', { ...made.status }));
  assert.deepEqual(await acted(door.proposals.move(made, 'approve', { ...made.status })), { refused: 'Conflict' });
  assert.deepEqual(reasonsAt(root), ['AwaitingApproval', 'Approved']);
});

test('a move whose line the feed cannot take is not made, so asked again it is said once', async () => {
  const root = scratch('wf-proposal-line-cut-');
  const door = rootedAt(root);
  const made = await settled(door.proposals.create(aProposal('implementer-aaaaa')));
  const keyspace = await Effect.runPromise(keyspaceAt(keyspaceFile(root)));
  const asked = (sql: string) => Effect.runPromise(keyspace.within((tx) => tx.rows.run(sql, [])));
  await asked("CREATE TRIGGER cut BEFORE INSERT ON feed BEGIN SELECT RAISE(ABORT, 'cut'); END");
  await assert.rejects(settled(door.proposals.move(made, 'approve', { ...made.status })));
  assert.equal((await settled(door.proposals.read('acme', 'implementer-aaaaa')))?.status.phase, 'waiting');
  await asked('DROP TRIGGER cut');
  await settled(door.proposals.move(made, 'approve', { ...made.status }));
  assert.deepEqual(reasonsAt(root), ['AwaitingApproval', 'Approved']);
});

test('one filed with its approval is made approved, and the feed says it once, waiting on nobody', async () => {
  const root = scratch('wf-proposal-line-approved-');
  const door = rootedAt(root);
  const approvedBy = { by: 'person', user: 'owner', at: '2026-11-02T00:00:00.000Z' } as const;
  const made = await settled(door.proposals.create(aProposal('implementer-aaaaa'), approvedBy));
  assert.deepEqual([made.status.phase, made.status.approvedBy], ['approved', approvedBy]);
  assert.deepEqual(reasonsAt(root), ['Approved']);
});
