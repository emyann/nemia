/**
 * `tools/release/install.sh` run for real on a release `tools/release/archive.ts` packs, both as a person's machine meets them: a
 * fixture tree with a stand-in Node (a shell script that prints what it was asked to run) packed for this machine's platform by
 * `pack`, laid out under a `file://` download base as GitHub lays a release out (`<base>/download/<tag>/<asset>`,
 * `<base>/latest/download/latest.json`), and the installer run with `--yes --no-service` into a scratch HOME and `WF_ROOT`. It asserts
 * the release folder and its `release.json`, the relative `releases/current`, the `~/.local/bin/nemia` link, the store's
 * `tools/bin/nemia` link to the same launcher, and that the launcher runs the release's own Node on the cli through both links; then a
 * release whose `SHA256SUMS` line is wrong refused with exit 1, leaving `current`, the releases and the link as they were. What it
 * asserts is exit codes and files, never a sentence.
 *
 * The stand-in Node is also the stand-in `nemia` of the steps after the unpacking: given `STUB_LOG`, it logs each verb it is asked,
 * answers `daemon --json` with a daemon on 127.0.0.1 (or exits 1 under `STUB_DAEMON=down`), `service addresses` with one address of
 * each kind, `token add` with a person token (on its `Authorization:` line and
 * another), `open --no-browser` with a link, `doctor` with a missing piece and exit 1, and keeps the token file `config set-context` was
 * handed beside the log. A release carries no harness: an archive `pack` makes from a tree npm put the SDK's platform package in holds
 * none, and the installer asks for no harness's credential. A person's answers are lines of a file named by `NEMIA_INSTALL_TTY`,
 * which the installer reads in place of its terminal; `loginctl`, `systemctl` and the browser's openers `open` and `xdg-open` are
 * stand-ins first on PATH, so no test touches the machine's own or opens a browser.
 *
 * Stand-in `uname` and `sw_vers` say each platform in turn, so every platform's archive is picked on this host, and a Mac below
 * macOS 13.5 is refused before any download.
 *
 * A Linux archive holds the folder of bubblewrap it is handed, and one handed none holds none; the build of that folder is CI's
 * `wall-carried`. A pinned download that changed, or that never came, is refused.
 *
 * `install.sh` is POSIX sh: each test parses it with `sh -n` first, so a bashism the host's sh refuses fails here.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { assetName, pack, PLATFORMS, SDK_PLATFORM_PREFIX, type Platform } from '../../release/archive.ts';
import { BWRAP_DIR } from '../../release/bwrap.ts';
import { fetched, sha256Of, Unpinned } from '../../release/pinned.ts';

const INSTALL = path.join(import.meta.dirname, '..', '..', 'release', 'install.sh');

/** This machine's platform as a release names it, or undefined where no archive is built for it. */
const HOST = PLATFORMS.find((each) => each === `${process.platform}-${process.arch}`);

/**
 * The stand-in Node, so the stand-in `nemia`: `$1` is the cli's path, the verb follows. With no `STUB_LOG` it prints its argv, as
 * the launcher's test reads it.
 */
const STUB = [
  '#!/bin/sh',
  'if [ -z "${STUB_LOG:-}" ]; then printf "%s\\n" "$0" "$@"; exit 0; fi',
  'shift',
  'printf "%s\\n" "$*" >>"$STUB_LOG"',
  'case "$1 $2" in',
  '  "daemon --json") [ "${STUB_DAEMON:-}" = down ] && exit 1;',
  '    printf "%s\\n" \'{"state":"ticking","by":"api","pid":4242,"url":"http://127.0.0.1:8787"}\' ;;',
  '  "service addresses") printf "127.0.0.1 lo loopback\\n192.168.1.20 eth0 private\\n100.100.1.2 tailscale0 shared\\n" ;',
  '    printf "fd7a::1 tailscale0 unique-local\\n203.0.113.5 eth1 public\\n" ;;',
  '  "token add") printf "minted person-secret-1 for %s\\nAuthorization: Bearer person-secret-1\\n" "$3" ;;',
  '  "config set-context") if [ "$3" = local ]; then cat "$5" >"$STUB_LOG.local"; ls -l "$5" | cut -c1-10 >"$STUB_LOG.mode"; fi ;;',
  '  "open --no-browser") printf "%s/link/first-visit\\nopen it once\\n" "${4:-http://127.0.0.1:8787}" ;;',
  '  "doctor ") printf "harness missing: nemia doctor fix <harness>\\n"; exit 1 ;;',
  'esac',
  '',
].join('\n');

