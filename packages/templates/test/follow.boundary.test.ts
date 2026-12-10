/**
 * How sdlc's two long-running programs follow the factory's runs (`sdlc/carried/follow.ts`, read by `land.ts` and `ci-watch.ts`): each
 * spawned whole, with no `--once`, against a stub `nemia` first on the PATH whose `get runs --watch` is what each case varies. The stub
 * records each start of the watch and each pass's read of the runs in logs a case waits on, by `fs.watch`, never by a sleep.
 *
 * The pure decisions of when a pass begins and what a woken one reads are proved by `contracts/pace.contract.ts`; here is only that the
 * programs hold the clock and the child as it says: a line wakes a pass before the backstop, a quiet watch leaves the backstop alone, and
 * a watch that is refused or ended is started again without the passes stopping; and that a woken pass of `ci-watch.ts` reads GitHub
 * only for a condition nothing is written for yet; and that the watch is narrowed to the runs not finished, as the passes read them
 * (`--field-selector status.state!=finished`, in the first case's log of the watch's argv). A second start of the watch marks the end of
 * the woken pass, which comes before it.
 *
 * Its subject is a spawned program and its child: a boundary file.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { ghIn, gitIn, type Rule } from './origin.ts';

const CARRIED = path.join(import.meta.dirname, '..', 'sdlc', 'carried');

/**
 * The stub `nemia`: a `get … --watch` (the programs' is `get runs <scope> --field-selector status.state!=finished --watch`) is logged, its
 * whole argv, in `watch.log` and acts as `NEMIA_WATCH` says (`line`: one line, then alive and silent; `quiet`: alive and silent;
 * `refused`: the refusal of an old release, exit 2; `ended`: one line, exit 3); any other `get` is a pass's read, logged in
 * `passes.log` and answered with `NEMIA_RUNS`; any other verb is logged in `conditions.log`.
 */
const NEMIA = `#!${process.execPath}
const fs = require('node:fs');
const path = require('node:path');
const argv = process.argv.slice(2);
const log = (name, line) => fs.appendFileSync(path.join(process.env.NEMIA_DIR, name), line + '\\n');
if (argv[0] === 'get' && argv.includes('--watch')) {
  log('watch.log', JSON.stringify(argv));
  const mode = process.env.NEMIA_WATCH;
  if (mode === 'refused') {
    process.stderr.write('nemia get: --watch is no option of get\\n');
    process.exit(2);
  }
  if (mode === 'line' || mode === 'ended') process.stdout.write('runs/r-1\\n');
  if (mode === 'ended') process.exit(3);
  setInterval(() => {}, 1000);
} else if (argv[0] === 'get') {
  log('passes.log', JSON.stringify(argv));
  process.stdout.write(process.env.NEMIA_RUNS ?? '{"items":[]}');
} else {
  log('conditions.log', JSON.stringify(argv));
}
`;

/** The two programs, each with the flags that start it and the variable that sets its backstop. */
const PROGRAMS = [
  { name: 'land.ts', flags: ['--github', 'false'], backstop: 'WF_LAND_SECONDS' },
  { name: 'ci-watch.ts', flags: ['--check', 'ci', '--wait-on-ci', 'false'], backstop: 'WF_CI_WATCH_SECONDS' },
] as const;

/** How many lines `file` holds. */
const lines = (file: string) => (fs.existsSync(file) ? fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).length : 0);

/** What a case sees of a running program. */
type Seen = {
  err: () => string;
  reaches: (log: string, count: number) => Promise<void>;
  count: (log: string) => number;
  first: (log: string) => string;
};

/**
 * A program started without `--once` in a scratch folder, its group stopped at the end of `during`, which waits until a log holds a
 * count of lines (`reaches`), bounded by the test's own timeout.
 */
