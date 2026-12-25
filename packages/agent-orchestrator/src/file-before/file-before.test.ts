/**
 * The name an `x-after` picture's before has (`beforeNameOf`). By what a file has a before, and which befores make pairs, are proved by
 * `contracts/file-before.contract.ts`; what the store reads for them is in `file-before.store.test.ts`.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { beforeNameOf } from './file-before.ts';

describe('beforeNameOf: the x-before of an x-after, in its folder and of its extension', () => {
  for (const [name, before] of [
    ['card-after.png', 'card-before.png'],
    ['e2e/after/card-after.webp', 'e2e/after/card-before.webp'],
    ['a-after-after.png', 'a-after-before.png'],
    ['card-before.png', undefined],
    ['card.png', undefined],
    ['after.png', undefined],
    ['card-after/shot.png', undefined],
    ['card-after', undefined],
  ] as const)
    test(name, () => {
      assert.equal(beforeNameOf(name), before);
    });
});
