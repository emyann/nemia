/**
 * What the factories' programs hold at rest, by how many factories there are:
 * `node tools/store-measure/programs.ts [--counts 1,4,8] [--rest <s>] [--json <file>] [--compare <programs.json>]`. For each count it
 * makes a throwaway store in a temp folder, starts the api's own process on it with its daemon, files so many factories on sdlc with the
 * add-on `local-landing` through the api, waits until each says its programs run, leaves them `--rest` seconds (30 by default) and reads
 * the resident memory of each process that works in the store but the daemon's: for each program's task, the runtime's worker, the shell
 * of its line and the program. It copies no store and starts no session; what it started is killed and the folder removed. `pss` counts a
 * page several processes map once among them, `resident` once for each, as `ps` does. Exit 2 for what it cannot be called with, 1 where
 * the programs do not come up, 0 otherwise.
 */
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { parseArgs } from 'node:util';
import { childEnvOf, leftoverPids, leftoversKilled } from './daemon.ts';
import { type App, getJson, seatedOn } from './report.ts';
import { residentOf } from './smaps.ts';

/** The api's process, which holds the daemon. */
const API = path.join(import.meta.dirname, '../../apps/api');

/** The longest the programs of the factories may take to run, in ms. */
const UP_MS = 180_000;

/** What the programs of so many factories hold at rest. */
export type ProgramsHeld = { factories: number; programs: number; processes: number; residentMb: number; pssMb: number };

/** The memory of `pid`, or undefined where it ended. */
const heldBy = (pid: number) => {
  try {
    const text = fs.readFileSync(`/proc/${pid}/smaps`, 'utf8');
    const pssKb = [...text.matchAll(/^Pss:\s+(\d+) kB/gm)].reduce((sum, [, kb]) => sum + Number(kb), 0);
    return { residentMb: residentOf(text).totalMb, pssMb: pssKb / 1000 };
  } catch {
    return undefined;
  }
};

/** The api over the store at `root`, its daemon ticking: how it is called, and its process. */
const serving = async (root: string) => {
  const orch = await import('agent-orchestrator');
  const env = { ...childEnvOf(root, [...orch.SESSION_VARIABLES, ...orch.SERVING_VARIABLES]), PORT: '0', HKB_REPO: root };
  const token = await seatedOn(path.join(root, 'wf'));
  const child = spawn(process.execPath, ['src/main.ts'], { cwd: API, env, stdio: ['ignore', 'pipe', 'pipe'] });
  let said = '';
  for (const stream of [child.stdout, child.stderr]) stream.on('data', (chunk: Buffer) => (said = (said + chunk.toString()).slice(-4000)));
  const by = Date.now() + UP_MS;
  let at: string | undefined;
  while (at === undefined) {
    at = /api listening on (http:\S+)/.exec(said)?.[1];
    if (child.exitCode !== null || Date.now() > by) throw new Error(`the api did not start on the throwaway store: ${said}`);
    await sleep(100);
  }
  const app = { request: (url: string, init?: RequestInit) => fetch(`${at}${url}`, init) } as unknown as App;
  return { app, token, pid: child.pid ?? 0, said: () => said };
};

/** Files the factory `name` on a folder of its own, through the api. */
const filed = async ({ app, token }: Awaited<ReturnType<typeof serving>>, root: string, name: string) => {
  const volume = path.join(root, 'volumes', name);
  fs.mkdirSync(volume, { recursive: true });
  execFileSync('git', ['init', '-qb', 'main'], { cwd: volume });
  const answered = await app.request('/api/factories', {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ name, template: { name: 'sdlc' }, volumes: [`${volume}:rw`], addOns: [{ name: 'local-landing' }] }),
  });
  if (!answered.ok) throw new Error(`filing the factory ${name} answered ${answered.status}: ${(await answered.text()).slice(0, 600)}`);
};

