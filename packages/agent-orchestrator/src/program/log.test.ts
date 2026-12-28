/** How a position in a program's output is spelled and read (`log.ts`), which the contract of what a read asks leaves to a test. */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { programPositionOf, programPositionText } from './log.ts';

test('a position is read back as it was written', () => {
  const position = { filing: '0a1b2c3d', attempt: 12, byte: 4096 };
  assert.deepEqual(programPositionOf(programPositionText(position)), position);
});

describe('a text that is no position is none', () => {
  for (const text of [
    '',
    'latest',
    '0a1b2c3d.1',
    '0a1b2c3d.1.',
    '0a1b2c3d.0.5',
    '0a1b2c3d.1.-5',
    '0a1b2c3d.1.99999999999999999',
    '0a1b.1.5',
  ])
    test(JSON.stringify(text), () => assert.equal(programPositionOf(text), undefined));
});
