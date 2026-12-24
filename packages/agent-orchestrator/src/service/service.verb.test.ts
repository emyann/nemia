/**
 * `nemia service install`, `uninstall` and `status` over a fake machine: a host whose system's programs, lease, signal and calls are
 * the test's, writing its unit under a scratch home, so no test starts a service or runs `systemctl`, `launchctl` or `loginctl`. The pause
 * is the store's own, on a scratch store at `ROOT`, given as `ENV`. Each host keeps a log of
 * what it was asked, in order, which the take-over's tests read.
 */
import { configGiven } from '../../test/config-given.ts';
import { refusedFor } from '../../test/assessed.ts';
import { beforeAll, beforeEach, describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Effect, Fiber } from 'effect';
import type { DaemonStanding } from '../daemon/daemon.ts';
import type { Finishing } from '../pause/pause.ts';
import type { Args } from '../command/command.ts';
import { scratch } from 'test-kit/scratch';
import { testEngine, until, WAITED, type Waiter } from 'agent-runtime/testing';
import { testPlace } from '../../place/memory/index.ts';
import { eachTest, runOver } from '../../test/placed.ts';
import { steeredClock, type Steered } from '../../test/steered.ts';
import { outlived, story, teardowns } from 'test-kit/checkpoints';
import {
  attachedCalls,
  timeoutGiven,
  installService,
  liveHost,
  uninstallService,
  serviceStatus,
  type ListedTask,
  type ServiceHost,
} from './service.verb.ts';
import type { Env } from '../config/config.store.ts';
import { pausingWords } from '../pause/pause.ts';
import { LET_GO_MS } from 'agent-runtime';
import { restartService } from './restart.verb.ts';
import { takeOverConfirmed } from './takeover.verb.ts';
import { plistRead, unitRead } from './service.ts';
import { putPause, readPause, readPauseFile, pauseFile, resumePause } from '../pause/pause.store.ts';
import { EngineService, engineOf, runWith as runEngine } from '../runtime-client.ts';
import { nemiaFence } from '../admission/fence.ts';
import { TABLE } from '../command/commands.verb.ts';
import { ADDRESS_KINDS } from 'objects';
import type { MachineAddress } from './address.ts';
import type { Command } from '../command/entry.verb.ts';

const ROOT = scratch('wf-service-');
const ENV: Env = { ...process.env, WF_ROOT: ROOT, WF_VERIFY_REST: '1', WF_MAX_RUNS: undefined, WF_MAX_CONCURRENT: undefined };
const stand = eachTest(testPlace);
const engine = eachTest(testEngine);
const runWith = runOver(runEngine, () => stand().layer, ENV);

const HOME = scratch('wf-service-home-');
const UNIT = path.join(HOME, '.config', 'systemd', 'user', 'nemia.service');
const OLD = 4242;
const NEW = 5151;

/** Refused by kind and code: exit 2, and its first cause's `reason` and `field`, never its words. */
const refusedWith = (tag: string, reason: string, field?: string) => refusedFor(tag, reason, field === undefined ? {} : { field });

/** Refused by kind, exit 2, with exactly these `details`: what a client reads, in none of the message's words. */
const refusedDetails = (tag: string, details: unknown) => (err: Error & { exitCode?: number; _tag?: string; details?: unknown }) => {
  assert.deepEqual([err._tag, err.exitCode, err.details], [tag, 2, details]);
  return true;
};

/** A lease written by the api of `pid`, standing as `kind`, its pid confirmed unless said, with a pass completed when `passed`. */
const lease = (
  pid: number,
  kind: 'ticking' | 'stopped' | 'gone' | 'stalled' = 'ticking',
  identity: 'same' | 'unknown' = 'same',
  passed = false,
) =>
  ({
    kind,
    file: {
      pid,
      by: 'api',
      url: 'http://127.0.0.1:8790',
      startedAt: new Date().toISOString(),
      cwd: '/',
      every: 4000,
      passedAt: passed ? new Date().toISOString() : null,
    },
    last: Date.now(),
    quiet: 0,
    identity,
  }) satisfies DaemonStanding;

/** A session in its call to Bash under the pause. */
const CALL: Finishing = { run: 'r2', step: 'implement', kind: 'session', calling: 'Bash' };

/** The lease of the service's new daemon `pid`, read once before its first pass and passed on every read after. */
const passing = (world: World, pid: number) => {
  world.lease = lease(pid);
  world.unitPid = pid;
  world.later = [lease(pid), lease(pid, 'ticking', 'same', true)];
};

/**
 * The fake machine's world: the lease, and the leases each read after it moves on to (`later`), the unit's main process, and what a
 * signal and a start change. As systemd does, a signal to the unit's main process ends it, clearing `unitPid`; `lingers` reads of the
 * unit after the signal still answer it, as a daemon that lets the lease go before it exits, and where it is given each read is an event.
 */
type World = {
  lease: DaemonStanding;
  later?: DaemonStanding[];
  unitPid: number | null;
  lingers?: number;
  exiting?: number;
  calls?: Finishing[][];
  onSignal?: () => void;
  onStart?: () => void;
  root?: string;
  stopMs?: number;
  machine?: { platform: string; wsl: boolean; systemd: boolean };
  size?: { memoryMiB: number; cpus: number };
};

/**
 * A host over `world` that logs, in order, every program it calls, the pause, the signal and what it says; and,
 * where `world.calls` is given, each calls read and each drain put or lifted.
 */
function hostOf(world: World) {
  const events: string[] = [];
  const host: ServiceHost = {
    machine: () => world.machine ?? { platform: 'linux', wsl: true, systemd: true },
    dirs: () => ({ home: HOME, configHome: path.join(HOME, '.config') }),
    roots: () => ({ root: world.root ?? ROOT, defaultRoot: ROOT }),
    daemon: () => ({ checkout: '/srv/nemia', entry: '/srv/nemia/apps/api/src/main.ts', cwd: '/srv/nemia/apps/api' }),
    size: () => world.size ?? { memoryMiB: 16384, cpus: 8 },
    node: '/usr/bin/node',
    path: '/usr/bin:/bin',
    user: () => ({ name: 'ann', uid: 1000 }),
    call: (argv) => {
      if (argv.includes('show')) {
        if (world.exiting !== undefined && world.exiting-- <= 0) {
          world.unitPid = null;
          world.exiting = undefined;
        }
        if (world.lingers !== undefined) events.push(`show ${world.unitPid ?? 0}`);
        return `ActiveState=${world.unitPid === null ? 'inactive' : 'active'}\nUnitFileState=enabled\nMainPID=${world.unitPid ?? 0}\n`;
      }
      events.push(argv.join(' '));
      if (argv[2] === 'start') world.onStart?.();
      return '';
    },
    linger: () => true,
    standing: () => readPause(ROOT),
    lease: () => {
      const read = world.lease;
      const next = world.later?.shift();
      if (next) world.lease = next;
      const passed = read.kind === 'ticking' && read.file.passedAt !== null ? `read ${read.file.pid} passed` : undefined;
      if (passed && !events.includes(passed)) events.push(passed);
      return read;
    },
    signal: (pid) => {
      events.push(`signal ${pid}`);
      if (world.unitPid === pid) world.exiting = world.lingers ?? 0;
      world.onSignal?.();
    },
    pause: (said) => {
      const put = putPause(ROOT, said);
      events.push('pause');
      return put;
    },
    resume: () => {
      events.push('resume');
      return resumePause(ROOT);
    },
    calls: () =>
      Effect.sync(() => {
        if (!world.calls) return [];
        const found = world.calls.length > 1 ? world.calls.shift()! : (world.calls[0] ?? []);
        events.push(`calls ${found.length}`);
        return found;
      }),
    drain: (holder) => Effect.sync(() => void (world.calls && events.push(`drain ${holder}`))),
    say: (line) => events.push(`say ${line}`),
    pollMs: 1,
    waitMs: 200,
    timeoutMs: 200,
    stopMs: world.stopMs ?? 300,
  };
  return { host, events } satisfies { host: ServiceHost; events: string[] };
}

