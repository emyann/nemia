/**
 * The home a walled Codex session runs under (`home.ts`), on real files: what the host puts there and never does, what a session can leave
 * there that is not followed, waited on or taken, and a conversation's way through the runner on a stand-in `codex`. Whether a record is
 * taken, kept or left is `recordTaken`'s, proved by `contracts/record-taken.contract.ts`.
 *
 * A boundary test: a FIFO made by `mkfifo`, and a stand-in `codex` run by the real worker.
 */
import { afterEach, describe, test, vi, type TestContext } from 'vitest';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { scratch } from 'test-kit/scratch';
import { until, WAITED } from '../../waits/index.ts';
import type { Backend } from '../backend.ts';
import { hasHome, ownHomeOps } from '../detached/own-home.ts';
import { hostBackend } from '../host.ts';
import { leftRecordOf } from '../taken.ts';
import { codexHarness } from './codex.ts';
import { codexHomeReady, codexRecordsTaken } from './home.ts';
import { codexRolloutFile } from './transcript.ts';

afterEach(() => void vi.unstubAllEnvs());

const ID = '01a09996-d343-7932-8971-b2f209ba315b';
const OTHER = '01a09996-d343-7932-8971-b2f209ba3999';

/** `text` written at `file`, its folder made. */
const plant = (file: string, text: string) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
};

/** The path of the rollout of `id` in a Codex home. */
const named = (id = ID) => `sessions/2026/12/30/rollout-2026-12-30T10-00-00-${id}.jsonl`;
const at = (home: string, id = ID) => path.join(home, named(id));

/** Every regular file under `folder` by its path in it, read; none where it is not there. */
const everything = (folder: string) =>
  Object.fromEntries(
    (fs.existsSync(folder) ? fs.readdirSync(folder, { recursive: true, withFileTypes: true }) : [])
      .filter((f) => f.isFile())
      .map((f) => path.join(f.parentPath, f.name))
      .map((file) => [path.relative(folder, file), fs.readFileSync(file, 'utf8')]),
  );

/** The host's Codex home, a session's own in its run's folder, the folder of the copy of its sign-in, and the session's take-back. */
const folders = () => {
  const root = scratch('ae-codex-home-');
  const [harnessFolder, credentialsFolder] = [path.join(root, 'host'), path.join(root, 'codex-login')];
  const sessionFolder = path.join(root, 'run.own', 'codex');
  for (const folder of [harnessFolder, credentialsFolder]) fs.mkdirSync(folder);
  vi.stubEnv('CODEX_HOME', harnessFolder);
  const request = { name: 'ae/t/1', brief: '', cwd: '/', sessionFolder, credentialsFolder, config: { harnessFolder } };
  const taken = (id = ID, resumeFrom?: string) => {
    const left = leftRecordOf({ sessionFolder, harnessFolder }, id, resumeFrom);
    assert.ok(left !== undefined);
    return codexRecordsTaken(left);
  };
  return { root, harnessFolder, credentialsFolder, sessionFolder, request, taken };
};

describe('codexHomeReady: the person’s settings, a link to the copy of their sign-in, and the conversation resumed', () => {
  test('nothing else is copied: no sign-in, no server’s credentials, no database, no other conversation', () => {
    const { harnessFolder, credentialsFolder, sessionFolder, request } = folders();
    const settings = {
      'config.toml': 'model = "mine"',
      'AGENTS.md': 'words',
      'hooks.json': '{}',
      'rules/a.rules': 'r',
      'skills/s/SKILL.md': 's',
    };
    const never = {
      'auth.json': 'secret',
      '.credentials.json': 'secret',
      'state_5.sqlite': 'db',
      'history.jsonl': 'h',
      [named(OTHER)]: 'theirs',
    };
    for (const [name, text] of Object.entries({ ...settings, ...never, [named()]: 'one\n' })) plant(path.join(harnessFolder, name), text);
    fs.symlinkSync('/srv/skill', path.join(harnessFolder, 'skills', 'linked'));
    codexHomeReady({ ...request, resumeFrom: ID });
    assert.deepEqual(everything(sessionFolder), { ...settings, [named()]: 'one\n' });
    assert.equal(fs.readlinkSync(path.join(sessionFolder, 'auth.json')), path.join(credentialsFolder, 'auth.json'));
    assert.equal(fs.readlinkSync(path.join(sessionFolder, 'skills', 'linked')), '/srv/skill');
    assert.equal(fs.statSync(sessionFolder).mode & 0o777, 0o700);
  });

  test('a conversation Codex has compressed is carried in as it is, and taken back whole in its place', () => {
    const { harnessFolder, sessionFolder, request, taken } = folders();
    plant(`${at(harnessFolder)}.zst`, 'packed');
    codexHomeReady({ ...request, resumeFrom: ID });
    assert.deepEqual(everything(sessionFolder), { [`${named()}.zst`]: 'packed' });
    fs.rmSync(`${at(sessionFolder)}.zst`);
    plant(at(sessionFolder), 'one\ntwo\n');
    taken(ID, ID);
    assert.deepEqual(everything(harnessFolder), { [named()]: 'one\ntwo\n' });
  });
});

