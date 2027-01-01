/**
 * A run whose labels match none of the factory's rules, from the refusal to its repair, on a throwaway store: the program
 * `github`, one pass at a time (`hooks.ts`), over a run the real api serves, what it writes given to the real client, the api's passes
 * `nemia tick`. The step's
 * session is a fake Claude Code the SDK spawns (`AE_CLAUDE_EXECUTABLE`), which signs off with a title and a description, and `gh` is the
 * stub of `test/origin.ts`; the push goes to a bare repository.
 *
 * The program writes `pushed` False with the whole reason and one fix; `nemia decide` prints its two commands, the label before the
 * recheck; both typed, the next pass pushes the branch and writes `pushed` True. Its subject is spawned programs: a boundary file.
 */
import { afterAll, test } from 'vitest';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import type { Run } from 'objects';
import { credentialKeptNow, plantFactory } from 'agent-orchestrator/testing';
import { scratch } from 'test-kit/scratch';
import { asked } from './github.ts';
import { ruleOf, settable } from '../programs/github/label-rules.ts';
import { GITHUB, SETTINGS, passOf } from './hooks.ts';
import { type Rule, bareOrigin, ghIn, gitIn, listed, tip } from './origin.ts';
import { storeEnv, TEMPLATES } from './template.ts';

const APPS = path.join(TEMPLATES, '..', '..', 'apps');

/** What the session signs off with. */
const TOLD = { title: 'Cache the entries', description: 'It keeps them.' };
const CLOSEOUT = { apiVersion: 'nemia/v1', outcome: 'done', summary: 'built', body: null, artifacts: [], needs: null, ...TOLD };

/** The rules of the factory, over two keys, neither with the value the run is labelled by. */
const LABELS = 'work=fix:fix work=cleanup:internal area=docs:docs';

/** The fake Claude Code: signed in, an empty success to each control request, and `CLOSEOUT` to the first message. */
const CLAUDE = `#!${process.execPath}
if (process.argv[2] === 'auth') {
  process.stdout.write('{"loggedIn":true}\\n');
  process.exit(0);
}
const print = (line) => process.stdout.write(JSON.stringify(line) + '\\n');
const session_id = require('node:crypto').randomUUID();
const input = require('node:readline').createInterface({ input: process.stdin });
let started = false;
input.on('close', () => process.exit(0));
input.on('line', (text) => {
  const line = JSON.parse(text);
  if (line.type === 'control_request') {
    print({ type: 'control_response', response: { subtype: 'success', request_id: line.request_id, response: { settings_applied: true } } });
  } else if (line.type === 'user' && !started) {
    started = true;
    print({ type: 'system', subtype: 'init', session_id, cwd: process.cwd(), tools: [], model: 'fake' });
    print({ type: 'result', subtype: 'success', is_error: false, result: '', session_id, num_turns: 1, total_cost_usd: 0, structured_output: ${JSON.stringify(CLOSEOUT)} });
  }
});
`;

/** The repository the run works on, its base `main` pushed to a bare `origin`. */
const REPO = scratch('wf-landing-fixes-repo-');
gitIn(REPO, 'init', '-q', '-b', 'main');
fs.writeFileSync(path.join(REPO, 'a.ts'), 'export const a = 1;\n');
gitIn(REPO, 'add', '-A');
gitIn(REPO, 'commit', '-qm', 'base');
const BARE = bareOrigin(REPO);
gitIn(REPO, 'push', '-q', 'origin', 'main');

/** The factory's record. */
const ACME = JSON.stringify({
  volumes: [{ path: REPO, readOnly: false }],
  template: { source: '/t/team', version: '0.1.0', params: {} },
});

/** The files of a factory of one workflow, one step whose check waits on `pushed`. */
const FILES = {
  'factories/acme/tree/factory.json': JSON.stringify({ workflows: ['builds'], hires: {} }),
  'factories/acme/tree/workflows/builds/WORKFLOW.md': '---\ndescription: A test workflow.\n---\n',
  'factories/acme/tree/workflows/builds/implement.md':
    '---\nkind: step\nplace: git\nagent: builder\noutput: implement.schema.json\nchecks: [ { name: push, condition: pushed } ]\n---\nBuild it.\n',
  'factories/acme/tree/workflows/builds/implement.schema.json': JSON.stringify({
    type: 'object',
    properties: {
      title: { type: 'string', description: 'The title of the pull request.' },
      description: { type: 'string', description: 'Its description.' },
    },
    required: ['title', 'description'],
    additionalProperties: false,
  }),
  'factories/acme/tree/workflows/agents/builder.md':
    '---\nrole: Builder\ndescription: Builds.\nharness: claude\nclaude:\n  fence:\n    tools: Read\n    permissionMode: dontAsk\n---\nBuild.\n',
};

