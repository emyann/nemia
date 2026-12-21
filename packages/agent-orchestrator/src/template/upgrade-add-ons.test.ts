/**
 * The cases a template's declared entries are judged on (`upgradeCases`). The contract leaves two of its laws unanswered by the solver
 * (`contracts/upgrade-add-on.contract.ts`, `compatiblePairJudged` and `onlyNamedValues`): these rows hold them on the shape that matters, a
 * condition on one setting at each of its values beside an entry with none.
 */
import assert from 'node:assert/strict';
import { test } from 'vitest';
import { upgradeCases } from './upgrade-add-ons.ts';

const ON = { name: 'proof', whenSetting: [{ key: 'remote', value: true }] };
const OFF = { name: 'rival', whenSetting: [{ key: 'remote', value: false }] };
const ALWAYS = { name: 'audit', whenSetting: [] };

/** Whether a case holds every setting `entry` is picked by. */
const holds = (entry: typeof ON, held: readonly { key: string; value: unknown }[]) =>
  entry.whenSetting.every((want) => held.some((one) => one.key === want.key && one.value === want.value));

test('each two entries that could be picked on one factory hold together on some case, and two that exclude each other on none', () => {
  const cases = upgradeCases([ON, OFF, ALWAYS]);
  assert.ok(
    cases.some((held) => held.length === 0),
    'the case that holds none is judged',
  );
  assert.ok(cases.some((held) => holds(ON, held) && holds(ALWAYS, held)));
  assert.ok(cases.some((held) => holds(OFF, held) && holds(ALWAYS, held)));
  assert.ok(!cases.some((held) => holds(ON, held) && holds(OFF, held)), 'one setting is never at two values');
});

test('a case names each key once, and only values an entry names', () => {
  const two = {
    name: 'both',
    whenSetting: [
      { key: 'remote', value: true },
      { key: 'mode', value: 'fast' },
    ],
  };
  for (const held of upgradeCases([ON, OFF, two])) {
    assert.equal(new Set(held.map((one) => one.key)).size, held.length);
    for (const one of held)
      assert.ok([ON, OFF, two].some((entry) => entry.whenSetting.some((want) => want.key === one.key && want.value === one.value)));
  }
});