const install = (args: Args, host: ServiceHost) => runWith(engineOf(engine().layer), installService(args, host));

/**
 * A take-over of the old pid on `host`, forked over the engine and the place of the test running now, on the clock `clock` steers where
 * one is given and on the real clock where none is.
 */
const taking = (host: ServiceHost, clock?: Steered) => {
  const program = installService({ takeOver: String(OLD) }, host).pipe(
    Effect.provide(configGiven(ROOT, ENV)),
    Effect.provide(EngineService.layer(engineOf(engine().layer))),
    Effect.provide(stand().layer),
  );
  return Effect.runFork(clock ? program.pipe(Effect.provide(clock.layer)) : program);
};

/** A rest of `by` that `clock` was asked and has not woken: the pass of `fiber`'s program that waits for the clock to move. */
const resting = (clock: Steered, by: number) => clock.asked.filter((ms) => ms === by).length > clock.woken.filter((ms) => ms === by).length;

/**
 * Moves `clock` by `by` for each rest of `by` `fiber`'s program is waiting on, waiting for the rest and never for a length of time,
 * until the program ends. Every rest a take-over asks but its bounds is its host's poll, so the clock moves by one poll a pass and a
 * program driven this way reaches none of those bounds: no length of real time decides what it does.
 */
const stepped = async (t: Waiter, clock: Steered, fiber: { pollUnsafe: () => unknown }, by: number) => {
  while (fiber.pollUnsafe() === undefined) {
    await until(t, () => resting(clock, by) || fiber.pollUnsafe() !== undefined, `a rest of ${by} ms outstanding, or the program ended`, {
      bell: clock.bell,
    });
    if (fiber.pollUnsafe() !== undefined) return;
    await clock.adjust(by);
  }
};

/** Set while a story is told: its checkpoints share the unit and the pause it builds, which every other test and row starts without. */
let telling = false;

beforeEach(() => {
  if (telling) return;
  fs.rmSync(path.join(HOME, '.config'), { recursive: true, force: true });
  fs.rmSync(pauseFile(ROOT), { force: true });
});

/** A unit written for the service, as install leaves it, so a restart finds it installed. */
const installed = async () => {
  await install({}, hostOf({ lease: { kind: 'none' }, unitPid: null }).host);
};

const restart = (args: Args, host: ServiceHost) => runWith(engineOf(engine().layer), restartService(args, host));

const status = (host: ServiceHost) => runWith(engineOf(engine().layer), serviceStatus({}, host));

describe('a hand daemon handed to the service: install, --take-over <pid>, restarts, uninstall, and install where nothing ticks', () => {
  beforeAll(() => {
    const t = teardowns();
    telling = true;
    t.onTestFinished(() => {
      telling = false;
    });
    return t.end;
  });
  const s = story(test);
  s.test(
    'beside a daemon started by hand, install writes and enables the unit, starts nothing, and names the --take-over line',
    async () => {
      const { host, events } = hostOf({ lease: lease(OLD), unitPid: null });
      assert.equal((await status(host)).service.unit, null, 'no unit before the install');
      const done = await install({}, host);
      assert.equal(done.did, 'written');
      assert.equal(done.holder, OLD);
      assert.deepEqual(events, ['systemctl --user daemon-reload', 'systemctl --user enable nemia.service']);
      assert.ok(fs.existsSync(UNIT));
      assert.ok(
        done.lines.some((l) => l.includes(`pid ${OLD} holds the store`)),
        done.lines.join('\n'),
      );
      assert.ok(
        done.lines.some((l) => l.includes(`nemia service install --take-over ${OLD}`)),
        done.lines.join('\n'),
      );
    },
  );
  s.test('--take-over pauses, stops the confirmed pid at once, starts the service, and resumes once it passed', async () => {
    const world: World = { lease: lease(OLD), unitPid: null };
    world.onSignal = () => (world.lease = lease(OLD, 'stopped'));
    world.onStart = () => passing(world, NEW);
    const { host, events } = hostOf(world);
    const done = await install({ takeOver: String(OLD) }, host);
    assert.equal(done.did, 'taken');
    assert.deepEqual(events.slice(0, 5), [
      'systemctl --user daemon-reload',
      'systemctl --user enable nemia.service',
      'pause',
      `signal ${OLD}`,
      'systemctl --user start nemia.service',
    ]);
    assert.match(events[5], new RegExp(`^say pid ${NEW} ticks the store`));
    assert.deepEqual(events.slice(6), [`read ${NEW} passed`, 'resume']);
    assert.equal(readPause(ROOT), null);
    assert.ok(
      done.lines.some((l) => l.includes(`took the store over from pid ${OLD}`) && l.includes(`as pid ${NEW}`)),
      done.lines.join('\n'),
    );
  });
  s.test("status reads the unit back: what it runs, that the service's own process holds the store, and lingering", async () => {
    const after = await status(hostOf({ lease: lease(NEW), unitPid: NEW }).host);
    assert.equal(after.service.unit?.entry, '/srv/nemia/apps/api/src/main.ts');
    assert.equal(after.service.unit?.node, '/usr/bin/node');
    assert.ok(
      after.lines.some((l) => l.includes("the service's own process holds the store")),
      after.lines.join('\n'),
    );
    assert.ok(after.lines.some((l) => l.startsWith('lingering: on')));
  });
  s.test("install again where the service's own process holds the store restarts it on the unit just written", async () => {
    const { host, events } = hostOf({ lease: lease(NEW), unitPid: NEW });
    assert.equal((await install({}, host)).did, 'restarted');
    assert.equal(events.at(-1), 'systemctl --user restart nemia.service');
  });
  s.test("restart stops the service's daemon at once, starts the unit, and resumes after the first pass", async () => {
    const world: World = { lease: lease(OLD), unitPid: OLD };
    world.onSignal = () => (world.lease = lease(OLD, 'stopped'));
    world.onStart = () => passing(world, NEW);
    const { host, events } = hostOf(world);
    const done = await restart({}, host);
    assert.deepEqual(events.slice(0, 3), ['pause', `signal ${OLD}`, 'systemctl --user start nemia.service']);
    assert.deepEqual(events.slice(4), [`read ${NEW} passed`, 'resume']);
    assert.equal(done.did, 'restarted');
    assert.equal(done.pid, NEW);
    assert.equal(readPause(ROOT), null);
    assert.match(done.lines[0], new RegExp(`pid ${OLD} stopped, and pid ${NEW} ticks the store`));
  });
  s.test('a restart whose daemon lets the store go before it exits starts the unit only once the unit has ended it', async () => {
    const world: World = { lease: lease(OLD), unitPid: OLD, lingers: 2 };
    world.onSignal = () => (world.lease = lease(OLD, 'stopped'));
    world.onStart = () => passing(world, NEW);
    const { host, events } = hostOf(world);
    const done = await restart({}, host);
    const start = events.indexOf('systemctl --user start nemia.service');
    assert.ok(start > 0, events.join('\n'));
    assert.deepEqual(
      events.slice(events.indexOf(`signal ${OLD}`), start).filter((e) => e.startsWith('show ')),
      [`show ${OLD}`, `show ${OLD}`, 'show 0'],
      'the start waits through the reads that still name the stopped daemon',
    );
    assert.equal(done.did, 'restarted');
    assert.equal(done.pid, NEW);
  });
  s.test("a restart where the stopped daemon is still the unit's process waits for the unit to end it, then starts it", async () => {
    const world: World = { lease: lease(OLD, 'stopped'), unitPid: OLD, lingers: 1, exiting: 1 };
    world.onStart = () => passing(world, NEW);
    const { host, events } = hostOf(world);
    const done = await restart({}, host);
    const start = events.indexOf('systemctl --user start nemia.service');
    assert.ok(events.slice(0, start).includes('show 0'), events.join('\n'));
    assert.ok(!events.includes(`signal ${OLD}`), 'nothing is signalled where nothing ticks');
    assert.equal(done.did, 'started');
    assert.equal(done.pid, NEW);
  });
  s.test('a restart where nothing ticks starts the unit and waits for its first pass, signalling and pausing nothing', async () => {
    const world: World = { lease: lease(OLD, 'stopped'), unitPid: null };
    world.onStart = () => passing(world, NEW);
    const { host, events } = hostOf(world);
    const done = await restart({}, host);
    assert.equal(events[0], 'systemctl --user start nemia.service');
    assert.deepEqual(events.slice(2), [`read ${NEW} passed`]);
    assert.equal(done.did, 'started');
    assert.equal(done.pid, NEW);
  });
  s.test('a pause a person put stands through a restart, and through one where nothing ticks: neither put again nor lifted', async () => {
    putPause(ROOT, { by: 'ann', why: 'reading the night' });
    for (const ticking of [true, false]) {
      const world: World = ticking ? { lease: lease(OLD), unitPid: OLD } : { lease: lease(OLD, 'stopped'), unitPid: null };
      world.onSignal = () => (world.lease = lease(OLD, 'stopped'));
      world.onStart = () => passing(world, NEW);
      const { host, events } = hostOf(world);
      const done = await restart({}, host);
      assert.ok(!events.includes('pause') && !events.includes('resume'), events.join('\n'));
      assert.equal(readPause(ROOT)?.by, 'ann');
      assert.equal(done.did, ticking ? 'restarted' : 'started');
      assert.equal(done.paused, true);
      assert.ok(
        done.lines.some((l) => l.includes('the pause that stood is left as it was')),
        done.lines.join('\n'),
      );
    }
    resumePause(ROOT);
  });
  s.test('uninstall stops, disables and removes the unit, then says how the lease stands; once more it is NotFound', async () => {
    const { host, events } = hostOf({ lease: lease(NEW, 'stopped'), unitPid: null });
    const done = await runWith(engineOf(engine().layer), uninstallService({}, host));
    assert.deepEqual(events, ['systemctl --user disable --now nemia.service', 'systemctl --user daemon-reload']);
    assert.equal(fs.existsSync(UNIT), false);
    assert.match(done.lines[1], new RegExp(`pid ${NEW} stopped`));
    await assert.rejects(
      runWith(engineOf(engine().layer), uninstallService({}, host)),
      refusedWith('NotFound', 'FieldValueNotFound', 'name'),
    );
  });
  s.test('install on a store nothing ticks writes the unit whole, enables it at login and starts it', async () => {
    const { host, events } = hostOf({ lease: { kind: 'none' }, unitPid: null });
    const done = await install({ env: ['PORT=8790'] }, host);
    assert.equal(done.did, 'started');
    assert.deepEqual(events, [
      'systemctl --user daemon-reload',
      'systemctl --user enable nemia.service',
      'systemctl --user start nemia.service',
    ]);
    const text = fs.readFileSync(UNIT, 'utf8');
    const snapshots = path.join(HOME, '.local', 'state', 'nemia', 'heap');
    assert.ok(
      text
        .split('\n')
        .includes(
          `ExecStart="/usr/bin/node" "--heapsnapshot-signal=SIGUSR2" "--diagnostic-dir=${snapshots}" "/srv/nemia/apps/api/src/main.ts"`,
        ),
      text,
    );
    assert.ok(fs.statSync(snapshots).isDirectory(), 'the snapshots folder is made, since a snapshot asked into none ends the daemon');
    assert.ok(
      done.lines.some((l) => l.includes(snapshots) && l.includes('systemctl --user kill --kill-whom=main --signal=SIGUSR2 nemia.service')),
    );
    assert.match(text, /^WorkingDirectory=\/srv\/nemia\/apps\/api$/m);
    assert.deepEqual(
      text.split('\n').filter((l) => l.startsWith('Environment=')),
      [`Environment="WF_ROOT=${ROOT}"`, 'Environment="PATH=/usr/bin:/bin"', 'Environment="PORT=8790"'],
    );
    assert.equal(fs.readdirSync(path.dirname(UNIT)).length, 1, 'the hidden file the unit was written through is renamed away');
  });
});

