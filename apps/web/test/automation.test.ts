import assert from 'node:assert/strict';
import { test } from 'vitest';
import { holds } from '@emyann/tsverify';
import { triggerAddRefusalTestedSpec } from '../contracts/automation.contract.ts';
import { selectorTerms, triggerAddRefusal, triggerNameFor } from '../src/lib/automation.ts';

test('a new card trigger is named for its workflow, past every name a trigger of the factory holds', () => {
  assert.equal(triggerNameFor('dev', []), 'dev-cards');
  assert.equal(triggerNameFor('dev', ['dev-cards', 'dev-cards-2']), 'dev-cards-3');
  assert.equal(triggerNameFor('dev', ['dev']), 'dev-cards');
});

test('a selector is split into its terms at the commas outside parentheses', () => {
  assert.deepEqual(selectorTerms('a=1, b=2'), ['a=1', 'b=2']);
  assert.deepEqual(selectorTerms('area in (cli,api),work=fix'), ['area in (cli,api)', 'work=fix']);
  assert.deepEqual(selectorTerms('  '), []);
});

const TRIGGER_LAWS = Object.entries(triggerAddRefusalTestedSpec.ensures).map(
  ([name, law]) => [name, holds(law as never) as (run: { input: unknown[]; output: unknown }) => boolean] as const,
);

const LABELS = ['', '  ', 'area=cli', ' area=cli '];
const WORKFLOWS = [null, 'dev', 'fix'];
const HELD: readonly (readonly { labels: string; workflow: string }[])[] = [
  [],
  [{ labels: 'area=cli', workflow: 'dev' }],
  [
    { labels: ' area=cli', workflow: 'fix' },
    { labels: 'work=fix', workflow: 'dev' },
  ],
];

test('the form of a card trigger keeps the laws the verifier leaves to this test, on every small form', () => {
  for (const labels of LABELS)
    for (const workflow of WORKFLOWS)
      for (const held of HELD) {
        const input = [{ labels, workflow }, held];
        const output = triggerAddRefusal({ labels, workflow }, held);
        assert.deepEqual(
          TRIGGER_LAWS.filter(([, law]) => !law({ input, output })).map(([name]) => name),
          [],
          JSON.stringify(input),
        );
      }
});

test('each tested law of the trigger form refuses the break it names', () => {
  const ask = { labels: 'area=cli', workflow: 'dev' };
  const held = [{ labels: ' area=cli ', workflow: 'dev' }];
  const refused = (output: string | null) => TRIGGER_LAWS.filter(([, law]) => !law({ input: [ask, held], output })).map(([name]) => name);
  assert.deepEqual(refused(null), ['sentWhenWhole', 'sameLast']);
  assert.deepEqual(refused('same'), []);
  assert.deepEqual(
    TRIGGER_LAWS.filter(([, law]) => !law({ input: [ask, []], output: 'same' })).map(([name]) => name),
    ['sentWhenWhole'],
  );
});
