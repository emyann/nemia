/**
 * How sdlc's two long-running programs follow the factory's runs (`sdlc/carried/follow.ts`, read by `land.ts` and `ci-watch.ts`): each
 * spawned whole, with no `--once`, against a stub api (a local HTTP server of this file, handed as `NEMIA_SERVER`, since the program is a
 * child process, where MSW reaches nothing) whose watch of the runs is what each case varies, and a stub `nemia` first on the PATH for
 * the passes' reads and the conditions. Each watch request the stub api gets, and each pass's read of the runs, is logged in a file a case
 * waits on, by `fs.watch`, never by a sleep.
 *
 * The pure decisions of when a pass begins, which frames wake one and what a woken pass reads are proved by `contracts/pace.contract.ts`;
 * here is only that the programs hold the clock and the stream as it says: a frame wakes a pass before the backstop, a BOOKMARK wakes
 * none, a quiet watch leaves the backstop alone, a watch that is refused or ended is opened again without the passes stopping, with no
 * `NEMIA_SERVER` none is opened and the program says so, and no `nemia … --watch` child is ever spawned; that a woken pass of
 * `ci-watch.ts` reads GitHub only for a condition nothing is written for yet; and that the watch asks the factory's unfinished runs
 * with the session's token. A second open of the watch marks the end of the woken pass, which comes before it.
 *
 * Its subject is a spawned program and its stream: a boundary file.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { ghIn, gitIn, type Rule } from './origin.ts';
import { GITHUB_CARRIED } from './template.ts';

const CARRIED = GITHUB_CARRIED;

/**
 * The stub `nemia`: a `get` is a pass's read, logged in `passes.log` and answered with `NEMIA_RUNS`; any other verb is logged in
 * `conditions.log`; a `--watch` anywhere is logged in `stale.log`, which stays empty, since no program spawns a watch child.
 */
const NEMIA = `#!${process.execPath}
const fs = require('node:fs');
const path = require('node:path');
const argv = process.argv.slice(2);
const log = (name, line) => fs.appendFileSync(path.join(process.env.NEMIA_DIR, name), line + '\\n');
if (argv.includes('--watch')) log('stale.log', JSON.stringify(argv));
if (argv[0] === 'get') {
  log('passes.log', JSON.stringify(argv));
  process.stdout.write(process.env.NEMIA_RUNS ?? '{"items":[]}');
} else {
  log('conditions.log', JSON.stringify(argv));
}
`;

/**
 * How the stub api answers the watch: `line` one ADDED frame then open and silent; `bookmark` BOOKMARKs only, open; `quiet` open and
 * silent; `refused` 404; `ended` one ADDED frame, then closed.
 */
type Watch = 'line' | 'bookmark' | 'quiet' | 'refused' | 'ended';