describe('REFUSED: install, --take-over and restart, each by its kind and naming its fix, with nothing signalled or written it should not be', () => {
  const nothingWritten = (events: string[]) => {
    assert.deepEqual(events, []);
    assert.equal(fs.existsSync(path.join(HOME, '.config')), false);
  };
  test('install on WSL without systemd: Invalid, naming how to turn it on', async () => {
    const { host, events } = hostOf({
      lease: { kind: 'none' },
      unitPid: null,
      machine: { platform: 'linux', wsl: true, systemd: false },
    });
    await assert.rejects(install({}, host), refusedWith('Invalid', 'FieldValueNotSupported', 'system'));
    nothingWritten(events);
  });
  for (const [name, args, reason, field] of [
    ['a store not the default with no name', {}, 'FieldValueRequired', 'name'],
    ['a store not the default named nemia', { name: 'nemia' }, 'Reserved', 'name'],
    ['an --env install writes itself', { name: 'nemia-trial', env: ['WF_ROOT=/x'] }, 'FieldValueInvalid', 'env'],
    ['a --take-over that names no pid', { name: 'nemia-trial', takeOver: 'abc' }, 'FieldValueInvalid', 'take-over'],
  ] as const)
    test(`install with ${name}: Invalid, before anything is written`, async () => {
      const { host, events } = hostOf({ lease: { kind: 'none' }, unitPid: null, root: '/srv/trial-store' });
      await assert.rejects(install(args, host), refusedWith('Invalid', reason, field));
      nothingWritten(events);
    });
  test('--take-over of a pid the lease does not name: Conflict, before the unit is written', async () => {
    const { host, events } = hostOf({ lease: lease(OLD), unitPid: null });
    await assert.rejects(install({ takeOver: '999' }, host), refusedWith('Conflict', 'FieldValueNotFound', 'take-over'));
    nothingWritten(events);
  });
  test('--take-over of a pid the lease names but cannot confirm: Conflict, before the unit is written', async () => {
    const { host, events } = hostOf({ lease: lease(OLD, 'ticking', 'unknown'), unitPid: null });
    await assert.rejects(install({ takeOver: String(OLD) }, host), refusedWith('Conflict', 'FieldValueInvalid', 'take-over'));
    nothingWritten(events);
  });
  test('--take-over where the service never ticks: Conflict naming nemia service status and nemia resume, the store left paused', async () => {
    const world: World = { lease: lease(OLD), unitPid: null };
    world.onSignal = () => (world.lease = lease(OLD, 'stopped'));
    const { host, events } = hostOf(world);
    await assert.rejects(install({ takeOver: String(OLD) }, { ...host, waitMs: 30 }), refusedWith('Conflict', 'ServiceFailed'));
    assert.ok(readPause(ROOT) !== null);
    assert.ok(events.includes('systemctl --user start nemia.service') && !events.includes('resume'), events.join('\n'));
  });
  test('--take-over whose started unit runs a process that never ticks: Conflict saying it was started', async () => {
    const world: World = { lease: lease(OLD), unitPid: null };
    world.onSignal = () => (world.lease = lease(OLD, 'stopped'));
    world.onStart = () => (world.unitPid = NEW);
    const { host } = hostOf(world);
    await assert.rejects(install({ takeOver: String(OLD) }, { ...host, waitMs: 30 }), refusedWith('Conflict', 'NotTicking'));
  });
  test('restart whose unit still runs the stopped daemon past the stop wait: Conflict naming ps -p, never started', async () => {
    await installed();
    const world: World = { lease: lease(OLD), unitPid: OLD, lingers: 1_000_000 };
    world.onSignal = () => (world.lease = lease(OLD, 'stopped'));
    const { host, events } = hostOf(world);
    await assert.rejects(restart({}, { ...host, stopMs: 30 }), refusedWith('Conflict', 'ServiceFailed'));
    assert.ok(!events.includes('systemctl --user start nemia.service'), events.join('\n'));
    assert.ok(readPause(ROOT) !== null, 'the store stays paused');
  });
  test('restart whose start the system refuses: Conflict carrying its line, the start line and the log', async () => {
    await installed();
    const world: World = { lease: lease(OLD), unitPid: OLD };
    world.onSignal = () => (world.lease = lease(OLD, 'stopped'));
    world.onStart = () => {
      throw Object.assign(new Error('Command failed: systemctl --user start nemia.service'), { stderr: 'Job for nemia.service failed.\n' });
    };
    const { host } = hostOf(world);
    await assert.rejects(restart({}, host), refusedWith('Conflict', 'ServiceFailed'));
  });
  test('--take-over where the stopped daemon still holds the store: Conflict naming ps -p, the service not started', async () => {
    const { host, events } = hostOf({ lease: lease(OLD), unitPid: null });
    await assert.rejects(install({ takeOver: String(OLD) }, { ...host, stopMs: 30 }), refusedWith('Conflict', 'StoreHeld'));
    assert.ok(!events.includes('systemctl --user start nemia.service'), events.join('\n'));
    assert.ok(readPause(ROOT) !== null);
  });
  for (const ended of ['stopped', 'gone'] as const)
    test(`--take-over whose new daemon is ${ended} before its first pass: Conflict naming its log and nemia resume, no resume`, async () => {
      const world: World = { lease: lease(OLD), unitPid: null };
      world.onSignal = () => (world.lease = lease(OLD, 'stopped'));
      world.onStart = () => ((world.lease = lease(NEW)), (world.later = [lease(NEW), lease(NEW, ended)]));
      const { host, events } = hostOf(world);
      await assert.rejects(install({ takeOver: String(OLD) }, host), refusedWith('Conflict', 'ServiceFailed'));
      assert.ok(!events.includes('resume'), events.join('\n'));
      assert.ok(readPause(ROOT) !== null, 'the store stays paused');
    });
  test("--take-over whose new daemon's place another pid takes before its first pass: Conflict, the one waited on ended", async () => {
    const world: World = { lease: lease(OLD), unitPid: null };
    world.onSignal = () => (world.lease = lease(OLD, 'stopped'));
    world.onStart = () => ((world.lease = lease(NEW)), (world.later = [lease(NEW), lease(NEW + 1, 'ticking', 'same', true)]));
    const { host } = hostOf(world);
    await assert.rejects(install({ takeOver: String(OLD) }, host), refusedWith('Conflict', 'ServiceFailed'));
  });
  test("restart whose new daemon's first pass fails: Conflict naming its log and nemia resume, the store left paused", async () => {
    await installed();
    const world: World = { lease: lease(OLD), unitPid: OLD };
    world.onSignal = () => (world.lease = lease(OLD, 'stopped'));
    world.onStart = () => ((world.lease = lease(NEW)), (world.later = [lease(NEW), lease(NEW, 'stopped')]));
    const { host, events } = hostOf(world);
    await assert.rejects(restart({}, host), refusedWith('Conflict', 'ServiceFailed'));
    assert.ok(!events.includes('resume'), events.join('\n'));
    assert.match(readPause(ROOT)?.why ?? '', new RegExp(`pid ${OLD}`));
  });
  test('restart beside a daemon started by hand: Conflict naming its --take-over line, nothing signalled', async () => {
    await installed();
    const { host, events } = hostOf({ lease: lease(OLD), unitPid: null });
    await assert.rejects(restart({}, host), refusedWith('Conflict', 'StoreHeld'));
    assert.deepEqual(events, []);
    assert.equal(readPause(ROOT), null);
  });
  test('restart with no service installed: NotFound, naming nemia service install', async () => {
    const { host, events } = hostOf({ lease: lease(OLD, 'stopped'), unitPid: null });
    await assert.rejects(restart({}, host), refusedWith('NotFound', 'FieldValueNotFound', 'name'));
    nothingWritten(events);
    assert.equal(readPause(ROOT), null);
  });
  test('restart with no service installed beside a daemon: NotFound, naming its --take-over line', async () => {
    const { host, events } = hostOf({ lease: lease(OLD), unitPid: null });
    await assert.rejects(restart({}, host), refusedWith('NotFound', 'FieldValueNotFound', 'name'));
    nothingWritten(events);
    assert.equal(readPause(ROOT), null);
  });
  test('restart while the holder is stalled: Conflict naming it, nothing signalled', async () => {
    await installed();
    const { host, events } = hostOf({ lease: lease(OLD, 'stalled'), unitPid: OLD });
    await assert.rejects(restart({}, host), refusedWith('Conflict', 'StoreHeld'));
    assert.deepEqual(events, []);
  });
});

