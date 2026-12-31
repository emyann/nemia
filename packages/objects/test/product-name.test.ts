/** A product's name (`src/product-name.ts`): what it says of the product, read back, and the names that are of none. */
import assert from 'node:assert/strict';
import { describe, test } from 'vitest';
import { productNamed, productNameOf } from 'objects';

const FILE = '0123456789abcdef';

describe("a product's name", () => {
  test('reads back to the run, the folder and the file it was made of', () => {
    const parts = { run: 'add-a-flag-x1y2', folder: 42, file: FILE };
    assert.deepEqual(productNamed(productNameOf(parts)), parts);
  });

  const none = [
    '',
    'r-1',
    `r-1.${FILE}`,
    `.1.${FILE}`,
    `r-1.01.${FILE}`,
    `r-1.0.${FILE}`,
    `r-1.1.${FILE.toUpperCase()}`,
    `r-1.1.${FILE}0`,
    `r-1.1.${FILE}.more`,
  ];
  for (const name of none) test(`${name || 'an empty text'} is of none`, () => assert.equal(productNamed(name), null));
});
