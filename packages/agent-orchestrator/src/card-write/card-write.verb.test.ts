/**
 * The Card's update (`replaceCard`) over the Run and Card doors' memory: a card written whole — its workflow, gate, `from:`, body and
 * labels — its `queued:` and factory kept, a write that keeps every key leaving the file as it was, byte for byte, and each refusal by
 * its kind and exit code with the file left as it was: no card, a card in another namespace, a started card, a stale `resourceVersion`,
 * a changed `queued`, no body, a `from:` naming a run the store lacks, a retired `repo:` set or changed, and a workflow changed to a path.
 * An old card's `repo:` stays editable: written back as read it is kept, left out it is taken off.
 */
import { beforeAll, describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { Effect, Exit, Layer } from 'effect';
import type { CardWrite } from 'objects';
import { detachFromCard, replaceCard } from './card-write.verb.ts';
import { RunDoor } from '../runs/runs.store.ts';
import { runDoorMemory } from '../runs/memory.store.ts';
import { CardDoor } from '../cards/cards.store.ts';
import { cardDoorMemory } from '../cards/memory.store.ts';
import { CardName } from '../inbox/inbox.model.ts';
import { parseInboxCard } from '../inbox/index.ts';
import { aRun } from '../../test/run-walks.ts';
import { aFactory } from '../../test/factory-walks.ts';
import { FactoryDoor } from '../factory/door/factories.store.ts';
import { factoryDoorMemory } from '../factory/door/memory.store.ts';

const QUEUED = '2026-11-01T10:00:00.000Z';

/** The card planted: queued, labelled, handed a run, in the factory `alpha`. */
/** The revision a card filed first stands at in a keyspace of its own: its record's, the first row written. */
const FILED_AT = '1';

const PLANTED = [
  '---',
  'workflow: build',
  `queued: ${QUEUED}`,
  'gate: design',
  'factory: alpha',
  'from: r-1',
  'labels:',
  '  team: core',
  '---',
  '',
  'Cache the views.',
  '',
].join('\n');

/** What a write of every key of the planted card as it is sends. */
const asIs = () => ({
  metadata: {},
  spec: { workflow: 'build', gate: 'design', from: ['r-1'], queued: QUEUED, body: '\nCache the views.' },
});

/**
 * A program run over fresh memory doors with runs `r-1` and `r-2` and the card `cache-a1` (`text`) planted first, a run started from
 * the card where `started`: its exit, and the card's text after it.
 */
function over<A, E>(
  program: Effect.Effect<A, E>,
  opts: { text?: string; started?: boolean; labelValues?: Readonly<Record<string, readonly string[]>> } = {},
) {
  const read = Effect.gen(function* () {
    return yield* (yield* CardDoor).cards.read(CardName.read('cache-a1'));
  });
  const all = Effect.gen(function* () {
    const runs = (yield* RunDoor).runs;
    yield* runs.create(aRun('r-1'));
    yield* runs.create(aRun('r-2'));
    if (opts.started) yield* runs.create({ ...aRun('r-3'), from: { inbox: 'cache-a1' } });
    if (opts.labelValues) yield* (yield* FactoryDoor).factories.create(aFactory('alpha', { labelValues: opts.labelValues }));
    yield* (yield* CardDoor).cards.add(CardName.read('cache-a1'), opts.text ?? PLANTED);
    const exit = yield* Effect.exit(program);
    return { exit, text: yield* read };
  });
  return Effect.runSync(all.pipe(Effect.provide(Layer.mergeAll(runDoorMemory(), cardDoorMemory(), factoryDoorMemory()))));
}

/** The refusal an exit failed with: its kind and exit code. */
function refusal(exit: Exit.Exit<unknown, unknown>) {
  if (!Exit.isFailure(exit)) assert.fail('refused');
  const failure = exit.cause.reasons.find((r) => r._tag === 'Fail');
  if (failure === undefined || failure._tag !== 'Fail') assert.fail(`a failure, not a defect: ${String(exit.cause)}`);
  const error = failure.error as { _tag: string; exitCode: number; details?: object };
  return [error._tag, error.exitCode];
}

/** The `details` an exit's refusal carries. */
function detailsOf(exit: Exit.Exit<unknown, unknown>) {
  if (!Exit.isFailure(exit)) assert.fail('refused');
  const failure = exit.cause.reasons.find((r) => r._tag === 'Fail');
  if (failure === undefined || failure._tag !== 'Fail') assert.fail(`a failure, not a defect: ${String(exit.cause)}`);
  return (failure.error as { details?: object }).details;
}

test('a card written whole: workflow, gate, from, body and labels written, queued and factory kept', () => {
  const write: CardWrite = {
    metadata: { labels: { team: 'infra', area: 'web' } },
    spec: { workflow: 'ship', gate: 'review', from: ['r-2', 'r-1'], queued: QUEUED, body: 'Cache the views, and the lists.' },
  };
  const { exit, text } = over(replaceCard('cache-a1', 'alpha', write));
  assert.equal(Exit.isSuccess(exit), true, String(exit));
  assert.equal(
    text,
    [
      '---',
      'workflow: ship',
      `queued: ${QUEUED}`,
      'gate: review',
      'factory: alpha',
      'from: r-2, r-1',
      'labels:',
      '  area: web',
      '  team: infra',
      '---',
      'Cache the views, and the lists.',
      '',
    ].join('\n'),
  );
});

test('a dry run of a good write answers what the write would make and writes nothing', () => {
  const write: CardWrite = {
    metadata: { labels: { team: 'infra', area: 'web' } },
    spec: { workflow: 'ship', gate: 'review', from: ['r-2', 'r-1'], queued: QUEUED, body: 'Cache the views, and the lists.' },
  };
  const real = over(replaceCard('cache-a1', 'alpha', write));
  const dry = over(
    Effect.gen(function* () {
      return yield* replaceCard('cache-a1', 'alpha', write, true);
    }),
  );
  assert.equal(Exit.isSuccess(dry.exit), true, String(dry.exit));
  if (!Exit.isSuccess(dry.exit)) return;
  assert.equal(dry.exit.value.text, real.text, 'the text the write would make');
  assert.deepEqual(dry.exit.value.card, parseInboxCard('cache-a1.md', real.text ?? ''));
  assert.equal(dry.exit.value.written, true);
  assert.equal(dry.text, PLANTED, 'nothing written');
});

test('labels left out are kept; an empty map takes them all off; a key left out of the spec is taken off', () => {
  const kept = over(replaceCard('cache-a1', 'alpha', { metadata: {}, spec: { workflow: 'build', queued: QUEUED, body: 'B' } }));
  assert.match(kept.text ?? '', /team: core/);
  assert.doesNotMatch(kept.text ?? '', /gate:|from:/, 'gate and from not sent are taken off');
  const cleared = over(replaceCard('cache-a1', 'alpha', { metadata: { labels: {} }, spec: { ...asIs().spec } }));
  assert.doesNotMatch(cleared.text ?? '', /labels:/);
});

test('a write keeping every key leaves the file byte-equal', () => {
  const { exit, text } = over(replaceCard('cache-a1', 'alpha', asIs()));
  assert.equal(Exit.isSuccess(exit), true, String(exit));
  assert.equal(text, PLANTED);
  const versioned = over(replaceCard('cache-a1', 'alpha', { ...asIs(), metadata: { resourceVersion: FILED_AT } }));
  assert.equal(Exit.isSuccess(versioned.exit), true, 'the version the card has is no stale one');
  assert.equal(versioned.text, PLANTED);
});

test('a file the card does not carry, taken off, is NotFound at its name in spec.files, and nothing is written', () => {
  const { exit, text } = over(detachFromCard('cache-a1', 'alpha', ['nope.txt']));
  assert.deepEqual(refusal(exit), ['NotFound', 2]);
  assert.deepEqual(detailsOf(exit), {
    kind: 'Card',
    name: 'cache-a1',
    causes: [{ reason: 'FieldValueNotFound', field: 'spec.files[nope.txt]' }],
  });
  assert.equal(text, PLANTED, 'nothing written');
});

describe('each refusal by its kind, and the file left as it was', () => {
  const rows: {
    name: string;
    write: CardWrite;
    name$?: string;
    namespace?: string;
    started?: boolean;
    says: [string, number];
    details?: object;
  }[] = [
    {
      name: 'no such card is NotFound',
      write: asIs(),
      name$: 'gone-a1',
      says: ['NotFound', 2],
      details: { kind: 'Card', name: 'gone-a1' },
    },
    { name: 'a card in another namespace is NotFound', write: asIs(), namespace: 'default', says: ['NotFound', 2] },
    { name: 'a started card is a Conflict', write: asIs(), started: true, says: ['Conflict', 2] },
    {
      name: 'a stale resourceVersion is a Conflict',
      write: { ...asIs(), metadata: { resourceVersion: 'not-the-one' } },
      says: ['Conflict', 2],
      details: { kind: 'Card', name: 'cache-a1' },
    },
    {
      name: 'a changed queued is Invalid',
      write: { ...asIs(), spec: { ...asIs().spec, queued: '2026-11-02T10:00:00.000Z' } },
      says: ['Invalid', 2],
    },
    {
      name: 'queued taken off is Invalid',
      write: { ...asIs(), spec: { workflow: 'build', body: 'B' } },
      says: ['Invalid', 2],
    },
    {
      name: 'no body is Invalid',
      write: { ...asIs(), spec: { ...asIs().spec, body: '' } },
      says: ['Invalid', 2],
      details: { kind: 'Card', name: 'cache-a1', causes: [{ reason: 'FieldValueRequired', field: 'spec.body' }] },
    },
    {
      name: 'a from: naming a run the store lacks is NotFound',
      write: { ...asIs(), spec: { ...asIs().spec, from: ['nope-9z9z'] } },
      says: ['NotFound', 2],
    },
    {
      name: 'a repo set on a card that has none is Invalid: it is retired',
      write: { ...asIs(), spec: { ...asIs().spec, repo: '/code/app' } },
      says: ['Invalid', 2],
      details: { kind: 'Card', name: 'cache-a1', causes: [{ reason: 'FieldValueNotSupported', field: 'spec.repo' }] },
    },
    {
      name: 'a workflow changed to a path is Invalid',
      write: { ...asIs(), spec: { ...asIs().spec, workflow: 'flows/dev' } },
      says: ['Invalid', 2],
    },
    {
      name: 'a bad label is Invalid',
      write: { ...asIs(), metadata: { labels: { 'not a key': 'x' } } },
      says: ['Invalid', 2],
    },
    {
      name: 'a new label under a key the feed reserves is Invalid',
      write: { ...asIs(), metadata: { labels: { lifecycle: 'beta' } } },
      says: ['Invalid', 2],
    },
  ];
  for (const row of rows) {
    for (const dryRun of [false, true]) {
      test(`${row.name}${dryRun ? ', as a dry run' : ''}`, () => {
        const { exit, text } = over(replaceCard(row.name$ ?? 'cache-a1', row.namespace ?? 'alpha', row.write, dryRun), {
          started: row.started ?? false,
        });
        assert.deepEqual(refusal(exit), row.says);
        if (row.details !== undefined)
          assert.deepEqual({ ...detailsOf(exit), remedies: undefined }, { ...row.details, remedies: undefined });
        assert.equal(text, PLANTED, 'nothing written');
      });
    }
  }
});

test('REFUSED: a label changed to a value its factory does not take is Invalid, nothing written; one that stands, sent back, is written', () => {
  const values = { team: ['infra'] };
  const refused = over(replaceCard('cache-a1', 'alpha', { ...asIs(), metadata: { labels: { team: 'store' } } }), { labelValues: values });
  assert.deepEqual(refusal(refused.exit), ['Invalid', 2]);
  assert.equal(refused.text, PLANTED, 'nothing written');
  const taken = over(replaceCard('cache-a1', 'alpha', { ...asIs(), metadata: { labels: { team: 'infra' } } }), { labelValues: values });
  assert.equal(Exit.isSuccess(taken.exit), true, String(taken.exit));
  const standing = over(replaceCard('cache-a1', 'alpha', { ...asIs(), spec: { ...asIs().spec, body: 'Cache it all.' } }), {
    labelValues: values,
  });
  assert.equal(Exit.isSuccess(standing.exit), true, 'team: core stands from before the rules, and is not judged');
  assert.match(standing.text ?? '', /team: core/);
});

describe("an old card's retired repo: written back as read is kept, changed is refused, left out is taken off", () => {
  let old!: string;
  beforeAll(() => {
    old = PLANTED.replace('workflow: build\n', 'workflow: build\nrepo: /x\n');
  });
  const withRepo = (repo?: string) => ({ ...asIs(), spec: { ...asIs().spec, ...(repo !== undefined ? { repo } : {}) } });
  test('written back with the same repo: accepted, the file unchanged', () => {
    const { exit, text } = over(replaceCard('cache-a1', 'alpha', withRepo('/x')), { text: old });
    assert.equal(Exit.isSuccess(exit), true, String(exit));
    assert.equal(text, old);
  });
  test('written with another repo: Invalid, the file unchanged', () => {
    const { exit, text } = over(replaceCard('cache-a1', 'alpha', withRepo('/y')), { text: old });
    assert.deepEqual(refusal(exit), ['Invalid', 2]);
    assert.equal(text, old);
  });
  test('written without its repo: accepted, the line taken off', () => {
    const { exit, text } = over(replaceCard('cache-a1', 'alpha', withRepo()), { text: old });
    assert.equal(Exit.isSuccess(exit), true, String(exit));
    assert.equal(text, PLANTED);
  });
});