test('a take-over drains the daemon and waits for each call in flight, naming it once, before it signals', WAITED, async (t) => {
  const world: World = { lease: lease(OLD), unitPid: null, calls: [[CALL], [CALL], []] };
  world.onSignal = () => (world.lease = lease(OLD, 'stopped'));
  world.onStart = () => passing(world, NEW);
  const { host, events } = hostOf(world);
  const clock = steeredClock();
  const fiber = taking(host, clock);
  t.onTestFinished(() => Effect.runPromise(Fiber.interrupt(fiber)));
  await until(t, () => clock.asked.length >= 2, 'the call read, its rest and the bound of the wait asked', { bell: clock.bell });
  assert.deepEqual(clock.asked.slice(0, 2), [host.pollMs, host.timeoutMs], 'it rests at the host’s pace, under the host’s timeout');
  await stepped(t, clock, fiber, host.pollMs);
  assert.equal((await Effect.runPromise(Fiber.join(fiber))).did, 'taken');
  const from = events.indexOf(`drain ${OLD}`);
  assert.deepEqual(events.slice(from, from + 6), [
    `drain ${OLD}`,
    'calls 1',
    `say ${pausingWords(1, host.timeoutMs)}`,
    'calls 1',
    'calls 0',
    `signal ${OLD}`,
  ]);
  assert.ok(!events.includes('drain null'), 'the drain names the daemon that is gone, and is left');
});

test('a take-over gives up on a call that never ends, says which, and goes on to stop the daemon', WAITED, async (t) => {
  const world: World = { lease: lease(OLD), unitPid: null, calls: [[CALL]] };
  world.onSignal = () => (world.lease = lease(OLD, 'stopped'));
  world.onStart = () => passing(world, NEW);
  const { host, events } = hostOf(world);
  const bound = { ...host, timeoutMs: 30 };
  const clock = steeredClock();
  const fiber = taking(bound, clock);
  t.onTestFinished(() => Effect.runPromise(Fiber.interrupt(fiber)));
  const gaveUp = () => events.find((e) => e.startsWith("say giving up on r2's implement") && e.includes('Bash'));
  await until(t, () => clock.asked.length >= 2, 'the call read, its rest and the bound of the wait asked', { bell: clock.bell });
  assert.equal(gaveUp(), undefined, 'a clock nothing moved is a timeout nothing reached: it waits');
  await clock.adjust(bound.timeoutMs);
  await until(t, () => gaveUp() !== undefined, 'the call it gave up on named', { bell: clock.bell });
  const gave = gaveUp() ?? '';
  await stepped(t, clock, fiber, host.pollMs);
  assert.equal((await Effect.runPromise(Fiber.join(fiber))).did, 'taken');
  assert.ok(events.indexOf(`signal ${OLD}`) > events.indexOf(gave), 'it gives up, says so, and only then signals');
});

