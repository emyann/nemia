/**
 * Which catalog an installed skill belongs to, by the repository's URL: one repository typed with or without a trailing `/` or `.git`
 * is one, and a repository that is another's prefix is not.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { catalogOfInstall, sameRepository } from './catalog.ts';

const SPELLINGS = [
  'https://github.com/acme/skills',
  'https://github.com/acme/skills/',
  'https://github.com/acme/skills.git',
  'https://github.com/acme/skills.git/',
];

test('a repository typed with or without its trailing slash or .git is one repository', () => {
  assert.deepEqual(new Set(SPELLINGS.map(sameRepository)).size, 1);
  assert.notEqual(sameRepository('https://github.com/acme/skills'), sameRepository('https://github.com/acme/skills-extra'));
});

test("a skill installed from one spelling of a catalog's repository belongs to the catalog added in another, and to no other", () => {
  const catalogs = [
    { name: 'other', trust: 'official', url: 'https://github.com/acme/skills-extra' },
    { name: 'skills', trust: 'trusted', url: 'https://github.com/acme/skills.git' },
  ];
  for (const spelling of SPELLINGS) assert.equal(catalogOfInstall(spelling, catalogs)?.name, 'skills', spelling);
  assert.equal(catalogOfInstall('https://github.com/acme/else', catalogs), null);
});
