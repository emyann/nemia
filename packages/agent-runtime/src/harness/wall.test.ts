/**
 * What the wall's proof does not reach: how its grants are rendered for bubblewrap and for Seatbelt, and the words that say what to
 * install where a machine cannot wall. Also `wallOf`'s laws that tsverify leaves `unknown` (`contracts/wall.contract.ts`: the solver
 * runs out of work on the prefix test of paths), held here on rows: the refusal, each mode, the order and the single grant of a path.
 */
import { describe, test, vi } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import type { Bwrap } from '../../contracts/bwrap.contract.ts';
import type { Grant } from '../../contracts/wall.contract.ts';
import { bwrapArgvOf, seatbeltProfileOf, wallFound, wallMemory, wallReadOf, type WallFound } from './wall-backend.ts';
import { wallOf } from './wall.ts';

/** The machine's own bubblewrap, and a release's copy in a folder whose name the shell would split. */
const OWN: Bwrap = { from: 'machine', path: '/usr/bin/bwrap' };
const CARRIED: Bwrap = { from: 'release', path: '/people/me/my store/releases/v1.2.3/bwrap/bwrap' };

const GRANTS: readonly Grant[] = [
  { path: '/work', mode: 'write' },
  { path: '/work/mount', mode: 'read' },
];

describe('bwrapArgvOf: the grants laid as bubblewrap binds', () => {
  const argv = bwrapArgvOf(GRANTS, '/people/me', '/work', ['claude', '--print']);
  test('the home and /tmp are emptied before any grant is bound into them', () => {
    assert.ok(argv.indexOf('/people/me') < argv.indexOf('--bind'));
    assert.ok(argv.indexOf('/tmp') < argv.indexOf('--bind'));
  });
  test('a read-only mount inside the folder is bound after the folder', () => {
    assert.ok(argv.indexOf('--bind') < argv.indexOf('--ro-bind'));
  });
  test('the session gets a pid namespace and keeps its process group, with the network open', () => {
    assert.ok(argv.includes('--unshare-pid'));
    assert.ok(argv.includes('--die-with-parent'));
    assert.equal(argv.includes('--new-session'), false);
    assert.equal(argv.includes('--unshare-net'), false);
  });
  test('a folder around a read-only mount is bound to write, between the two, but none inside a read-only one', () => {
    const nested = bwrapArgvOf(
      [
        { path: '/work', mode: 'write' },
        { path: '/work/a/b/kept', mode: 'read' },
        { path: '/work/a/b/kept/c/deep', mode: 'read' },
      ],
      '/people/me',
      '/work',
      ['claude'],
    );
    const binds = nested.flatMap((arg, i) => (arg === '--bind' || arg === '--ro-bind' ? [`${arg} ${nested[i + 1]}`] : []));
    assert.deepEqual(binds, [
      '--bind /work',
      '--bind /work/a',
      '--bind /work/a/b',
      '--ro-bind /work/a/b/kept',
      '--ro-bind /work/a/b/kept/c/deep',
    ]);
  });
  test('a mount found elsewhere on the machine is bound from there, and so is a folder around a read-only mount inside it', () => {
    const laid = bwrapArgvOf(
      [
        { path: '/work', mode: 'write', from: '/srv/laid' },
        { path: '/work/a/kept', mode: 'read', from: '/srv/kept' },
        { path: '/work/own', mode: 'write' },
      ],
      '/people/me',
      '/work',
      ['claude'],
    );
    const binds = laid.flatMap((arg, i) => (arg === '--bind' || arg === '--ro-bind' ? [[arg, laid[i + 1], laid[i + 2]]] : []));
    assert.deepEqual(binds, [
      ['--bind', '/srv/laid', '/work'],
      ['--bind', '/srv/laid/a', '/work/a'],
      ['--ro-bind', '/srv/kept', '/work/a/kept'],
      ['--bind', '/work/own', '/work/own'],
    ]);
  });
  test('a PATH entry that is a link is made inside the wall, after the binds', () => {
    const linked = bwrapArgvOf(GRANTS, '/home/me', '/work', ['claude'], [['/opt/tools/bin', '/home/me/.local/bin']]);
    assert.deepEqual(linked.slice(linked.indexOf('--symlink'), linked.indexOf('--symlink') + 3), [
      '--symlink',
      '/opt/tools/bin',
      '/home/me/.local/bin',
    ]);
    assert.ok(linked.indexOf('--ro-bind') < linked.indexOf('--symlink'));
  });
  test('the harness command follows the separator, in the session folder', () => {
    assert.deepEqual(argv.slice(argv.indexOf('--chdir')), ['--chdir', '/work', '--', 'claude', '--print']);
  });
});

