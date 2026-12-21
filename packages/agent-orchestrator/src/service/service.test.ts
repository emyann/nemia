/**
 * The login service's pure part: the system a machine has, the refusals of a name and an environment, the unit's and the plist's text and
 * their reading back, the system's state read, and `nemia service status`'s lines. Nothing here writes a file or runs a program.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { LET_GO_MS } from 'agent-runtime';
import type { DaemonStanding } from '../daemon/daemon.ts';
import {
  envRefusal,
  launchdState,
  nameRefusal,
  plistRead,
  plistText,
  sessionsSliceOf,
  slicePathOf,
  sliceText,
  snapshotLine,
  snapshotsDirOf,
  specRefusal,
  statusLines,
  systemdState,
  systemOf,
  unitPathOf,
  unitRead,
  unitText,
  type ServiceRead,
  type ServiceSpec,
} from './service.ts';
import { cgroupParent } from '../config/config.store.ts';

const SPEC: ServiceSpec = {
  name: 'nemia',
  node: '/srv/ann/.nvm/versions/node/v24.20.0/bin/node',
  entry: '/srv/ann/nemia/apps/api/src/main.ts',
  cwd: '/srv/ann/nemia/apps/api',
  checkout: '/srv/ann/nemia',
  env: [
    ['WF_ROOT', '/srv/ann/.agent-workflows'],
    ['PATH', '/srv/ann/.nvm/versions/node/v24.20.0/bin:/usr/bin'],
    ['PORT', '8787'],
  ],
  logs: '/srv/ann/Library/Logs/nemia.log',
  snapshots: '/srv/ann/.local/state/nemia/heap',
};

/** A lease held by `pid`, ticking unless said, written by the api. */
const lease = (pid: number, kind: 'ticking' | 'stopped' | 'gone' = 'ticking') =>
  ({
    kind,
    file: { pid, by: 'api', url: 'http://127.0.0.1:8787', startedAt: new Date(0).toISOString(), cwd: '/', every: 4000, passedAt: null },
    last: 0,
    quiet: 0,
    identity: 'same',
  }) satisfies DaemonStanding;

test('the unit is written whole: the daemon under the installer’s node, its store and PATH, restarted on failure, started at login', () => {
  assert.equal(
    unitText(SPEC),
    [
      '[Unit]',
      'Description=Nemia daemon of the store /srv/ann/.agent-workflows, from the checkout /srv/ann/nemia',
      'After=network.target',
      '',
      '[Service]',
      'Type=simple',
      'WorkingDirectory=/srv/ann/nemia/apps/api',
      'ExecStart="/srv/ann/.nvm/versions/node/v24.20.0/bin/node" "--heapsnapshot-signal=SIGUSR2" "--diagnostic-dir=/srv/ann/.local/state/nemia/heap" "/srv/ann/nemia/apps/api/src/main.ts"',
      'Environment="WF_ROOT=/srv/ann/.agent-workflows"',
      'Environment="PATH=/srv/ann/.nvm/versions/node/v24.20.0/bin:/usr/bin"',
      'Environment="PORT=8787"',
      'Restart=on-failure',
      'RestartSec=5',
      'RestartPreventExitStatus=2',
      'SuccessExitStatus=129 130 143',
      'KillMode=process',
      'KillSignal=SIGTERM',
      'TimeoutStopSec=90',
      '',
      '[Install]',
      'WantedBy=default.target',
      '',
    ].join('\n'),
  );
});

test('the unit and the plist each wait longer for a stop than the runtime takes to let its attached sessions go', () => {
  const waits: [string, number][] = [
    ['TimeoutStopSec', Number(/^TimeoutStopSec=(\d+)$/m.exec(unitText(SPEC))![1])],
    ['ExitTimeOut', Number(/<key>ExitTimeOut<\/key><integer>(\d+)<\/integer>/.exec(plistText(SPEC))![1])],
  ];
  for (const [key, seconds] of waits) {
    assert.ok(
      seconds * 1_000 > LET_GO_MS,
      `${key} is ${seconds} s and the runtime's let-go takes up to ${LET_GO_MS} ms: the daemon would be killed before it parks its ` +
        `sessions, so raise ${key} or lower LET_GO_MS`,
    );
    assert.ok(seconds * 1_000 - LET_GO_MS >= 15_000, `and ${key} leaves room over it for the park, the aborts and the lease`);
  }
});