/** A release's tree, as the archive tool is handed one: a root manifest, the cli's bin, and a Node that prints its argv. */
const fixture = (root: string, stub = STUB) => {
  const tree = path.join(root, 'tree');
  fs.mkdirSync(path.join(tree, 'apps', 'cli', 'bin'), { recursive: true });
  fs.writeFileSync(path.join(tree, 'package.json'), '{ "name": "nemia", "version": "1.2.3" }\n');
  fs.writeFileSync(path.join(tree, 'apps', 'cli', 'bin', 'nemia.ts'), '');
  const node = path.join(root, 'node');
  fs.mkdirSync(path.join(node, 'bin'), { recursive: true });
  fs.writeFileSync(path.join(node, 'bin', 'node'), stub, { mode: 0o755 });
  return { tree, node };
};

/** Publishes the release `tag` for `platform` under the download base `base`, as the workflow's upload lays it out. */
const publish = (base: string, tag: string, platform: Platform, stub = STUB) => {
  const { tree, node } = fixture(scratch('install-tree-'), stub);
  const out = path.join(base, 'download', tag);
  pack({ tree, node, platform, tag, source: `file://${base}`, commit: 'f'.repeat(40), builtAt: '2026-11-11T00:00:00.000Z', out });
  fs.mkdirSync(path.join(base, 'latest', 'download'), { recursive: true });
  fs.writeFileSync(path.join(base, 'latest', 'download', 'latest.json'), JSON.stringify({ tag, version: tag.slice(1) }));
  return out;
};

/** A person's machine: an empty HOME and its store under it. */
const machine = () => {
  const home = fs.realpathSync(scratch('install-home-'));
  return { home, root: path.join(home, '.agent-workflows') };
};

/** Runs the installer with `args` on `home`, its store at `root`, and `more` in its environment. */
const install = (home: string, root: string, args: string[], more: Record<string, string> = {}) => {
  const env = { PATH: process.env.PATH ?? '/usr/bin:/bin', HOME: home, WF_ROOT: root, ...more };
  const ran = spawnSync('sh', [INSTALL, ...args], { env, encoding: 'utf8', timeout: 60_000, stdio: ['ignore', 'pipe', 'pipe'] });
  return { status: ran.status, stdout: ran.stdout, out: `${ran.stdout}${ran.stderr}` };
};

test('an archive holds the bubblewrap it is handed, its program one to run, with its source and licences, and none where it is handed none', () => {
  const bwrap = scratch('install-bwrap-');
  const files = ['bubblewrap-0.0.0.tar.xz', 'bubblewrap.COPYING', 'libcap.License', 'musl.copyright'];
  for (const name of files) fs.writeFileSync(path.join(bwrap, name), name);
  fs.writeFileSync(path.join(bwrap, 'bwrap'), '#!/bin/sh\n', { mode: 0o755 });
  const carriedBy = (platform: Platform, folder?: string) => {
    const [root, out, unpacked] = ['install-tree-', 'install-out-', 'install-unpacked-'].map((prefix) => scratch(prefix));
    const release = { tag: 'v1.2.3', source: 'file:///none', commit: 'f'.repeat(40), builtAt: '2026-11-11T00:00:00.000Z' };
    const archive = pack({ ...fixture(root), ...release, platform, out, bwrap: folder });
    assert.equal(spawnSync('tar', ['-xzf', archive, '-C', unpacked]).status, 0);
    const at = path.join(unpacked, BWRAP_DIR);
    return { at, names: fs.existsSync(at) ? fs.readdirSync(at).sort() : undefined };
  };
  const linux = carriedBy('linux-x64', bwrap);
  assert.deepEqual(linux.names, [...files, 'bwrap'].sort());
  assert.equal(fs.statSync(path.join(linux.at, 'bwrap')).mode & 0o111, 0o111);
  assert.equal(carriedBy('darwin-arm64').names, undefined);
});

test('REFUSED: a pinned download that changed names the sum expected and the one received, and one that never came the sum expected', async () => {
  const [dir, pinned] = [scratch('install-pinned-'), 'a'.repeat(64)];
  const [came, file] = [path.join(dir, 'came'), path.join(dir, 'file')];
  fs.writeFileSync(came, 'changed');
  const refusedFor = async (url: string) => {
    const error: unknown = await fetched({ url, sha256: pinned, pin: 'bwrap.json' }, file).then(
      () => undefined,
      (reason: unknown) => reason,
    );
    assert.ok(error instanceof Unpinned);
    return { expected: error.expected, received: error.received };
  };
  assert.deepEqual(await refusedFor('data:,changed'), { expected: pinned, received: sha256Of(came) });
  assert.deepEqual(await refusedFor('data:nothing'), { expected: pinned, received: undefined });
  assert.equal(await fetched({ url: 'data:,changed', sha256: sha256Of(came), pin: 'bwrap.json' }, file), file);
});