/** The stub api on a free local port, logging each watch request (url, authorization) in `watch.log` of `dir`; closed by the caller. */
async function stubApi(dir: string, mode: Watch) {
  const open = new Set<http.ServerResponse>();
  const server = http.createServer((req, res) => {
    fs.appendFileSync(
      path.join(dir, 'watch.log'),
      JSON.stringify({ url: req.url, authorization: req.headers.authorization, accept: req.headers.accept }) + '\n',
    );
    if (mode === 'refused') {
      res.writeHead(404, { 'content-type': 'application/json' });
      res.end('{"kind":"Status","status":"Failure","code":404}');
      return;
    }
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    if (mode === 'line' || mode === 'ended') res.write('event: ADDED\ndata: {"type":"ADDED","object":{}}\n\n');
    if (mode === 'bookmark') res.write('event: BOOKMARK\ndata: {"type":"BOOKMARK","object":{}}\n\n');
    if (mode === 'ended') res.end();
    else open.add(res);
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  const url = typeof address === 'object' && address ? `http://127.0.0.1:${address.port}` : '';
  return {
    url,
    close: () => {
      for (const res of open) res.destroy();
      server.closeAllConnections();
      server.close();
    },
  };
}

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
  noWatchChild: () => void;
};

/**
 * A program started without `--once` in a scratch folder, its group stopped at the end of `during`, which waits until a log holds a
 * count of lines (`reaches`), bounded by the test's own timeout.
 */
async function following(
  program: (typeof PROGRAMS)[number],
  env: Record<string, string>,
  during: (seen: Seen) => Promise<void>,
  { bin, watch = 'quiet', served = true, server }: { bin?: string; watch?: Watch; served?: boolean; server?: string } = {},
) {
  const dir = bin ?? scratch('wf-follow-bin-');
  const api = await stubApi(dir, watch);
  fs.writeFileSync(path.join(dir, 'nemia'), NEMIA, { mode: 0o755 });
  const child = spawn(process.execPath, [path.join(CARRIED, program.name), ...program.flags], {
    cwd: scratch('wf-follow-cwd-'),
    detached: true,
    stdio: ['ignore', 'ignore', 'pipe'],
    env: {
      PATH: `${dir}${path.delimiter}${process.env.PATH ?? ''}`,
      HOME: dir,
      NEMIA_DIR: dir,
      ...(served ? { NEMIA_SERVER: server ?? api.url } : {}),
      WF_SESSION_TOKEN: 'tok-1',
      WF_FACTORY: 'mill',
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
      noWatchChild: () => assert.equal(lines(path.join(dir, 'stale.log')), 0, 'no nemia … --watch child is spawned'),
      first: (log) => fs.readFileSync(path.join(dir, log), 'utf8').split('\n')[0] ?? '',
    });
  } finally {
    if (child.pid !== undefined) process.kill(-child.pid, 'SIGKILL');
    api.close();
  }
}

test.each(PROGRAMS)('$name: a frame of the watch makes a second pass long before its backstop, with one watch opened', async (program) => {
  await following(
    program,
    { [program.backstop]: '600' },
    async ({ reaches, count, first, noWatchChild }) => {
      await reaches('passes.log', 2);
      assert.equal(count('watch.log'), 1);
      const asked: { url: string; authorization: string } = JSON.parse(first('watch.log'));
      const url = new URL(asked.url, 'http://x');
      assert.equal(url.pathname, '/api/namespaces/mill/runs');
      assert.equal(url.searchParams.get('watch'), 'true');
      assert.equal(url.searchParams.get('fieldSelector'), 'status.state!=finished');
      assert.equal(asked.authorization, 'Bearer tok-1');
      noWatchChild();
    },
    { watch: 'line' },
  );
});

test.each(PROGRAMS)('$name: a watch that says nothing leaves the passes to the backstop, and is not opened again', async (program) => {
  await following(
    program,
    { [program.backstop]: '1' },
    async ({ reaches, count }) => {
      await reaches('passes.log', 3);
      assert.equal(count('watch.log'), 1);
    },
    { watch: 'quiet' },
  );
});

test.each(PROGRAMS)('$name: a watch the api refuses is opened again, and the passes go on', async (program) => {
  await following(
    program,
    { [program.backstop]: '1' },
    async ({ reaches, err }) => {
      await reaches('passes.log', 3);
      await reaches('watch.log', 2);
      assert.match(err(), /the watch of the runs ended/);
    },
    { watch: 'refused' },
  );
});

test.each(PROGRAMS)(
  '$name: a watch that ends after a frame is opened again at the next wait, and the program keeps running',
  async (program) => {
    await following(
      program,
      { [program.backstop]: '600' },
      async ({ reaches, err }) => {
        await reaches('passes.log', 2);
        await reaches('watch.log', 2);
        assert.match(err(), /the watch of the runs ended/);
      },
      { watch: 'ended' },
    );
  },
);

test.each(PROGRAMS)('$name: an api nothing listens at is tried again, its cause said, and the passes go on', async (program) => {
  const closed = http.createServer();
  await new Promise<void>((resolve) => closed.listen(0, '127.0.0.1', resolve));
  const address = closed.address();
  const server = `http://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}`;
  await new Promise<void>((resolve) => closed.close(() => resolve()));
  await following(
    program,
    { [program.backstop]: '1' },
    async ({ reaches, count, err }) => {
      await reaches('passes.log', 3);
      assert.match(err(), /ECONNREFUSED/);
      assert.equal(count('watch.log'), 0);
    },
    { server },
  );
});

test.each(PROGRAMS)('$name: with no NEMIA_SERVER no watch is opened, the passes go on every backstop, and it says so', async (program) => {
  await following(
    program,
    { [program.backstop]: '1' },
    async ({ reaches, count, err }) => {
      await reaches('passes.log', 3);
      assert.equal(count('watch.log'), 0);
      assert.match(err(), /NEMIA_SERVER/);
    },
    { watch: 'line', served: false },
  );
});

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
    { WF_CI_WATCH_SECONDS: '600', NEMIA_RUNS: waitingOn(status), ...gh.env() },
    async ({ reaches }) => {
      await reaches('passes.log', 2);
      await reaches('watch.log', 2);
      assert.equal(gh.calls().filter((call) => call.argv.join(' ').includes('pr list')).length, reads);
    },
    { bin, watch: 'ended' },
  );
});

test("ci-watch.ts: a watch of BOOKMARKs alone wakes no pass: the second pass is the backstop's, a full one that reads GitHub again", async () => {
  const bin = scratch('wf-follow-bin-');
  const gh = ghIn(bin, [{ when: 'pr list', out: '[]' } satisfies Rule]);
  await following(
    PROGRAMS[1],
    { WF_CI_WATCH_SECONDS: '6', NEMIA_RUNS: waitingOn('Unknown'), ...gh.env() },
    async ({ reaches }) => {
      await reaches('passes.log', 3);
      assert.equal(
        gh.calls().filter((call) => call.argv.join(' ').includes('pr list')).length,
        2,
        'a pass the BOOKMARK woke, at the floor of 5 s, would leave a wait on GitHub to the backstop and read it once',
      );
    },
    { bin, watch: 'bookmark' },
  );
});
