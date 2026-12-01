/**
 * What a write of a Factory changes of its hires, volumes, template and level (`factoryApplyRefusal`), one table each, a row per
 * comparison: the laws of `contracts/factory-apply.contract.ts` hold the judgement over four booleans, and these rows hold what
 * makes each true.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { factoryApplyRefusal } from './factory-apply.ts';

type Held = Parameters<typeof factoryApplyRefusal>[1];

const served = {
  hires: { 'make/code': 'implementer' },
  volumes: [
    { path: '/srv/a', readOnly: false, name: 'a' },
    { path: '/srv/b', readOnly: true, name: 'b', origin: 'git@github.com:you/b.git' },
  ],
  template: { source: 'sdlc', version: '1.0.0', params: { x: 'y' } },
  level: 'standard',
} as unknown as Held;

/** `served` with `change` laid over it. */
const given = (change: Record<string, unknown>) => ({ ...served, ...change }) as Held;

const fieldsOf = (change: Record<string, unknown>) => {
  const refusal = factoryApplyRefusal(served, given(change));
  return refusal === null || refusal.kind === 'Missing' ? [] : refusal.fields;
};

describe('a write that changes a held field is Invalid, naming it', () => {
  const rows: ReadonlyArray<readonly [string, Record<string, unknown>, readonly string[]]> = [
    ['nothing changed', {}, []],
    ['a hire changed', { hires: { 'make/code': 'reviewer' } }, ['hires']],
    ['a hire added', { hires: { 'make/code': 'implementer', 'make/plan': 'planner' } }, ['hires']],
    ['the volumes reordered', { volumes: [...served.volumes].reverse() }, ['volumes']],
    ['a volume mark changed', { volumes: [{ ...served.volumes[0], readOnly: true }, served.volumes[1]] }, ['volumes']],
    [
      'a volume origin changed',
      { volumes: [served.volumes[0], { ...served.volumes[1], origin: 'git@github.com:you/c.git' }] },
      ['volumes'],
    ],
    ['the template version changed', { template: { ...served.template, version: '2.0.0' } }, ['template']],
    ['a template parameter changed', { template: { ...served.template, params: { x: 'z' } } }, ['template']],
    ['the template taken off', { template: undefined }, ['template']],
    ['the level changed', { level: 'strict' }, ['level']],
    ['several at once, in the order a refusal names them', { level: 'strict', hires: {} }, ['hires', 'level']],
  ];
  for (const [what, change, fields] of rows) test(what, () => assert.deepEqual(fieldsOf(change), fields));
});

test('a factory the store does not hold is Missing', () => {
  assert.equal(factoryApplyRefusal(null, served)?.kind, 'Missing');
});