test('install.sh parses as POSIX sh', () => {
  const ran = spawnSync('sh', ['-n', INSTALL], { encoding: 'utf8' });
  assert.equal(ran.status, 0, ran.stderr);
});

test.skipIf(HOST === undefined && `no release is built for ${process.platform}-${process.arch}`)(
  'install.sh lays down the latest release from a file:// base, points current at it and links nemia to its launcher',
  () => {
    const base = fs.realpathSync(scratch('install-base-'));
    publish(base, 'v1.2.3', HOST as Platform);
    const { home, root } = machine();

    const ran = install(home, root, ['--yes', '--no-service', '--base', `file://${base}`]);
    assert.equal(ran.status, 0, ran.out);

    const releases = path.join(root, 'releases');
    const release = JSON.parse(fs.readFileSync(path.join(releases, 'current', 'release.json'), 'utf8')) as Record<string, string>;
    assert.deepEqual(
      { tag: release.tag, from: release.from, platform: release.platform, source: release.source },
      { tag: 'v1.2.3', from: 'archive', platform: HOST, source: `file://${base}` },
    );
    assert.equal(fs.readlinkSync(path.join(releases, 'current')), 'v1.2.3', 'current is the relative link to the tag');
    const link = path.join(home, '.local', 'bin', 'nemia');
    assert.equal(fs.readlinkSync(link), path.join(releases, 'current', 'bin', 'nemia'));
    const tools = path.join(root, 'tools', 'bin', 'nemia');
    assert.equal(fs.readlinkSync(tools), path.join(releases, 'current', 'bin', 'nemia'), "the tools folder's nemia names the pointer");
    assert.equal(fs.realpathSync(tools), fs.realpathSync(path.join(releases, 'v1.2.3', 'bin', 'nemia')));
    assert.deepEqual(
      fs.readdirSync(releases).filter((name) => name.startsWith('.')),
      [],
      'no hidden folder is left behind',
    );

    const launched = spawnSync(link, ['version'], { encoding: 'utf8' });
    assert.equal(launched.status, 0, launched.stderr);
    assert.deepEqual(launched.stdout.trim().split('\n'), [
      path.join(releases, 'v1.2.3', 'node', 'bin', 'node'),
      path.join(releases, 'v1.2.3', 'apps', 'cli', 'bin', 'nemia.ts'),
      'version',
    ]);
  },
);

test.skipIf(HOST === undefined && `no release is built for ${process.platform}-${process.arch}`)(
  'REFUSED: a release whose SHA256SUMS names another sum exits 1 and leaves current, the releases and the link as they were',
  () => {
    const base = fs.realpathSync(scratch('install-base-'));
    publish(base, 'v1.2.3', HOST as Platform);
    const { home, root } = machine();
    assert.equal(install(home, root, ['--yes', '--no-service', '--base', `file://${base}`]).status, 0);

    const out = publish(base, 'v1.2.4', HOST as Platform);
    fs.writeFileSync(path.join(out, 'SHA256SUMS'), `${'0'.repeat(64)}  ${assetName('v1.2.4', HOST as Platform)}\n`);
    const releases = path.join(root, 'releases');
    const before = fs.readdirSync(releases).sort();

    const ran = install(home, root, ['--yes', '--no-service', '--base', `file://${base}`]);
    assert.equal(ran.status, 1, ran.out);
    assert.equal(fs.readlinkSync(path.join(releases, 'current')), 'v1.2.3', 'current still names the release before');
    assert.deepEqual(fs.readdirSync(releases).sort(), before, 'no folder of v1.2.4, and no hidden folder left');
    assert.equal(fs.readlinkSync(path.join(home, '.local', 'bin', 'nemia')), path.join(releases, 'current', 'bin', 'nemia'));
  },
);

