/**
 * The counts a list serves beside each change (`proposalsCounted`), and the memo that keeps them (`ProposalLines`): an applied proposal
 * is counted against its `before`, one put aside carries none, a second read at the same revision answers from the memo, and a process
 * given no memo counts again and keeps nothing.
 */
import { expect, test } from 'vitest';
import assert from 'node:assert/strict';
import { Effect, Layer } from 'effect';
import type { Proposal } from 'objects';
import { aProposal } from '../../test/proposal-walks.ts';
import { ProposalLines, proposalLinesLayer, proposalsCounted } from './lines.verb.ts';

const PLACE = { home: '/nowhere-a-store-lives' };

/** An applied proposal `name` whose one Workflow went from `before` to `spec`, at revision `revision`. */
const applied = (name: string, revision: string, before: unknown, spec: unknown): Proposal => {
  const p = aProposal(name);
  const object = { ...p.spec.objects[0], spec } as Proposal['spec']['objects'][number];
  return {
    ...p,
    metadata: { ...p.metadata, resourceVersion: revision },
    spec: { objects: [object] },
    status: { ...p.status, phase: 'applied', before: [{ kind: 'Workflow', metadata: { name: 'dev' }, spec: before }] as never },
  };
};

const WAS = { steps: [{ name: 'plan', keys: {}, body: 'one\ntwo\nthree' }] };
const NOW = { steps: [{ name: 'plan', keys: {}, body: 'one\nTWO\nthree\nfour' }] };

const linesOf = (p: Proposal) => p.status.changes.map((c) => (c as { lines?: unknown }).lines);

/** The counts of `proposals`, over a memo layer; a proposal counted against its before reads no definition. */
const run = <A>(effect: Effect.Effect<A, unknown, any>, layer: Layer.Layer<never>) =>
  Effect.runPromise(effect.pipe(Effect.provide(layer)) as Effect.Effect<A>);

test('an applied proposal is counted against its before, and one put aside carries none', async () => {
  const declined = { ...applied('b', '2', WAS, NOW), status: { ...applied('b', '2', WAS, NOW).status, phase: 'declined' as const } };
  const [a, b] = await run(proposalsCounted(PLACE, 'acme', [applied('a', '1', WAS, NOW), declined]), proposalLinesLayer());
  assert.deepEqual(linesOf(a as Proposal), [{ added: 2, removed: 1 }]);
  assert.deepEqual(linesOf(b as Proposal), [undefined]);
});

test('an applied proposal that kept no before carries none', async () => {
  const p = applied('a', '1', WAS, NOW);
  const { before: _kept, ...status } = p.status;
  const [a] = await run(proposalsCounted(PLACE, 'acme', [{ ...p, status }]), proposalLinesLayer());
  assert.deepEqual(linesOf(a as Proposal), [undefined]);
});

test('a second read at the same revision answers from the memo, and a record that moved is counted again', async () => {
  const memo = new Map();
  const layer = Layer.succeed(ProposalLines)(memo);
  await run(proposalsCounted(PLACE, 'acme', [applied('a', '1', WAS, NOW)]), layer);
  const row = memo.get('acme/a');
  expect(row).toBeDefined();
  await run(proposalsCounted(PLACE, 'acme', [applied('a', '1', WAS, NOW)]), layer);
  assert.equal(memo.get('acme/a'), row);
  await run(proposalsCounted(PLACE, 'acme', [applied('a', '2', WAS, WAS)]), layer);
  assert.notEqual(memo.get('acme/a'), row);
  assert.deepEqual(memo.get('acme/a').lines, [{ added: 0, removed: 0 }]);
});

test('a proposal put aside leaves no row, and a process given no memo counts and keeps nothing', async () => {
  const memo = new Map();
  const layer = Layer.succeed(ProposalLines)(memo);
  await run(proposalsCounted(PLACE, 'acme', [applied('a', '1', WAS, NOW)]), layer);
  const aside = applied('a', '2', WAS, NOW);
  await run(proposalsCounted(PLACE, 'acme', [{ ...aside, status: { ...aside.status, phase: 'stale' } }]), layer);
  assert.equal(memo.has('acme/a'), false);
  const [kept] = await run(proposalsCounted(PLACE, 'acme', [applied('a', '1', WAS, NOW)]), Layer.succeed(ProposalLines)(undefined));
  assert.deepEqual(linesOf(kept as Proposal), [{ added: 2, removed: 1 }]);
});