test('REFUSED to kill the runs in flight: a stop or a restart signals the daemon’s main process alone (KillMode=process)', () => {
  const lines = unitText(SPEC).split('\n');
  assert.ok(lines.includes('KillMode=process'), 'without KillMode=process a restart kills every detached session and check in the cgroup');
  assert.equal(lines.filter((l) => l.startsWith('KillMode=')).length, 1);
  assert.match(plistText(SPEC), /<key>AbandonProcessGroup<\/key><true\/>/);
});

test('the plist is written whole: started at load, again on an unsuccessful exit, its process group left alone', () => {
  assert.equal(
    plistText(SPEC),
    [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">',
      '<plist version="1.0">',
      '<dict>',
      '  <key>Label</key><string>nemia</string>',
      '  <key>ProgramArguments</key><array><string>/srv/ann/.nvm/versions/node/v24.20.0/bin/node</string><string>--heapsnapshot-signal=SIGUSR2</string><string>--diagnostic-dir=/srv/ann/.local/state/nemia/heap</string><string>/srv/ann/nemia/apps/api/src/main.ts</string></array>',
      '  <key>WorkingDirectory</key><string>/srv/ann/nemia/apps/api</string>',
      '  <key>EnvironmentVariables</key>',
      '  <dict>',
      '    <key>WF_ROOT</key><string>/srv/ann/.agent-workflows</string>',
      '    <key>PATH</key><string>/srv/ann/.nvm/versions/node/v24.20.0/bin:/usr/bin</string>',
      '    <key>PORT</key><string>8787</string>',
      '  </dict>',
      '  <key>RunAtLoad</key><true/>',
      '  <key>KeepAlive</key><dict><key>SuccessfulExit</key><false/></dict>',
      '  <key>ThrottleInterval</key><integer>30</integer>',
      '  <key>AbandonProcessGroup</key><true/>',
      '  <key>ExitTimeOut</key><integer>90</integer>',
      '  <key>StandardOutPath</key><string>/srv/ann/Library/Logs/nemia.log</string>',
      '  <key>StandardErrorPath</key><string>/srv/ann/Library/Logs/nemia.log</string>',
      '</dict>',
      '</plist>',
      '',
    ].join('\n'),
  );
});

test('a value systemd would expand or end is escaped, and reads back as given: $, %, quotes, backslashes and spaces', () => {
  const odd = {
    ...SPEC,
    node: '/opt/my node$HOME/100%/bin/node',
    entry: '/srv/a "b" \\c/main.ts',
    cwd: '/srv/50% off/api',
    env: [...SPEC.env, ['TOKEN', 'a$b $$c %d "e" \\f g']] as const,
  };
  const text = unitText(odd);
  assert.ok(text.includes('ExecStart="/opt/my node$$HOME/100%%/bin/node" "--heapsnapshot-signal=SIGUSR2"'), text);
  assert.ok(text.includes('"/srv/a \\"b\\" \\\\c/main.ts"\n'), text);
  assert.ok(text.includes('Environment="TOKEN=a$b $$c %%d \\"e\\" \\\\f g"'), text);
  assert.ok(text.includes('WorkingDirectory=/srv/50%% off/api'), text);
  assert.deepEqual(unitRead(text), { node: odd.node, entry: odd.entry, cwd: odd.cwd, env: odd.env.map(([k, v]) => [k, v]) });
});

