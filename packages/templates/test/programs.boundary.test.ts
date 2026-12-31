/**
 * The landing add-ons' programs as they ship: each bundle is the one its sources build (`npm run programs`), and the bundle `github`,
 * run as Nemia runs a program against an api on loopback, pushes a run and reads its CI while a command of another run, in the same
 * repository, does not end, and while more commands of another factory than it runs at once do not. What each hook judges is the other
 * files'. Its subject is spawned programs: a boundary file.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import yaml from 'js-yaml';
import { scratch } from 'test-kit/scratch';
import { SETTINGS } from './hooks.ts';
import { BASE_RULE, DERIVED, listed, resultOf, served, world } from './land.ts';
import { CI_URL, type Gh, ghIn, gitIn, tip } from './origin.ts';
import { type ServedRun, api, started } from './serving.ts';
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

/** What the implement step of the second run signs off with. */
const TOLD = { title: 'Cache the entries', description: 'It keeps them.' };

/** The stub `gh` that shows the pull request of the run `id` at `head`, its CI green, beside the `others`. */
const greenIn = (id: string, head: string, others: readonly ReturnType<typeof listed>[]) => {
  const pull = listed(id, head, 'MERGEABLE', {
    number: 8,
    title: TOLD.title,
    body: TOLD.description,
    labels: [],
    statusCheckRollup: [{ name: 'ci', detailsUrl: CI_URL, status: 'COMPLETED', conclusion: 'SUCCESS' }],
  });
  return ghIn(scratch('wf-programs-bin-'), [
    { when: 'auth status' },
    BASE_RULE,
    { when: 'pr list --state all', out: JSON.stringify([...others, pull]) },
    { when: `--head ${resultOf(id)}`, out: JSON.stringify([pull]) },
    { when: 'pr list --head', out: JSON.stringify(others) },
    {
      when: 'api graphql',
      out: JSON.stringify({ data: { repository: { pullRequest: { mergeQueue: null, timelineItems: { nodes: [] } } } } }),
    },
  ]);
};

/** The run `id` whose implement step waits on its push and its CI, in the folder `workspace` of the repository `repo`. */
const implementing = (id: string, repo: string, workspace: string) =>
  ({
    metadata: { name: id },
    spec: { repo, branch: 'main', brief: 'Cache.' },
    status: {
      startedAt: '2026-11-27T10:01:00Z',
      steps: [
        {
          name: 'implement',
          status: 'checking',
          workspace: workspace,
          branch: resultOf(id),
          current: { try: 1 },
          check: null,
          checks: ['pushed', 'ci'].map((name) => ({ name, verdict: null, condition: { name, try: 1, status: null } })),
        },
      ],
    },
  }) as unknown as ServedRun;

/** The program `github` as it ships, started on the api at `url` with the commands of `gh.bin`, serving `factories`. */
const startedGithub = (url: string, gh: Gh, factories?: readonly string[]) => {
  const shipped = path.join(ADD_ONS, 'github');
  const { spec } = yaml.load(fs.readFileSync(path.join(shipped, 'programs', 'github', 'program.yaml'), 'utf8')) as {
    spec: { run: string };
  };
  started(spec.run, path.join(shipped, 'carried'), url, gh, factories);
};

test("a command of one run that does not end holds up no other run's push or CI, in one repository", async () => {
  const w = world('derived', ['r-1', 'r-2']);
  const [first, second] = [w.runs['r-1'], w.runs['r-2']];
  gitIn(second.run, 'commit', '-q', '--allow-empty', '-m', 'a round');
  const head = gitIn(second.run, 'rev-parse', 'HEAD').trim();
  const gh = greenIn('r-2', head, [listed('r-1', first.tip)]);
  const { url, put, until } = await api({ ...SETTINGS, landingRefresh: 'sleep 600', landingDerives: DERIVED }, TOLD);
  startedGithub(url, gh);
  put(served('r-1', { repo: w.repo, workspace: first.run, startedAt: '2026-11-27T10:00:00Z' }));
  await until('r-1 exec');
  put(implementing('r-2', w.repo, second.run));
  await until('r-2 pushed True');
  await until('r-2 ci True');
  assert.equal(tip(w.bare, resultOf('r-2')), head);
  assert.equal(tip(w.bare, resultOf('r-1')), first.tip, "the first run's refresh is still being made");
});

/** A `git` first on the PATH that leaves a mark in `marks` and never ends in a folder under `hung`, and is git's own anywhere else. */
const hangingGit = (bin: string, hung: string, marks: string) => {
  const own = spawnSync('/bin/sh', ['-c', 'command -v git'], { encoding: 'utf8' }).stdout.trim();
  const lines = ['#!/bin/sh', `case "$PWD" in "${hung}"/*) : > "${marks}/$$"; exec sleep 600;; esac`, `exec "${own}" "$@"`, ''];
  fs.writeFileSync(path.join(bin, 'git'), lines.join('\n'), { mode: 0o755 });
};

/** Waits until the folder `dir` holds `count` files. */
const holding = async (dir: string, count: number) => {
  const seen = fs.promises.watch(dir);
  if (fs.readdirSync(dir).length >= count) return;
  for await (const _change of seen) if (fs.readdirSync(dir).length >= count) return;
};

test("the commands of one factory that do not end, as many as it runs at once, hold up no other factory's push or CI", async () => {
  const w = world('derived', ['r-2']);
  const { run: workspace } = w.runs['r-2'];
  gitIn(workspace, 'commit', '-q', '--allow-empty', '-m', 'a round');
  const head = gitIn(workspace, 'rev-parse', 'HEAD').trim();
  const gh = greenIn('r-2', head, []);
  const [hung, marks] = [fs.realpathSync(scratch('wf-programs-hung-')), scratch('wf-programs-marks-')];
  hangingGit(gh.bin, hung, marks);
  const { url, put, until } = await api(SETTINGS, TOLD);
  for (const id of Array.from({ length: 12 }, (_, i) => `h-${i}`)) {
    fs.mkdirSync(path.join(hung, id));
    put(implementing(id, path.join(hung, id), path.join(hung, id)), 'mill');
  }
  startedGithub(url, gh, ['mill', 'loom']);
  await holding(marks, 8);
  put(implementing('r-2', w.repo, workspace), 'loom');
  await until('r-2 pushed True');
  await until('r-2 ci True');
  assert.equal(tip(w.bare, resultOf('r-2')), head);
});
