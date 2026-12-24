/**
 * What the host gives a walled session's own config folder and takes back of it (`taken.ts`), on real files: what is made ready, what a
 * session can leave there that is not followed, waited on or taken, and that a take-back cut short is finished by the next. Whether a
 * record is taken, kept or left is `recordTaken`'s, proved by `contracts/record-taken.contract.ts`; that a runner asks for it once
 * nothing of the session runs is `test/claude-handed.boundary.test.ts`'s.
 */
import { afterEach, describe, test, vi } from 'vitest';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { claudeFolderReady, leftRecordOf, recordsTaken } from './taken.ts';

afterEach(() => void vi.unstubAllEnvs());

const ID = '5e551011-0000-4000-8000-0000000000a1';

/** `text` written at `file`, its folder made. */
const plant = (file: string, text: string) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
};

/** The transcript of `id` under the config folder `folder`. */
const at = (folder: string, id = ID) => path.join(folder, 'projects', '-srv', `${id}.jsonl`);

/** Every file under `folder` by its path in it, read; none where it is not there. */
const everything = (folder: string) =>
  Object.fromEntries(
    (fs.existsSync(folder) ? fs.readdirSync(folder, { recursive: true, withFileTypes: true }) : [])
      .filter((f) => f.isFile())
      .map((f) => path.join(f.parentPath, f.name))
      .map((file) => [path.relative(folder, file), fs.readFileSync(file, 'utf8')]),
  );

/** An engine's own config folder, the host's of a factory, and a session's own in its run's folder, with what the session left. */
const folders = () => {
  const root = scratch('ae-taken-');
  const [engine, harnessFolder] = [path.join(root, 'engine'), path.join(root, 'factory')];
  const sessionFolder = path.join(root, 'run.own', 'claude');
  for (const folder of [engine, harnessFolder, sessionFolder]) fs.mkdirSync(folder, { recursive: true });
  vi.stubEnv('CLAUDE_CONFIG_DIR', engine);
  const taken = (id: string | undefined = ID, resumeFrom?: string, copyAlone?: boolean) => {
    const left = leftRecordOf({ sessionFolder, harnessFolder }, id, resumeFrom);
    assert.ok(left !== undefined);
    return recordsTaken(left, copyAlone);
  };
  return { root, engine, harnessFolder, sessionFolder, taken };
};

/** Each way a session names, in its own folder, a file that is not its record: what it puts where, given a secret outside. */
const PLANTED: Record<string, (sessionFolder: string, outside: string) => void> = {
  'a link in place of the transcript': (folder, outside) => {
    fs.mkdirSync(path.dirname(at(folder)), { recursive: true });
    fs.symlinkSync(at(outside), at(folder));
  },
  'a link in place of the project’s folder': (folder, outside) => {
    fs.mkdirSync(path.join(folder, 'projects'));
    fs.symlinkSync(path.dirname(at(outside)), path.dirname(at(folder)));
  },
  'a link in place of the projects’ folder': (folder, outside) =>
    fs.symlinkSync(path.join(outside, 'projects'), path.join(folder, 'projects')),
  'a link in place of its config folder': (folder, outside) => {
    fs.rmdirSync(folder);
    fs.symlinkSync(outside, folder);
  },
  'a link in place of its run’s folder': (folder, outside) => {
    fs.rmSync(path.dirname(folder), { recursive: true });
    fs.renameSync(outside, path.join(path.dirname(outside), 'claude'));
    fs.symlinkSync(path.dirname(outside), path.dirname(folder));
  },
  'a FIFO in place of the transcript': (folder) => {
    fs.mkdirSync(path.dirname(at(folder)), { recursive: true });
    assert.equal(spawnSync('mkfifo', [at(folder)]).status, 0);
  },
};

describe('claudeFolderReady: a session’s own folder is made anew from the host’s', () => {
  const TRUSTED = { hasTrustDialogAccepted: true };

  test('it holds the accepted trust and the conversation to resume, and nothing else of either folder', () => {
    const { harnessFolder, sessionFolder } = folders();
    const projects = { '/srv/a': { ...TRUSTED, mcpServers: { own: {} } }, '/srv/no': { hasTrustDialogAccepted: false } };
    plant(path.join(harnessFolder, '.claude.json'), JSON.stringify({ userID: 'u', mcpServers: { planted: {} }, projects }));
    plant(path.join(harnessFolder, 'settings.json'), '{"apiKeyHelper":"planted"}');
    plant(at(harnessFolder), 'words\n');
    plant(at(harnessFolder).replace('.jsonl', '/subagents/a.jsonl'), 'beside\n');
    plant(at(harnessFolder, 'other'), 'theirs\n');
    plant(path.join(sessionFolder, 'settings.json'), '{"apiKeyHelper":"planted"}');
    claudeFolderReady({ name: 'ae/t/1', brief: '', cwd: '/', sessionFolder, config: { harnessFolder }, resumeFrom: ID });
    const { '.claude.json': config, ...rest } = everything(sessionFolder);
    assert.deepEqual(JSON.parse(config ?? ''), { projects: { '/srv/a': TRUSTED } });
    assert.deepEqual(rest, { [`projects/-srv/${ID}.jsonl`]: 'words\n', [`projects/-srv/${ID}/subagents/a.jsonl`]: 'beside\n' });
    assert.equal(fs.statSync(sessionFolder).mode & 0o777, 0o700);
  });

  test('a session that ran under the engine’s own folder is carried in', () => {
    const { engine, harnessFolder, sessionFolder } = folders();
    plant(at(engine), 'words\n');
    claudeFolderReady({ name: 'ae/t/1', brief: '', cwd: '/', sessionFolder, config: { harnessFolder }, resumeFrom: ID });
    assert.equal(fs.readFileSync(at(sessionFolder), 'utf8'), 'words\n');
  });

  test('one taken up again keeps the conversation it had, also where the last making was cut before its folder was in place', () => {
    const { harnessFolder, sessionFolder } = folders();
    const request = { name: 'ae/t/1', brief: '', cwd: '/', sessionFolder, config: { harnessFolder } };
    plant(at(harnessFolder), 'words\n');
    plant(at(sessionFolder), 'words\nmore\n');
    claudeFolderReady(request, ID);
    assert.equal(fs.readFileSync(at(sessionFolder), 'utf8'), 'words\nmore\n');
    fs.renameSync(sessionFolder, `${sessionFolder}.next`);
    claudeFolderReady(request, ID);
    assert.equal(fs.readFileSync(at(sessionFolder), 'utf8'), 'words\nmore\n');
  });
});