/** Each way a session names, in its own home, a file that is not its rollout: what it puts where, given a secret outside. */
const PLANTED: Record<string, (sessionFolder: string, outside: string) => void> = {
  'a link in place of the rollout': (home, outside) => {
    fs.mkdirSync(path.dirname(at(home)), { recursive: true });
    fs.symlinkSync(at(outside), at(home));
  },
  'a link in place of the day’s folder': (home, outside) => {
    fs.mkdirSync(path.dirname(path.dirname(at(home))), { recursive: true });
    fs.symlinkSync(path.dirname(at(outside)), path.dirname(at(home)));
  },
  'a link in place of the sessions’ folder': (home, outside) => {
    fs.mkdirSync(home, { recursive: true });
    fs.symlinkSync(path.join(outside, 'sessions'), path.join(home, 'sessions'));
  },
  'a link in place of its home': (home, outside) => {
    fs.mkdirSync(path.dirname(home));
    fs.symlinkSync(outside, home);
  },
  'a link in place of its run’s folder': (home, outside) => {
    fs.mkdirSync(path.join(outside, 'run'));
    fs.renameSync(path.join(outside, 'sessions'), path.join(outside, 'run', 'sessions'));
    fs.renameSync(path.join(outside, 'run'), path.join(outside, 'codex'));
    fs.symlinkSync(outside, path.dirname(home));
  },
  'a pipe nobody writes to in place of the rollout': (home) => {
    fs.mkdirSync(path.dirname(at(home)), { recursive: true });
    assert.equal(spawnSync('mkfifo', [at(home)]).status, 0);
  },
};

describe('codexRecordsTaken: the conversation is taken back as data, and the session’s home removed', () => {
  test('the rollout is the host’s, no other file is, and a second call changes nothing', () => {
    const { harnessFolder, sessionFolder, taken } = folders();
    const left = { [named()]: 'words\n', [named(OTHER)]: 'not its own', 'config.toml': 'planted', 'rules/p.rules': 'planted' };
    for (const [name, text] of Object.entries(left)) plant(path.join(sessionFolder, name), text);
    for (let call = 0; call < 2; call++) {
      taken();
      assert.deepEqual([everything(harnessFolder), fs.existsSync(sessionFolder)], [{ [named()]: 'words\n' }, false]);
    }
  });

  test('REFUSED: another conversation’s id leaves that rollout byte for byte, and the session’s own stays where it is', () => {
    const { harnessFolder, sessionFolder, taken } = folders();
    plant(at(harnessFolder), 'theirs\n');
    plant(at(sessionFolder), 'forged\n');
    taken();
    assert.deepEqual([everything(harnessFolder), everything(sessionFolder)], [{ [named()]: 'theirs\n' }, { [named()]: 'forged\n' }]);
  });

  for (const [name, planted] of Object.entries(PLANTED))
    test(`REFUSED: ${name} is not taken, nor read`, () => {
      const { root, harnessFolder, sessionFolder, taken } = folders();
      const outside = path.join(root, 'outside');
      plant(at(outside), 'secret');
      planted(sessionFolder, outside);
      assert.equal(codexRolloutFile(ID, { sessionFolder, harnessFolder }), undefined);
      taken();
      assert.deepEqual(everything(harnessFolder), {});
    });

  test('REFUSED: an id that is no thread’s names no file', () => {
    const { sessionFolder } = folders();
    plant(path.join(sessionFolder, 'x.jsonl'), 'words');
    assert.equal(codexRolloutFile('../../../x', { sessionFolder }), undefined);
  });
});

