/**
 * Her definition and her bin, off the disk: `ownBin` finds the folder whose `nemia` is the bin of the package's own tree — the client
 * its workspace links, a global prefix's — and passes over one of another tree; `readNemia` refuses a hand
 * list of her rules, which her fence derives, as
 * `test/agent-fences.test.ts` refuses her a mode but `auto`. Focused on the real disk: npm's links are real symbolic links, and the
 * checkout's own is read. And the keeper's record of her session: denied her, read as none where it does not decode, and her chat waking
 * her but while her
 * folder's trust is refused. And the rules a person allowed her, read as none where their file is broken, and her memory's folder, made
 * and refused where a link stands in its place.
 */
import { beforeAll, describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { refusedFor } from '../../test/assessed.ts';
import {
  allowsFile,
  herTasks,
  madeMemory,
  memoryDir,
  nemiaChatPlace,
  nemiaDefinition,
  nemiaDir,
  ownBin,
  readAllows,
  readNemia,
  readSession,
  readUnkept,
  sessionFile,
  builtinDefinition,
  storeDenies,
  unkeptFile,
  writeAllows,
  writeSession,
  writeUnkept,
  writeUntrusted,
} from './nemia.store.ts';

/** A package at `dir` whose `package.json` says its `nemia` is `bin/nemia.ts`, as the client in `apps/cli` does. */
const pkg = (dir: string) => {
  fs.mkdirSync(path.join(dir, 'bin'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ name: 'cli', bin: { nemia: 'bin/nemia.ts' } }));
  fs.writeFileSync(path.join(dir, 'bin', 'nemia.ts'), '');
  return dir;
};

/** A `nemia` in the folder `bin`, linked to `target` by a relative path, as npm links one. */
const linked = (bin: string, target: string) => {
  fs.mkdirSync(bin, { recursive: true });
  fs.symlinkSync(path.relative(bin, target), path.join(bin, 'nemia'));
};

describe("`ownBin`: the folder whose nemia is its own tree's client, and none where every one on the way is another tree's", () => {
  test("a workspace's node_modules/.bin, and a global prefix's bin", () => {
    const root = scratch('wf-nemia-bin-');
    const own = path.join(root, 'packages', 'agent-orchestrator');
    fs.mkdirSync(own, { recursive: true });
    const client = pkg(path.join(root, 'apps', 'cli'));
    linked(path.join(root, 'node_modules', '.bin'), path.join(client, 'bin', 'nemia.ts'));
    assert.equal(ownBin(own), path.join(fs.realpathSync(root), 'node_modules', '.bin'));
    const prefix = scratch('wf-nemia-prefix-');
    const global = path.join(prefix, 'lib', 'node_modules', 'agent-orchestrator');
    fs.mkdirSync(global, { recursive: true });
    const globalClient = pkg(path.join(prefix, 'lib', 'node_modules', 'cli'));
    linked(path.join(prefix, 'bin'), path.join(globalClient, 'bin', 'nemia.ts'));
    assert.equal(ownBin(global), path.join(fs.realpathSync(prefix), 'bin'));
  });
  test("REFUSED: a nemia on the way that is another tree's is passed over, and none of the tree's own is undefined", () => {
    const root = scratch('wf-nemia-other-');
    const own = path.join(root, 'checkout', 'packages', 'agent-orchestrator');
    fs.mkdirSync(own, { recursive: true });
    const client = pkg(path.join(root, 'checkout', 'apps', 'cli'));
    const other = pkg(path.join(root, 'other', 'cli'));
    linked(path.join(root, 'checkout', 'node_modules', '.bin'), path.join(other, 'bin', 'nemia.ts'));
    assert.equal(ownBin(own), undefined);
    fs.rmSync(path.join(root, 'checkout', 'node_modules', '.bin', 'nemia'));
    linked(path.join(root, 'checkout', 'node_modules', '.bin'), path.join(client, 'bin', 'nemia.ts'));
    assert.equal(ownBin(own), path.join(fs.realpathSync(root), 'checkout', 'node_modules', '.bin'));
  });
  test('REFUSED: a nemia whose package.json is no JSON is declared by none, and passed over', () => {
    const root = scratch('wf-nemia-unread-');
    const own = path.join(root, 'packages', 'agent-orchestrator');
    fs.mkdirSync(own, { recursive: true });
    const client = pkg(path.join(root, 'apps', 'cli'));
    fs.writeFileSync(path.join(client, 'package.json'), '{ "bin": ');
    linked(path.join(root, 'node_modules', '.bin'), path.join(client, 'bin', 'nemia.ts'));
    assert.equal(ownBin(own), undefined);
  });
  test("the checkout gives this package its own tree's client", () => {
    const bin = ownBin();
    assert.ok(bin !== undefined, 'the checkout links its nemia');
    assert.equal(
      fs.realpathSync(path.join(bin, 'nemia')),
      fs.realpathSync(path.join(import.meta.dirname, '..', '..', '..', '..', 'apps', 'cli', 'bin', 'nemia.ts')),
    );
  });
});