for (const [said, line] of [
  ['node: error while loading shared libraries: libatomic.so.1: cannot open shared object file', 'sudo apt-get install libatomic1'],
  ['node: exec format error', "v1.2.4's own Node does not start on this machine: node: exec format error"],
] as const)
  test.skipIf(HOST === undefined && `no release is built for ${process.platform}-${process.arch}`)(
    `REFUSED: a release whose own Node does not start (${said.slice(6, 30)}) exits 1, says why, and leaves current as it was`,
    () => {
      const base = fs.realpathSync(scratch('install-base-'));
      publish(base, 'v1.2.3', HOST as Platform);
      const { home, root } = machine();
      assert.equal(install(home, root, ['--yes', '--no-service', '--base', `file://${base}`]).status, 0);

      publish(base, 'v1.2.4', HOST as Platform, `#!/bin/sh\necho '${said}' >&2\nexit 127\n`);
      const ran = install(home, root, ['--yes', '--no-service', '--base', `file://${base}`]);
      assert.equal(ran.status, 1, ran.out);
      assert.ok(ran.out.includes(line), ran.out);
      assert.equal(fs.readlinkSync(path.join(root, 'releases', 'current')), 'v1.2.3', 'current still names the release before');
    },
  );

test('REFUSED: an argument the installer does not take exits 2, and a flag with no value too', () => {
  const { home, root } = machine();
  assert.equal(install(home, root, ['--yes', '--no-such-flag']).status, 2);
  assert.equal(install(home, root, ['--yes', '--version']).status, 2);
  assert.equal(fs.existsSync(root), false, 'nothing is written before the arguments are read');
});

/** What `uname -s` and `uname -m` say on each platform a release is built for. */
const UNAME: Record<Platform, { s: string; m: string }> = {
  'linux-x64': { s: 'Linux', m: 'x86_64' },
  'linux-arm64': { s: 'Linux', m: 'aarch64' },
  'darwin-x64': { s: 'Darwin', m: 'x86_64' },
  'darwin-arm64': { s: 'Darwin', m: 'arm64' },
};

/**
 * Stand-in `uname` and `sw_vers` first on PATH, saying the machine `$UNAME_S` and `$UNAME_M` and the macOS `$SW_VERS`, so the
 * installer meets a platform this host is not.
 */
const machineStandIns = () => {
  const dir = fs.realpathSync(scratch('install-uname-'));
  fs.writeFileSync(path.join(dir, 'uname'), '#!/bin/sh\ncase $1 in -s) echo "$UNAME_S" ;; -m) echo "$UNAME_M" ;; esac\n', {
    mode: 0o755,
  });
  fs.writeFileSync(path.join(dir, 'sw_vers'), '#!/bin/sh\necho "$SW_VERS"\n', { mode: 0o755 });
  return dir;
};

test("install.sh picks each platform's archive, the only one published, from what uname says, macOS 13.5 included", () => {
  const stands = machineStandIns();
  for (const platform of PLATFORMS) {
    const base = fs.realpathSync(scratch('install-base-'));
    publish(base, 'v1.2.3', platform);
    const { home, root } = machine();
    const ran = install(home, root, ['--yes', '--no-service', '--no-open', '--base', `file://${base}`], {
      PATH: `${stands}:${process.env.PATH ?? '/usr/bin:/bin'}`,
      UNAME_S: UNAME[platform].s,
      UNAME_M: UNAME[platform].m,
      SW_VERS: '13.5',
    });
    const unpacked = path.join(root, 'releases', 'v1.2.3', 'release.json');
    assert.ok(fs.existsSync(unpacked), `${platform}: ${ran.out}`);
    assert.equal((JSON.parse(fs.readFileSync(unpacked, 'utf8')) as Record<string, string>).platform, platform);
    if (platform.startsWith(`${process.platform}-`)) assert.equal(ran.status, 0, `${platform}: ${ran.out}`);
  }
});

test('REFUSED: a Mac below macOS 13.5 exits 1 before anything is downloaded', () => {
  const base = fs.realpathSync(scratch('install-base-'));
  publish(base, 'v1.2.3', 'darwin-x64');
  const { home, root } = machine();
  const ran = install(home, root, ['--yes', '--no-service', '--no-open', '--base', `file://${base}`], {
    PATH: `${machineStandIns()}:${process.env.PATH ?? '/usr/bin:/bin'}`,
    UNAME_S: 'Darwin',
    UNAME_M: 'x86_64',
    SW_VERS: '13.4.1',
  });
  assert.equal(ran.status, 1, ran.out);
  assert.equal(fs.existsSync(path.join(root, 'releases')), false, 'no release folder, nothing downloaded');
});

/**
 * Stand-in `loginctl` and `systemctl` that answer yes, and the openers `open` and `xdg-open`, which log what they were handed to
 * `$OPEN_LOG` and exit `${OPEN_EXIT:-0}`, first on PATH, so a service install touches neither of the machine's and no browser opens.
 */
