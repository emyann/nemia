/**
 * The Card door over the keyspace: the door's walks (`test/card-walks.ts`) on a fresh scratch store each, and what only a store on disk
 * can be asked — a Markdown file in the inbox's folder is no card, a write back's time, the card a path names, the default door's root.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { scratch } from 'test-kit/scratch';
import { act, done, doorFrom, walksOn } from '../../test/door-walks.ts';
import { aCard, CARD_WALKS } from '../../test/card-walks.ts';
import { CardDoor, cardDoorAt, cardNameAt } from './cards.store.ts';
import { CardName } from '../inbox/inbox.model.ts';
import { StoreRoot } from '../config/root.store.ts';
import { keyspaceAt, keyspaceFile } from '../keyspace/keyspace.store.ts';
import { FILE_ID_PREFIX } from 'objects';
import { dropClaim, plantClaim } from '../../testing.ts';

for (const [name, body] of walksOn(CARD_WALKS, () => {
  const root = scratch('wf-card-door-');
  return { door: doorFrom(CardDoor, cardDoorAt(root)), root, layer: 'keyspace' };
}))
  test(name, body);

/** A fresh store, its Card door over its keyspace, and its inbox. */
const store = () => {
  const root = scratch('wf-card-door-');
  return { root, door: doorFrom(CardDoor, cardDoorAt(root)), inbox: path.join(root, 'inbox') };
};
const nameOf = (name: string) => CardName.read(name);

test("a Markdown file in the inbox's folder is no card and stays there; a card filed at its name is its row's", () => {
  const { door, inbox } = store();
  done(door.cards.add(nameOf('a-row'), aCard('Filed')));
  fs.mkdirSync(inbox, { recursive: true });
  for (const name of ['a-row', 'an-idea']) fs.writeFileSync(path.join(inbox, `${name}.md`), 'dropped\n');
  assert.deepEqual(
    done(door.cards.entries()).map((entry) => [entry.file, entry.text]),
    [['a-row.md', aCard('Filed')]],
  );
  assert.equal(done(door.cards.read(nameOf('an-idea'))), null);
  assert.deepEqual(fs.readdirSync(inbox).sort(), ['a-row.md', 'an-idea.md']);
});

test('a card written back keeps its filing time, and no card file is made', () => {
  const { door, inbox } = store();
  done(door.cards.add(nameOf('c-rewrite'), aCard('Before')));
  const filed = done(door.cards.filedAt(nameOf('c-rewrite')));
  done(door.cards.rewrite(nameOf('c-rewrite'), aCard('After')));
  assert.equal(done(door.cards.read(nameOf('c-rewrite'))), aCard('After'));
  assert.equal(done(door.cards.filedAt(nameOf('c-rewrite'))), filed);
  assert.equal(fs.existsSync(inbox), false);
});

test('the card a path names: any path under the inbox, links resolved on the way to it and to the inbox, else null', () => {
  const root = scratch('wf-card-door-');
  const inbox = path.join(root, 'inbox');
  fs.mkdirSync(inbox, { recursive: true });
  assert.equal(cardNameAt(root, path.join(inbox, 'c-named.md')), 'c-named');
  assert.equal(cardNameAt(root, path.join(inbox, 'c-named')), 'c-named');
  const linked = path.join(root, 'linked');
  fs.symlinkSync(inbox, linked);
  assert.equal(cardNameAt(root, path.join(linked, 'c-named.md')), 'c-named');
  assert.equal(cardNameAt(root, path.join(root, 'elsewhere', 'c-named.md')), null);
  assert.equal(cardNameAt(root, 'add a flag'), null);
  const real = path.join(root, 'real-inbox');
  const other = scratch('wf-card-door-');
  fs.mkdirSync(real);
  fs.symlinkSync(real, path.join(other, 'inbox'));
  assert.equal(cardNameAt(other, path.join(real, 'c-named.md')), 'c-named', 'an inbox that is itself a link');
});

test('the default door reads the keyspace at the store root the program is given, and refuses Invalid where it was given none', () => {
  const { root, door } = store();
  done(door.cards.add(nameOf('an-idea'), aCard('Rooted')));
  const list = Effect.gen(function* () {
    return yield* (yield* CardDoor).cards.entries();
  });
  assert.deepEqual(
    Effect.runSync(Effect.provideService(list, StoreRoot, root)).map((e) => e.file),
    ['an-idea.md'],
  );
  assert.deepEqual(act(list), { refused: 'Invalid' });
});

test('a card that names a File is filed with its `card_files` row, and the File is refused its delete while the card stands', async () => {
  const { root, door } = store();
  const id = `${FILE_ID_PREFIX}${'a'.repeat(32)}`;
  const keyspace = await Effect.runPromise(keyspaceAt(keyspaceFile(root)));
  const file = (verb: 'create' | 'delete') =>
    keyspace.within((tx) =>
      tx.put('files', {
        verb,
        namespace: 'acme',
        name: id,
        expected: null,
        columns: { digest: 'd', size: 1, created_at: '', doc: '{}' },
        files: [],
      }),
    );
  await Effect.runPromise(file('create'));
  done(door.cards.add(nameOf('with-file'), `look at ${id}\n`));
  assert.deepEqual(
    done(door.cards.entries()).map((e) => e.file),
    ['with-file.md'],
  );
  const rows = await Effect.runPromise(
    keyspace.rows.all<{ readonly card: string; readonly file: string }>('SELECT card, file FROM card_files', []),
  );
  assert.deepEqual(
    rows.map((r) => [r.card, r.file]),
    [['with-file', id]],
  );
  const refused = await Effect.runPromise(Effect.flip(file('delete')));
  assert.equal(refused.refusal, 'referenced');
  assert.equal(done(door.cards.drop(nameOf('with-file'))), true);
  await Effect.runPromise(file('delete'));
});

test('a card the store of before indexed no labels of is indexed from its text when a list asks, and selected after', async () => {
  const { root, door } = store();
  done(door.cards.add(nameOf('a-1'), '---\nlabels: { team: core }\n---\nDo a-1.\n'));
  const keyspace = await Effect.runPromise(keyspaceAt(keyspaceFile(root)));
  await Effect.runPromise(keyspace.within((tx) => tx.rows.run('DELETE FROM labels')));
  assert.deepEqual([...done(door.cards.selected([[{ key: 'team', op: '=', value: 'core' }]], undefined))], ['a-1']);
});

test("a card's revision moves when a claim on it is written, and again when the claim is removed", () => {
  const { root, door } = store();
  done(door.cards.add(nameOf('a-claimed-idea'), aCard('An idea')));
  const filed = done(door.cards.revision(nameOf('a-claimed-idea')));
  plantClaim(root, 'a-claimed-idea', JSON.stringify({ run: 'r-1' }));
  const claimed = done(door.cards.revision(nameOf('a-claimed-idea')));
  dropClaim(root, 'a-claimed-idea');
  const released = done(door.cards.revision(nameOf('a-claimed-idea')));
  assert.ok(typeof filed === 'number' && typeof claimed === 'number' && typeof released === 'number');
  assert.ok(claimed > filed, 'the claim moves it');
  assert.ok(released > claimed, 'the removal moves it again');
});
