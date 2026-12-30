/**
 * The landing add-ons' programs as they ship: each bundle is the one its sources build (`npm run programs`), and the bundle `github`,
 * run as Nemia runs a program against an api on loopback, pushes a run and reads its CI while a command of another run, in the same
 * repository, does not end. What each hook judges is the other files'. Its subject is spawned programs: a boundary file.
 */
import { onTestFinished, test } from 'vitest';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import yaml from 'js-yaml';
import { scratch } from 'test-kit/scratch';
import { SETTINGS } from './hooks.ts';
import { BASE_RULE, DERIVED, listed, resultOf, served, world } from './land.ts';
import { CI_URL, ghIn, gitIn, tip } from './origin.ts';
import { ADD_ONS, TEMPLATES } from './template.ts';

const SDK = path.join(TEMPLATES, '..', 'sdk', 'bin', 'nemia-sdk.ts');

test.each([
  ['github/github.ts', 'github'],
  ['local-landing/land.ts', 'local-landing'],
])('the program the add-on ships is the one %s builds', (source, addOn) => {
  const line = [SDK, 'build', path.join('programs', source), '--to', path.join('add-ons', addOn), '--check'];
  const ran = spawnSync(process.execPath, line, { cwd: TEMPLATES, encoding: 'utf8' });
  assert.equal(ran.status, 0, `${ran.stdout}${ran.stderr}: type npm run programs in packages/templates`);
});

type Check = { name: string; verdict: { result: string } | null; condition?: { name: string; status: string | null } };
type ServedRun = { metadata: { name: string }; status: { steps: { name: string; status: string; reason?: string; checks: Check[] }[] } };

/** An api that serves the runs put in it, takes the conditions written of them, and starts each line behind the wall without ending it. */
async function api(settings: Record<string, string | boolean>) {
  const runs = new Map<string, ServedRun>();
  const watching = new Set<http.ServerResponse>();
  const heard = new Map<string, () => void>();
  const said = new Set<string>();
  const say = (what: string) => {
    said.add(what);
    heard.get(what)?.();
  };
  const put = (run: ServedRun) => {
    for (const step of run.status.steps) if (step.status === 'checking') step.reason = 'Checking';
    runs.set(run.metadata.name, run);
    for (const res of watching) res.write(`data: ${JSON.stringify({ type: 'MODIFIED', object: run })}\n\n`);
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
        return watching.add(res);
      }
      if (parts[0] === 'factories') {
        const all = Object.entries(settings).map(([name, value]) => ({ name, type: typeof value, value, default: null }));
        return json({ status: { settings: { settings: all } } });
      }
      if (parts[0] === 'runs') return json({ tries: [{ try: 1, closeout: { output: TOLD } }] });
      if (parts.length === 4) return json(runs.get(parts[3] ?? ''));
      return json({ items: [...runs.values()], metadata: { resourceVersion: '1' } });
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

/** What the implement step of the second run signs off with. */
const TOLD = { title: 'Cache the entries', description: 'It keeps them.' };

test("a command of one run that does not end holds up no other run's push or CI, in one repository", async () => {
  const w = world('derived', ['r-1', 'r-2']);
  const [first, second] = [w.runs['r-1'], w.runs['r-2']];
  gitIn(second.run, 'commit', '-q', '--allow-empty', '-m', 'a round');
  const head = gitIn(second.run, 'rev-parse', 'HEAD').trim();
  const green = [{ name: 'ci', detailsUrl: CI_URL, status: 'COMPLETED', conclusion: 'SUCCESS' }];
  const bin = scratch('wf-programs-bin-');
  const pull = listed('r-2', head, 'MERGEABLE', {
    number: 8,
    title: TOLD.title,
    body: TOLD.description,
    labels: [],
    statusCheckRollup: green,
  });
  const gh = ghIn(bin, [
    { when: 'auth status' },
    BASE_RULE,
    { when: 'pr list --state all', out: JSON.stringify([listed('r-1', first.tip), pull]) },
    { when: `--head ${resultOf('r-1')}`, out: JSON.stringify([listed('r-1', first.tip)]) },
    { when: `--head ${resultOf('r-2')}`, out: JSON.stringify([pull]) },
    {
      when: 'api graphql',
      out: JSON.stringify({ data: { repository: { pullRequest: { mergeQueue: null, timelineItems: { nodes: [] } } } } }),
    },
  ]);
  const { url, put, until } = await api({ ...SETTINGS, landingRefresh: 'sleep 600', landingDerives: DERIVED });
  const program = yaml.load(fs.readFileSync(path.join(ADD_ONS, 'github', 'programs', 'github', 'program.yaml'), 'utf8')) as {
    spec: { run: string };
  };
  const child = spawn('/bin/sh', ['-c', `exec ${program.spec.run}`], {
    cwd: scratch('wf-programs-cwd-'),
    env: {
      PATH: `${bin}${path.delimiter}${process.env.PATH ?? ''}`,
      HOME: bin,
      GIT_CONFIG_GLOBAL: '/dev/null',
      GIT_CONFIG_NOSYSTEM: '1',
      GIT_AUTHOR_NAME: 't',
      GIT_AUTHOR_EMAIL: 't@t',
      GIT_COMMITTER_NAME: 't',
      GIT_COMMITTER_EMAIL: 't@t',
      WF_CARRIED_FILES: path.join(ADD_ONS, 'github', 'carried'),
      NEMIA_SERVER: url,
      WF_FACTORY: 'mill',
      WF_SESSION_TOKEN: 't',
      STATE_DIRECTORY: scratch('wf-programs-state-'),
      ...gh.env(),
    },
    stdio: 'ignore',
  });
  onTestFinished(() => void child.kill('SIGKILL'));
  put(served('r-1', { repo: w.repo, workspace: first.run, startedAt: '2026-11-27T10:00:00Z' }) as unknown as ServedRun);
  await until('r-1 exec');
  put({
    metadata: { name: 'r-2' },
    spec: { repo: w.repo, branch: 'main', brief: 'Cache.' },
    status: {
      startedAt: '2026-11-27T10:01:00Z',
      steps: [
        {
          name: 'implement',
          status: 'checking',
          workspace: second.run,
          branch: resultOf('r-2'),
          current: { try: 1 },
          check: null,
          checks: ['pushed', 'ci'].map((name) => ({ name, verdict: null, condition: { name, try: 1, status: null } })),
        },
      ],
    },
  } as unknown as ServedRun);
  await until('r-2 pushed True');
  await until('r-2 ci True');
  assert.equal(tip(w.bare, resultOf('r-2')), head);
  assert.equal(tip(w.bare, resultOf('r-1')), first.tip, "the first run's refresh is still being made");
});
