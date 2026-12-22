/**
 * What the wall's proof does not reach: how its grants are rendered for bubblewrap and for Seatbelt, and the words that say what to
 * install where a machine cannot wall. Also `wallOf`'s laws that tsverify leaves `unknown` (`contracts/wall.contract.ts`: the solver
 * runs out of work on the prefix test of paths), held here on rows: the refusal, each mode, the order and the single grant of a path.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import type { Grant } from '../../contracts/wall.contract.ts';
import { bwrapArgvOf, seatbeltProfileOf, wallRefusalFrom } from './wall-backend.ts';
import { wallOf } from './wall.ts';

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
  test('no rule touches the network', () => {
    assert.equal(
      profile.some((rule) => rule.includes('network')),
      false,
    );
  });
});

describe('wallRefusalFrom: what to install or change where the machine cannot wall', () => {
  test('a machine that ran the wall needs nothing', () => {
    assert.equal(wallRefusalFrom({ platform: 'linux', program: { status: 0, said: '' } }), undefined);
    assert.equal(wallRefusalFrom({ platform: 'darwin', program: { status: 0, said: '' } }), undefined);
  });
  test('a missing bubblewrap names the install commands', () => {
    assert.match(wallRefusalFrom({ platform: 'linux', program: 'missing' }) ?? '', /apt-get install bubblewrap/);
  });
  test("Ubuntu's AppArmor restriction names the sysctl, and its file that keeps it", () => {
    const words =
      wallRefusalFrom({ platform: 'linux', program: { status: 1, said: 'setting up uid map: Permission denied' }, apparmor: '1\n' }) ?? '';
    assert.match(words, /sysctl -w kernel\.apparmor_restrict_unprivileged_userns=0/);
    assert.match(words, /sysctl\.d/);
  });
  test('a platform with neither is refused', () => {
    assert.notEqual(wallRefusalFrom({ platform: 'win32', program: 'missing' }), undefined);
  });
});

const GIVEN = { cwd: '/people/me/work', mounts: [], writes: [], reads: [], denied: ['/people/me', '/srv/store'] };

describe('wallOf: the laws tsverify leaves unknown, on rows', () => {
  test('a folder the session is handed that holds a denied one is refused, naming both', () => {
    assert.deepEqual(wallOf({ ...GIVEN, cwd: '/people/me' }), { kind: 'refused', path: '/people/me', holds: '/people/me' });
    assert.deepEqual(wallOf({ ...GIVEN, cwd: '/people' }), { kind: 'refused', path: '/people', holds: '/people/me' });
    assert.deepEqual(wallOf({ ...GIVEN, mounts: [{ path: '/', readOnly: true }] }), { kind: 'refused', path: '/', holds: '/people/me' });
    assert.deepEqual(wallOf({ ...GIVEN, writes: ['/srv'] }), { kind: 'refused', path: '/srv', holds: '/srv/store' });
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
