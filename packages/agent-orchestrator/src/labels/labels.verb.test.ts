/**
 * `nemia label runs/<run>` and `nemia label cards/<name>` over the Run and Card doors' memory: a key set, a change refused without
 * `--overwrite` and taken with it, a key removed, an absent one said as no change (the verb reads no status, so a finished run is
 * labelled as any), a card's other keys and body kept, and the refusals — each by its kind, exit 2 and the facts it names.
 */
import type { RefusalRemedy } from 'objects';
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { Effect, Exit, Layer } from 'effect';
import { labelCard, labelRun } from './labels.verb.ts';
import { RunDoor } from '../runs/runs.store.ts';
import { runDoorMemory } from '../runs/memory.store.ts';
import { CardDoor } from '../cards/cards.store.ts';
import { cardDoorMemory } from '../cards/memory.store.ts';
import { CardName } from '../inbox/inbox.model.ts';
import { RunId } from '../record/record.model.ts';
import { aRun } from '../../test/run-walks.ts';
import { aFactory } from '../../test/factory-walks.ts';
import { FactoryDoor } from '../factory/door/factories.store.ts';
import type { Factory } from '../factory/factory.ts';
import { factoryDoorMemory } from '../factory/door/memory.store.ts';

/** A program run over fresh memory doors, a run `r-1` and a card `cache-a1` planted first: its exit. */
function over<A, E>(program: Effect.Effect<A, E>, card = '---\nworkflow: build\nfrom: a-1x2y\n---\nCache the views.\n') {
  const plant = Effect.gen(function* () {
    yield* (yield* RunDoor).runs.create(aRun('r-1'));
    yield* (yield* CardDoor).cards.add(CardName.read('cache-a1'), card);
  });
  return Effect.runSync(
    Effect.exit(Effect.andThen(plant, program).pipe(Effect.provide(Layer.mergeAll(runDoorMemory(), cardDoorMemory())))),
  );
}

/** The refusal an exit failed with: its kind, exit code and words. */
function refusal(exit: Exit.Exit<unknown, unknown>) {
  assert.equal(Exit.isFailure(exit), true, 'refused');
  if (!Exit.isFailure(exit)) throw new Error('unreachable');
  const failure = exit.cause.reasons.find((r) => r._tag === 'Fail');
  assert.ok(failure && failure._tag === 'Fail', 'a failure, not a defect');
  const error: { _tag: string; exitCode: number; message: string; details?: object } = failure.error as never;
  return error;
}

const value = <A>(exit: Exit.Exit<A, unknown>) => {
  if (!Exit.isSuccess(exit)) assert.fail(`refused: ${JSON.stringify(exit.cause)}`);
  return exit.value;
};

test('`nemia label runs/<run>`: set, change refused without --overwrite and taken with it, removed, an absent key no change', () => {
  const set = value(over(labelRun('r-1', ['team=core'])));
  assert.deepEqual(set, { kind: 'Run', name: 'r-1', labels: { team: 'core' }, was: {} });

  const stored = value(
    over(
      Effect.gen(function* () {
        yield* labelRun('r-1', ['team=core']);
        const refused = yield* Effect.flip(labelRun('r-1', ['team=infra']));
        const changed = yield* labelRun('r-1', ['team=infra'], true);
        const removed = yield* labelRun('r-1', ['team-', 'x-']);
        const run = yield* (yield* RunDoor).runs.read(RunId.read('r-1'));
        return { refused, changed, removed, labels: run.labels };
      }),
    ),
  );
  assert.deepEqual([stored.refused._tag, stored.refused.exitCode], ['Invalid', 2]);
  assert.deepEqual(stored.refused.details, {
    kind: 'Run',
    name: 'r-1',
    causes: [{ reason: 'FieldValueInvalid', field: 'metadata.labels' }],
  });
  assert.deepEqual(stored.changed, { kind: 'Run', name: 'r-1', labels: { team: 'infra' }, was: { team: 'core' } });
  assert.deepEqual(stored.removed.labels, {});
  assert.equal(stored.labels, undefined, 'the map emptied leaves the run with none');

  assert.deepEqual(stored.removed.was, { team: 'infra' }, 'what the removal took off, which the client says as removed');
});

test('`nemia label cards/<name>`: its labels: written, every other key and the body kept, and edited again', () => {
  const read = value(
    over(
      Effect.gen(function* () {
        const done = yield* labelCard('cache-a1', ['team=core', 'area=inbox']);
        const text = yield* (yield* CardDoor).cards.read(CardName.read('cache-a1'));
        const again = yield* labelCard('cache-a1', ['area-']);
        return { done, text, again };
      }),
    ),
  );
  assert.deepEqual(read.done, { kind: 'Card', name: 'cache-a1', labels: { team: 'core', area: 'inbox' }, was: {} });
  assert.equal(read.text, '---\nworkflow: build\nfrom: a-1x2y\nlabels:\n  area: inbox\n  team: core\n---\nCache the views.\n');
  assert.deepEqual(read.again.labels, { team: 'core' });
});