test('the daemon takes a heap snapshot on SIGUSR2 alone, written into the snapshots folder, and its node and entry read back around the flags', () => {
  const flags = ['--heapsnapshot-signal=SIGUSR2', `--diagnostic-dir=${SPEC.snapshots}`];
  const exec = /^ExecStart=(.*)$/m.exec(unitText(SPEC))?.[1] ?? '';
  assert.deepEqual(
    [...exec.matchAll(/"([^"]*)"/g)].map((m) => m[1]),
    [SPEC.node, ...flags, SPEC.entry],
    'flags on the node, not NODE_OPTIONS, so no node the daemon spawns inherits them',
  );
  assert.ok(!unitText(SPEC).includes('NODE_OPTIONS'));
  assert.ok(plistText(SPEC).includes(flags.map((f) => `<string>${f}</string>`).join('')));
  for (const read of [unitRead(unitText(SPEC)), plistRead(plistText(SPEC))]) {
    assert.equal(read.node, SPEC.node);
    assert.equal(read.entry, SPEC.entry);
  }
  assert.equal(unitRead('[Service]\nExecStart="/usr/bin/node" "/srv/main.ts"\n').entry, '/srv/main.ts', 'a unit written before the flags');
  assert.equal(snapshotsDirOf('systemd', 'nemia-trial', '/home/ann'), '/home/ann/.local/state/nemia-trial/heap');
  assert.equal(snapshotsDirOf('launchd', 'nemia', '/Users/ann'), '/Users/ann/Library/Logs/nemia/heap');
  assert.equal(snapshotLine('systemd', 'nemia', 501), 'systemctl --user kill --kill-whom=main --signal=SIGUSR2 nemia.service');
  assert.equal(snapshotLine('launchd', 'nemia', 501), 'launchctl kill SIGUSR2 gui/501/nemia');
});

test('a plist’s values are XML-escaped and read back as given', () => {
  const odd = { ...SPEC, entry: '/srv/<a> & "b" \'c\'/main.ts', env: [['NOTE', 'x < y & z > "w"']] as const };
  const text = plistText(odd);
  assert.ok(!text.includes('<a>'));
  assert.deepEqual(plistRead(text), { node: odd.node, entry: odd.entry, cwd: odd.cwd, env: [['NOTE', 'x < y & z > "w"']] });
});

