/**
 * A shipped program run as Nemia runs one, by the line its `program.yaml` gives, against an api on loopback: for the files that ask what
 * the built bundle does on the SDK's own loop, where `once.ts` asks its hooks one pass.
 */
import { onTestFinished } from 'vitest';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import type { Gh } from './origin.ts';

type Check = { name: string; verdict: { result: string } | null; condition?: { name: string; status: string | null } };
/** A run as this api serves it. */
export type ServedRun = {
  metadata: { name: string };
  status: { steps: { name: string; status: string; reason?: string; checks: Check[] }[] };
};

/**
 * An api that serves the runs put in it, takes the conditions written of them, and starts each line behind the wall without ending it.
 * @param settings The factory's settings.
 * @param closeout What the current try of a step signed off with.
 */
export async function api(settings: Record<string, unknown>, closeout: Record<string, string>) {
  const runs = new Map<string, ServedRun>();
  const factories = new Map<string, string>();
  const watching = new Map<http.ServerResponse, string | undefined>();
  const heard = new Map<string, () => void>();
  const said = new Set<string>();
  const say = (what: string) => {
    said.add(what);
    heard.get(what)?.();
  };
  const put = (run: ServedRun, factory = factories.get(run.metadata.name) ?? 'mill') => {
    factories.set(run.metadata.name, factory);
    for (const step of run.status.steps) if (step.status === 'checking') step.reason = 'Checking';
    runs.set(run.metadata.name, run);
    for (const [res, of] of watching) if (of === factory) res.write(`data: ${JSON.stringify({ type: 'MODIFIED', object: run })}\n\n`);
  };
  const wrote = (name: string, at: string, condition: string, body: { status: string }) => {
    const run = runs.get(name) ?? assert.fail(name);
    const check = run.status.steps.find((one) => one.name === at)?.checks.find((one) => one.condition?.name === condition);
    if (check?.condition) Object.assign(check.condition, body);
    if (check && body.status === 'True') check.verdict = { result: 'passed' };
    put(run);
    say(`${name} ${condition} ${body.status}`);
  };
  const server = http.createServer((req, res) => {
    const url = new URL(req.url ?? '', 'http://api');
    const parts = url.pathname.split('/').slice(2).map(decodeURIComponent);
    const json = (body: unknown) => res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(body));
    let text = '';
    req.on('data', (chunk) => (text += chunk));
    req.on('end', () => {
      if (req.method === 'PUT') {
        wrote(parts[3] ?? '', parts[5] ?? '', parts[7] ?? '', JSON.parse(text) as { status: string });
        return json({});
      }
      if (parts.at(-1) === 'exec') {
        res.writeHead(200, { 'content-type': 'text/event-stream' }).flushHeaders();
        return say(`${parts[3]} exec`);
      }
      if (url.searchParams.get('watch') === 'true') {
        res.writeHead(200, { 'content-type': 'text/event-stream' }).flushHeaders();
        return watching.set(res, parts[1]);
      }
      if (parts[0] === 'factories') {
        const all = Object.entries(settings).map(([name, value]) => ({ name, type: typeof value, value, default: null }));
        return json({ status: { settings: { settings: all } } });
      }
      if (parts[0] === 'runs') return json({ tries: [{ try: 1, closeout: { output: closeout } }] });
      if (parts.length === 4) return json(runs.get(parts[3] ?? ''));
      return json({
        items: [...runs.values()].filter((run) => factories.get(run.metadata.name) === parts[1]),
        metadata: { resourceVersion: '1' },
      });
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  onTestFinished(() => {
    server.closeAllConnections();
    server.close();
  });
  const until = (what: string) => (said.has(what) ? Promise.resolve() : new Promise<void>((resolve) => heard.set(what, resolve)));
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, put, until };
}

/**
 * Starts a program until the test is done.
 * @param line The line it is run by.
 * @param carried The folder that holds its bundle.
 * @param url The api's address.
 * @param gh The stub `gh` it finds first on its PATH.
 * @param factories The factories it serves.
 */
export const started = (line: string, carried: string, url: string, gh: Gh, factories: readonly string[] = ['mill']) => {
  const dir = scratch('wf-programs-runtime-');
  const told = { generation: 1, factories: factories.map((name) => ({ name, stateDirectory: path.join(dir, 'state', name) })) };
  for (const { stateDirectory } of told.factories) fs.mkdirSync(stateDirectory, { recursive: true });
  fs.writeFileSync(path.join(dir, 'factories.json'), JSON.stringify(told));
  const child = spawn('/bin/sh', ['-c', `exec ${line}`], {
    cwd: scratch('wf-programs-cwd-'),
    env: {
      PATH: `${gh.bin}${path.delimiter}${process.env.PATH ?? ''}`,
      HOME: gh.bin,
      GIT_CONFIG_GLOBAL: '/dev/null',
      GIT_CONFIG_NOSYSTEM: '1',
      GIT_AUTHOR_NAME: 't',
      GIT_AUTHOR_EMAIL: 't@t',
      GIT_COMMITTER_NAME: 't',
      GIT_COMMITTER_EMAIL: 't@t',
      WF_CARRIED_FILES: carried,
      NEMIA_SERVER: url,
      WF_SESSION_TOKEN: 't',
      RUNTIME_DIRECTORY: dir,
      ...gh.env(),
    },
    stdio: 'ignore',
  });
  onTestFinished(() => void child.kill('SIGKILL'));
};
