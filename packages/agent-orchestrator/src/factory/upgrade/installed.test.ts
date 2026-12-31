/**
 * What an install says of the keys of Secrets it gives (`installedBy`), read off the files of two trees, and that a stranger's code given
 * one is a person's to approve (`runsOrGiven`), though it runs no new command.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { installedBy, runsOrGiven } from './installed.ts';

const given = (key: string, as: string) => `${as}: { valueFrom: { secretKeyRef: { name: github, key: ${key} } } }`;
const step = (env: string, check: string) =>
  `---\nkind: step\nplace: git\nenv: { ${env} }\nchecks: [{ name: lint, run: npm test, env: { ${check} } }]\n---\nDo it.\n`;
const tree = (text: string) => [{ path: 'workflows/build/make.md', bytes: Buffer.from(text) }];
const installed = (before: string, now: string) =>
  installedBy(tree(before), tree(now), {}, { before: {}, now: {} }, { before: new Map(), now: new Map() });

test('a key newly given to a step or a check is a line of its own, one it had is none, and a person approves it', () => {
  const before = step(given('old', 'OLD'), 'LEVEL: info');
  const now = installed(before, step(`${given('old', 'OLD')}, ${given('new', 'NEW')}`, given('read', 'READ')));
  assert.deepEqual(now.secrets, ['build/make: secret github/new as NEW', 'build/make: check lint: secret github/read as READ']);
  assert.equal(runsOrGiven({ ...now, runs: [] }), true);
  const same = installed(before, before);
  assert.deepEqual(same.secrets, []);
  assert.equal(runsOrGiven(same), false);
});
