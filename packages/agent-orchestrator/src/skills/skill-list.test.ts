/**
 * The pass that writes each factory's first list of skills (`skillListsWritten`), on the files of a store whose library is the tests' team:
 * a factory with no list gets the library skills its steps name, only named; a list is written once and a second pass changes nothing; the
 * Skill items an earlier release kept in `library.json` are taken into the list and the file keeps its other adds.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { factoriesNow } from '../../testing.ts';
import { TEAM } from '../../test/team.ts';
import { libraryAddsFile, readLibraryAdds } from '../library/library.store.ts';
import { skillListsWritten } from './skill-list.verb.ts';
import { dropSkillUse, putSkillUse, readSkillList, skillListFile, skillOverridesFolded } from './skill-list.store.ts';

/** A store whose library is a copy of the tests' team, with a library skill `tidy` a step names. */
const store = () => {
  const home = scratch('wf-skill-list-');
  fs.cpSync(TEAM, path.join(home, 'workflows'), { recursive: true });
  const skill = path.join(home, 'workflows', 'skills', 'tidy');
  fs.mkdirSync(skill, { recursive: true });
  fs.writeFileSync(path.join(skill, 'SKILL.md'), '---\nname: tidy\ndescription: Tidies notes.\n---\nTidy.\n');
  fs.mkdirSync(path.join(home, 'workflows', 'notes'), { recursive: true });
  fs.writeFileSync(path.join(home, 'workflows', 'notes', 'write.md'), '---\nkind: step\nplace: git\nskills: tidy\n---\nWrite the notes.\n');
  return home;
};

test('a factory with no list gets the library skills its steps name, only named, and a second pass writes nothing', () => {
  const home = store();
  const first = factoriesNow(home, skillListsWritten(home));
  assert.deepEqual(first.problems, []);
  assert.ok(first.written.includes('default'));
  assert.deepEqual(readSkillList(home, 'default').tidy, { gets: 'named' });
  const before = fs.readFileSync(skillListFile(home, 'default'), 'utf8');
  const second = factoriesNow(home, skillListsWritten(home));
  assert.deepEqual(second.written, []);
  assert.equal(fs.readFileSync(skillListFile(home, 'default'), 'utf8'), before);
});

test("a row someone chose is kept by the pass, and one it wrote is the person's from then on", () => {
  const home = store();
  factoriesNow(home, skillListsWritten(home));
  putSkillUse(home, 'default', 'tidy', { gets: 'every-run' });
  factoriesNow(home, skillListsWritten(home));
  assert.deepEqual(readSkillList(home, 'default').tidy, { gets: 'every-run' });
});

test('the Skill items an earlier release kept in library.json are taken into the list, and the file keeps its other adds', () => {
  const home = store();
  const file = libraryAddsFile(home, 'default');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const server = { type: 'stdio', package: { registryType: 'npm', identifier: 'some-server', version: '1.2.3' } } as const;
  fs.writeFileSync(
    file,
    JSON.stringify({
      adds: [
        { kind: 'Skill', name: 'create-an-agent' },
        { kind: 'Agent', name: 'implementer' },
        { kind: 'McpServer', name: 'files', server },
      ],
    }),
  );
  const run = factoriesNow(home, skillListsWritten(home));
  assert.deepEqual(run.problems, []);
  assert.deepEqual(readSkillList(home, 'default')['create-an-agent'], { gets: 'named' });
  assert.deepEqual(
    readLibraryAdds(home, 'default'),
    [
      { kind: 'Agent', name: 'implementer' },
      { kind: 'McpServer', name: 'files', server },
    ],
    'a local server keeps the copy the factory runs',
  );
  assert.equal(JSON.stringify(JSON.parse(fs.readFileSync(file, 'utf8'))).includes('Skill'), false);
});

test("the skills a factory's record turned off are rows only named, a row already there is kept, and a row taken off is gone", () => {
  const home = store();
  putSkillUse(home, 'acme', 'tidy', { gets: 'every-run' });
  skillOverridesFolded(home, 'acme', ['tidy', 'quiet']);
  assert.deepEqual(readSkillList(home, 'acme'), { tidy: { gets: 'every-run' }, quiet: { gets: 'named' } });
  dropSkillUse(home, 'acme', 'tidy');
  assert.deepEqual(readSkillList(home, 'acme'), { quiet: { gets: 'named' } });
});
