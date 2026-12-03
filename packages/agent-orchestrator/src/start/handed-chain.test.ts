/**
 * The runs a run is handed through the runs it is handed (`handedChain`): every run its parents' records name, in their context or in
 * their own chain, is listed through the run that named it, but the run itself and those it is handed directly. The laws that nothing else
 * is listed are proved by `contracts/handed-chain.contract.ts`; this holds that nothing is left out, which the solver does not answer.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { handedChain } from './handed-chain.ts';

describe('handedChain lists every run of the chain', () => {
  test("a run handed one run is handed that run's own context, through it", () => {
    assert.deepEqual(handedChain('c', ['b'], [{ run: 'b', context: ['a'], handedThrough: [] }]), [{ run: 'a', through: 'b' }]);
  });
  test('and the chain that run was itself handed, through the run its record says', () => {
    assert.deepEqual(handedChain('d', ['c'], [{ run: 'c', context: ['b'], handedThrough: [{ run: 'a', through: 'b' }] }]), [
      { run: 'b', through: 'c' },
      { run: 'a', through: 'b' },
    ]);
  });
  test('never the run itself, nor a run it is handed directly', () => {
    assert.deepEqual(handedChain('c', ['a', 'b'], [{ run: 'b', context: ['a', 'c'], handedThrough: [{ run: 'c', through: 'a' }] }]), []);
  });
  test('a run that was handed none is handed through none', () => {
    assert.deepEqual(handedChain('b', ['a'], [{ run: 'a', context: [], handedThrough: [] }]), []);
    assert.deepEqual(handedChain('b', ['a'], []), []);
  });
});
