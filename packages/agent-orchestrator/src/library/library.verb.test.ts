/**
 * The store's library as a factory reads it, on the tests' team planted as the store's library: an unrecorded factory's adds derived from
 * what its steps run, the first add writing the record whole, a missing add and its state, and who uses an item.
 */
import { factoriesNow } from '../../testing.ts';
import { beforeAll, describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { TEAM } from '../../test/team.ts';
import {
  addedServers,
  addTemplateBuiltins,
  factoryAdds,
  libraryAddNamed,
  libraryAddObject,
  libraryUsers,
  writeLibraryAdd,
} from './library.verb.ts';
import { skillListsWritten } from '../skills/skill-list.verb.ts';
import { readSkillList, skillListFile } from '../skills/skill-list.store.ts';
import { addedOf, libraryAddsFile, readLibraryAdds, writeLibraryAdds, writeLibraryServers } from './library.store.ts';

/** A store whose library is a copy of the tests' team. */
const store = () => {
  const home = scratch('wf-library-');
  fs.cpSync(TEAM, path.join(home, 'workflows'), { recursive: true });
  return home;
};

describe("a factory's adds: derived while unrecorded, written whole by its first add, and each add's state", () => {
  let home!: string;
  beforeAll(() => {
    home = store();
  });
  test('unrecorded, the default factory has every library agent its steps run', () => {
    const { recorded, adds } = factoriesNow(home, factoryAdds(home, 'default'));
    assert.equal(recorded, false);
    for (const name of ['implementer', 'reviewer', 'shipper'])
      assert.ok(
        adds.some((a) => a.kind === 'Agent' && a.name === name),
        name,
      );
    assert.equal(fs.existsSync(libraryAddsFile(home, 'default')), false, 'a read writes nothing');
  });
  test('REFUSED: an add of a name the library does not hold, and nothing is written', () => {
    assert.throws(() => factoriesNow(home, writeLibraryAdd(home, 'default', 'add', { kind: 'Agent', name: 'nobody' })), {
      _tag: 'NotFound',
      details: { kind: 'LibraryAdd', name: 'Agent.nobody' },
    });
    assert.equal(readLibraryAdds(home, 'default'), undefined);
  });
  test('the first add writes what was derived and the new one', () => {
    const derived = factoriesNow(home, factoryAdds(home, 'default')).adds;
    fs.copyFileSync(path.join(home, 'workflows', 'agents', 'implementer.md'), path.join(home, 'workflows', 'agents', 'scribe.md'));
    const added = factoriesNow(home, writeLibraryAdd(home, 'default', 'add', { kind: 'Agent', name: 'scribe' }));
    assert.equal(added.status.state, 'resolved');
    assert.deepEqual(readLibraryAdds(home, 'default'), [...derived, { kind: 'Agent', name: 'scribe' }]);
  });
  test('an add the library no longer holds is missing, and can still be taken off', () => {
    fs.rmSync(path.join(home, 'workflows', 'agents', 'shipper.md'));
    const shipper = { kind: 'Agent', name: 'shipper' } as const;
    assert.equal(factoriesNow(home, libraryAddObject(home, 'default', shipper, true)).status.state, 'missing');
    factoriesNow(home, writeLibraryAdd(home, 'default', 'remove', shipper));
    assert.throws(() => factoriesNow(home, writeLibraryAdd(home, 'default', 'remove', shipper)), { _tag: 'NotFound' });
  });
});

test('who uses a library item: each factory whose adds hold it, recorded or derived', () => {
  const home = store();
  assert.deepEqual(factoriesNow(home, libraryUsers(home, { kind: 'Agent', name: 'implementer' })), ['default']);
  writeLibraryAdds(home, 'default', []);
  assert.deepEqual(factoriesNow(home, libraryUsers(home, { kind: 'Agent', name: 'implementer' })), [], 'a record without it');
});

test("library.json reads as undefined where absent, keeps a newer tick's keys, refuses a broken file naming it, and a broken one gates every name", () => {
  const home = scratch('wf-library-file-');
  assert.equal(readLibraryAdds(home, 'default'), undefined);
  const file = libraryAddsFile(home, 'acme');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify({ adds: [{ kind: 'Agent', name: 'tidy' }], later: 1 }));
  writeLibraryAdds(home, 'acme', [{ kind: 'Agent', name: 'scribe' }]);
  assert.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8')), { later: 1, adds: [{ kind: 'Agent', name: 'scribe' }] });
  fs.writeFileSync(file, JSON.stringify({ adds: [{ kind: 'Workflow', name: 'x' }] }));
  assert.throws(() => readLibraryAdds(home, 'acme'), { _tag: 'Invalid' });
  assert.deepEqual(
    addedOf(home, 'acme'),
    { agents: new Set() },
    "the lookup reads a broken record as no adds, never as an unrecorded factory's open library",
  );
  fs.writeFileSync(skillListFile(home, 'acme'), '{');
  assert.deepEqual(addedOf(home, 'acme')?.skills, new Set(), 'a skill list that does not read gives no skills');
});

test("a factory's added library servers: the person's record of each, else Nemia's builtin, and none while it is unrecorded", () => {
  const home = scratch('wf-library-servers-');
  writeLibraryServers(home, { notes: { type: 'http', url: 'https://notes.example/mcp' } });
  assert.deepEqual(addedServers(home, 'acme'), {}, 'unrecorded');
  writeLibraryAdds(home, 'acme', [
    { kind: 'McpServer', name: 'notes' },
    { kind: 'McpServer', name: 'github' },
    { kind: 'McpServer', name: 'gone' },
  ]);
  const servers = addedServers(home, 'acme');
  assert.deepEqual(servers.notes, { type: 'http', url: 'https://notes.example/mcp' });
  assert.equal(servers.github?.type, 'http', "Nemia's builtin github, by name");
  assert.equal(servers.gone, undefined, 'an add the library no longer holds hands nothing to a run');
});