test('a take-over whose daemon takes its own let-go to stop is not refused: the stop has a bound of its own', WAITED, async (t) => {
  const world: World = { lease: lease(OLD), unitPid: null, calls: [[CALL]], stopMs: 400 };
  const slow = Array.from({ length: 60 }, () => lease(OLD));
  world.onSignal = () => (world.later = [...slow, lease(OLD, 'stopped')]);
  world.onStart = () => passing(world, NEW);
  const { host, events } = hostOf(world);
  const clock = steeredClock();
  const bound = { ...host, timeoutMs: 20 };
  const fiber = taking(bound, clock);
  t.onTestFinished(() => Effect.runPromise(Fiber.interrupt(fiber)));
  await until(t, () => clock.asked.length >= 2, 'the call read, its rest and the bound of the wait asked', { bell: clock.bell });
  await clock.adjust(bound.timeoutMs);
  await until(t, () => events.some((e) => e.startsWith("say giving up on r2's implement")), 'the call it gave up on named first', {
    bell: clock.bell,
  });
  await stepped(t, clock, fiber, bound.pollMs);
  const done = await Effect.runPromise(Fiber.join(fiber));
  assert.equal(done.did, 'taken', 'the daemon let the store go on its own time and was never refused for it');
  assert.ok(slow.length * bound.pollMs > bound.timeoutMs, 'and it waited past the timeout it gives a call in flight, read by read');
  assert.ok(events.includes(`signal ${OLD}`), events.join('\n'));
  assert.equal(readPause(ROOT), null, 'and the pause it put is lifted, since the take-over succeeded');
});

/** A task as the engine lists it, as far as the take-over reads one: a job (`restartPolicy` absent) or a session living in the daemon. */
type Listed = ListedTask;

/** A task of `run`'s `step` at work, living in the daemon where `always`, in its call to `tool` where one is given. */
const listedTask = (id: string, step: string, always: boolean, tool?: string) =>
  ({
    id,
    state: { settled: null, labels: { run: 'r2', step }, ...(always ? { restartPolicy: 'Always' as const } : {}) },
    ...(tool ? { calling: { tool, since: '2026-11-03T10:00:00Z' } } : {}),
  }) satisfies Listed;

/**
 * The engine's list over `views`, as the take-over reads it: each read's ids (`undefined` for the whole store), and the views it answers,
 * of the ids asked where some are.
 */
const listOver = (views: Listed[]) => {
  const asked: (readonly string[] | undefined)[] = [];
  const list = (ids?: readonly string[]) =>
    Effect.sync(() => {
      asked.push(ids);
      return { views: ids === undefined ? views : views.filter((v) => ids.includes(v.id)) };
    });
  return { asked, list };
};

/** `host` with its calls read off `list` as the live host reads them (`attachedCalls`), each read logged as the fake's are. */
const callsOver = (host: ServiceHost, events: string[], list: (ids?: readonly string[]) => Effect.Effect<{ views: Listed[] }>) => {
  const read = attachedCalls(() => list(), list);
  return {
    ...host,
    calls: () => Effect.tap(read(), (found) => Effect.sync(() => void events.push(`calls ${found.length}`))),
  } satisfies ServiceHost;
};

test('a take-over leaves the jobs running: a job in a call is not waited for, and with no attached call the signal comes at once', async () => {
  const world: World = { lease: lease(OLD), unitPid: null, calls: [] };
  world.onSignal = () => (world.lease = lease(OLD, 'stopped'));
  world.onStart = () => passing(world, NEW);
  const { host, events } = hostOf(world);
  const { asked, list } = listOver([
    listedTask('job-1', 'implement', false, 'Bash'),
    listedTask('session-1', 'design', true),
    { ...listedTask('session-0', 'intake', true, 'Read'), state: { settled: 'succeeded', restartPolicy: 'Always' } },
  ]);
  assert.equal((await install({ takeOver: String(OLD) }, callsOver(host, events, list))).did, 'taken');
  const from = events.indexOf(`drain ${OLD}`);
  assert.deepEqual(events.slice(from, from + 3), [`drain ${OLD}`, 'calls 0', `signal ${OLD}`]);
  assert.ok(!events.some((e) => e.startsWith('say Pausing')), events.join('\n'));
  assert.deepEqual(asked, [undefined], 'the tasks not over are read once, for the sessions living in the daemon');
});

test(
  'a take-over waits up to its timeout for an attached call, says the count when it changes, gives up and signals',
  WAITED,
  async (t) => {
    const world: World = { lease: lease(OLD), unitPid: null, calls: [] };
    world.onSignal = () => (world.lease = lease(OLD, 'stopped'));
    world.onStart = () => passing(world, NEW);
    const { host: fake, events } = hostOf(world);
    const { asked, list } = listOver([listedTask('job-1', 'implement', false, 'Bash'), listedTask('session-1', 'design', true, 'Read')]);
    const host = { ...callsOver(fake, events, list), pollMs: 30_000, timeoutMs: 150_000, waitMs: 1_000_000 };
    const clock = steeredClock();
    const fiber = taking(host, clock);
    t.onTestFinished(() => Effect.runPromise(Fiber.interrupt(fiber)));
    const said = () => events.filter((e) => e.startsWith('say '));
    for (let read = 1; read <= 4; read++) {
      await until(t, () => resting(clock, host.pollMs), `rest ${read} of the poll asked`, { bell: clock.bell });
      await clock.adjust(host.pollMs);
    }
    await until(t, () => resting(clock, host.pollMs), 'the fifth rest of the poll asked', { bell: clock.bell });
    assert.deepEqual(
      said(),
      [3, 2, 1].map((min) => `say ${pausingWords(1, min * 60_000)}`),
      'said once each time the minutes change',
    );
    assert.ok(!events.includes(`signal ${OLD}`), 'within its timeout it waits');
    await clock.adjust(host.timeoutMs - 4 * host.pollMs);
    await until(t, () => events.includes(`signal ${OLD}`), 'the signal, once the timeout is spent', { bell: clock.bell });
    const gave = events.findIndex((e) => e.startsWith("say giving up on r2's design") && e.includes('Read'));
    assert.ok(gave > 0 && gave < events.indexOf(`signal ${OLD}`), events.join('\n'));
    await stepped(t, clock, fiber, host.pollMs);
    assert.equal((await Effect.runPromise(Fiber.join(fiber))).did, 'taken');
    assert.ok(
      asked.length > 1 && asked.slice(1).every((ids) => ids?.join() === 'session-1'),
      `each read after the first asks the sessions alone: ${JSON.stringify(asked)}`,
    );
  },
);

describe('the take-over’s timeout: --timeout where given, else the store’s; a timeout that does not read is Invalid', () => {
  let home!: string;
  beforeAll(() => {
    home = scratch('wf-service-timeout-');
  });
  test('nothing set: the store’s default, ten minutes', async () => {
    assert.equal(await Effect.runPromise(timeoutGiven({}, home, 'nemia service restart')), 600_000);
  });
  test('the store’s timeout, where one is set', async () => {
    fs.writeFileSync(path.join(home, 'pause-timeout.json'), `${JSON.stringify({ timeout: '15m' })}\n`);
    assert.equal(await Effect.runPromise(timeoutGiven({}, home, 'nemia service restart')), 900_000);
  });
  test('--timeout over it', async () => {
    assert.equal(await Effect.runPromise(timeoutGiven({ timeout: '90s' }, home, 'nemia upgrade')), 90_000);
  });
  test('--timeout that does not read: Invalid, naming the flag', async () => {
    await assert.rejects(
      Effect.runPromise(timeoutGiven({ timeout: 'soon' }, home, 'nemia upgrade')),
      refusedWith('Invalid', 'FieldValueInvalid', 'timeout'),
    );
  });
});