/** The api on a scratch store holding `FILES`, ticking nothing, and the environment of every child: the real client, the stub `gh`. */
async function served() {
  const root = scratch('wf-landing-fixes-');
  const bin = scratch('wf-landing-fixes-bin-');
  const gh = ghIn(bin);
  fs.writeFileSync(path.join(bin, 'claude'), CLAUDE, { mode: 0o755 });
  fs.writeFileSync(path.join(bin, 'nemia'), `#!/bin/sh\nexec '${process.execPath}' '${path.join(APPS, 'cli', 'bin', 'nemia.ts')}' "$@"\n`, {
    mode: 0o755,
  });
  const env: NodeJS.ProcessEnv = {
    ...storeEnv(root),
    ...gh.env(),
    PATH: `${bin}${path.delimiter}${process.env.PATH ?? ''}`,
    AE_CLAUDE_EXECUTABLE: path.join(bin, 'claude'),
    NEMIA_DAEMON_START: 'off',
    WF_PR_HEAD_SECONDS: '0',
    GIT_CONFIG_GLOBAL: '/dev/null',
    GIT_CONFIG_NOSYSTEM: '1',
  };
  const store = path.join(root, 'store');
  for (const [name, text] of Object.entries(FILES)) {
    fs.mkdirSync(path.dirname(path.join(store, name)), { recursive: true });
    fs.writeFileSync(path.join(store, name), text);
  }
  plantFactory(store, 'acme', ACME);
  credentialKeptNow(store);
  const api = spawn(process.execPath, ['src/main.ts', '--no-tick'], { cwd: path.join(APPS, 'api'), env: { ...env, PORT: '0' } });
  const ended = new Promise<void>((resolve) => api.on('close', () => resolve()));
  const url = await new Promise<string>((resolve, reject) => {
    let said = '';
    const heard = (chunk: Buffer) => {
      said += chunk.toString();
      const at = /api listening on (http:\/\/127\.0\.0\.1:\d+)/.exec(said)?.[1];
      if (at) resolve(at);
    };
    api.stdout.on('data', heard);
    api.stderr.on('data', heard);
    void ended.then(() => reject(new Error(`the api ended before it listened:\n${said}`)));
  });
  fs.writeFileSync(path.join(store, 'daemon.json'), JSON.stringify({ url }));
  const stop = async () => {
    api.kill();
    await ended;
  };
  return { env, gh, stop };
}

const { env, gh, stop } = await served();
afterAll(stop);

/** What `file` with `argv` printed on the store, its exit 0. */
const ran = (file: string, argv: readonly string[]) => {
  const child = spawnSync(file, argv, { env, cwd: REPO, encoding: 'utf8', timeout: 120_000 });
  assert.equal(child.status, 0, `${file} ${argv.join(' ')}: ${child.stdout}${child.stderr}`);
  return child.stdout;
};
const nemia = (...argv: string[]) => ran(path.join(gh.bin, 'nemia'), argv);
const readRun = (id: string) => JSON.parse(nemia('get', `runs/${id}`, '-o', 'json')) as Run;

/**
 * One pass of the program over the run `id`, GitHub answering `lists` in turn to the reads of the run's pull requests, counted since the
 * first pass.
 */
function watched(id: string, ...lists: string[]) {
  gh.answers([
    { when: 'auth status' },
    { when: 'repo view', out: JSON.stringify({ defaultBranchRef: { name: 'main' } }) },
    { when: 'repos/{owner}/{repo}/labels', out: 'fix\ninternal\ndocs' },
    { when: 'pr list', outs: lists },
  ] satisfies Rule[]);
  const settings = { ...SETTINGS, pullRequestLabels: LABELS };
  const at = { WF_PR_HEAD_SECONDS: '0', ...gh.env() };
  const pass = passOf({ program: GITHUB, settings, runs: [readRun(id)], closeout: TOLD }, gh.bin, at);
  assert.equal(pass.code, 0, pass.err);
  for (const { run, step, name, tried, ...said } of pass.written) {
    const flags = Object.entries(said).filter(([, value]) => value !== null);
    nemia(
      'condition',
      run,
      step,
      name,
      '--try',
      tried,
      ...flags.flatMap(([flag, value]) => [`--${flag}`, typeof value === 'string' ? value : JSON.stringify(value)]),
    );
  }
}

