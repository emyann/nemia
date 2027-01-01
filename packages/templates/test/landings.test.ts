/**
 * The two ways sdlc lands, as add-ons beside it (`add-ons/github`, `add-ons/local-landing`): a factory starts with the one its
 * first volume names, the two clash where both insert `land`, accept-files goes before the landing listed ahead of it, with security-review
 * attached too, and is refused where none is, and sdlc itself holds nothing of either: no `github` setting, none of the
 * settings, programs or scripts only GitHub's landing reads. What each does in a repository is `land.boundary.test.ts`,
 * `pull-request.boundary.test.ts` and `github-ci.boundary.test.ts`, and the rendered checks are `sdlc.test.ts`.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import yaml from 'js-yaml';
import { FACTORY_UPGRADE, loadWorkflows } from 'agent-orchestrator';
import { factoryText } from 'agent-orchestrator/testing';
import { ADD_ONS, copyOf, handled, onGithub, rendered, SDLC, storeEnv } from './template.ts';

const COPY = copyOf(SDLC);
const TREES = await rendered([
  { name: 'local', template: COPY },
  { name: 'github', template: COPY, ...onGithub() },
  {
    name: 'github-first',
    template: COPY,
    github: true,
    upgrades: [['--detach', 'local-landing', '--add-on', 'github', '--add-on', 'accept-files', '--add-on', 'security-review']],
  },
  { name: 'local-first', template: COPY, upgrades: [['--add-on', 'security-review', '--add-on', 'accept-files']] },
]);

/**
 * sdlc as it was before 21, starting with no landing, and each landing as its 2.x was: the name it had, the range it needs, and no Nemia
 * named.
 */
const SDLC_20 = copyOf(SDLC, {
  'nemia.yaml': (text) => text.replace(/^( {2}version:) \S+$/m, '$1 20.12.0').replace(/^ {2}addOns:\n(?: {4}- .*\n)+/m, ''),
});
const landing2 = (name: string, was = name) => {
  const now = copyOf(path.join(ADD_ONS, name), {
    'nemia.yaml': (text) =>
      text
        .replace(/^( {2}version:) \S+$/m, '$1 2.9.0')
        .replace(/^ {2}name: github$/m, `  name: ${was}`)
        .replace(/^ {2}upgrade:\n(?: {4}.*\n)+/m, '')
        .replace(/^ {2}needs: .*$/m, '  needs: { template: { name: sdlc, version: ">=20.12 <21" } }'),
  });
  const dir = path.join(path.dirname(now), was);
  if (was !== name) fs.renameSync(now, dir);
  return dir;
};
const OLDER = await rendered([
  { name: 'github', template: SDLC_20, github: true, upgrades: [['--add-on', landing2('github', 'github-landing')]] },
  { name: 'local', template: SDLC_20, upgrades: [['--add-on', landing2('local-landing')]] },
]);

/** The steps of `workflow` in the factory `name`, loaded as a start loads them. */
function loaded(name: string, workflow: string) {
  const { tree, store } = TREES[name] ?? assert.fail(name);
  assert.ok(tree, `${name} was rendered: ${JSON.stringify(TREES[name]?.conditions)}`);
  const { settings } = JSON.parse(factoryText(store, name) ?? '{}') as { settings?: Record<string, string | number | boolean> };
  const { hires } = JSON.parse(fs.readFileSync(path.join(tree, 'factory.json'), 'utf8')) as { hires: Record<string, string> };
  const agents = Object.fromEntries(
    Object.entries(hires).flatMap(([at, agent]) => (at.startsWith(`${workflow}/`) ? [[at.slice(workflow.length + 1), agent]] : [])),
  );
  return loadWorkflows(path.join(tree, 'workflows', workflow), { home: store }, { factory: name, workflow, agents, settings });
}

/** `nemia factory upgrade <name> <words> --dry-run` as a person types it, on the store the factory is in. */
const preview = (name: string, ...words: string[]) =>
  handled(storeEnv(path.dirname((TREES[name] ?? assert.fail(name)).store)), FACTORY_UPGRADE, [name, ...words, '--dry-run']);

test('sdlc lists github for a factory cloned from github.com and local-landing for any other', () => {
  const manifest = yaml.load(fs.readFileSync(path.join(SDLC, 'nemia.yaml'), 'utf8')) as { spec: { addOns: unknown[]; upgrade: unknown } };
  assert.deepEqual(manifest.spec.addOns, [
    { name: 'github', whenOrigin: 'github.com' },
    { name: 'local-landing', unlessOrigin: 'github.com' },
  ]);
  assert.deepEqual(manifest.spec.upgrade, {
    addOns: [
      { name: 'github', whenSetting: { github: true } },
      { name: 'local-landing', whenSetting: { github: false } },
    ],
    removedSettings: ['github', 'storeRoot', 'radiusAgentFacing', 'radiusCheckAffecting', 'radiusLessons'],
    removedOutputs: ['build/implement.pullRequest', 'quick/implement.pullRequest'],
    countsOnWall: true,
  });
});

test('a factory made on a folder starts with local-landing: its land step waits on landed alone, and none of GitHub is there', () => {
  for (const workflow of ['build', 'quick']) {
    assert.deepEqual(loaded('local', workflow).find((step) => step.name === 'land')?.waitsFor, ['landed']);
    for (const step of loaded('local', workflow)) assert.equal(step.mcp, undefined, `${workflow}/${step.name}`);
  }
  const tree = TREES.local?.tree ?? '';
  assert.deepEqual(
    ['github.mjs', 'pull-request.ts', 'declares-ci.ts'].filter((name) => fs.existsSync(path.join(tree, 'workflows', 'carried', name))),
    [],
  );
  assert.equal(fs.existsSync(path.join(tree, 'programs', 'github')), false);
});