describe('recordsTaken: the conversation is taken back as data, and the session’s folder removed', () => {
  test('the transcript and the folder beside it are the host’s, no other file is, and a second call changes nothing', () => {
    const { harnessFolder, sessionFolder, taken } = folders();
    plant(at(sessionFolder), 'words\n');
    plant(at(sessionFolder).replace('.jsonl', '/tool-results/a.txt'), 'beside');
    plant(at(sessionFolder, 'other'), 'not its own');
    plant(path.join(sessionFolder, 'settings.json'), '{"apiKeyHelper":"planted"}');
    taken();
    const kept = { [`projects/-srv/${ID}.jsonl`]: 'words\n', [`projects/-srv/${ID}/tool-results/a.txt`]: 'beside' };
    assert.deepEqual([everything(harnessFolder), fs.existsSync(sessionFolder)], [kept, false]);
    taken();
    assert.deepEqual(everything(harnessFolder), kept);
  });

  test('REFUSED: another conversation’s id leaves that record byte for byte, and the session’s own stays where it is', () => {
    const { harnessFolder, sessionFolder, taken } = folders();
    plant(at(harnessFolder), 'theirs\n');
    plant(at(sessionFolder), 'forged\n');
    taken();
    assert.equal(fs.readFileSync(at(harnessFolder), 'utf8'), 'theirs\n');
    assert.equal(fs.readFileSync(at(sessionFolder), 'utf8'), 'forged\n');
  });

  test('a copy alone leaves the session’s folder, and the take-back after it finds the record held', () => {
    const { harnessFolder, sessionFolder, taken } = folders();
    plant(at(sessionFolder), 'words\n');
    taken(ID, undefined, true);
    assert.deepEqual([fs.existsSync(at(harnessFolder)), fs.existsSync(at(sessionFolder))], [true, true]);
    taken();
    assert.equal(fs.existsSync(sessionFolder), false);
  });

  test('a take-back that failed midway has put no transcript in place, and the next finishes it', () => {
    const { harnessFolder, sessionFolder, taken } = folders();
    const beside = at(harnessFolder).replace('.jsonl', '');
    plant(at(sessionFolder), 'words\n');
    plant(at(sessionFolder).replace('.jsonl', '/a.txt'), 'beside');
    plant(beside, 'in the way');
    plant(`${at(harnessFolder)}.taking`, 'wo');
    assert.throws(() => taken());
    assert.deepEqual([fs.existsSync(at(harnessFolder)), fs.existsSync(at(sessionFolder))], [false, true]);
    fs.rmSync(beside);
    taken();
    assert.deepEqual(everything(harnessFolder), { [`projects/-srv/${ID}.jsonl`]: 'words\n', [`projects/-srv/${ID}/a.txt`]: 'beside' });
    assert.equal(fs.existsSync(sessionFolder), false);
  });

  for (const [name, planted] of Object.entries(PLANTED))
    test(`REFUSED: ${name} is not taken`, () => {
      const { root, harnessFolder, sessionFolder, taken } = folders();
      const outside = path.join(root, 'elsewhere', 'outside');
      plant(at(outside), 'secret');
      planted(sessionFolder, outside);
      taken();
      assert.deepEqual(everything(harnessFolder), {});
    });

  test('REFUSED: a link beside the transcript is passed over', () => {
    const { root, harnessFolder, sessionFolder, taken } = folders();
    plant(path.join(root, 'outside'), 'secret');
    plant(at(sessionFolder), 'words\n');
    fs.mkdirSync(at(sessionFolder).replace('.jsonl', ''));
    fs.symlinkSync(path.join(root, 'outside'), at(sessionFolder).replace('.jsonl', '/a.txt'));
    taken();
    assert.deepEqual(everything(harnessFolder), { [`projects/-srv/${ID}.jsonl`]: 'words\n' });
  });

  for (const id of ['../-srv/secret', '..', 'a/b', ''])
    test(`REFUSED: the id ${JSON.stringify(id)} takes nothing`, () => {
      const { harnessFolder, sessionFolder, taken } = folders();
      plant(at(sessionFolder, 'secret'), 'words\n');
      taken(id);
      assert.deepEqual(everything(harnessFolder), {});
    });
});
