/**
 * A factory on sdlc 21 with github-landing 3 upgraded onto sdlc 22, whose add-on `github` declares that it was github-landing and that its
 * one program took over both: the factory keeps the settings and every binding it had, runs one program where it ran two, and the steps
 * already waiting on a condition find it answered under the same name. Without the declaration the same upgrade is refused. Both are read
 * as they shipped from git's history (`history.ts`), and how a name declared renamed is followed is the orchestrator's
 * (`renames.test.ts`). The old sdlc starts with no landing here, since this checkout has its starting ones under their new versions.
 */
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'vitest';
import assert from 'node:assert/strict';
import yaml from 'js-yaml';
import { scratch } from 'test-kit/scratch';
import { FACTORY_UPGRADE } from 'agent-orchestrator';
import { factoryText } from 'agent-orchestrator/testing';
import { shippedAt } from './history.ts';
import { SETTINGS } from './hooks.ts';
import { BASE_RULE, listed, queueRead, resultOf, served, world } from './land.ts';
import { CI_URL, ghIn } from './origin.ts';
import { type ServedRun, api, started } from './serving.ts';
import { ADD_ONS, copyOf, handled, rendered, SDLC, storeEnv } from './template.ts';

const OLD = copyOf(shippedAt('sdlc', '21.'), { 'nemia.yaml': (text) => text.replace(/^ {2}addOns:\n(?: {4}- .*\n)+/m, '') });
const LANDING = shippedAt('add-ons/github-landing', '3.');
const NEW = copyOf(SDLC);
const GITHUB = path.join(ADD_ONS, 'github');
const UNSAID = copyOf(GITHUB, { 'nemia.yaml': (text) => text.replace(/^ {2}upgrade:\n(?: {4}.*\n)+/m, '') });
const NOW = (yaml.load(fs.readFileSync(path.join(NEW, 'nemia.yaml'), 'utf8')) as { spec: { version: string } }).spec.version;
const SETS = {
  ciCheck: 'gate',
  landingRefresh: 'node x.ts cut',
  landingDerives: 'a.json',
  landingInstall: 'npm ci',
  pullRequestLabels: 'work=fix:bug',
};
const attached = ['--add-on', LANDING, ...Object.entries(SETS).flatMap(([name, value]) => ['--set', `${name}=${value}`])];
const moved = (addOn: string) => ['--to', NOW, '--template', NEW, '--add-on', addOn];

const TREES = await rendered([
  { name: 'before', template: copyOf(OLD), github: true, upgrades: [attached] },
  { name: 'after', template: copyOf(OLD), github: true, upgrades: [attached, moved(GITHUB)] },
]);

/** What a factory holds: its add-ons, its settings, the programs it runs and what each writes, and the programs each binding names. */
function held(name: string) {
  const at = TREES[name] ?? assert.fail(name);
  assert.ok(at.tree, `${name} was rendered: ${JSON.stringify(at.conditions)}`);
  const { tree } = at;
  const factory = JSON.parse(factoryText(at.store, name) ?? '{}') as {
    template?: { addOns?: { name: string }[] };
    settings?: Record<string, unknown>;
  };
  const wiring = JSON.parse(fs.readFileSync(path.join(tree, 'factory.json'), 'utf8')) as {
    programs: Record<string, { run: string; writes: string[] }>;
  };
  const files = fs.readdirSync(tree, { recursive: true, encoding: 'utf8' }).filter((file) => file.endsWith('binding.yaml'));
  const bound = files.flatMap((file) => {
    const said = yaml.load(fs.readFileSync(path.join(tree, file), 'utf8')) as { spec: { subjects?: { kind: string; name: string }[] } };
    const programs = (said.spec.subjects ?? []).filter(({ kind }) => kind === 'Program').map((one) => one.name);
    return programs.length > 0 ? [[path.basename(path.dirname(file)), [...new Set(programs)].sort()] as const] : [];
  });
  return {
    tree,
    lines: Object.fromEntries(Object.entries(wiring.programs).map(([program, { run }]) => [program, run])),
    addOns: (factory.template?.addOns ?? []).map((one) => one.name),
    settings: factory.settings ?? {},
    writes: Object.fromEntries(Object.entries(wiring.programs).map(([program, { writes }]) => [program, [...writes].sort()])),
    bound: Object.fromEntries(bound),
  };
}

