/**
 * The law of `upgradePicks` that tsverify leaves bounded (`upgradePicksTestedSpec`, `everyHoldingPicked`): each entry that holds, of an
 * add-on the factory has not and the person does not detach, is attached. The other laws are proved.
 */
import assert from 'node:assert/strict';
import { test } from 'vitest';
import { crossesMajor, upgradePicks } from './picked.ts';

const entry = (name: string, ...whenSetting: { key: string; value: string | number | boolean }[]) => ({ name, whenSetting });

test('each entry that holds is attached unless the factory has it or the person detaches it, each name once', () => {
  const declared = [
    entry('proof', { key: 'remote', value: true }),
    entry('rival', { key: 'remote', value: false }),
    entry('audit'),
    entry('audit', { key: 'remote', value: true }),
    entry('had'),
    entry('gone'),
  ];
  const held = [{ key: 'remote', value: true }];
  assert.deepEqual([...upgradePicks(declared, held, ['had'], ['gone'])].sort(), ['audit', 'proof']);
  assert.deepEqual([...upgradePicks(declared, [{ key: 'remote', value: 'true' }], [], [])].sort(), ['audit', 'gone', 'had']);
});

test('only an upgrade into a higher major crosses', () => {
  assert.equal(crossesMajor('0.9.0', '1.0.0'), true);
  assert.equal(crossesMajor('1.0.0', '1.1.0'), false);
  assert.equal(crossesMajor('2.0.0', '1.0.0'), false);
  assert.equal(crossesMajor(undefined, '1.0.0'), false);
});