async function following(
  program: (typeof PROGRAMS)[number],
  env: Record<string, string>,
  during: (seen: Seen) => Promise<void>,
  bin?: string,
) {
  const dir = bin ?? scratch('wf-follow-bin-');
  fs.writeFileSync(path.join(dir, 'nemia'), NEMIA, { mode: 0o755 });
  const child = spawn(process.execPath, [path.join(CARRIED, program.name), ...program.flags], {
    cwd: scratch('wf-follow-cwd-'),
    detached: true,
    stdio: ['ignore', 'ignore', 'pipe'],
    env: {
      PATH: `${dir}${path.delimiter}${process.env.PATH ?? ''}`,
      HOME: dir,
      NEMIA_DIR: dir,
      GIT_CONFIG_GLOBAL: '/dev/null',
      GIT_CONFIG_NOSYSTEM: '1',
      ...env,
    },
  });
  let said = '';
  child.stderr.on('data', (chunk) => (said += String(chunk)));
  const reaches = (log: string, count: number) =>
    new Promise<void>((resolve) => {
      const file = path.join(dir, log);
      const check = () => {
        if (lines(file) >= count) {
          watcher.close();
          resolve();
        }
      };
      const watcher = fs.watch(dir, check);
      check();
    });
  try {
    await during({
      err: () => said,
      reaches,
      count: (log) => lines(path.join(dir, log)),
      first: (log) => fs.readFileSync(path.join(dir, log), 'utf8').split('\n')[0] ?? '',
    });
  } finally {
    if (child.pid !== undefined) process.kill(-child.pid, 'SIGKILL');
  }
}

test.each(PROGRAMS)('$name: a line of the watch makes a second pass long before its backstop, with one watch started', async (program) => {
  await following(program, { NEMIA_WATCH: 'line', [program.backstop]: '600' }, async ({ reaches, count, first }) => {
    await reaches('passes.log', 2);
    assert.equal(count('watch.log'), 1);
    const argv: string[] = JSON.parse(first('watch.log'));
    assert.equal(argv[argv.indexOf('--field-selector') + 1], 'status.state!=finished');
  });
});

test.each(PROGRAMS)('$name: a watch that says nothing leaves the passes to the backstop, and is not started again', async (program) => {
  await following(program, { NEMIA_WATCH: 'quiet', [program.backstop]: '1' }, async ({ reaches, count }) => {
    await reaches('passes.log', 3);
    assert.equal(count('watch.log'), 1);
  });
});

test.each(PROGRAMS)('$name: a watch the installed nemia refuses is started again, and the passes go on', async (program) => {
  await following(program, { NEMIA_WATCH: 'refused', [program.backstop]: '1' }, async ({ reaches, err }) => {
    await reaches('passes.log', 3);
    await reaches('watch.log', 2);
    assert.match(err(), /the watch of the runs ended/);
  });
});

test.each(PROGRAMS)(
  '$name: a watch that ends after a line is started again at the next wait, and the program keeps running',
  async (program) => {
    await following(program, { NEMIA_WATCH: 'ended', [program.backstop]: '600' }, async ({ reaches, err }) => {
      await reaches('passes.log', 2);
      await reaches('watch.log', 2);
      assert.match(err(), /the watch of the runs ended/);
    });
  },
);

/** The runs of the factory: `r-1`, whose implement step waits on `ci`, written `status`, on the result branch of a scratch repository. */
function waitingOn(status: 'Unknown' | null) {
  const repo = scratch('wf-follow-repo-');
  gitIn(repo, 'init', '-q', '-b', 'wf/r-1/run');
  fs.writeFileSync(path.join(repo, 'a.ts'), 'export const a = 1;\n');
  gitIn(repo, 'add', '-A');
  gitIn(repo, 'commit', '-qm', 'work');
  const implement = {
    name: 'implement',
    status: 'checking',
    workspace: repo,
    branch: 'wf/r-1/run',
    current: { try: 1 },
    check: null,
    checks: [
      { name: 'push', verdict: { result: 'passed' } },
      { name: 'ci', verdict: { result: 'running' }, condition: { name: 'ci', try: 1, status, message: status ? 'waiting' : null } },
    ],
  };
  return JSON.stringify({ items: [{ metadata: { name: 'r-1' }, status: { steps: [implement] } }] });
}

test.each([
  ['Unknown', 1],
  [null, 2],
] as const)('ci-watch.ts: with ci written %s, GitHub is read %d time(s) across a full pass and a woken one', async (status, reads) => {
  const bin = scratch('wf-follow-bin-');
  const gh = ghIn(bin, [{ when: 'pr list', out: '[]' } satisfies Rule]);
  await following(
    PROGRAMS[1],
    { NEMIA_WATCH: 'ended', WF_CI_WATCH_SECONDS: '600', NEMIA_RUNS: waitingOn(status), ...gh.env() },
    async ({ reaches }) => {
      await reaches('passes.log', 2);
      await reaches('watch.log', 2);
      assert.equal(gh.calls().filter((call) => call.argv.join(' ').includes('pr list')).length, reads);
    },
    bin,
  );
});