const systemStandIns = () => {
  const dir = fs.realpathSync(scratch('install-system-'));
  for (const name of ['loginctl', 'systemctl']) fs.writeFileSync(path.join(dir, name), '#!/bin/sh\nexit 0\n', { mode: 0o755 });
  for (const name of ['open', 'xdg-open'])
    fs.writeFileSync(path.join(dir, name), '#!/bin/sh\nprintf "%s\\n" "$1" >>"$OPEN_LOG"\nexit "${OPEN_EXIT:-0}"\n', { mode: 0o755 });
  return dir;
};

/**
 * A person's machine with the release `v1.2.3` published for it, and `run`, which installs on it with `args`, `env` added to its
 * environment and, when `answers` is given, those lines as what the person types. A display is set, so an opener may be called. It
 * returns the exit, stdout alone, everything printed, what the stand-in `nemia` logged, and what the opener was handed.
 */
const server = () => {
  const base = fs.realpathSync(scratch('install-base-'));
  publish(base, 'v1.2.3', HOST as Platform);
  const system = systemStandIns();
  return (args: string[], answers?: string[], env: Record<string, string> = {}) => {
    const { home, root } = machine();
    const log = path.join(home, 'nemia.log');
    const openLog = path.join(home, 'opened.log');
    const more: Record<string, string> = {
      STUB_LOG: log,
      OPEN_LOG: openLog,
      DISPLAY: ':0',
      PATH: `${system}:${process.env.PATH ?? '/usr/bin:/bin'}`,
      ...env,
    };
    if (answers !== undefined) {
      more.NEMIA_INSTALL_TTY = path.join(home, 'answers');
      fs.writeFileSync(more.NEMIA_INSTALL_TTY, answers.map((line) => `${line}\n`).join(''));
    }
    const ran = install(home, root, [...args, '--base', `file://${base}`], more);
    const lines = (file: string) => (fs.existsSync(file) ? fs.readFileSync(file, 'utf8').split('\n').filter(Boolean) : []);
    const kept = (suffix: string) => (fs.existsSync(`${log}.${suffix}`) ? fs.readFileSync(`${log}.${suffix}`, 'utf8') : undefined);
    return { ...ran, asked: lines(log), opened: lines(openLog), kept };
  };
};

/** The escape a terminal's colour begins with. */
const ESC = String.fromCharCode(0x1b);

/** A test run only where a release is built for this machine's platform and architecture. */
const onHost = test.skipIf(HOST === undefined);

onHost(
  'a person asked on the terminal: starting at login, the bind picked from the private addresses, no token printed, a link, and doctor last',
  () => {
    const run = server();
    const ran = run(['--serve'], ['', '2']);
    assert.equal(ran.status, 0, ran.out);

    for (const offered of ['127.0.0.1', '192.168.1.20', '100.100.1.2', 'fd7a::1'])
      assert.match(ran.out, new RegExp(offered.replaceAll('.', '\\.')));
    assert.doesNotMatch(ran.out, /203\.0\.113\.5/, 'a public address is never offered');
    assert.ok(ran.asked.includes('service install --size auto --bind 192.168.1.20'), ran.asked.join('\n'));

    assert.doesNotMatch(ran.out, /person-secret-1/, 'the person token is never printed');
    assert.doesNotMatch(ran.out, /Authorization:/, 'nor its header line');
    const set = ran.asked.find((line) => line.startsWith('config set-context local --token-file '));
    assert.ok(set, ran.asked.join('\n'));
    assert.equal(ran.kept('local'), 'person-secret-1\n', 'the local context is handed the token alone, by its file');
    assert.equal(ran.kept('mode'), '-rw-------\n', 'a file only its owner reads');
    assert.equal(fs.existsSync(set.slice('config set-context local --token-file '.length)), false, 'and the file is gone after');

    assert.ok(ran.asked.includes('open --no-browser --base http://192.168.1.20:8787'), ran.asked.join('\n'));
    assert.match(ran.out, /http:\/\/192\.168\.1\.20:8787\/link\/first-visit/, 'the first-visit link is printed');
    assert.equal(ran.asked.at(-1), 'doctor', 'the install ends on the doctor read, its exit 1 no failure of the install');
  },
);

onHost('a typed address is taken, and the 1 of the offer binds this machine alone, with no token minted', () => {
  const run = server();
  const typed = run(['--serve'], ['', '10.0.0.7']);
  assert.equal(typed.status, 0, typed.out);
  assert.ok(typed.asked.includes('service install --size auto --bind 10.0.0.7'), typed.asked.join('\n'));
  assert.ok(typed.asked.includes('open --no-browser --base http://10.0.0.7:8787'), 'the link is made under the bind, not the lease');
  const v6 = run(['--serve'], ['', 'fd7a::7']);
  assert.ok(v6.asked.includes('open --no-browser --base http://[fd7a::7]:8787'), v6.asked.join('\n'));

  const alone = run(['--serve'], ['', '1']);
  assert.equal(alone.status, 0, alone.out);
  assert.ok(alone.asked.includes('service install --size auto'), alone.asked.join('\n'));
  assert.equal(
    alone.asked.some((line) => line.startsWith('token add') || line.startsWith('open --no-browser')),
    false,
    alone.asked.join('\n'),
  );
  assert.equal(alone.asked.at(-1), 'doctor');
});