describe('`readNemia`: her shipped definition reads in auto, and a hand list of her rules on nemia is refused her', () => {
  let dir!: string;
  test('her shipped definition reads in auto, with no hand list of rules on nemia', () => {
    const her = readNemia();
    assert.equal(her.permissionMode, 'auto');
    assert.deepEqual(
      (her.allowedTools ?? []).filter((rule) => rule.includes('nemia')),
      [],
    );
    assert.ok(her.disallowedTools?.includes('Bash(wf:*)') && her.disallowedTools.includes('Bash(ae:*)'), 'wf and ae out of her reach');
  });
  const text = fs.readFileSync(nemiaDefinition(), 'utf8');
  const head = (line: string) => text.replace(/^claude:$/m, `${line}\nclaude:`);
  for (const [name, cut, field] of [
    ['asks', head('askTools: Bash(nemia approve:*)'), 'ask'],
    ['allows', head('allowedTools: Read, Bash(nemia show:*)'), 'allow'],
  ] as const)
    test(`REFUSED: a definition with ${name === 'asks' ? 'an askTools:' : 'an allow on nemia'}, naming the key`, () => {
      dir = scratch('wf-nemia-asks-');
      const file = path.join(dir, `${name}.md`);
      fs.writeFileSync(file, cut);
      assert.throws(() => readNemia(file), refusedFor('Invalid', 'FieldValueNotSupported', { kind: 'Agent', name: 'nemia', field }), name);
    });
  test('an allow on no nemia is hers to have', () => {
    const file = path.join(dir, 'read.md');
    fs.writeFileSync(file, head('allowedTools: Read'));
    assert.deepEqual(readNemia(file).allowedTools, ['Read']);
  });
});

describe("the keeper's record of her session: hers to read, never to write", () => {
  let root!: string;
  beforeAll(() => {
    root = scratch('wf-nemia-session-');
  });
  test('no record: she has no task, and a message wakes her', () => {
    assert.deepEqual(herTasks(root), []);
    assert.deepEqual(nemiaChatPlace(root).tasks, []);
    assert.equal(nemiaChatPlace(root).wakes, true);
  });
  test('the record, once written, names her tasks', () => {
    writeSession(root, { tasks: ['nemia-1', 'nemia-2'], idleSince: '2026-10-06T09:00:00.000Z' });
    assert.deepEqual(herTasks(root), ['nemia-1', 'nemia-2']);
    assert.deepEqual(readSession(root), { tasks: ['nemia-1', 'nemia-2'], idleSince: '2026-10-06T09:00:00.000Z' });
  });
  test('REFUSED: a record that does not decode is read as none, its next write replacing it', () => {
    fs.writeFileSync(sessionFile(root), '{ "tasks": 3 }');
    assert.equal(readSession(root), undefined);
    fs.writeFileSync(sessionFile(root), 'not json');
    assert.equal(readSession(root), undefined);
    assert.deepEqual(herTasks(root), [], 'read as none: no task');
  });
  test('REFUSED: her session denies her an edit of the record', () => {
    assert.ok(storeDenies(root).includes(`Edit(/${sessionFile(root)})`));
  });
  test("REFUSED: while the keeper's record says her folder's trust was refused, a message does not wake her", () => {
    writeUntrusted(root, 'her folder could not be trusted');
    assert.equal(nemiaChatPlace(root).wakes, false);
    writeUntrusted(root, undefined);
    assert.equal(nemiaChatPlace(root).wakes, true);
  });
  test("the keeper's record of a failed beat: written whole, read back, removed, and a broken file reads as none", () => {
    const unkept = { message: 'the keeper was refused', since: '2026-10-06T09:00:00.000Z' };
    writeUnkept(root, unkept);
    assert.deepEqual(readUnkept(root), unkept);
    writeUnkept(root, undefined);
    assert.equal(readUnkept(root), undefined);
    fs.writeFileSync(unkeptFile(root), 'not json');
    assert.equal(readUnkept(root), undefined);
    writeUnkept(root, undefined);
  });
  test('REFUSED: her session denies her an edit of the record of a failed beat', () => {
    assert.ok(storeDenies(root).includes(`Edit(/${unkeptFile(root)})`));
  });
  test('whyNot: the trust words first, then the failed beat, else none, and a message wakes her only with none', () => {
    assert.deepEqual([nemiaChatPlace(root).wakes, nemiaChatPlace(root).whyNot], [true, null]);
    writeUnkept(root, { message: 'the beat failed', since: '2026-10-06T09:00:00.000Z' });
    assert.deepEqual([nemiaChatPlace(root).wakes, nemiaChatPlace(root).whyNot], [false, 'the beat failed']);
    writeUntrusted(root, 'her folder could not be trusted');
    assert.equal(nemiaChatPlace(root).whyNot, 'her folder could not be trusted');
    writeUntrusted(root, undefined);
    writeUnkept(root, undefined);
    assert.equal(nemiaChatPlace(root).wakes, true);
  });
});