test('a take-over interrupted while it waits on a call lifts its drain and its pause, and signals nothing', async () => {
  const world: World = { lease: lease(OLD), unitPid: null, calls: [[CALL]] };
  const { host, events } = hostOf(world);
  let said: () => void = () => undefined;
  const waiting = new Promise<void>((resolve) => (said = resolve));
  const fiber = taking({ ...host, say: (l) => (events.push(`say ${l}`), said()) }, steeredClock());
  await waiting;
  await Effect.runPromise(Fiber.interrupt(fiber));
  assert.ok(!events.some((e) => e.startsWith('signal')), events.join('\n'));
  assert.deepEqual(events.slice(-2), ['drain null', 'resume']);
});

test('a pause a person put stands through a take-over: it is neither put again nor lifted', async () => {
  putPause(ROOT, { by: 'ann', why: 'reading the night' });
  const world: World = { lease: lease(OLD), unitPid: null };
  world.onSignal = () => (world.lease = lease(OLD, 'gone'));
  world.onStart = () => passing(world, NEW);
  const { host, events } = hostOf(world);
  assert.equal((await install({ takeOver: String(OLD) }, host)).did, 'taken');
  assert.ok(!events.includes('pause') && !events.includes('resume'), events.join('\n'));
  assert.equal(readPause(ROOT)?.by, 'ann');
});

test('status says the pause that stands, by whom and why, as its file says it, and nothing of one once it is lifted', async () => {
  const why = 'need to put the laptop on sleep';
  putPause(ROOT, { by: 'yrnd1', why });
  const { host } = hostOf({ lease: lease(OLD), unitPid: null });
  const paused = (await status(host)).lines.filter((l) => l.startsWith('pause: '));
  assert.equal(paused.length, 1);
  assert.ok(paused[0].includes('yrnd1') && paused[0].includes(why), paused[0]);
  resumePause(ROOT);
  assert.deepEqual(
    (await status(host)).lines.filter((l) => l.startsWith('pause: ')),
    [],
  );
});

test(
  'REFUSED at shipped defaults: a stopped daemon that still holds the store is waited for ninety seconds and no less, its lease read every two seconds',
  WAITED,
  async (t) => {
    const world: World = { lease: lease(OLD), unitPid: null };
    const { host } = hostOf(world);
    const live = liveHost(ROOT);
    let reads = 0;
    const shipped = { ...host, pollMs: live.pollMs, waitMs: live.waitMs, stopMs: live.stopMs, lease: () => (reads++, host.lease()) };
    assert.ok(
      live.stopMs > LET_GO_MS,
      `the shipped stop wait is ${live.stopMs} ms and the runtime's let-go takes up to ${LET_GO_MS} ms: a daemon parking the ` +
        'session whose call it cut would be refused as one that will not stop, so raise stopMs or lower LET_GO_MS',
    );
    const clock = steeredClock();
    const fiber = taking(shipped, clock);
    t.onTestFinished(() => Effect.runPromise(Fiber.interrupt(fiber)));
    const refused = Effect.runPromise(Fiber.join(fiber));
    refused.catch(() => undefined);
    await until(t, () => clock.asked.length === 2, 'the wait and its first rest asked', { bell: clock.bell });
    assert.deepEqual(clock.asked, [2_000, live.stopMs], 'the shipped pace of its reads, and the shipped wait for the stop');
    const read = reads;
    await clock.adjust(1_999);
    assert.deepEqual([clock.woken, reads], [[], read], 'a millisecond early, the lease is not read again');
    await clock.adjust(1);
    assert.deepEqual([clock.woken, reads], [[2_000], read + 1], 'at two seconds it is');
    await clock.adjust(live.stopMs - 2_000 - 1);
    assert.equal(fiber.pollUnsafe(), undefined, 'a millisecond before the shipped wait, the take-over still waits');
    await clock.adjust(1);
    await assert.rejects(refused, refusedWith('Conflict', 'StoreHeld'));
  },
);

test('Nemia’s fence asks before the service’s install and uninstall and lets its status run', () => {
  const fence = nemiaFence(TABLE);
  assert.ok(fence.ask.includes('Bash(nemia service install:*)'));
  assert.ok(fence.ask.includes('Bash(nemia service uninstall:*)'));
  assert.ok(!fence.allow.some((r) => r.startsWith('Bash(nemia service install') || r.startsWith('Bash(nemia service uninstall')));
  assert.ok(fence.allow.includes('Bash(nemia service status)') && fence.allow.includes('Bash(nemia service status:*)'));
});
test('Nemia’s fence asks before the service’s restart', () => {
  const fence = nemiaFence(TABLE);
  assert.ok(fence.ask.includes('Bash(nemia service restart:*)'), fence.ask.join('\n'));
  assert.ok(!fence.allow.some((r) => r.startsWith('Bash(nemia service restart')));
});

test("the live host's pause names this process, so the daemon's pass lifts it once the command has ended", () => {
  liveHost(ROOT).pause({ by: 'nemia service restart' });
  try {
    assert.equal(readPauseFile(ROOT)?.heldBy?.pid, process.pid);
  } finally {
    resumePause(ROOT);
  }
});

test('--size auto on a 16 GiB, 8 CPU machine writes four sessions asking 2.5 GiB under 8 GiB each, no request of a check, 2 GiB kept, read back off the unit; --bind writes the address and marks the store exposed', async () => {
  const { host } = hostOf({ lease: { kind: 'none' }, unitPid: null, size: { memoryMiB: 16384, cpus: 8 } });
  const done = await install({ size: 'auto', bind: '100.64.0.7' }, host);
  const env = new Map(unitRead(fs.readFileSync(UNIT, 'utf8')).env);
  assert.equal(env.get('WF_MAX_CONCURRENT'), '4');
  assert.equal(env.get('WF_MEMORY_LIMIT'), '8192Mi');
  assert.equal(env.get('WF_MEMORY_REQUEST'), '2560Mi');
  assert.equal(env.has('WF_CHECK_MEMORY_REQUEST'), false, 'a check that names nothing asks the daemon’s small default');
  assert.equal(env.has('WF_MEMORY_RESERVED'), false, 'the floor is the default, not written');
  assert.equal(env.get('NEMIA_BIND'), '100.64.0.7');
  assert.equal(env.get('WF_EXPOSED'), '1');
  assert.ok(
    done.lines.some(
      (l) =>
        l.includes('WF_MAX_CONCURRENT=4') &&
        l.includes('WF_MEMORY_LIMIT=8192Mi') &&
        l.includes('WF_MEMORY_REQUEST=2560Mi') &&
        l.includes('2048 MiB') &&
        l.includes('WF_MEMORY_RESERVED'),
    ),
    done.lines.join('\n'),
  );
});

