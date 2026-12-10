/**
 * What a watch from a revision sends of a kind's objects (`changesOf`) and the revision each is at (`revisionTable`), over the rows and
 * the records a kind's table (`WATCHED_KINDS`) names. `objectChange`'s four laws are proved by its contract.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { changesOf, revisionTable, sourceId, WATCHED_KINDS, WATCHED_KIND_NAMES, type RowFrom, type RowSeen } from './kind-watch.ts';

/** A change of a cluster-scoped table's row: its name, its revision and the revision its life began at. */
const tableRow = (table: 'factories' | 'definitions', name: string, revision: number, createRevision = revision) =>
  ({ table, namespace: '', name, revision, createRevision, deleted: false }) satisfies RowFrom;

const CARDS = '/registry/cards/';
const TRIES = '/registry/cardtries/';

/** A row of a prefix: the key under it, its revision, the revision its life began at, and whether it deletes. */
const row = (prefix: string, name: string, revision: number, createRevision = revision, deleted = false) =>
  ({ prefix, key: `${prefix}${name}`, revision, createRevision, deleted }) satisfies RowSeen & { prefix: string };

test('a card edited and its try written after the revision give one MODIFIED each, at the latest revision, in revision order', () => {
  const changes = changesOf('Card', 4, [row(CARDS, 'a', 6, 1), row(CARDS, 'b', 7, 2), row(TRIES, 'a', 9, 8)]);
  assert.deepEqual(
    changes.map((c) => [c.name, c.change, c.revision]),
    [
      ['b', 'MODIFIED', 7],
      ['a', 'MODIFIED', 9],
    ],
  );
});

test('a card made after the revision is ADDED, one made and removed after it is sent nothing, one removed is DELETED', () => {
  const changes = changesOf('Card', 4, [
    row(CARDS, 'new', 6, 6),
    row(CARDS, 'blink', 7, 7),
    row(CARDS, 'blink', 8, 7, true),
    row(CARDS, 'held', 9, 1, true),
  ]);
  assert.deepEqual(
    changes.map((c) => [c.name, c.change]),
    [
      ['new', 'ADDED'],
      ['held', 'DELETED'],
    ],
  );
});

test('only a record beside an object moved: the object is MODIFIED, and its own record does not stand in the change', () => {
  const changes = changesOf('Card', 4, [row(TRIES, 'a', 6, 6)]);
  assert.deepEqual(
    changes.map((c) => [c.name, c.change, c.standing]),
    [['a', 'MODIFIED', false]],
  );
});

test('a factory record names every object of its namespace; a library definition names one by its name in every namespace', () => {
  const [hires] = changesOf('Hire', 2, [tableRow('factories', 'acme', 5, 1)]);
  assert.deepEqual([hires?.namespace, hires?.name, hires?.change], ['acme', null, 'MODIFIED']);
  const [agent] = changesOf('Agent', 2, [tableRow('definitions', '_library/agent/coder', 5)]);
  assert.deepEqual([agent?.namespace, agent?.name, agent?.change], [null, 'coder', 'ADDED']);
  assert.deepEqual(changesOf('Agent', 2, [tableRow('definitions', '_library/skill/coder', 5)]), [], 'a skill is no agent');
});

test("a catalog's record moves every skill, which carries the catalog's label, and no other kind", () => {
  const [skills] = changesOf('Skill', 2, [row('/registry/catalogs/', 'skillbox', 5, 1)]);
  assert.deepEqual([skills?.namespace, skills?.name, skills?.change], [null, null, 'MODIFIED']);
  assert.deepEqual(changesOf('Agent', 2, [row('/registry/catalogs/', 'skillbox', 5, 1)]), []);
});

test('an object is at the highest revision of the records that name it, none of another, and none where none does', () => {
  const held = new Map([
    [
      'table:factories',
      new Map([
        ['/acme', 7],
        ['/other', 3],
      ]),
    ],
    ['table:definitions', new Map([['/acme/workflow/build', 9]])],
  ]);
  const of = revisionTable('Hire', held);
  assert.equal(of('acme', 'build.code'), 9);
  assert.equal(of('other', 'build.code'), 3);
  assert.equal(of('nowhere', 'x'), 0);
  assert.equal(of(undefined, 'x'), 0);
});