onHost(
  'a laptop is asked nothing: Nemia started on the loopback, no login service, and the first-visit link to localhost/welcome opened',
  () => {
    const run = server();
    const ran = run([], ['n', '2']);
    assert.equal(ran.status, 0, ran.out);
    assert.deepEqual(ran.asked, ['daemon --json', 'open --no-browser --base http://localhost:8787/welcome'], 'no service, token or doctor');
    assert.deepEqual(ran.opened, ['http://localhost:8787/welcome/link/first-visit']);
    assert.doesNotMatch(ran.out, /Start Nemia at login|Pick a number/, 'no question is put');
    assert.match(ran.stdout, /http:\/\/localhost:8787\/welcome/);
    assert.doesNotMatch(ran.stdout, /127\.0\.0\.1/, 'the loopback is named localhost, on the running line and the link alike');
    assert.match(ran.stdout, /v1\.2\.3/);
    assert.match(ran.stdout, /nemia service install/, 'starting at login is named, not asked');
    assert.equal(ran.stdout.includes(ESC), false, 'plain where stdout is no terminal');
  },
);

onHost('a laptop whose browser does not open, or under --no-open, still installs and prints the first-visit link', () => {
  const run = server();
  const failed = run([], undefined, { OPEN_EXIT: '1' });
  assert.equal(failed.status, 0, failed.out);
  assert.deepEqual(failed.opened, ['http://localhost:8787/welcome/link/first-visit']);
  assert.match(failed.stdout, /http:\/\/localhost:8787\/welcome\/link\/first-visit/);

  const unopened = run(['--no-open']);
  assert.equal(unopened.status, 0, unopened.out);
  assert.deepEqual(unopened.opened, []);
  assert.match(unopened.stdout, /http:\/\/localhost:8787\/welcome\/link\/first-visit/);

  const headless = run([], undefined, { DISPLAY: '' });
  assert.equal(headless.status, 0, headless.out);
  assert.deepEqual(process.platform === 'linux' ? headless.opened : [], [], 'no display on Linux, no opener');
});

onHost('a laptop with --no-service, or whose daemon does not start, still installs, opens nothing and names nemia up', () => {
  const run = server();
  const unserved = run(['--no-service']);
  assert.equal(unserved.status, 0, unserved.out);
  assert.deepEqual(unserved.asked, []);
  assert.deepEqual(unserved.opened, []);
  assert.match(unserved.stdout, /nemia up/);

  const down = run([], undefined, { STUB_DAEMON: 'down' });
  assert.equal(down.status, 0, down.out);
  assert.deepEqual(down.asked, ['daemon --json'], 'no link is minted for a daemon that is not there');
  assert.deepEqual(down.opened, []);
  assert.match(down.stdout, /nemia up/);
});

onHost('the summary is plain unless colour is asked: FORCE_COLOR colours it, and NO_COLOR wins over it', () => {
  const run = server();
  assert.equal(run(['--no-open']).stdout.includes(ESC), false);
  assert.ok(run(['--no-open'], undefined, { FORCE_COLOR: '1' }).stdout.includes(`${ESC}[`));
  assert.equal(run(['--no-open'], undefined, { FORCE_COLOR: '1', NO_COLOR: '1' }).stdout.includes(ESC), false);
  assert.equal(
    run(['--no-open'], undefined, { TERM: 'xterm-256color', NO_COLOR: '' }).stdout.includes(ESC),
    false,
    'no terminal, no colour',
  );
});