describe('--size auto keeps what --env gives, and on launchd writes no memory limit or request and says so', () => {
  const outer = outlived();
  test('a variable --env gives is written once, as given', async () => {
    const { host } = hostOf({ lease: { kind: 'none' }, unitPid: null, size: { memoryMiB: 16384, cpus: 8 } });
    await install({ size: 'auto', env: ['WF_MAX_CONCURRENT=3'] }, host);
    const env = unitRead(fs.readFileSync(UNIT, 'utf8')).env;
    assert.deepEqual(
      env.filter(([k]) => k === 'WF_MAX_CONCURRENT'),
      [['WF_MAX_CONCURRENT', '3']],
    );
    assert.equal(new Map(env).get('WF_MEMORY_LIMIT'), '8192Mi');
  });
  test('a WF_CHECK_MEMORY_REQUEST --env gives is written once, as given', async () => {
    const { host } = hostOf({ lease: { kind: 'none' }, unitPid: null, size: { memoryMiB: 16384, cpus: 8 } });
    await install({ size: 'auto', env: ['WF_CHECK_MEMORY_REQUEST=1Gi'] }, host);
    const env = unitRead(fs.readFileSync(UNIT, 'utf8')).env;
    assert.deepEqual(
      env.filter(([k]) => k === 'WF_CHECK_MEMORY_REQUEST'),
      [['WF_CHECK_MEMORY_REQUEST', '1Gi']],
    );
  });
  test('a WF_MEMORY_LIMIT --env gives under the sized request leaves no request written, which the daemon would refuse', async () => {
    const { host } = hostOf({ lease: { kind: 'none' }, unitPid: null, size: { memoryMiB: 16384, cpus: 8 } });
    await install({ size: 'auto', env: ['WF_MEMORY_LIMIT=2Gi'] }, host);
    const env = new Map(unitRead(fs.readFileSync(UNIT, 'utf8')).env);
    assert.equal(env.get('WF_MEMORY_LIMIT'), '2Gi');
    assert.equal(env.has('WF_MEMORY_REQUEST'), false);
  });
  test('launchd: the sessions sized, no memory limit or request written, and a line saying none applies', async () => {
    const machine = { platform: 'darwin', wsl: false, systemd: false };
    const { host } = hostOf({ lease: { kind: 'none' }, unitPid: null, machine, size: { memoryMiB: 16384, cpus: 8 } });
    const done = await install({ size: 'auto' }, host);
    outer.onTestFinished(() => fs.rmSync(done.file, { force: true }));
    const env = new Map(plistRead(fs.readFileSync(done.file, 'utf8')).env);
    assert.equal(env.get('WF_MAX_CONCURRENT'), '4');
    assert.equal(env.has('WF_MEMORY_LIMIT'), false);
    assert.equal(env.has('WF_MEMORY_REQUEST'), false);
    assert.equal(env.has('WF_CHECK_MEMORY_REQUEST'), false);
    assert.ok(
      done.lines.some((l) => l.includes('no per-session memory limit')),
      done.lines.join('\n'),
    );
  });
});

test('REFUSED: a --size other than auto, a machine too small to size, a --bind the api would refuse at every start, and --bind beside --env NEMIA_BIND: exit 2, no unit written', async () => {
  const cases: [Args, { memoryMiB: number; cpus: number }][] = [
    [{ size: 'large' }, { memoryMiB: 16384, cpus: 8 }],
    [{ size: 'auto' }, { memoryMiB: 1024, cpus: 2 }],
    [
      { bind: '0.0.0.0', env: ['NEMIA_BIND=127.0.0.1'] },
      { memoryMiB: 16384, cpus: 8 },
    ],
    [{ bind: 'a b' }, { memoryMiB: 16384, cpus: 8 }],
    [{ bind: 'localhost' }, { memoryMiB: 16384, cpus: 8 }],
    [{ bind: '[::1]' }, { memoryMiB: 16384, cpus: 8 }],
  ];
  for (const [args, size] of cases) {
    const { host } = hostOf({ lease: { kind: 'none' }, unitPid: null, size });
    await assert.rejects(
      install(args, host),
      args.size !== undefined
        ? refusedWith('Invalid', 'FieldValueInvalid', 'size')
        : args.env !== undefined
          ? refusedWith('Invalid', 'FieldValueRequired', 'public')
          : refusedWith('Invalid', 'FieldValueInvalid', 'bind'),
      JSON.stringify(args),
    );
    assert.equal(fs.existsSync(UNIT), false, JSON.stringify(args));
  }
});

test('REFUSED: a public or wildcard --bind without --public, and --public with no --bind: exit 2, no unit written', async () => {
  for (const args of [{ bind: '0.0.0.0' }, { bind: '::' }, { bind: '203.0.113.5' }, { public: true }] as Args[]) {
    const { host } = hostOf({ lease: { kind: 'none' }, unitPid: null });
    await assert.rejects(
      install(args, host),
      args.public === true ? refusedWith('Invalid', 'FieldValueInvalid', 'public') : refusedWith('Invalid', 'FieldValueRequired', 'public'),
      JSON.stringify(args),
    );
    assert.equal(fs.existsSync(UNIT), false, JSON.stringify(args));
  }
});

describe('--bind 0.0.0.0 --public writes the acknowledgement beside the address; a private network address needs none', () => {
  test('--public: NEMIA_BIND_PUBLIC=1 written with NEMIA_BIND and WF_EXPOSED', async () => {
    const { host } = hostOf({ lease: { kind: 'none' }, unitPid: null });
    await install({ bind: '0.0.0.0', public: true }, host);
    const env = new Map(unitRead(fs.readFileSync(UNIT, 'utf8')).env);
    assert.equal(env.get('NEMIA_BIND'), '0.0.0.0');
    assert.equal(env.get('WF_EXPOSED'), '1');
    assert.equal(env.get('NEMIA_BIND_PUBLIC'), '1');
  });
  test('--bind 100.100.1.2, a shared network (Tailscale), with no flag: listened on, no acknowledgement written', async () => {
    const { host } = hostOf({ lease: { kind: 'none' }, unitPid: null });
    await install({ bind: '100.100.1.2' }, host);
    const env = new Map(unitRead(fs.readFileSync(UNIT, 'utf8')).env);
    assert.equal(env.get('NEMIA_BIND'), '100.100.1.2');
    assert.equal(env.has('NEMIA_BIND_PUBLIC'), false);
  });
});

test("nemia service addresses lists this machine's addresses with their kinds, loopback first; --json as one object", () => {
  const entry = TABLE.find((c) => c.name === 'service addresses');
  assert.ok(entry?.handler, 'the table serves service addresses');
  const data = Effect.runSync(entry.handler({}) as Effect.Effect<{ addresses: MachineAddress[] }>);
  assert.ok(data.addresses.length > 0, 'a machine has its loopback at least');
  assert.equal(data.addresses[0]?.kind, 'loopback');
  const lines = (entry as Command).print(data, {});
  assert.equal(lines.length, data.addresses.length);
  for (const [i, line] of lines.entries()) {
    const [address, iface, kind] = line.split(' ');
    assert.deepEqual([address, iface, kind], [data.addresses[i]?.address, data.addresses[i]?.interface, data.addresses[i]?.kind]);
    assert.ok((ADDRESS_KINDS as readonly string[]).includes(kind ?? ''), line);
  }
  const [json] = (entry as Command).print(data, { json: true });
  const read = JSON.parse(json ?? '') as { addresses: MachineAddress[] };
  assert.deepEqual(read, { addresses: data.addresses });
  assert.ok(read.addresses.every((a) => ADDRESS_KINDS.includes(a.kind) && (a.family === 4 || a.family === 6)));
});

/** The sessions' slice `--size auto` writes beside the default service's unit. */
const SLICE = path.join(HOME, '.config', 'systemd', 'user', 'nemia-sessions.slice');

/** A host over `world` whose `daemon-reload` notes whether the sessions' slice is on disk by then: systemd loads what is there. */
const reloadedOf = (world: World) => {
  const { host } = hostOf(world);
  const seen: boolean[] = [];
  const call = (argv: readonly string[]) => {
    if (argv.includes('daemon-reload')) seen.push(fs.existsSync(SLICE));
    return host.call(argv);
  };
  return { host: { ...host, call }, seen };
};