/** The local server `files` at `version`, as a record holds it. */
const files = (version: string) =>
  ({ type: 'stdio', package: { registryType: 'npm', identifier: 'some-server', version }, args: ['--read'] }) as const;

describe('a local server of the library is added as a copy, which the factory runs until it is added again', () => {
  const home = scratch('wf-library-copy-');
  const ref = { kind: 'McpServer', name: 'files' } as const;
  const added = (write = {}) => factoriesNow(home, writeLibraryAdd(home, 'acme', 'add', ref, write));
  const now = () => factoriesNow(home, libraryAddNamed(home, 'acme', 'McpServer.files'));
  test('the library moves, and the factory still runs what it added, its add behind with the fix', () => {
    writeLibraryServers(home, { files: files('1.2.3') });
    const add = added();
    assert.deepEqual([add.spec.server, add.status.state], [files('1.2.3'), 'resolved']);
    writeLibraryServers(home, { files: files('1.3.0') });
    assert.deepEqual(addedServers(home, 'acme'), { files: files('1.2.3') });
    const { state, message = '' } = now().status;
    assert.equal(state, 'behind');
    for (const said of ['1.2.3', '1.3.0', 'nemia library add McpServer files --factory acme']) assert.ok(message.includes(said), message);
  });
  test('REFUSED: an add given the server it was shown, once the library moved, and one given a remote one where the library holds a local one', () => {
    assert.throws(() => added({ shown: files('1.2.3') }), { _tag: 'Conflict' });
    assert.throws(() => added({ shown: { type: 'http', url: 'https://e.example/mcp' } }), { _tag: 'Conflict' });
    assert.deepEqual(addedServers(home, 'acme'), { files: files('1.2.3') });
  });
  test('added again, the factory runs what the library holds now, as another setting of the same version is', () => {
    assert.equal(added({ shown: files('1.3.0') }).status.state, 'resolved');
    assert.deepEqual(addedServers(home, 'acme'), { files: files('1.3.0') });
    writeLibraryServers(home, { files: { ...files('1.3.0'), args: ['--write'] } });
    assert.equal(now().status.state, 'behind');
  });
  test('taken off the library, it is missing and still runs; the library holding a remote one, an add again reads it live', () => {
    writeLibraryServers(home, {});
    assert.equal(now().status.state, 'missing');
    assert.deepEqual(addedServers(home, 'acme'), { files: files('1.3.0') });
    const remote = { type: 'http', url: 'https://files.example/mcp' } as const;
    writeLibraryServers(home, { files: remote });
    assert.equal(now().status.state, 'behind');
    assert.equal(added({ shown: remote }).spec.server, undefined);
    assert.deepEqual(addedServers(home, 'acme'), { files: remote });
  });
  test('an add with no copy of a local server hands nothing, and a file that holds a server no record holds is refused', () => {
    writeLibraryServers(home, { files: files('1.3.0') });
    assert.deepEqual(addedServers(home, 'acme'), {});
    assert.equal(now().status.state, 'behind');
    const broken = { ...ref, server: files('latest') };
    fs.writeFileSync(libraryAddsFile(home, 'acme'), JSON.stringify({ adds: [broken] }));
    assert.throws(() => readLibraryAdds(home, 'acme'), { _tag: 'Invalid' });
  });
});

test("a template's tree whose agent names a builtin skill: a row only named in the factory's skill list, once, the tree's own skill not", () => {
  const home = scratch('wf-library-template-');
  const tree = scratch('wf-library-tree-');
  fs.mkdirSync(path.join(tree, 'workflows', 'agents'), { recursive: true });
  fs.writeFileSync(path.join(tree, 'workflows', 'agents', 'helper.md'), '---\nskills: grilling, own-skill\n---\nHelp.\n');
  fs.mkdirSync(path.join(tree, 'workflows', 'skills', 'own-skill'), { recursive: true });
  fs.writeFileSync(path.join(tree, 'workflows', 'skills', 'own-skill', 'SKILL.md'), '---\nname: own-skill\ndescription: Its own.\n---\n');
  addTemplateBuiltins(home, 'acme', tree);
  addTemplateBuiltins(home, 'acme', tree);
  assert.deepEqual(readSkillList(home, 'acme'), { grilling: { gets: 'named' } });
});

test("an unrecorded factory's adds are agents only: a skill a step names is a row of its skill list, which the pass writes", () => {
  const home = store();
  const skill = path.join(home, 'workflows', 'skills', 'tidy');
  fs.mkdirSync(skill, { recursive: true });
  fs.writeFileSync(path.join(skill, 'SKILL.md'), '---\nname: tidy\ndescription: Tidies notes.\n---\nTidy.\n');
  fs.mkdirSync(path.join(home, 'workflows', 'notes'), { recursive: true });
  fs.writeFileSync(path.join(home, 'workflows', 'notes', 'write.md'), '---\nkind: step\nplace: git\nskills: tidy\n---\nWrite the notes.\n');
  assert.equal(
    factoriesNow(home, factoryAdds(home, 'default')).adds.some((a) => a.name === 'tidy'),
    false,
    'not an add',
  );
  assert.deepEqual(factoriesNow(home, skillListsWritten(home)).problems, []);
  assert.deepEqual(readSkillList(home, 'default').tidy, { gets: 'named' });
});