describe('REFUSED: an unknown run, an unknown card, a malformed edit, a reserved key, no edit at all — by kind, exit 2 and the facts named', () => {
  const rows: Record<string, [Effect.Effect<unknown, unknown>, tag: string]> = {
    'a run the store does not have': [labelRun('r-gone', ['team=core']), 'NotFound'],
    'a card the inbox does not have': [labelCard('gone-b2', ['team=core']), 'NotFound'],
    'an edit that is neither key=value nor key-': [labelRun('r-1', ['team']), 'Invalid'],
    'a reserved key': [labelRun('r-1', ['reason=x']), 'Invalid'],
    'a closed key': [labelCard('cache-a1', ['factory=x']), 'Invalid'],
    'no edit': [labelRun('r-1', []), 'Invalid'],
    'an id that is not a run’s': [labelRun('R 1', ['team=core']), 'Invalid'],
  };
  const labels = (kind: 'Run' | 'Card', name: string, reason: string) => ({ kind, name, causes: [{ reason, field: 'metadata.labels' }] });
  const details: Record<string, object> = {
    'a run the store does not have': { kind: 'Run', name: 'r-gone' },
    'a card the inbox does not have': { kind: 'Card', name: 'gone-b2' },
    'an edit that is neither key=value nor key-': labels('Run', 'r-1', 'FieldValueInvalid'),
    'a reserved key': labels('Run', 'r-1', 'FieldValueInvalid'),
    'a closed key': labels('Card', 'cache-a1', 'FieldValueInvalid'),
    'an id that is not a run’s': { kind: 'Run', name: 'R 1', causes: [{ reason: 'FieldValueInvalid', field: 'metadata.name' }] },
    'no edit': labels('Run', 'r-1', 'FieldValueRequired'),
  };
  for (const [row, [program, tag]] of Object.entries(rows))
    test(row, () => {
      const err = refusal(over(program));
      assert.deepEqual([err._tag, err.exitCode], [tag, 2], err.message);
      assert.deepEqual({ ...err.details, remedies: undefined }, { ...details[row], remedies: undefined });
    });
});

describe('REFUSED: a label its factory does not take, on a run or a card of it, nothing written; a key it names not passes', () => {
  const card = '---\nworkflow: build\nfactory: alpha\n---\nCache the views.\n';
  const inAlpha = <A, E>(program: Effect.Effect<A, E>) => {
    const plant = Effect.gen(function* () {
      yield* (yield* FactoryDoor).factories.create(aFactory('alpha', { labelValues: { work: ['feature', 'fix'] } }));
      const runs = yield* RunDoor;
      yield* runs.runs.create({ ...aRun('r-2'), factory: 'alpha' });
      yield* runs.labels.put(RunId.read('r-2'), { work: 'store' });
      yield* (yield* CardDoor).cards.add(CardName.read('cache-a1'), card);
    });
    const layer = Layer.mergeAll(runDoorMemory(), cardDoorMemory(), factoryDoorMemory());
    return Effect.runSync(Effect.exit(Effect.andThen(plant, program).pipe(Effect.provide(layer))));
  };
  test('labelRun and labelCard setting work=store are Invalid, naming it, and the labels are as they were', () => {
    const run = inAlpha(
      Effect.gen(function* () {
        const refused = yield* Effect.flip(labelRun('r-2', ['work=other', 'team=core'], true));
        const after = yield* (yield* RunDoor).runs.read(RunId.read('r-2'));
        return { refused, labels: after.labels };
      }),
    );
    const ran = value(run);
    assert.equal(ran.refused._tag, 'Invalid');
    assert.deepEqual(ran.labels, { work: 'store' }, 'nothing written');
    const overwritten = refusal(inAlpha(labelRun('r-2', ['work=other'], true)));
    assert.deepEqual([overwritten._tag, overwritten.exitCode], ['Invalid', 2]);
    const { remedies, ...about } = overwritten.details as { remedies: Extract<RefusalRemedy, { again?: unknown }>[] };
    assert.deepEqual(about, { kind: 'Factory', name: 'alpha', causes: [{ reason: 'FieldValueInvalid', field: 'labels' }] });
    assert.deepEqual(remedies[0].again?.was, { labels: 'work=other' }, 'the label refused is the one another takes the place of');
    assert.deepEqual(remedies[0].again?.args.labels, { choice: ['work=feature', 'work=fix'] });
    const carded = inAlpha(
      Effect.gen(function* () {
        const refused = yield* Effect.flip(labelCard('cache-a1', ['work=store']));
        return { refused, text: yield* (yield* CardDoor).cards.read(CardName.read('cache-a1')) };
      }),
    );
    const read = value(carded);
    assert.equal(read.refused._tag, 'Invalid');
    assert.equal(read.text, card, 'nothing written');
  });
  test('a card edit that leaves a required key without a value is written and answers it; a run edit, and a factory requiring none, answer none', () => {
    const edit = (factory: Partial<Factory>, edits: readonly string[]) =>
      Effect.runSync(
        Effect.exit(
          Effect.gen(function* () {
            yield* (yield* FactoryDoor).factories.create(aFactory('alpha', factory));
            yield* (yield* CardDoor).cards.add(
              CardName.read('cache-a1'),
              '---\nworkflow: build\nfactory: alpha\nlabels:\n  team: core\n---\nCache the views.\n',
            );
            return yield* labelCard('cache-a1', edits);
          }).pipe(Effect.provide(Layer.mergeAll(runDoorMemory(), cardDoorMemory(), factoryDoorMemory()))),
        ),
      );
    const required = value(edit({ requiredLabels: ['team'], labelValues: { team: ['core', 'web'] } }, ['team-']));
    assert.deepEqual(required.labels, {});
    assert.deepEqual(required.labelsMissing, [{ key: 'team', takes: ['core', 'web'] }]);
    assert.equal(value(edit({ requiredLabels: ['team'] }, ['stage=a'])).labelsMissing, undefined);
    assert.equal(value(edit({}, ['team-'])).labelsMissing, undefined);
  });
  test('a key the factory names not is set on a run whose work=store stands, and a value it takes is set', () => {
    assert.deepEqual(value(inAlpha(labelRun('r-2', ['area=x']))).labels, { work: 'store', area: 'x' });
    assert.deepEqual(value(inAlpha(labelCard('cache-a1', ['work=fix']))).labels, { work: 'fix' });
  });
});