test('a factory on github-landing runs one program where it ran two, its settings and bindings kept, each condition under its name', () => {
  const [before, after] = [held('before'), held('after')];
  assert.deepEqual([before.addOns, Object.keys(before.writes).sort()], [['github-landing'], ['ci-watch', 'land']]);
  assert.deepEqual([after.addOns, Object.keys(after.writes)], [['github'], ['github']]);
  assert.deepEqual(after.writes.github, Object.values(before.writes).flat().sort(), 'a step that waits finds its condition answered');
  for (const [name, value] of Object.entries(SETS)) assert.equal(after.settings[name], value, name);
  assert.ok(Object.keys(before.bound).length > 0, 'the factory binds its programs');
  assert.deepEqual(after.bound, Object.fromEntries(Object.keys(before.bound).map((name) => [name, ['github']])));
  assert.equal(fs.existsSync(path.join(after.tree, 'workflows', 'carried', 'ci-watch.ts')), false);
  const bundle = path.join('carried', 'github.mjs');
  assert.deepEqual(fs.readFileSync(path.join(after.tree, 'workflows', bundle)), fs.readFileSync(path.join(GITHUB, bundle)));
});

test('across the upgrade, a run that waited on ci is answered and one that waited to land lands, by the program of the upgraded factory', async () => {
  const { tree, settings, lines } = held('after');
  const w = world('held', ['r-1', 'r-2']);
  const [first, second] = [w.runs['r-1'], w.runs['r-2']];
  const green = { statusCheckRollup: [{ name: SETS.ciCheck, detailsUrl: CI_URL, status: 'COMPLETED', conclusion: 'SUCCESS' }] };
  const [one, two] = [listed('r-1', first.tip, 'MERGEABLE', green), listed('r-2', second.tip, 'MERGEABLE', { ...green, number: 8 })];
  const gh = ghIn(scratch('wf-upgrade-bin-'), [
    BASE_RULE,
    { when: 'pr list --state all', out: JSON.stringify([one, two]) },
    { when: `--head ${resultOf('r-1')}`, out: JSON.stringify([one]) },
    { when: `--head ${resultOf('r-2')}`, out: JSON.stringify([two]) },
    { when: 'title,body', out: JSON.stringify({ title: 'Cache the entries', body: 'It keeps them.' }) },
    { when: 'statusCheckRollup', out: JSON.stringify(green) },
    queueRead(7, { method: 'none' }),
    queueRead(8, { method: 'none' }),
  ]);
  const { url, put, until } = await api({ ...SETTINGS, ...settings }, {});
  const waited = { try: 1, status: 'Unknown', reason: 'Pending', message: 'gate is running', subject: '#8' };
  put(served('r-1', { repo: w.repo, workspace: first.run, startedAt: '2026-11-27T10:00:00Z' }));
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
          checks: [
            { name: 'pushed', verdict: { result: 'passed' }, condition: { name: 'pushed', try: 1, status: 'True' } },
            { name: 'ci', verdict: null, condition: { name: 'ci', ...waited } },
          ],
        },
      ],
    },
  } as unknown as ServedRun);
  started(lines.github ?? assert.fail('the program github'), path.join(tree, 'workflows', 'carried'), url, gh);
  await until('r-2 ci True');
  await until('r-1 landed True');
  const merges = gh.calls().filter(({ argv }) => argv.slice(0, 2).join(' ') === 'pr merge');
  assert.deepEqual(
    merges.map(({ argv }) => argv[2]),
    ['7'],
    'the run that waited to land is merged, once',
  );
});

test('REFUSED: the same upgrade to an add-on that does not say what it was', async () => {
  const { store } = TREES.before ?? assert.fail('before');
  const preview = (addOn: string) => handled(storeEnv(path.dirname(store)), FACTORY_UPGRADE, ['before', ...moved(addOn), '--dry-run']);
  assert.ok(await preview(GITHUB));
  await assert.rejects(preview(UNSAID), (e: unknown) => (e as { _tag?: string })._tag === 'Invalid');
});