describe('the rules the person allowed her, and the one folder she writes', () => {
  test('the rules read back as written, one no session can be filed with left out, and a broken file reads as none', () => {
    const root = scratch('wf-nemia-allows-');
    assert.deepEqual(readAllows(root), [], 'none kept');
    writeAllows(root, ['Bash(ls *)', 'Bash(node -e "f(1)" *)']);
    assert.deepEqual(readAllows(root), ['Bash(ls *)']);
    for (const text of ['not json', '["Bash(ls *)"]', '{ "allow": [3] }']) {
      fs.writeFileSync(allowsFile(root), text);
      assert.deepEqual(readAllows(root), [], text);
      const aside = writeAllows(root, ['Bash(ls *)']);
      assert.ok(aside !== undefined);
      assert.equal(fs.readFileSync(aside, 'utf8'), text, 'moved aside whole, over none moved before it');
    }
    assert.equal(writeAllows(root, []), undefined, 'one that reads is written over');
    assert.equal(fs.readdirSync(nemiaDir(root)).length, 4);
  });
  test('her memory is made once, and what she keeps in it stays', () => {
    const root = scratch('wf-nemia-memory-');
    assert.equal(madeMemory(root), memoryDir(root));
    fs.writeFileSync(path.join(memoryDir(root), 'met'), 'yes\n');
    madeMemory(root);
    assert.deepEqual(fs.readdirSync(memoryDir(root)), ['met']);
  });
  test('REFUSED: a link in her memory’s place, whose target is left as it was', () => {
    const root = scratch('wf-nemia-memory-link-');
    const target = scratch('wf-nemia-memory-target-');
    fs.mkdirSync(nemiaDir(root));
    fs.symlinkSync(target, memoryDir(root));
    assert.throws(
      () => madeMemory(root),
      refusedFor('Invalid', 'FieldValueInvalid', { kind: 'Agent', name: 'nemia', field: 'nemia/memory' }),
    );
    assert.deepEqual(fs.readdirSync(target), []);
  });
});

describe('`builtinDefinition`: the fingerprint of the built-in plugin folder', () => {
  let dir!: string;
  const put = (file: string, text: string) => {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.writeFileSync(path.join(dir, file), text);
  };
  beforeAll(() => {
    dir = scratch('wf-nemia-definition-');
    put('agents/nemia.md', 'her definition');
    put('skills/recap/SKILL.md', 'recap');
    put('skills/verbs/SKILL.md', 'verbs');
  });
  test('the same folder gives the same fingerprint, sixteen hex characters', () => {
    assert.match(builtinDefinition(dir), /^[0-9a-f]{16}$/);
    assert.equal(builtinDefinition(dir), builtinDefinition(dir));
  });
  test('one byte of a skill, her definition or a file added each move it', () => {
    const before = builtinDefinition(dir);
    put('skills/recap/SKILL.md', 'recaP');
    const skill = builtinDefinition(dir);
    put('agents/nemia.md', 'her definition, changed');
    const definition = builtinDefinition(dir);
    put('skills/extra/SKILL.md', 'extra');
    const added = builtinDefinition(dir);
    assert.equal(new Set([before, skill, definition, added]).size, 4);
  });
  test('the built-in folder reads', () => {
    assert.match(builtinDefinition(), /^[0-9a-f]{16}$/);
  });
  test('a record reads its definition, and keeps it absent where the file has none', () => {
    const root = scratch('wf-nemia-definition-record-');
    writeSession(root, { tasks: ['nemia-1'], definition: 'abc' });
    assert.equal(readSession(root)?.definition, 'abc');
    writeSession(root, { tasks: ['nemia-1'] });
    assert.equal(readSession(root)?.definition, undefined);
  });
});
