/**
 * A store served for the tests of the client's own verbs (`get`, `apply`, `explain`), as the moved reads' test serves one
 * (`reads.test.ts`): a scratch store (`test-kit/scratch`, which reaps what runs in it), the api on it started with `--no-tick` on a
 * free port, and the lease the client reads, its `url` alone. The person's credential is put in the store as a daemon's start puts it
 * (`credentialKept`), which `--no-tick` does not run, so `nemia` on it presents the person's token with nothing typed, as on the
 * person's own machine; a test that means a client with none removes `<root>/credential`. `nemia` runs the bin on it, waited on for its
 * end, never for a length of time.
 */
import { execFile, execFileSync, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs';
import path from 'node:path';
import { credentialKeptNow } from 'agent-orchestrator/testing';
import { ambient } from './ambient.ts';
import { scratch } from 'test-kit/scratch';

const CLI = path.join(import.meta.dirname, '..', 'bin', 'nemia.ts');
const API = path.join(import.meta.dirname, '..', '..', 'api');

/**
 * One pass of the run controller over the seeded store (`runStatusesPassed`), in a process of the api's package on the environment `env`:
 * the api these tests serve ticks nothing, and the runs' lists answer from the status records the controller writes.
 * @param env The environment the store's root and its settings are read from.
 */
export const statusPassOver = (env: NodeJS.ProcessEnv) =>
  execFileSync(
    process.execPath,
    [
      '--input-type=module',
      '--eval',
      "import { engine, runStatusesPassed, runWith, builtin, storeConfigLayer } from 'agent-orchestrator'; import { Effect } from 'effect'; const e = engine(process.env); await runWith(e, builtin(Effect.provide(runStatusesPassed(e), storeConfigLayer(process.env))));",
    ],
    { cwd: API, env, stdio: 'pipe' },
  );

/**
 * One pass over the factories being deleted (`factoryDeletionsOnce`), in a process of the api's package on the environment `env`: the
 * api these tests serve runs no sweep, and the client waits for one.
 * @param env The environment the store's root and its settings are read from.
 */
export const deletionPassOver = (env: NodeJS.ProcessEnv) =>
  promisify(execFile)(
    process.execPath,
    [
      '--input-type=module',
      '--eval',
      "import { engine, runWith, builtin, storeConfigLayer } from 'agent-orchestrator'; import { factoryDeletionsOnce } from 'agent-orchestrator/testing'; import { Effect } from 'effect'; await runWith(engine(process.env), builtin(Effect.provide(factoryDeletionsOnce(), storeConfigLayer(process.env))));",
    ],
    { cwd: API, env },
  );

/** How a child ended, and what it said on each stream. */
export type Said = { code: number | null; out: string; err: string };

/** A file written whole, its folder made. */
export const write = (file: string, text: string) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
};

/**
 * A store `seed` fills, served by an api whose environment `more` adds to (`WF_EXPOSED`); `nemia` runs the bin on it, `stdin` its input
 * where given and `as` added to its environment (`WF_SESSION_TOKEN`, another caller's token).
 */
export async function servedStore(prefix: string, seed: (root: string) => void, more: NodeJS.ProcessEnv = {}) {
  const root = scratch(`${prefix}store-`);
  const home = scratch(`${prefix}home-`);
  const env: NodeJS.ProcessEnv = (() => {
    return {
      ...ambient('NEMIA_ON_INSTALLED'),
      WF_ROOT: root,
      AE_ROOT: scratch(`${prefix}engine-`),
      HOME: home,
      WF_MAX_RUNS: '2',
      WF_MAX_CONCURRENT: '2',
      NEMIA_DAEMON_START: 'off',
      ...more,
    };
  })();
  seed(root);
  statusPassOver(env);
  credentialKeptNow(root);
  const child = spawn(process.execPath, ['src/main.ts', '--no-tick'], { cwd: API, env: { ...env, PORT: '0' } });
  let said = '';
  const ended = new Promise<void>((resolve) => child.on('close', () => resolve()));
  const url = await new Promise<string>((resolve, reject) => {
    const look = () => {
      const m = /api listening on (http:\/\/127\.0\.0\.1:\d+)/.exec(said);
      if (m?.[1]) resolve(m[1]);
    };
    child.stdout.on('data', (chunk) => ((said += chunk), look()));
    child.stderr.on('data', (chunk) => ((said += chunk), look()));
    void ended.then(() => reject(new Error(`the api ended before it listened:\n${said}`)));
  });
  write(path.join(root, 'daemon.json'), JSON.stringify({ url }));
  const nemia = (argv: readonly string[], stdin?: string, as: NodeJS.ProcessEnv = {}) => {
    const run = spawn(process.execPath, [CLI, ...argv], { env: { ...env, ...as }, stdio: ['pipe', 'pipe', 'pipe'] });
    let out = '';
    let err = '';
    run.stdout.on('data', (chunk) => (out += chunk));
    run.stderr.on('data', (chunk) => (err += chunk));
    run.stdin.end(stdin ?? '');
    return new Promise((resolve, reject) => {
      run.on('error', reject);
      run.on('close', (code) => resolve({ code, out, err }));
    }) satisfies Promise<Said>;
  };
  const following = (argv: readonly string[]) => {
    const run = spawn(process.execPath, [CLI, ...argv], { env, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    let err = '';
    const waiting: { pattern: RegExp; times: number; resolve: () => void }[] = [];
    const looked = () => {
      const due = waiting.filter((one) => {
        const flags = one.pattern.flags.includes('g') ? one.pattern.flags : `g${one.pattern.flags}`;
        return (out.match(new RegExp(one.pattern.source, flags)) ?? []).length >= one.times;
      });
      for (const one of due) {
        waiting.splice(waiting.indexOf(one), 1);
        one.resolve();
      }
    };
    run.stdout.on('data', (chunk) => ((out += chunk), looked()));
    run.stderr.on('data', (chunk) => (err += chunk));
    const ended = new Promise<Said>((resolve, reject) => {
      run.on('error', reject);
      run.on('close', (code) => resolve({ code, out, err }));
    });
    const seen = (pattern: RegExp, times = 1) =>
      new Promise<void>((resolve) => {
        waiting.push({ pattern, times, resolve });
        looked();
      });
    return { seen, ended, stop: (signal: NodeJS.Signals) => run.kill(signal) };
  };
  const stop = async () => {
    child.kill();
    await ended;
  };
  return { root, home, env, url, nemia, following, stop, said: () => said };
}