test('a library agent is at its record in every namespace; a factory-tree one in its own', () => {
  const held = new Map([
    [
      'table:definitions',
      new Map([
        ['/_library/agent/coder', 4],
        ['/acme/agent/coder', 8],
        ['/acme/agent/odd%2Fname', 6],
      ]),
    ],
  ]);
  const of = revisionTable('Agent', held);
  assert.equal(of('acme', 'coder'), 8);
  assert.equal(of('other', 'coder'), 4);
  assert.equal(of(undefined, 'coder'), 4);
  assert.equal(of('acme', 'odd/name'), 6);
});

test('every watched kind is made of some record', () => {
  for (const kind of WATCHED_KIND_NAMES) assert.ok(WATCHED_KINDS[kind].length > 0, kind);
});

test('a factory is at its status records too, but the revision a write of its spec waits on leaves them out', () => {
  const held = new Map([
    ['table:factories', new Map([['/acme', 4]])],
    ['table:applied', new Map([['/acme', 9]])],
  ]);
  assert.equal(revisionTable('Factory', held)(undefined, 'acme'), 9);
  assert.equal(revisionTable('Factory', held, true)(undefined, 'acme'), 4);
});

test('a run is at the revision of its row, whatever namespace asks', () => {
  const [source] = WATCHED_KINDS.Run;
  const held = new Map([
    [
      sourceId(source),
      new Map([
        ['/r1', 9],
        ['/r2', 2],
      ]),
    ],
  ]);
  const of = revisionTable('Run', held);
  assert.equal(of('default', 'r1'), 9);
  assert.equal(of(undefined, 'r2'), 2);
  assert.equal(of('acme', 'r3'), 0);
});

/** A change of the log of the `runs` table: the row, its revision, the revision its life began at, and whether it deletes. */
const loggedRun = (name: string, revision: number, createRevision = revision, deleted = false) =>
  ({ table: 'runs', namespace: '', name, revision, createRevision, deleted }) satisfies RowFrom;

test('a row of the runs table names the run: its row made is ADDED, moved MODIFIED, removed DELETED', () => {
  const changes = changesOf('Run', 4, [loggedRun('r1', 6, 1), loggedRun('r2', 7), loggedRun('r3', 8, 1, true)]);
  assert.deepEqual(
    changes.map((c) => [c.name, c.change]),
    [
      ['r1', 'MODIFIED'],
      ['r2', 'ADDED'],
      ['r3', 'DELETED'],
    ],
  );
});

/** A change of the log of the `proposals` table: the row, its revision, the revision its life began at, and whether it deletes. */
const logged = (name: string, revision: number, createRevision = revision, deleted = false) =>
  ({ table: 'proposals', namespace: 'acme', name, revision, createRevision, deleted }) satisfies RowFrom;

test('a proposal changed after the revision is MODIFIED with a value held, one made after it ADDED with none, one made and removed nothing', () => {
  const changes = changesOf('Proposal', 4, [
    logged('old', 6, 1),
    logged('new', 7),
    logged('blink', 8),
    logged('blink', 9, 8, true),
    logged('gone', 10, 2, true),
  ]);
  assert.deepEqual(
    changes.map((c) => [c.namespace, c.name, c.change, c.standing, c.was]),
    [
      ['acme', 'old', 'MODIFIED', true, ''],
      ['acme', 'new', 'ADDED', true, null],
      ['acme', 'gone', 'DELETED', false, ''],
    ],
  );
});

test('a proposal is at the highest revision of its row, the rows of a table named by their namespace and name', () => {
  const [source] = WATCHED_KINDS.Proposal;
  const held = new Map([
    [
      sourceId(source),
      new Map([
        ['acme/a', 5],
        ['acme/b', 9],
      ]),
    ],
  ]);
  const at = revisionTable('Proposal', held);
  assert.deepEqual([at('acme', 'a'), at('acme', 'b'), at('acme', 'c'), at('other', 'a')], [5, 9, 0, 0]);
});
