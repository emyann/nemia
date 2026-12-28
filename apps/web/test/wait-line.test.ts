/**
 * What no contract holds of a condition's line (src/lib/waitLine.ts): `unlinked`, the message without the link its line draws.
 * `waitLineOf` is proved by wait-line.contract.ts.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { unlinked } from '../src/lib/waitLine.ts';

test('a message loses the address at its end only where that is the link its line draws', () => {
  const LINK = 'https://builds.example.com/142';
  const rows: ReadonlyArray<[string, string | null, string]> = [
    [`the tests run: ${LINK}`, LINK, 'the tests run'],
    [`the tests run ${LINK}\n`, LINK, 'the tests run'],
    [LINK, LINK, ''],
    [`see ${LINK} for the tests`, LINK, `see ${LINK} for the tests`],
    [`the tests run: ${LINK}/logs`, LINK, `the tests run: ${LINK}/logs`],
    [`the tests run: ${LINK}`, null, `the tests run: ${LINK}`],
    [`the tests run (${LINK}`, LINK, `the tests run (${LINK}`],
  ];
  for (const [message, link, said] of rows) assert.equal(unlinked(message, link), said);
});
