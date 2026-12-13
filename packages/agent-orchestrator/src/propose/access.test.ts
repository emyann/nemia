/**
 * What `widenedBy` says of a change, one line for each allow gained, each deny lost and one for a mode that reaches further: the exact
 * count, which the contract `proposal-access` leaves to this test (tsverify cannot count a filtered array yet).
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { accessOf, widenedBy, widenedLines } from './access.ts';

/** An access of `allows` and `denies` at `mode`. */
const access = (allows: string[], denies: string[], mode = 1) => ({ allows, denies, mode });

test('one line for each allow gained', () => {
  const lines = widenedBy(access(['a'], []), access(['a', 'b', 'c'], []));
  assert.deepEqual(lines, ['b', 'c']);
});

test('one line for each deny lost, and none for a deny gained', () => {
  assert.equal(widenedBy(access([], ['x', 'y', 'z']), access([], ['y'])).length, 2);
  assert.equal(widenedBy(access([], ['x']), access([], ['x', 'y'])).length, 0);
});

test('one line for a mode that reaches further, and none for one that reaches less', () => {
  assert.equal(widenedBy(access([], [], 1), access([], [], 2)).length, 1);
  assert.equal(widenedBy(access([], [], 2), access([], [], 1)).length, 0);
});

test('every gain at once is one line each, an allow lost counting for none', () => {
  const lines = widenedBy(access(['gone', 'kept'], ['x', 'y'], 1), access(['kept', 'new1', 'new2'], ['y'], 3));
  assert.equal(lines.length, 2 + 1 + 1);
});

test("a deny lost is said as the step's own line, as accessOf writes the deny, without saying deny twice", () => {
  const step = (denied: string) => ({ nodes: [{ name: 'implement', keys: denied === '' ? {} : { disallowedTools: denied } }] });
  const workflow = widenedLines(accessOf('Workflow', 'dev', step('Bash(ssh *)')), accessOf('Workflow', 'dev', step('')));
  assert.deepEqual(workflow, ['implement: no longer denies Bash(ssh *)']);
  const agent = widenedLines(accessOf('Agent', 'a', { keys: { disallowedTools: 'Bash(x)' } }), accessOf('Agent', 'a', { keys: {} }));
  assert.deepEqual(agent, ['no longer denies Bash(x)']);
});

test('a removal says nothing', () => {
  assert.deepEqual(widenedBy(access(['a'], ['x'], 3), null), []);
});
