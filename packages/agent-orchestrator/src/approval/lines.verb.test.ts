/**
 * The counts a list serves beside each change (`proposalsCounted`), and the memo that keeps them (`ProposalLines`): a proposal still to
 * apply is counted against the definitions as they stand now, from the proposal read whole where the memo holds no count at its revision;
 * one counted against its `before` carries its stored lines already (the Proposal door's list serves them), and one put aside carries
 * none, so none of those reads a thing; a process given no memo counts again and keeps nothing.
 */
import { expect, test } from 'vitest';
import assert from 'node:assert/strict';
import { Effect, Layer } from 'effect';
import { objectLines, type Proposal } from 'objects';
import { scratch } from 'test-kit/scratch';
import { aProposal } from '../../test/proposal-walks.ts';
import { ProposalDoor } from '../proposal/proposal.store.ts';
import { proposalDoorMemory } from '../proposal/memory.store.ts';
import { ProposalLines, proposalsCounted } from './lines.verb.ts';

const PLACE = { home: '/nowhere-a-store-lives' };

/** A waiting proposal `name` that makes one Workflow, whose spec is `spec`. */
const making = (name: string, spec: unknown) => {
  const p = aProposal(name);
  const object = { kind: 'Workflow', metadata: { name: 'dev' }, spec } as Proposal['spec']['objects'][number];
  return {
    ...p,
    spec: { objects: [object], title: 'A change' },
    status: { ...p.status, changes: [{ resource: 'workflows', name: 'dev', verb: 'create' as const, access: 'same' as const }] },
  };
};

const NOW = { steps: [{ name: 'plan', keys: {}, body: 'one\nTWO\nthree\nfour' }] };

const linesOf = (p: Proposal) => p.status.changes.map((c) => (c as { lines?: unknown }).lines);

/** The counts of `proposals`, over the door and the memo `layer` gives. */
const run = <A>(effect: Effect.Effect<A, unknown, any>, layer: Layer.Layer<never>) =>
  Effect.runPromise(effect.pipe(Effect.provide(layer)) as Effect.Effect<A>);

/** A layer of a door in memory and a memo, and the door's list of the proposals it was given. */
async function listed(memo: (typeof ProposalLines)['Service'], ...made: Proposal[]) {
  const door = proposalDoorMemory(scratch('wf-lines-'));
  const layer = Layer.merge(door, Layer.succeed(ProposalLines)(memo));
  for (const p of made)
    await run(
      Effect.flatMap(ProposalDoor, (d) => d.proposals.create(p)),
      layer,
    );
  const { items } = await run(
    Effect.flatMap(ProposalDoor, (d) => d.proposals.listed('acme')),
    layer,
  );
  return { items, layer };
}

test('a proposal still to apply is counted against the definitions now, read whole', async () => {
  const { items, layer } = await listed(new Map(), making('implementer-aaaaa', NOW));
  const [counted] = await run(proposalsCounted(PLACE, 'acme', items), layer);
  assert.deepEqual(linesOf(counted), [objectLines('Workflow', 'dev', 'create', undefined, NOW)]);
});

test('a proposal counted against its before, or put aside, is left as it is and keeps no row', async () => {
  const memo = new Map();
  const layer = Layer.succeed(ProposalLines)(memo);
  const waiting = making('implementer-aaaaa', NOW);
  const applied = { ...waiting, status: { ...waiting.status, phase: 'applied' as const, before: [] } };
  const declined = { ...waiting, status: { ...waiting.status, phase: 'declined' as const } };
  const out = await run(proposalsCounted(PLACE, 'acme', [applied, declined]), layer);
  assert.deepEqual(out, [applied, declined]);
  assert.equal(memo.size, 0);
});

test('a second read at the same revision answers from the memo, and a record that moved is counted again', async () => {
  const memo = new Map();
  const { items, layer } = await listed(memo, making('implementer-aaaaa', NOW));
  await run(proposalsCounted(PLACE, 'acme', items), layer);
  const row = memo.get('acme/implementer-aaaaa');
  expect(row).toBeDefined();
  await run(proposalsCounted(PLACE, 'acme', items), layer);
  assert.equal(memo.get('acme/implementer-aaaaa'), row);
  const moved = items.map((p) => ({ ...p, metadata: { ...p.metadata, resourceVersion: '99' } }));
  await run(proposalsCounted(PLACE, 'acme', moved), layer);
  assert.notEqual(memo.get('acme/implementer-aaaaa'), row);
});

test('a process given no memo counts and keeps nothing', async () => {
  const { items, layer } = await listed(undefined, making('implementer-aaaaa', NOW));
  const [counted] = await run(proposalsCounted(PLACE, 'acme', items), layer);
  assert.deepEqual(linesOf(counted), [objectLines('Workflow', 'dev', 'create', undefined, NOW)]);
});