onHost('REFUSED: a public or wildcard bind exits 1 with no service installed, unless --public, which is passed on', () => {
  const run = server();
  for (const bind of ['203.0.113.5', '0.0.0.0']) {
    const refused = run(['--yes', '--bind', bind]);
    assert.equal(refused.status, 1, `${bind}: ${refused.out}`);
    assert.equal(
      refused.asked.some((line) => line.startsWith('service install')),
      false,
      `${bind}: ${refused.asked.join('\n')}`,
    );
  }
  const typed = run(['--serve'], ['', '203.0.113.5']);
  assert.equal(typed.status, 1, typed.out);
  assert.equal(
    typed.asked.some((line) => line.startsWith('service install')),
    false,
    typed.asked.join('\n'),
  );

  const acknowledged = run(['--yes', '--bind', '203.0.113.5', '--public', '--board-base', 'https://nemia.example.org']);
  assert.equal(acknowledged.status, 0, acknowledged.out);
  assert.ok(acknowledged.asked.includes('service install --size auto --bind 203.0.113.5 --public'), acknowledged.asked.join('\n'));
  assert.ok(acknowledged.asked.includes('open --no-browser --base https://nemia.example.org'), acknowledged.asked.join('\n'));
  assert.match(acknowledged.out, /https:\/\/nemia\.example\.org\/link\/first-visit/);
  assert.doesNotMatch(acknowledged.out, /person-secret-1|Authorization:/);
});

test('REFUSED: the installer asks for no harness credential: it names no token of one, and the flag that took one exits 2 as unknown', () => {
  assert.doesNotMatch(fs.readFileSync(INSTALL, 'utf8'), /claude-token/);
  const { home, root } = machine();
  const file = path.join(home, 'token');
  fs.writeFileSync(file, 'a-token\n', { mode: 0o600 });
  assert.equal(install(home, root, ['--yes', '--claude-token-file', file]).status, 2);
  assert.equal(fs.existsSync(root), false, 'nothing is written before the arguments are read');
});

