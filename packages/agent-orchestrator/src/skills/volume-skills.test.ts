/**
 * The skills a factory's home and its volumes hold, as its library lists them (`volumeSkillsOf`): the home's are held in the home, a
 * writable volume's in a repository, a read-only one's in a shared folder, each with its volume and that volume's skills switch; and the
 * names the home's own settings turn off (`homeSkillsOff`), none where there is no home or its settings do not read.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { homeSkillsOff, REPOSITORY_HOLDER, volumeSkillsOf } from './read.store.ts';

/** A skill folder `name` under `root`'s holder, with a SKILL.md. */
const skillIn = (root: string, name: string) => {
  const dir = path.join(root, REPOSITORY_HOLDER, 'skills', name);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'SKILL.md'), `---\nname: ${name}\ndescription: Does ${name}.\n---\nBody.\n`);
};

test('the home, a writable volume and a read-only one each hold their own skills, with the volume and its switch', () => {
  const home = scratch('wf-volume-skills-home-');
  const repo = scratch('wf-volume-skills-repo-');
  const notes = scratch('wf-volume-skills-notes-');
  skillIn(home, 'homely');
  skillIn(repo, 'tips');
  skillIn(notes, 'house-style');
  const held = volumeSkillsOf(home, [
    { name: 'api', path: repo, readOnly: false, switchedOn: true },
    { name: 'notes', path: notes, readOnly: true, switchedOn: false },
  ]);
  const rows = held.map((one) => [one.name, one.heldIn, one.volume, one.switchedOn]);
  assert.deepEqual(
    rows.sort((a, b) => String(a[0]).localeCompare(String(b[0]))),
    [
      ['homely', 'home', null, true],
      ['house-style', 'shared', 'notes', false],
      ['tips', 'repository', 'api', true],
    ],
  );
});

test("the names the home's settings turn off are those set to off; no home, no file or a file that does not read turns none off", () => {
  const home = scratch('wf-home-off-');
  assert.deepEqual([...homeSkillsOff(undefined)], []);
  assert.deepEqual([...homeSkillsOff(home)], []);
  const settings = path.join(home, REPOSITORY_HOLDER, 'settings.json');
  fs.mkdirSync(path.dirname(settings), { recursive: true });
  fs.writeFileSync(settings, '{ not json');
  assert.deepEqual([...homeSkillsOff(home)], []);
  fs.writeFileSync(settings, JSON.stringify({ skillOverrides: { quiet: 'off', loud: 'on', other: 'name-only' } }));
  assert.deepEqual([...homeSkillsOff(home)], ['quiet']);
});