describe('seatbeltProfileOf: the grants laid as Seatbelt rules', () => {
  const profile = seatbeltProfileOf(GRANTS, ['/Users/me']).split('\n');
  test('the denied folders are unreadable before any grant gives a path back', () => {
    assert.ok(profile.indexOf('(deny file-read* (subpath "/Users/me"))') < profile.indexOf('(allow file-read* (subpath "/work"))'));
  });
  test("a read-only mount's writes are denied after the folder around it allowed them", () => {
    assert.ok(profile.indexOf('(allow file-write* (subpath "/work"))') < profile.indexOf('(deny file-write* (subpath "/work/mount"))'));
  });
  test("the folders of the home above a grant give their metadata alone, and a linked mount's own path is read", () => {
    const inHome = seatbeltProfileOf([{ path: '/Users/me/code/repo', mode: 'write' }], ['/Users/me'], [['/opt/dot', '/Users/me/.dot']]);
    const given = inHome.split('\n').filter((rule) => rule.includes('literal "/Users'));
    assert.deepEqual(given, [
      '(allow file-read* (literal "/Users/me/.dot"))',
      '(allow file-read-metadata (literal "/Users/me/code"))',
      '(allow file-read-metadata (literal "/Users/me"))',
    ]);
  });
  test('no folder between a writable grant and a read-only path inside it is moved, said after every allow', () => {
    const rules = seatbeltProfileOf(
      [...GRANTS, { path: '/work/z/deep/kept', mode: 'read' }, { path: '/usr/lib', mode: 'read' }],
      ['/Users/me'],
      [['/opt/dot', '/Users/me/.dot']],
    ).split('\n');
    const moves = rules.filter((rule) => rule.includes('file-write-unlink'));
    assert.deepEqual(moves, [
      '(deny file-write-unlink (literal "/work"))',
      '(deny file-write-unlink (literal "/work/z/deep"))',
      '(deny file-write-unlink (literal "/work/z"))',
    ]);
    assert.deepEqual(rules.slice(-moves.length), moves);
  });
  test('no rule touches the network', () => {
    assert.equal(
      profile.some((rule) => rule.includes('network')),
      false,
    );
  });
});

/** The commands `wallReadOf` names for what the probe found, or none where the machine walls. */
const commandsFor = (found: WallFound) => {
  const read = wallReadOf(found);
  return read.kind === 'walls' ? undefined : read.fixes.map((f) => f.command).join('\n');
};

describe('wallReadOf: what to install or change where the machine cannot wall', () => {
  test('a machine that ran the wall needs nothing', () => {
    assert.equal(commandsFor({ platform: 'linux', bwrap: OWN, program: { status: 0, said: '' } }), undefined);
    assert.equal(commandsFor({ platform: 'darwin', program: { status: 0, said: '' } }), undefined);
  });
  test('a missing bubblewrap names the install commands', () => {
    assert.match(commandsFor({ platform: 'linux', program: 'missing' }) ?? '', /apt-get install bubblewrap/);
  });
  test("Ubuntu's AppArmor restriction names the profile for bubblewrap alone, then the sysctl, and its file that keeps it", () => {
    const denied = { status: 1, said: 'setting up uid map: Permission denied' };
    const commands = commandsFor({ platform: 'linux', bwrap: OWN, program: denied, apparmor: '1\n' }) ?? '';
    assert.doesNotMatch(commands, /install bubblewrap/, 'the package is there already');
    const [profile, everyProgram] = [commands.indexOf('/etc/apparmor.d/bwrap'), commands.indexOf('sysctl')];
    assert.ok(profile !== -1 && profile < everyProgram, commands);
    assert.match(commands, /^EOF$/m, 'the line that ends the profile stands alone');
    assert.match(commands, /sysctl -w kernel\.apparmor_restrict_unprivileged_userns=0/);
    assert.match(commands, /sysctl\.d/);
  });
  test("a release's copy denied a user namespace names the machine's package, then the profile, which names that one, then the sysctl", () => {
    const denied = { status: 1, said: 'setting up uid map: Permission denied' };
    const commands = commandsFor({ platform: 'linux', bwrap: CARRIED, program: denied, apparmor: '1\n' }) ?? '';
    const order = ['apt-get install bubblewrap', '/etc/apparmor.d/bwrap', 'sysctl -w'].map((word) => commands.indexOf(word));
    assert.ok(!order.includes(-1), commands);
    const [install, profile, everyProgram] = order;
    assert.ok(install < profile && profile < everyProgram, commands);
    assert.equal(commands.includes(CARRIED.path), false, "no profile opens user namespaces to a file the person's folder holds");
  });
  test("a release's copy that gives no answer is run by hand by its full path, one word for the shell", () => {
    const command = commandsFor({ platform: 'linux', bwrap: CARRIED, program: 'silent' }) ?? '';
    assert.ok(command.startsWith(`'${CARRIED.path}' --`), command);
  });
  test('a bubblewrap that gives no answer, and a platform with no wall, are missing', () => {
    assert.match(commandsFor({ platform: 'linux', bwrap: OWN, program: 'silent' }) ?? '', /^bwrap /);
    assert.equal(commandsFor({ platform: 'win32', program: 'missing' }), '');
  });
});

