/**
 * The landing add-ons' programs as they ship: each bundle is the one its sources build (`npm run programs`), and the bundle `github`,
 * run as Nemia runs a program against an api on loopback, pushes a run and reads its CI while a command of another run, in the same
 * repository, does not end. What each hook judges is the other files'. Its subject is spawned programs: a boundary file.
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
import { CI_URL, ghIn, gitIn, tip } from './origin.ts';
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

test("a command of one run that does not end holds up no other run's push or CI, in one repository", async () => {
  const w = world('derived', ['r-1', 'r-2']);
  const [first, second] = [w.runs['r-1'], w.runs['r-2']];
  gitIn(second.run, 'commit', '-q', '--allow-empty', '-m', 'a round');
  const head = gitIn(second.run, 'rev-parse', 'HEAD').trim();
  const green = [{ name: 'ci', detailsUrl: CI_URL, status: 'COMPLETED', conclusion: 'SUCCESS' }];
  const pull = listed('r-2', head, 'MERGEABLE', {
    number: 8,
    title: TOLD.title,
    body: TOLD.description,
    labels: [],
    statusCheckRollup: green,
  });
  const gh = ghIn(scratch('wf-programs-bin-'), [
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
  const { url, put, until } = await api({ ...SETTINGS, landingRefresh: 'sleep 600', landingDerives: DERIVED }, TOLD);
  const shipped = path.join(ADD_ONS, 'github');
  const { spec } = yaml.load(fs.readFileSync(path.join(shipped, 'programs', 'github', 'program.yaml'), 'utf8')) as {
    spec: { run: string };
  };
  started(spec.run, path.join(shipped, 'carried'), url, gh);
  put(served('r-1', { repo: w.repo, workspace: first.run, startedAt: '2026-11-27T10:00:00Z' }));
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
