/**
 * A factory's permission rules read from the settings files of its home and its volumes (`factoryRulesOf`): each rule with its effect and
 * where it is held, the home first, then the volumes by name; a volume with no settings file gives no source; a file that does not read
 * gives a source with its error, and a list that is not strings keeps the file's other lists.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { factoryRulesOf } from './read.store.ts';

/** Writes `text` as the `.claude/settings.json` of `root`. */
const settingsIn = (root: string, text: string) => {
  const file = path.join(root, '.claude', 'settings.json');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
  return file;
};

test('every rule comes back with its effect, where it is held and its volume, the home first and the volumes by name', () => {
  const home = scratch('wf-rules-home-');
  const alpha = scratch('wf-rules-alpha-');
  const beta = scratch('wf-rules-beta-');
  settingsIn(home, JSON.stringify({ permissions: { allow: ['A'], deny: ['D'] } }));
  settingsIn(alpha, JSON.stringify({ permissions: { ask: ['Q'] } }));
  settingsIn(beta, JSON.stringify({ permissions: { deny: ['B'] } }));
  const read = factoryRulesOf(home, [
    { name: 'beta', path: beta, readOnly: true },
    { name: 'alpha', path: alpha, readOnly: false },
  ]);
  assert.deepEqual(
    read.rules.map((r) => [r.rule, r.effect, r.heldIn, r.volume]),
    [
      ['A', 'allow', 'home', null],
      ['D', 'deny', 'home', null],
      ['Q', 'ask', 'repository', 'alpha'],
      ['B', 'deny', 'shared', 'beta'],
    ],
  );
  assert.deepEqual(
    read.sources.map((s) => [s.heldIn, s.volume, s.readBy, s.error]),
    [
      ['home', null, 'sessions-in-home', null],
      ['repository', 'alpha', 'sessions-in-repository', null],
      ['shared', 'beta', 'no-session', null],
    ],
  );
});

test('a volume with no settings file gives no source, and no home gives none', () => {
  const volume = scratch('wf-rules-bare-');
  assert.deepEqual(factoryRulesOf(undefined, [{ name: 'bare', path: volume, readOnly: false }]), { sources: [], rules: [] });
});

test('a settings file that is not JSON gives a source with an error and no rules', () => {
  const home = scratch('wf-rules-broken-');
  settingsIn(home, '{ not json');
  const read = factoryRulesOf(home, []);
  assert.equal(read.rules.length, 0);
  assert.equal(read.sources.length, 1);
  assert.notEqual(read.sources[0]?.error, null);
});

test("a list that is not strings gives an error on its source and keeps the file's other lists", () => {
  const home = scratch('wf-rules-list-');
  settingsIn(home, JSON.stringify({ permissions: { allow: ['A'], deny: [1] } }));
  const read = factoryRulesOf(home, []);
  assert.deepEqual(
    read.rules.map((r) => r.rule),
    ['A'],
  );
  assert.notEqual(read.sources[0]?.error, null);
});