describe("the machine's wall as a process remembers it", () => {
  test('a program that hangs is given up on, and the event loop runs on while it is waited for', async (t) => {
    const bin = scratch('ae-wall-hangs-');
    for (const name of ['bwrap', 'true']) fs.writeFileSync(path.join(bin, name), '#!/bin/sh\nexec sleep 60\n', { mode: 0o755 });
    vi.stubEnv('PATH', `${bin}${path.delimiter}${process.env.PATH ?? ''}`);
    t.onTestFinished(() => void vi.unstubAllEnvs());
    let ran = false;
    setImmediate(() => (ran = true));
    const found = await wallFound(100);
    assert.equal(found.program, 'silent');
    assert.equal(ran, true);
  });

  test('a machine that could not be asked reads missing, and is asked again once that is old', async () => {
    let asked = 0;
    let at = 0;
    const ask = async () => {
      asked += 1;
      if (asked === 1) throw new Error('spawn ENOMEM');
      return { platform: 'linux', bwrap: OWN, program: { status: 0, said: '' } } satisfies WallFound;
    };
    const memory = wallMemory(ask, () => ({ at }));
    assert.equal(memory.last(), undefined);
    await vi.waitFor(() => assert.equal(memory.last()?.kind, 'missing'));
    assert.equal(asked, 1);
    at = 11_000;
    memory.last();
    await vi.waitFor(() => assert.equal(memory.last()?.kind, 'walls'));
    assert.equal(asked, 2);
  });

  test('a missing answer is asked again once it is old, behind the read; a wall found is not asked again', async () => {
    const answers: WallFound['program'][] = ['missing', { status: 0, said: '' }];
    let asked = 0;
    let at = 0;
    const ask = async () => {
      asked += 1;
      return { platform: 'linux', bwrap: OWN, program: answers.shift() ?? 'missing' } satisfies WallFound;
    };
    const memory = wallMemory(ask, () => ({ at }));
    assert.equal(memory.last(), undefined);
    assert.equal((await memory.now()).kind, 'missing');
    at = 9_000;
    assert.equal(memory.last()?.kind, 'missing');
    assert.equal(asked, 1);
    at = 11_000;
    assert.equal(memory.last()?.kind, 'missing', 'the old answer, at once');
    await vi.waitFor(() => assert.equal(memory.last()?.kind, 'walls'));
    at = 60_000;
    memory.last();
    assert.equal(asked, 2);
  });
});

describe('wallMemory, asked by a caller that cannot wait', () => {
  test('it asks with the thread held once, and a slower ask that failed takes no wall away', async () => {
    let asked = 0;
    let answer: (found: WallFound) => void = () => undefined;
    const memory = wallMemory(
      () => new Promise((resolve) => (answer = resolve)),
      () => ({ at: 0 }),
      () => {
        asked += 1;
        return { platform: 'linux', bwrap: OWN, program: { status: 0, said: '' } } satisfies WallFound;
      },
    );
    const waited = memory.now();
    assert.equal(memory.held().kind, 'walls');
    answer({ platform: 'linux', program: 'missing' });
    assert.equal((await waited).kind, 'walls');
    assert.equal(memory.held().kind, 'walls');
    assert.equal(asked, 1);
  });
});

