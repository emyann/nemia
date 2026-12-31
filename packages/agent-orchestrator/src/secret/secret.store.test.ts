/**
 * The files of a factory's Secrets, through the door on a real folder: whose they are, what a name may be, what a died write left, and
 * the one read of a value, which the engine asks. Which value is kept is proved (`contracts/secret-value.contract.ts`).
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { engineSecretOf } from './reference.ts';
import { secretFiles, secretValueAt } from './secret.store.ts';

const AT = '2026-12-31T00:00:00.000Z';
const home = () => scratch('wf-secret-store-');
const modeOf = (file: string) => fs.statSync(file).mode & 0o777;

test("a Secret is a file of its owner's alone, in folders of its owner's alone, and reads by its keys and their times", () => {
  const root = home();
  const { secrets } = secretFiles(root);
  secrets.set('shop', 'github', 'token', 'one', AT);
  secrets.set('shop', 'github', 'app', 'two', AT);
  assert.equal(modeOf(path.join(root, 'secrets', 'shop', 'github')), 0o600);
  assert.equal(modeOf(path.join(root, 'secrets', 'shop')), 0o700);
  assert.deepEqual(secrets.keys('shop'), [
    { name: 'github', key: 'app', setAt: AT, setBy: null },
    { name: 'github', key: 'token', setAt: AT, setBy: null },
  ]);
  assert.deepEqual(secrets.keys('other'), []);
});

test('a key is replaced, a key is removed, and the last one takes the file with it', () => {
  const root = home();
  const { secrets } = secretFiles(root);
  secrets.set('shop', 'github', 'token', 'one', AT);
  secrets.set('shop', 'github', 'token', 'two', AT);
  assert.equal(secretValueAt(root, engineSecretOf('shop', { name: 'github', key: 'token' })), 'two');
  assert.throws(() => secrets.unset('shop', 'github', 'app'), { _tag: 'NotFound' });
  secrets.unset('shop', 'github', 'token');
  assert.deepEqual(fs.readdirSync(path.join(root, 'secrets', 'shop')), []);
  assert.equal(secrets.remove('shop', 'github'), false);
});

test('REFUSED: a Secret whose file cannot be read is not said to hold no key, and an inherited name is no key of it', () => {
  const home = scratch('wf-secret-unread-');
  const { secrets } = secretFiles(home);
  secrets.set('mill', 'github', 'token', 'one', '2026-12-31T00:00:00.000Z');
  assert.throws(() => secrets.unset('mill', 'github', 'constructor'), { _tag: 'NotFound' });
  fs.mkdirSync(path.join(home, 'secrets', 'mill', 'unread'));
  assert.throws(() => secrets.keys('mill'), { _tag: 'Invalid' });
  assert.throws(() => secrets.set('mill', 'unread', 'token', 'two', '2026-12-31T00:00:00.000Z'), { _tag: 'Invalid' });
  fs.writeFileSync(path.join(home, 'secrets', 'shop'), '');
  assert.throws(() => secrets.keys('shop'), { _tag: 'Invalid' });
});

test('REFUSED: a name or a key that is no name of a file', () => {
  const root = home();
  const { secrets } = secretFiles(root);
  for (const bad of ['../up', 'a/b', '.hidden', '', 'x'.repeat(129)])
    for (const write of [() => secrets.set('shop', bad, 'token', 'v', AT), () => secrets.set('shop', 'github', bad, 'v', AT)])
      assert.throws(write, { _tag: 'Invalid' });
  assert.equal(fs.existsSync(path.join(root, 'secrets')), false);
});

test('a hidden file a died write left is never listed, and the next write or the removal of its Secret takes it', () => {
  const root = home();
  const { secrets } = secretFiles(root);
  secrets.set('shop', 'github', 'token', 'one', AT);
  const left = path.join(root, 'secrets', 'shop', '.github.1234.tmp');
  for (const next of [() => secrets.set('shop', 'github', 'token', 'two', AT), () => secrets.remove('shop', 'github')]) {
    fs.writeFileSync(left, 'a value');
    assert.deepEqual(
      secrets.keys('shop').map(({ name }) => name),
      ['github'],
    );
    next();
    assert.equal(fs.existsSync(left), false);
  }
});

test('the engine is answered a value by the name a task holds, and nothing for any other', () => {
  const root = home();
  secretFiles(root).secrets.set('shop', 'github', 'token', 'one', AT);
  assert.equal(secretValueAt(root, 'secret/shop/github/token'), 'one');
  for (const other of ['secret/shop/github/app', 'secret/other/github/token', 'secret/shop/github', 'secret/../shop/github/token', 'token'])
    assert.equal(secretValueAt(root, other), undefined, other);
});