/** How many programs the factories `names` have, once each of them runs. */
const running = async (served: Awaited<ReturnType<typeof serving>>, names: readonly string[]) => {
  const by = Date.now() + UP_MS;
  for (;;) {
    const lists = await Promise.all(names.map((name) => getJson(served.app, `/api/namespaces/${name}/programs`, served.token)));
    const programs = lists.map((list) => (list as { items: { status?: { phase: string; message?: string } }[] }).items);
    if (programs.every((own) => own.length > 0 && own.every(({ status }) => status?.phase === 'Running'))) return programs.flat().length;
    if (Date.now() > by)
      throw new Error(`the programs do not all run: ${JSON.stringify(programs.flat().map((p) => p.status))}\n${served.said()}`);
    await sleep(500);
  }
};

/** What the programs of `count` factories hold after `restMs` at rest, on a throwaway store of its own. */
const measured = async (count: number, restMs: number) => {
  const root = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'store-measure-programs-'));
  let api = 0;
  try {
    const served = await serving(root);
    api = served.pid;
    const names = Array.from({ length: count }, (_, i) => `measured-${i + 1}`);
    for (const name of names) await filed(served, root, name);
    const programs = await running(served, names);
    await sleep(restMs);
    const held = leftoverPids(root).flatMap((pid) => (pid === api ? [] : (heldBy(pid) ?? [])));
    const sum = (of: 'residentMb' | 'pssMb') => Math.round(held.reduce((all, one) => all + one[of], 0));
    return {
      factories: count,
      programs,
      processes: held.length,
      residentMb: sum('residentMb'),
      pssMb: sum('pssMb'),
    } satisfies ProgramsHeld;
  } finally {
    if (api > 0) process.kill(api, 'SIGKILL');
    leftoversKilled(root);
    await sleep(500);
    fs.rmSync(root, { recursive: true, force: true, maxRetries: 5 });
  }
};

/**
 * The measures as a table, beside earlier ones where given.
 * @param held What each count of factories holds now.
 * @param before Earlier measures, each figure of the same count then written `before → now`.
 */
export const programsRendered = (held: readonly ProgramsHeld[], before: readonly ProgramsHeld[] = []) => {
  const rows = held.map((now) => {
    const was = before.find((one) => one.factories === now.factories);
    const figure = (of: 'processes' | 'residentMb' | 'pssMb') => (was === undefined ? `${now[of]}` : `${was[of]} → ${now[of]}`);
    return `| ${now.factories} | ${now.programs} | ${figure('processes')} | ${figure('residentMb')} | ${figure('pssMb')} |`;
  });
  return ['| factories | programs | processes | resident MB | pss MB |', '|---|---|---|---|---|', ...rows].join('\n');
};

/**
 * Run the command on `args`: the exit code.
 * @param args The command's arguments.
 */
export async function main(args: readonly string[]) {
  const usage = 'usage: node tools/store-measure/programs.ts [--counts 1,4,8] [--rest <s>] [--json <file>] [--compare <programs.json>]';
  const options = { counts: { type: 'string' }, rest: { type: 'string' }, json: { type: 'string' }, compare: { type: 'string' } } as const;
  let given: { counts?: string; rest?: string; json?: string; compare?: string };
  try {
    given = parseArgs({ args: [...args], options }).values;
  } catch (err) {
    process.stderr.write(`store-measure programs: ${(err as Error).message}. ${usage}\n`);
    return 2;
  }
  const counts = (given.counts ?? '1,4,8').split(',').map(Number);
  const rest = Number(given.rest ?? 30);
  if (!counts.every((n) => Number.isInteger(n) && n > 0) || !(rest >= 0)) {
    process.stderr.write(`store-measure programs: --counts is whole numbers from 1, --rest is seconds. ${usage}\n`);
    return 2;
  }
  const before = given.compare === undefined ? [] : (JSON.parse(fs.readFileSync(given.compare, 'utf8')) as ProgramsHeld[]);
  const held: ProgramsHeld[] = [];
  for (const count of counts) held.push(await measured(count, rest * 1000));
  if (given.json !== undefined) fs.writeFileSync(given.json, `${JSON.stringify(held, null, 2)}\n`);
  process.stdout.write(`${programsRendered(held, before)}\n`);
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename) process.exit(await main(process.argv.slice(2)));