describe('REFUSED: an --env, a store name or a system the service cannot be installed with, each naming its fix', () => {
  const ANN = '/srv/ann/.agent-workflows';
  const refused: readonly (readonly [string, () => string | null, RegExp])[] = [
    ['an --env with no value', () => envRefusal(['PORT']), /--env PORT has no value/],
    ['an --env that names no variable', () => envRefusal(['1PORT=1']), /--env 1PORT is not a variable's name/],
    ['an --env with a dash in its name', () => envRefusal(['A-B=1']), /--env A-B is not a variable's name/],
    ['an --env of the store', () => envRefusal(['WF_ROOT=/tmp/x']), /--env WF_ROOT is written from the environment/],
    ['an --env of PATH', () => envRefusal(['PATH=/bin']), /--env PATH is written from the environment/],
    ['an --env given twice', () => envRefusal(['PORT=1', 'PORT=2']), /--env PORT is given twice/],
    [
      'an --env value ending a line',
      () => envRefusal([`X=a${String.fromCharCode(10)}ExecStart=/bin/sh`]),
      /--env X's value holds a control/,
    ],
    ['an --env value with a DEL', () => envRefusal([`X=a${String.fromCharCode(127)}`]), /--env X's value holds a control/],
    ['a cwd ending a line', () => specRefusal({ ...SPEC, cwd: `/srv/a${String.fromCharCode(10)}b` }), /the cwd path .* holds a control/],
    ['a store not the default with no name', () => nameRefusal(undefined, '/srv/trial', ANN), /is not the default one.*--name <name>/],
    ['a store not the default named nemia', () => nameRefusal('nemia', '/srv/trial', ANN), /the name nemia is the default store's/],
    ['a name with a space', () => nameRefusal('Nemia Trial', ANN, ANN), /is not a service's name/],
    ['a name that climbs out', () => nameRefusal('../evil', ANN, ANN), /is not a service's name/],
    ['WSL without systemd', () => refusalOf(systemOf({ platform: 'linux', wsl: true, systemd: false })), /\/etc\/wsl\.conf/],
    ['Linux without systemd', () => refusalOf(systemOf({ platform: 'linux', wsl: false, systemd: false })), /runs without systemd/],
    ['Windows', () => refusalOf(systemOf({ platform: 'win32', wsl: false, systemd: false })), /win32 has no login service/],
  ];
  for (const [name, refusal, names] of refused) test(name, () => assert.match(refusal() ?? '', names));
  test('WSL says how to turn systemd on', () => {
    const wsl = refusalOf(systemOf({ platform: 'linux', wsl: true, systemd: false })) ?? '';
    for (const word of ['[boot]', 'systemd=true', 'wsl --shutdown', 'npm start in apps/api']) assert.ok(wsl.includes(word), word);
    assert.doesNotMatch(refusalOf(systemOf({ platform: 'linux', wsl: false, systemd: false })) ?? '', /wsl\.conf/);
  });
  test('what passes: plain --envs, the default store or a named one, systemd and launchd', () => {
    assert.equal(envRefusal(['PORT=8790', 'OTEL_SERVICE_NAME=nemia-trial', 'EMPTY=']), null);
    assert.equal(nameRefusal(undefined, ANN, ANN), null);
    assert.equal(nameRefusal('nemia-trial', '/srv/trial', ANN), null);
    assert.deepEqual(systemOf({ platform: 'linux', wsl: true, systemd: true }), { system: 'systemd' });
    assert.deepEqual(systemOf({ platform: 'linux', wsl: false, systemd: true }), { system: 'systemd' });
    assert.deepEqual(systemOf({ platform: 'darwin', wsl: false, systemd: false }), { system: 'launchd' });
  });
});

/** The refusal `systemOf` answers, or null where it names a system. */
const refusalOf = (asked: ReturnType<typeof systemOf>) => ('refusal' in asked ? asked.refusal : null) satisfies string | null;

test('the service’s file: a user unit under the config folder, an agent under LaunchAgents', () => {
  const dirs = { home: '/srv/ann', configHome: '/srv/ann/.config' };
  assert.equal(unitPathOf('systemd', 'nemia-trial', dirs), '/srv/ann/.config/systemd/user/nemia-trial.service');
  assert.equal(unitPathOf('launchd', 'nemia', dirs), '/srv/ann/Library/LaunchAgents/nemia.plist');
});

test('the sessions’ slice: named for its service, a name the daemon reads as WF_CGROUP_PARENT, beside the unit, its ceiling in bytes', () => {
  const dirs = { home: '/srv/ann', configHome: '/srv/ann/.config' };
  assert.equal(sessionsSliceOf('nemia'), 'nemia-sessions.slice');
  assert.equal(cgroupParent({ WF_CGROUP_PARENT: sessionsSliceOf('nemia-trial') }), 'nemia-trial-sessions.slice');
  assert.equal(slicePathOf('nemia', dirs), '/srv/ann/.config/systemd/user/nemia-sessions.slice');
  const text = sliceText({ name: 'nemia', ceilingBytes: 15032385536 });
  assert.match(text, /^\[Slice\]\nMemoryMax=15032385536$/m);
  assert.match(sliceText({ name: '50%', ceilingBytes: 1 }), /^Description=.*50%%/m, 'a specifier is escaped');
});

test('the system’s state is read: systemd’s show, launchd’s print, and a label launchd does not know', () => {
  assert.deepEqual(systemdState('ActiveState=active\nUnitFileState=enabled\nMainPID=4242\n'), {
    active: 'active',
    enabled: 'enabled',
    pid: 4242,
  });
  assert.deepEqual(systemdState('ActiveState=inactive\nUnitFileState=enabled\nMainPID=0\n'), {
    active: 'inactive',
    enabled: 'enabled',
    pid: null,
  });
  assert.deepEqual(launchdState('gui/501/nemia = {\n\tstate = running\n\tpid = 777\n}'), {
    active: 'running',
    enabled: 'loaded',
    pid: 777,
  });
  assert.deepEqual(launchdState(null), { active: 'not loaded', enabled: 'not loaded', pid: null });
});

const READ: ServiceRead = {
  name: 'nemia',
  system: 'systemd',
  file: '/srv/ann/.config/systemd/user/nemia.service',
  unit: { node: SPEC.node, entry: SPEC.entry, cwd: SPEC.cwd, env: [], checkout: SPEC.checkout },
  state: { active: 'active', enabled: 'enabled', pid: 4242 },
};

test('status names the unit, the checkout it runs, that its own process holds the store, and lingering', () => {
  const lines = statusLines(READ, lease(4242), true, { now: 0, user: 'ann', pause: null });
  assert.match(lines[0], /^service nemia \(systemd\): active, enabled, pid 4242 — \/srv\/ann\/\.config\/systemd\/user\/nemia\.service$/);
  assert.match(lines[1], /runs the checkout at \/srv\/ann\/nemia: .*main\.ts with .*node$/);
  assert.match(lines[2], /^daemon: the api of pid 4242 at http:\/\/127\.0\.0\.1:8787, ticking/);
  assert.match(lines[3], /the service's own process holds the store/);
  assert.match(lines[4], /^lingering: on/);
});

test('status beside a hand daemon names its pid and the take-over line; uninstalled says how to install; lingering off says the fix', () => {
  const beside = statusLines({ ...READ, state: { active: 'inactive', enabled: 'enabled', pid: null } }, lease(999), false, {
    now: 0,
    user: 'ann',
    pause: null,
  });
  assert.ok(
    beside.some((l) => /pid 999 is not the service's: nemia service install --take-over 999 hands the store/.test(l)),
    beside.join('\n'),
  );
  assert.ok(beside.some((l) => /lingering: off .* loginctl enable-linger ann/.test(l)));
  const none = statusLines({ ...READ, name: 'nemia-trial', unit: null, state: null }, lease(999), undefined, {
    now: 0,
    user: 'ann',
    pause: null,
  });
  assert.match(none[0], /not installed .* nemia service install writes it/);
  assert.ok(
    none.some((l) => /pid 999 is started by hand: nemia service install --name nemia-trial --take-over 999/.test(l)),
    none.join('\n'),
  );
  const stopped = statusLines(READ, lease(4242, 'stopped'), true, { now: 0, user: 'ann', pause: null });
  assert.match(stopped[2], /^daemon: none ticking/);
});

test('status names a pause that stands, since when, by whom and why, and says none where none stands', () => {
  const at = '2026-11-02T20:17:21.653Z';
  const why = 'need to put the laptop on sleep';
  const paused = statusLines(READ, lease(4242), true, { now: 0, user: 'ann', pause: { at, by: 'yrnd1', why } });
  const said = paused.filter((l) => l.startsWith('pause: '));
  assert.equal(said.length, 1, paused.join('\n'));
  assert.ok(said[0].includes(at) && said[0].includes('yrnd1') && said[0].includes(why), said[0]);
  const byHand = statusLines(READ, lease(4242), true, { now: 0, user: 'ann', pause: { at, by: 'ann' } });
  assert.ok(
    byHand.some((l) => l.startsWith('pause: ') && l.includes('ann')),
    'a pause with no why still reads, naming who put it',
  );
  const none = statusLines(READ, lease(4242), true, { now: 0, user: 'ann', pause: null });
  assert.equal(none.filter((l) => l.startsWith('pause: ')).length, 0, none.join('\n'));
  assert.equal(none.length, 5);
});