const GIVEN = { cwd: '/people/me/work', mounts: [], writes: [], reads: [], denied: ['/people/me', '/srv/store'] };

describe('wallOf: the laws tsverify leaves unknown, on rows', () => {
  test('a folder the session is handed that holds a denied one is refused, naming both', () => {
    assert.deepEqual(wallOf({ ...GIVEN, cwd: '/people/me' }), { kind: 'refused', path: '/people/me', holds: '/people/me' });
    assert.deepEqual(wallOf({ ...GIVEN, cwd: '/people' }), { kind: 'refused', path: '/people', holds: '/people/me' });
    assert.deepEqual(wallOf({ ...GIVEN, mounts: [{ path: '/', readOnly: true }] }), { kind: 'refused', path: '/', holds: '/people/me' });
    assert.deepEqual(wallOf({ ...GIVEN, writes: ['/srv'] }), { kind: 'refused', path: '/srv', holds: '/srv/store' });
    for (const [from, holds] of [
      ['/people', '/people/me'],
      ['/srv/store', '/srv/store'],
    ] as const)
      assert.deepEqual(wallOf({ ...GIVEN, mounts: [{ path: '/work/a', readOnly: true, from }] }), { kind: 'refused', path: from, holds });
  });
  test('a folder inside a denied one is not refused, and a sibling that only shares a name prefix is not held', () => {
    assert.equal(wallOf({ ...GIVEN, cwd: '/srv/store/worktrees/a' }).kind, 'walled');
    assert.equal(wallOf({ ...GIVEN, cwd: '/people/me2/work' }).kind, 'walled');
  });
  test('each mount is given back at its mode, the folder and the writes to write, a read to read', () => {
    const plan = wallOf({
      ...GIVEN,
      mounts: [
        { path: '/work/ro', readOnly: true },
        { path: '/work/rw', readOnly: false },
      ],
      writes: ['/cfg'],
      reads: ['/usr'],
    });
    assert.deepEqual(plan, {
      kind: 'walled',
      grants: [
        { path: '/cfg', mode: 'write' },
        { path: '/people/me/work', mode: 'write' },
        { path: '/usr', mode: 'read' },
        { path: '/work/ro', mode: 'read' },
        { path: '/work/rw', mode: 'write' },
      ],
    });
  });
  test('each mount is found where it says this machine has it, and at its own path where it says nothing', () => {
    const plan = wallOf({
      ...GIVEN,
      mounts: [
        { path: '/work', readOnly: false, from: '/srv/laid' },
        { path: '/work/kept', readOnly: true },
        { path: '/work/kept/real', readOnly: true, from: '/srv/real' },
      ],
    });
    assert.deepEqual(plan, {
      kind: 'walled',
      grants: [
        { path: '/people/me/work', mode: 'write' },
        { path: '/work', mode: 'write', from: '/srv/laid' },
        { path: '/work/kept', mode: 'read' },
        { path: '/work/kept/real', mode: 'read', from: '/srv/real' },
      ],
    });
  });
  test("a mount that names the session's folder decides its mode", () => {
    const plan = wallOf({
      ...GIVEN,
      mounts: [{ path: '/people/me/work', readOnly: true }],
      writes: ['/cfg'],
      reads: ['/cfg', '/usr', '/usr'],
    });
    assert.deepEqual(plan, {
      kind: 'walled',
      grants: [
        { path: '/cfg', mode: 'write' },
        { path: '/people/me/work', mode: 'read' },
        { path: '/usr', mode: 'read' },
      ],
    });
  });
  test('a read that holds a denied folder is dropped, and a folder comes before what lies inside it', () => {
    const plan = wallOf({ ...GIVEN, mounts: [{ path: '/people/me/work/sub', readOnly: true }], reads: ['/people', '/people/me/work/a-b'] });
    assert.deepEqual(plan, {
      kind: 'walled',
      grants: [
        { path: '/people/me/work', mode: 'write' },
        { path: '/people/me/work/a-b', mode: 'read' },
        { path: '/people/me/work/sub', mode: 'read' },
      ],
    });
  });
});