test('an archive packed from a tree npm put the SDK platform packages in holds none of them, and keeps the SDK itself', () => {
  const { tree, node } = fixture(scratch('install-tree-'));
  const planted = [
    `node_modules/@anthropic-ai/${SDK_PLATFORM_PREFIX}linux-x64`,
    `node_modules/@anthropic-ai/${SDK_PLATFORM_PREFIX}darwin-arm64`,
    `packages/agent-runtime/node_modules/@anthropic-ai/${SDK_PLATFORM_PREFIX}linux-arm64`,
    'node_modules/@anthropic-ai/claude-agent-sdk',
    'node_modules/@anthropic-ai/sdk',
  ];
  for (const folder of planted) {
    fs.mkdirSync(path.join(tree, folder), { recursive: true });
    fs.writeFileSync(path.join(tree, folder, 'package.json'), '{}\n');
  }
  const out = scratch('install-out-');
  const archive = pack({
    tree,
    node,
    platform: 'linux-x64',
    tag: 'v1.2.3',
    source: 'file:///nowhere',
    commit: 'f'.repeat(40),
    builtAt: '2026-11-11T00:00:00.000Z',
    out,
  });

  const listed = spawnSync('tar', ['-tzf', archive], { encoding: 'utf8' });
  assert.equal(listed.status, 0, listed.stderr);
  const entries = listed.stdout.split('\n').filter(Boolean);
  assert.deepEqual(
    entries.filter((entry) => entry.includes(SDK_PLATFORM_PREFIX)),
    [],
    'no platform package of the SDK is packed',
  );
  for (const kept of ['node_modules/@anthropic-ai/claude-agent-sdk/package.json', 'node_modules/@anthropic-ai/sdk/package.json'])
    assert.ok(
      entries.some((entry) => entry.replace(/^\.\//, '') === kept),
      `${kept} is packed: ${entries.join('\n')}`,
    );
});

onHost(
  "a client install pairs with its server, under its --context when given; a token by --token-file is still the context's, and no token is printed",
  () => {
    const run = server();
    const client = ['--yes', '--client', '--server', 'http://100.64.0.1:8787'];
    const paired = run(client);
    assert.equal(paired.status, 0, paired.out);
    assert.deepEqual(paired.asked, ['pair http://100.64.0.1:8787', 'doctor']);

    const named = run([...client, '--context', 'vps']);
    assert.equal(named.status, 0, named.out);
    assert.deepEqual(named.asked, ['pair http://100.64.0.1:8787 --context vps', 'doctor']);

    const tokenFile = path.join(fs.realpathSync(scratch('install-token-')), 'token');
    fs.writeFileSync(tokenFile, 'a-token\n', { mode: 0o600 });
    const given = run([...client, '--token-file', tokenFile]);
    assert.equal(given.status, 0, given.out);
    assert.deepEqual(given.asked, [
      `config set-context remote --server http://100.64.0.1:8787 --token-file ${tokenFile}`,
      'config use-context remote',
      'doctor',
    ]);
    assert.doesNotMatch(given.out, /a-token/, 'the token itself is never printed');
  },
);

onHost('REFUSED: a client install with no server exits 1 under --yes, pairing with nothing', () => {
  const run = server();
  const ran = run(['--yes', '--client']);
  assert.equal(ran.status, 1, ran.out);
  assert.deepEqual(ran.asked, []);
});

/**
 * A download base reached over http, as a stand-in `curl` first on PATH serves it: `latest.json` naming `tag`, every other URL logged
 * and answered as missing (exit 22, as `curl -f` does on a 404). The log says what the installer asked to download.
 */
const mirror = (tag: string) => {
  const dir = fs.realpathSync(scratch('install-curl-'));
  const log = path.join(dir, 'fetched');
  const latest = path.join(dir, 'latest.json');
  fs.writeFileSync(latest, JSON.stringify({ tag, version: tag.slice(1) }));
  fs.writeFileSync(
    path.join(dir, 'curl'),
    [
      '#!/bin/sh',
      'out=; url=',
      'while [ "$#" -gt 0 ]; do case $1 in -o) out=$2; shift ;; -*) ;; *) url=$1 ;; esac; shift; done',
      `printf '%s\\n' "$url" >>'${log}'`,
      `case $url in */latest/download/latest.json) cp '${latest}' "$out" ;; *) exit 22 ;; esac`,
      '',
    ].join('\n'),
    { mode: 0o755 },
  );
  return { dir, log };
};

test.skipIf(HOST === undefined && `no release is built for ${process.platform}-${process.arch}`)(
  'REFUSED: a release tag that is not v and three dotted numbers, a pre-release too, exits 1 before anything is downloaded or deleted, by --version or latest.json',
  () => {
    for (const tag of ['v1.0.0/../..', 'v1.0.0 ', 'v1.2.3-rc.1', 'v1.2.3.4', 'v1.2.3.']) {
      for (const by of ['latest.json', '--version']) {
        const { dir, log } = mirror(tag);
        const { home, root } = machine();
        fs.mkdirSync(path.join(root, 'releases'), { recursive: true });
        const kept = path.join(root, 'kept');
        fs.writeFileSync(kept, 'the store above releases/\n');
        const args = [
          '--yes',
          '--no-service',
          '--base',
          'https://mirror.invalid/releases',
          ...(by === '--version' ? ['--version', tag] : []),
        ];
        const env = { PATH: `${dir}:${process.env.PATH ?? '/usr/bin:/bin'}`, HOME: home, WF_ROOT: root };
        const ran = spawnSync('sh', [INSTALL, ...args], { env, encoding: 'utf8', timeout: 60_000, stdio: ['ignore', 'pipe', 'pipe'] });
        const label = `${JSON.stringify(tag)} by ${by}`;
        assert.equal(ran.status, 1, `${label}: ${ran.stdout}${ran.stderr}`);
        const fetched = fs.existsSync(log) ? fs.readFileSync(log, 'utf8').split('\n').filter(Boolean) : [];
        assert.deepEqual(
          fetched.filter((url) => !url.endsWith('/latest/download/latest.json')),
          [],
          `${label}: no archive is downloaded`,
        );
        assert.equal(fs.existsSync(kept), true, `${label}: nothing above releases/ is deleted`);
        assert.deepEqual(fs.readdirSync(path.join(root, 'releases')), [], `${label}: no folder is left under releases/`);
        assert.equal(fs.existsSync(path.join(home, '.local')), false, `${label}: no link is made`);
      }
    }
  },
);

test.skipIf(HOST === undefined && `no release is built for ${process.platform}-${process.arch}`)(
  'a release tag of v and three dotted numbers is taken, by --version and by latest.json: its archive is the next thing downloaded',
  () => {
    for (const by of ['latest.json', '--version']) {
      const { dir, log } = mirror('v1.20.3');
      const { home, root } = machine();
      const args = [
        '--yes',
        '--no-service',
        '--base',
        'https://mirror.invalid/releases',
        ...(by === '--version' ? ['--version', 'v1.20.3'] : []),
      ];
      const env = { PATH: `${dir}:${process.env.PATH ?? '/usr/bin:/bin'}`, HOME: home, WF_ROOT: root };
      const ran = spawnSync('sh', [INSTALL, ...args], { env, encoding: 'utf8', timeout: 60_000, stdio: ['ignore', 'pipe', 'pipe'] });
      assert.equal(ran.status, 1, 'the stand-in mirror has no archive, so the download fails');
      const fetched = fs.readFileSync(log, 'utf8').split('\n').filter(Boolean);
      assert.equal(
        fetched.at(-1),
        `https://mirror.invalid/releases/download/v1.20.3/${assetName('v1.20.3', HOST as Platform)}`,
        `${by}: ${ran.stdout}${ran.stderr}`,
      );
    }
  },
);
