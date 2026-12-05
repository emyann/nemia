/**
 * What an install and an update decide, pure, in tables: the source a person types read as a repository with its ref and path
 * (`skillSourceOf`), the folder of a fetched repository that is the skill (`skillFolderIn`), what an update does (`skillUpdateOf`), and the
 * files that differ between two folders (`filesChanged`). The contract (`contracts/skill-install.contract.ts`) proves the
 * laws of the first and
 * the last of these for every input; the tables hold the values. The install on git for real is `test/skill-install.boundary.test.ts`.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { filesChanged, skillFolderIn, skillSourceOf, skillUpdateOf, type SkillFolder } from './install.ts';

describe('the source a person types', () => {
  const GIT = (url: string, ref: string | null = null, path: string | null = null) => ({ kind: 'git', url, ref, path });
  const TABLE: readonly (readonly [string, string, unknown])[] = [
    ['owner/repo is that repository on GitHub, at its default branch', 'mattpocock/skills', GIT('https://github.com/mattpocock/skills')],
    [
      'a GitHub folder URL names the repository, the ref and the skill path',
      'https://github.com/o/r/tree/main/skills/code-review',
      GIT('https://github.com/o/r', 'main', 'skills/code-review'),
    ],
    ['a git URL on another host is kept as typed', 'https://gitlab.com/o/r.git', GIT('https://gitlab.com/o/r.git')],
    ['ssh and scp-like forms are kept as typed', 'git@github.com:o/r.git', GIT('git@github.com:o/r.git')],
    ['an absolute path is kept as typed', '/srv/skills', GIT('/srv/skills')],
  ];
  for (const [name, given, expected] of TABLE) test(name, () => assert.deepEqual(skillSourceOf(given), expected));

  const REFUSED: readonly (readonly [string, string])[] = [
    ['a bare word', 'skills'],
    ['a relative path', './skills'],
    ['an unknown scheme', 'ftp://example.com/o/r'],
    ['a URL that carries a password', 'https://user:secret@example.com/o/r.git'],
    ['a folder URL with no path', 'https://github.com/o/r/tree/main'],
    ['a folder URL whose path climbs out', 'https://github.com/o/r/tree/main/../x'],
    ['a folder URL with no repository', 'https://github.com/tree/main/x'],
  ];
  for (const [name, given] of REFUSED) test(`REFUSED: ${name}`, () => assert.equal(skillSourceOf(given).kind, 'refused'));
  test('a ref is one segment, and the rest of a folder URL is the path', () => {
    const read = skillSourceOf('https://github.com/o/r/tree/v1/a/b/c');
    assert.deepEqual(read, { kind: 'git', url: 'https://github.com/o/r', ref: 'v1', path: 'a/b/c' });
  });
});

describe('the folder of a fetched repository that is the skill', () => {
  const FOLDERS: readonly SkillFolder[] = [
    { path: 'skills/tidy', name: 'tidy' },
    { path: 'skills/other', name: 'other' },
  ];
  test('the folder a URL named, the skill named by --skill, or the only one', () => {
    assert.deepEqual(skillFolderIn(FOLDERS, { path: 'skills/other', skill: null }), { kind: 'found', folder: FOLDERS[1] });
    assert.deepEqual(skillFolderIn(FOLDERS, { path: null, skill: 'tidy' }), { kind: 'found', folder: FOLDERS[0] });
    assert.deepEqual(skillFolderIn([FOLDERS[0]!], { path: null, skill: null }), { kind: 'found', folder: FOLDERS[0] });
  });
  test('REFUSED: none, several, a name it lacks and a folder with no skill, each listing what the repository holds', () => {
    const refusals = [
      skillFolderIn([], { path: null, skill: null }),
      skillFolderIn(FOLDERS, { path: null, skill: null }),
      skillFolderIn(FOLDERS, { path: null, skill: 'nope' }),
      skillFolderIn(FOLDERS, { path: 'skills/none', skill: null }),
      skillFolderIn(FOLDERS, { path: 'skills/tidy', skill: 'other' }),
    ];
    assert.deepEqual(
      refusals.map((r) => r.kind),
      ['refused', 'refused', 'refused', 'refused', 'refused'],
    );
    for (const r of refusals.slice(1, 4))
      assert.ok(r.kind === 'refused' && r.message.includes('tidy') && r.message.includes('other'), JSON.stringify(r));
  });
});

describe('what an update does, judged on digests', () => {
  const PINNED = { commit: 'c1', digest: 'd1' };
  const see = (local: string | null, fetched: { commit: string; digest: string } | null, discard = false) =>
    skillUpdateOf({ pinned: PINNED, local, fetched, discard });
  test('the table', () => {
    assert.equal(see('d1', { commit: 'c1', digest: 'd1' }), 'current');
    assert.equal(see('d1', { commit: 'c2', digest: 'd1' }), 'repinned');
    assert.equal(see('d1', { commit: 'c2', digest: 'd2' }), 'updated');
    assert.equal(see('dx', { commit: 'c2', digest: 'd2' }), 'edited');
    assert.equal(see('dx', { commit: 'c2', digest: 'd2' }, true), 'updated');
    assert.equal(see('dx', { commit: 'c1', digest: 'd1' }), 'current');
    assert.equal(see('dx', { commit: 'c1', digest: 'd1' }, true), 'updated');
    assert.equal(see(null, { commit: 'c2', digest: 'd2' }), 'missing');
    assert.equal(see('d1', null), 'gone');
  });
});

describe('the files that differ between two folders', () => {
  test('added, removed and changed, each sorted', () => {
    assert.deepEqual(filesChanged({ a: '1', b: '1', c: '1' }, { b: '2', c: '1', d: '1', a0: '1' }), {
      added: ['a0', 'd'],
      removed: ['a'],
      changed: ['b'],
    });
  });
});