test('github in its place gives the land step its four conditions, the github server to implement and review, and the scripts it runs', () => {
  for (const workflow of ['build', 'quick']) {
    assert.deepEqual(loaded('github', workflow).find((step) => step.name === 'land')?.waitsFor, ['turn', 'ci', 'landed', 'base-ci']);
    assert.deepEqual(
      loaded('github', workflow)
        .filter((step) => step.mcp !== undefined)
        .map((step) => [step.name, step.mcp]),
      [
        ['implement', ['github']],
        ['review', ['github']],
      ],
    );
  }
  const tree = TREES.github?.tree ?? '';
  for (const name of ['github.mjs', 'pull-request.ts', 'declares-ci.ts'])
    assert.ok(fs.existsSync(path.join(tree, 'workflows', 'carried', name)), name);
});

/** Asserts the refusal `promise` is the one the check gives a plan that is wrong: `Invalid`, exit 2. */
const invalid = (promise: Promise<unknown>) =>
  assert.rejects(
    promise,
    (e: unknown) => (e as { _tag?: string; exitCode?: number })._tag === 'Invalid' && (e as { exitCode?: number }).exitCode === 2,
  );

test('REFUSED: local-landing beside github, both inserting land, and swapping one for the other is not', async () => {
  await invalid(preview('github', '--add-on', 'local-landing'));
  await invalid(preview('local', '--add-on', 'github'));
  assert.ok(await preview('github', '--detach', 'github', '--add-on', 'local-landing'), 'the swap, with the one detached, is a plan');
  assert.ok(await preview('local', '--detach', 'local-landing', '--add-on', 'github'), 'and the other way');
});

test('REFUSED: at the preview, a landing of now on sdlc 20 and one of the 2.x kept with sdlc now; the two moved together are a plan', async () => {
  const now = /^ {2}version: (\S+)$/m.exec(fs.readFileSync(path.join(SDLC, 'nemia.yaml'), 'utf8'))?.[1] ?? '';
  for (const name of ['github', 'local-landing']) {
    const landing = path.join(ADD_ONS, name);
    const { store } = OLDER[name.split('-')[0] ?? ''] ?? assert.fail(name);
    const upgrade = (...words: string[]) =>
      handled(storeEnv(path.dirname(store)), FACTORY_UPGRADE, [name.split('-')[0] ?? '', ...words, '--dry-run']);
    await invalid(upgrade('--add-on', landing));
    await invalid(upgrade('--to', now, '--template', COPY));
    assert.ok(await upgrade('--to', now, '--template', COPY, '--add-on', landing), name);
    const manifest = yaml.load(fs.readFileSync(path.join(landing, 'nemia.yaml'), 'utf8')) as { spec: { needs: { nemia: string } } };
    assert.equal(manifest.spec.needs.nemia, '>=1.124.0', name);
  }
});

test('accept-files goes after the review and before either landing it is listed after, and is refused where it is listed first or none comes before it', async () => {
  for (const name of ['github-first', 'local-first'])
    for (const workflow of ['build', 'quick']) {
      const steps = loaded(name, workflow);
      const after = (step: string) => steps.find((one) => one.name === step)?.after;
      assert.deepEqual(
        [after('security-review'), after('accept-files'), after('land')],
        [['implement'], ['review'], ['accept-files']],
        `${name}: ${workflow}`,
      );
      assert.ok(after('review')?.includes('security-review'), `${name}: ${workflow}`);
    }
  await invalid(preview('local', '--detach', 'local-landing', '--add-on', 'accept-files'));
  await invalid(preview('local', '--detach', 'local-landing', '--add-on', 'accept-files', '--add-on', 'github'));
  assert.ok(
    await preview('local', '--detach', 'local-landing', '--add-on', 'github', '--add-on', 'accept-files'),
    'listed after the landing, it is a plan',
  );
});

test('sdlc holds no github setting, none of the settings only GitHub reads, no landing program and none of its scripts', () => {
  const moved = [
    'github',
    'ciCheck',
    'roundCheck',
    'landingWaitsOnCi',
    'landingRefresh',
    'landingDerives',
    'landingInstall',
    'landingParallel',
    'pullRequestLabels',
  ];
  const settingsOf = (file: string) => {
    const text = fs.readFileSync(file, 'utf8');
    const block = file.endsWith('.md') ? (/^---\n([\s\S]*?)\n---/.exec(text)?.[1] ?? '') : text;
    const read = (yaml.load(block) ?? {}) as { settings?: object; spec?: { settings?: object } };
    return Object.keys(read.spec?.settings ?? read.settings ?? {});
  };
  const held = [
    path.join(SDLC, 'nemia.yaml'),
    ...['build', 'quick'].map((workflow) => path.join(SDLC, 'workflows', workflow, 'WORKFLOW.md')),
  ].flatMap(settingsOf);
  assert.deepEqual(
    held.filter((name) => moved.includes(name)),
    [],
  );
  for (const gone of [
    'programs',
    'rolebindings/programs',
    'rolebindings/merge-askers',
    'carried/pull-request.ts',
    'carried/github.mjs',
    'carried/land.mjs',
  ])
    assert.equal(fs.existsSync(path.join(SDLC, gone)), false, gone);
  const mentions = fs
    .readdirSync(SDLC, { recursive: true, encoding: 'utf8' })
    .filter(
      (file) => fs.statSync(path.join(SDLC, file)).isFile() && fs.readFileSync(path.join(SDLC, file), 'utf8').includes('settings.github'),
    );
  assert.deepEqual(mentions, []);
  for (const name of ['github', 'local-landing']) assert.ok(fs.existsSync(path.join(ADD_ONS, name, 'nemia.yaml')), name);
});