/**
 * The step of the run once a pass of the controller leaves, in the list the program reads, its try `tried` in the status `status`, its
 * condition `said`: a list is a pass behind a recheck, and shows the word of the try before it until then. Sixty passes at most.
 */
function ticked(id: string, tried: number, status: string, said: 'False' | null) {
  for (let pass = 0; pass < 60; pass++) {
    nemia('tick');
    const { items } = JSON.parse(nemia('get', 'runs', '-A', '-o', 'json')) as { items: Run[] };
    const step = items.find((run) => run.metadata.name === id)?.status.steps[0];
    if (step?.current?.try === tried && step.status === status && step.check?.condition?.status === said) return step;
  }
  return assert.fail(`implement never came to ${status} on try ${tried}: ${JSON.stringify(readRun(id).status)}`);
}

test('a run no label rule matches stops with the whole reason and one fix, and its two commands, typed in order, clear the check', () => {
  const id =
    /^(\S+)\s/.exec(nemia('start', 'Cache it.', '--workflows', 'builds', '--factory', 'acme', '--label', 'work=feature'))?.[1] ?? '';
  const { branch } = ticked(id, 1, 'checking', null);
  assert.ok(branch);
  watched(id, '[]');
  assert.equal(tip(BARE, branch), null, 'nothing is pushed');
  const said = readRun(id).status.steps[0]?.check?.condition;
  assert.equal(said?.status, 'False');
  for (const part of ['work=feature', 'fix', 'cleanup', 'area', 'docs']) assert.ok(said?.message?.includes(part), said?.message ?? '');
  assert.ok(!said?.message?.includes('nemia '), said?.message ?? '');
  assert.equal(said?.remedies?.length, 1);

  ticked(id, 1, 'failed (check)', 'False');
  const screen = nemia('decide', id);
  const typed = [...screen.matchAll(/^\s*\$? ?(nemia (?:label|retry) .*)$/gm)].map(([, line]) => line?.trim());
  assert.deepEqual(
    typed,
    [`nemia label runs/${id} '<work=fix|work=cleanup|area=docs>' --overwrite`, `nemia retry ${id} implement --recheck`],
    screen,
  );

  nemia('label', `runs/${id}`, 'work=fix', '--overwrite');
  nemia('retry', id, 'implement', '--recheck');
  ticked(id, 2, 'checking', null);
  const head = gitIn(REPO, 'rev-parse', branch).trim();
  watched(id, '[]', '[]', listed(head, { title: TOLD.title, body: TOLD.description, labels: [{ name: 'fix' }] }));
  assert.equal(tip(BARE, branch), head);
  assert.equal(asked(gh.calls(), 'pr create').length, 1);
  assert.equal(readRun(id).status.steps[0]?.check?.condition?.status, 'True');
});

test('a rule is taken where `nemia label` takes its label, and refused, or left out of the choices, where it does not', () => {
  const id = /^(\S+)\s/.exec(nemia('start', 'Label it.', '--workflows', 'builds', '--factory', 'acme'))?.[1] ?? '';
  const kept = ['run', 'step', 'agent', 'kind', 'reason', 'on', 'via', 'type', 'waits', 'source', 'message', 'factory', 'workflow'];
  const labels = [
    ...kept.map((key) => `${key}=x`),
    '-a=x',
    'a-=x',
    'a/b/c=x',
    'A.b/c=x',
    '/a=x',
    `${'a'.repeat(64)}=x`,
    'a=-x',
    'a=x/y',
    `a=${'x'.repeat(64)}`,
    'a=x',
    'team.example/kind=x',
    'A_b.c=X-1',
    `${'a'.repeat(63)}=${'x'.repeat(63)}`,
  ];
  const verb = labels.map((label) => {
    const child = spawnSync(path.join(gh.bin, 'nemia'), ['label', `runs/${id}`, label, '--overwrite'], {
      env,
      cwd: REPO,
      encoding: 'utf8',
    });
    return [label, child.status === 0];
  });
  const read = labels.map((label) => {
    const { rule } = ruleOf(`${label}:bug`);
    return [label, rule !== undefined && settable(rule)];
  });
  assert.deepEqual(read, verb);
});