describe('--size auto caps the sessions together: a slice at what the machine allocates, written before the reload, the unit pointed at it, and uninstall takes it away', () => {
  const outer = outlived();
  const GIB16 = { memoryMiB: 16384, cpus: 8 };
  test('16 GiB less the 2 GiB kept: MemoryMax 14336 MiB, in bytes, and WF_CGROUP_PARENT names the slice', async () => {
    const { host, seen } = reloadedOf({ lease: { kind: 'none' }, unitPid: null, size: GIB16 });
    const done = await install({ size: 'auto' }, host);
    const slice = fs.readFileSync(SLICE, 'utf8');
    assert.match(slice, /^\[Slice\]$/m);
    assert.match(slice, /^MemoryMax=15032385536$/m);
    assert.equal(new Map(unitRead(fs.readFileSync(UNIT, 'utf8')).env).get('WF_CGROUP_PARENT'), 'nemia-sessions.slice');
    assert.deepEqual(seen, [true], 'the slice is on disk when systemd reloads its files');
    assert.ok(
      done.lines.some((l) => l.includes('nemia-sessions.slice') && l.includes('14336 MiB')),
      done.lines.join('\n'),
    );
  });
  test('a floor --env gives sets the ceiling; one at or above the machine, or one that does not read, is refused with nothing written', async () => {
    const { host } = hostOf({ lease: { kind: 'none' }, unitPid: null, size: GIB16 });
    await install({ size: 'auto', env: ['WF_MEMORY_RESERVED=4Gi'] }, host);
    assert.match(fs.readFileSync(SLICE, 'utf8'), /^MemoryMax=12884901888$/m);
    for (const floor of ['20Gi', '16Gi', 'half']) {
      fs.rmSync(path.join(HOME, '.config'), { recursive: true, force: true });
      const { host: again } = hostOf({ lease: { kind: 'none' }, unitPid: null, size: GIB16 });
      await assert.rejects(
        install({ size: 'auto', env: [`WF_MEMORY_RESERVED=${floor}`] }, again),
        refusedWith('Invalid', 'FieldValueInvalid', 'env.WF_MEMORY_RESERVED'),
        floor,
      );
      assert.equal(fs.existsSync(UNIT), false, floor);
      assert.equal(fs.existsSync(SLICE), false, floor);
    }
  });
  test('a slice --env names is the person’s: no file written, the unit names it once, and a line names set-property', async () => {
    const { host } = hostOf({ lease: { kind: 'none' }, unitPid: null, size: GIB16 });
    const done = await install({ size: 'auto', env: ['WF_CGROUP_PARENT=sessions.slice'] }, host);
    assert.equal(fs.existsSync(SLICE), false);
    assert.deepEqual(
      unitRead(fs.readFileSync(UNIT, 'utf8')).env.filter(([k]) => k === 'WF_CGROUP_PARENT'),
      [['WF_CGROUP_PARENT', 'sessions.slice']],
    );
    assert.ok(
      done.lines.some((l) => l.includes('systemctl --user set-property sessions.slice MemoryMax=15032385536')),
      done.lines.join('\n'),
    );
  });
  test('no --size, and launchd, write no slice and no WF_CGROUP_PARENT', async () => {
    const { host } = hostOf({ lease: { kind: 'none' }, unitPid: null, size: GIB16 });
    await install({}, host);
    assert.equal(fs.existsSync(SLICE), false);
    assert.equal(new Map(unitRead(fs.readFileSync(UNIT, 'utf8')).env).has('WF_CGROUP_PARENT'), false);
    const machine = { platform: 'darwin', wsl: false, systemd: false };
    const { host: mac } = hostOf({ lease: { kind: 'none' }, unitPid: null, machine, size: GIB16 });
    const done = await install({ size: 'auto' }, mac);
    outer.onTestFinished(() => fs.rmSync(done.file, { force: true }));
    assert.equal(new Map(plistRead(fs.readFileSync(done.file, 'utf8')).env).has('WF_CGROUP_PARENT'), false);
    assert.equal(fs.existsSync(SLICE), false);
  });
  test('a store of its own, named nemia-trial, gets nemia-trial-sessions.slice', async () => {
    const root = scratch('wf-service-trial-');
    const { host } = hostOf({ lease: { kind: 'none' }, unitPid: null, size: GIB16, root });
    const done = await install({ size: 'auto', name: 'nemia-trial' }, host);
    const trial = path.join(HOME, '.config', 'systemd', 'user', 'nemia-trial-sessions.slice');
    assert.match(fs.readFileSync(trial, 'utf8'), /^MemoryMax=15032385536$/m);
    assert.equal(new Map(unitRead(fs.readFileSync(done.file, 'utf8')).env).get('WF_CGROUP_PARENT'), 'nemia-trial-sessions.slice');
  });
  test('uninstall removes the slice with the unit, and succeeds where there is none', async () => {
    const { host } = hostOf({ lease: { kind: 'none' }, unitPid: null, size: GIB16 });
    await install({ size: 'auto' }, host);
    const done = await runWith(engineOf(engine().layer), uninstallService({}, host));
    assert.equal(fs.existsSync(SLICE), false);
    assert.equal(fs.existsSync(UNIT), false);
    assert.ok(
      done.lines.some((l) => l.includes('nemia-sessions.slice')),
      done.lines.join('\n'),
    );
    await install({}, host);
    await runWith(engineOf(engine().layer), uninstallService({}, host));
    assert.equal(fs.existsSync(UNIT), false);
  });
});

describe('what a service refusal says by its details: the flag or cause, never its words', () => {
  const idle = () => hostOf({ lease: { kind: 'none' }, unitPid: null }).host;
  const on = (reason: string, field: string) => ({ causes: [{ reason, field }] });

  test('REFUSED: a --timeout that does not read is FieldValueInvalid on timeout', async () => {
    await assert.rejects(
      Effect.runPromise(timeoutGiven({ timeout: 'soon' }, HOME, 'nemia upgrade')),
      refusedDetails('Invalid', on('FieldValueInvalid', 'timeout')),
    );
  });
  test('REFUSED: a public --bind without --public is FieldValueRequired on public', async () => {
    await assert.rejects(install({ bind: '0.0.0.0' }, idle()), refusedDetails('Invalid', on('FieldValueRequired', 'public')));
  });
  test('REFUSED: --public with no --bind is FieldValueInvalid on public', async () => {
    await assert.rejects(install({ public: true }, idle()), refusedDetails('Invalid', on('FieldValueInvalid', 'public')));
  });
  test('REFUSED: a --bind that --env gives again is FieldValueDuplicate on bind', async () => {
    await assert.rejects(
      install({ bind: '0.0.0.0', public: true, env: ['NEMIA_BIND=127.0.0.1'] }, idle()),
      refusedDetails('Invalid', on('FieldValueDuplicate', 'bind')),
    );
  });
  test('REFUSED: a --size other than auto is FieldValueInvalid on size', async () => {
    await assert.rejects(install({ size: 'large' }, idle()), refusedDetails('Invalid', on('FieldValueInvalid', 'size')));
  });
  test('REFUSED: the uninstall of a service that is not installed is NotFound, FieldValueNotFound on name', async () => {
    await assert.rejects(
      runWith(engineOf(engine().layer), uninstallService({ name: 'absent' }, idle())),
      refusedDetails('NotFound', on('FieldValueNotFound', 'name')),
    );
  });
  test('REFUSED: a --take-over of a pid when no daemon ticks is Conflict, NotTicking', async () => {
    await assert.rejects(
      runWith(engineOf(engine().layer), takeOverConfirmed(OLD, idle())),
      refusedDetails('Conflict', { causes: [{ reason: 'NotTicking' }] }),
    );
  });
  test('REFUSED: a --take-over of a pid that is not the holder is Conflict, FieldValueNotFound on take-over', async () => {
    const { host } = hostOf({ lease: lease(OLD), unitPid: null });
    await assert.rejects(
      runWith(engineOf(engine().layer), takeOverConfirmed(NEW, host)),
      refusedDetails('Conflict', on('FieldValueNotFound', 'take-over')),
    );
  });
});