/** A `codex` that writes its turn on the end of the thread's rollout in its home, which it prints the id of, noting what it found there. */
const TURNS = (seen: string) => `#!/bin/sh
[ "$1" = login ] && exit 0
f="$CODEX_HOME/${named()}"
mkdir -p "$(dirname "$f")"
cat "$f" >> '${seen}' 2>/dev/null
echo "turn" >> "$f"
echo '${JSON.stringify({ type: 'thread.started', thread_id: ID })}'
`;

/**
 * The runner of Codex on `TURNS`, on a backend that says it walls and wraps nothing: a session run to its end, and what it may be asked.
 */
const runner = (t: TestContext) => {
  const { root, harnessFolder } = folders();
  const seen = path.join(root, 'seen');
  const bin = path.join(root, 'bin');
  plant(path.join(bin, 'codex'), TURNS(seen));
  fs.chmodSync(path.join(bin, 'codex'), 0o755);
  const spec = codexHarness({ harnessBin: bin });
  assert.ok(hasHome(spec));
  const backend = { declared: { ...hostBackend().declared, walls: true }, place: () => ({ argv: [] }) } satisfies Backend;
  const ops = ownHomeOps(spec, root, { backend });
  const ran = async (name: string, resumeFrom?: string) => {
    await Effect.runPromise(ops.spawn({ name, brief: 'x', cwd: root, harness: 'codex', ...(resumeFrom ? { resumeFrom } : {}) }));
    const ended = async () => (await Effect.runPromise(ops.observe)).get(name)?.state === 'completed';
    await until(t, ended, `${name} to end`, { everyMs: 50 });
  };
  const released = (name: string) => Effect.runPromise(ops.release!({ sessionId: name, state: 'completed' }, {}));
  const homeOf = (n: number) => path.join(root, 'runs', 'codex', `ae_t_${n}.own`, 'codex');
  return { ops, ran, released, homeOf, seen, harnessFolder };
};

describe('through the runner, a conversation leaves with its session and comes back with the next', () => {
  test('taken back at the release, found whole by the session that resumes it, grown, and taken back again', WAITED, async (t) => {
    const { ran, released, homeOf, seen, harnessFolder } = runner(t);
    await ran('ae/t/1');
    assert.deepEqual([everything(harnessFolder), fs.existsSync(at(homeOf(1)))], [{}, true]);
    await released('ae/t/1');
    assert.deepEqual([everything(harnessFolder), fs.existsSync(homeOf(1))], [{ [named()]: 'turn\n' }, false]);
    await ran('ae/t/2', ID);
    assert.equal(fs.readFileSync(seen, 'utf8'), 'turn\n', 'the second found what the first said');
    await released('ae/t/2');
    assert.deepEqual([everything(harnessFolder), fs.existsSync(homeOf(2))], [{ [named()]: 'turn\nturn\n' }, false]);
  });

  test('a session resumed before the last was released finds the conversation, and a forget takes it back too', WAITED, async (t) => {
    const { ops, ran, homeOf, seen, harnessFolder } = runner(t);
    await ran('ae/t/1');
    await ran('ae/t/2', ID);
    assert.equal(fs.readFileSync(seen, 'utf8'), 'turn\n');
    await Effect.runPromise(ops.forget!({ name: 'ae/t/2', nativeId: ID }, { dry: true }));
    assert.deepEqual([everything(harnessFolder), fs.existsSync(homeOf(2))], [{ [named()]: 'turn\n' }, true], 'a dry forget takes nothing');
    await Effect.runPromise(ops.forget!({ name: 'ae/t/2', nativeId: ID }, { dry: false }));
    assert.deepEqual(everything(harnessFolder), { [named()]: 'turn\nturn\n' });
  });
});
