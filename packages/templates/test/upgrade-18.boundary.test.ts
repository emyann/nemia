/**
 * A factory of sdlc 17 upgraded onto sdlc as it ships, past 18, where each landing became an add-on: one that held `github=true` gets
 * github-landing and one that held `github=false`, or never set it, local-landing, each with the landing settings it set carried over and
 * `github` said removed, as `storeRoot` is, which sdlc 20 took away; then each lands a run by the program it was given, as it did
 * before, the rendered `run:` line of its `land` program run for one pass: on a fake remote with a stub `gh` for GitHub, and in a scratch
 * repository with no remote for the checkout.
 * What each landing does beyond that is `land.boundary.test.ts`, and the declaration read at an upgrade is the orchestrator's
 * (`declared.test.ts`). sdlc 17 is read from git's history, the newest commit whose `released.json` records it: a clone without history
 * refuses here, saying so.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { FACTORY_UPGRADE } from 'agent-orchestrator';
import { factoryText } from 'agent-orchestrator/testing';
import { scratch } from 'test-kit/scratch';
import { BASE_RULE, listed, pass, resultOf, served, world } from './land.ts';
import { copyOf, handled, rendered, SDLC, storeEnv, TEMPLATES } from './template.ts';

/** The repository's root, which holds the history. */
const ROOT = path.join(TEMPLATES, '..', '..');

/** `git <args>` in the repository's root: its output. */
const git = (...args: string[]) => {
  const ran = spawnSync('git', args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (ran.status !== 0)
    throw new Error(
      `git ${args.join(' ')} failed: ${ran.stderr.trim()}; this test reads sdlc 17 from git's history, so it needs a clone with all of it (fetch-depth: 0)`,
    );
  return ran.stdout;
};

/** A scratch copy of sdlc as the newest commit that recorded a 17 had it. */
function sdlc17() {
  const commits = git('log', '--format=%H', '--', 'packages/templates/released.json').split('\n').filter(Boolean);
  const found = commits.find((commit) => {
    const recorded = JSON.parse(git('show', `${commit}:packages/templates/released.json`)) as { sdlc?: { version?: string } };
    return recorded.sdlc?.version?.startsWith('17.') === true;
  });
  assert.ok(found, 'no commit of this history records sdlc 17: a clone without its history cannot run this test');
  const folder = scratch('nemia-sdlc17-');
  const archive = spawnSync('git', ['archive', found, 'packages/templates/sdlc'], { cwd: ROOT, maxBuffer: 256 * 1024 * 1024 });
  assert.equal(archive.status, 0, String(archive.stderr));
  const untar = spawnSync('tar', ['-x', '-C', folder, '--strip-components=2'], { input: archive.stdout });
  assert.equal(untar.status, 0, String(untar.stderr));
  return path.join(folder, 'sdlc');
}

const OLD = sdlc17();
const NEW = copyOf(SDLC);
const NOW = /^\s*version:\s*(\d+\.\d+\.\d+)\s*$/m.exec(fs.readFileSync(path.join(NEW, 'nemia.yaml'), 'utf8'))?.[1] ?? '';
const TO_NOW = ['--to', NOW, '--template', NEW];

const TREES = await rendered([
  {
    name: 'on',
    template: copyOf(OLD),
    sets: ['github=true', 'ciCheck=gate', 'landingRefresh=node x.ts cut', 'landingDerives=a.json', 'landingInstall=npm ci'],
    github: true,
    upgrades: [TO_NOW],
  },
  { name: 'dry', template: copyOf(OLD), sets: ['github=true', 'storeRoot=//srv/nemia-store'] },
  { name: 'off', template: copyOf(OLD), sets: ['github=false', 'localCheck=true'], upgrades: [TO_NOW] },
  { name: 'unset', template: copyOf(OLD), sets: ['localCheck=true'], upgrades: [TO_NOW] },
]);

/** What the factory `name` holds after its upgrade: its add-ons, its settings, and its rendered land program. */
function held(name: string) {
  const at = TREES[name] ?? assert.fail(name);
  assert.ok(at.tree, `${name} was upgraded and rendered: ${JSON.stringify(at.conditions)}`);
  const record = JSON.parse(factoryText(at.store, name) ?? '{}') as {
    template?: { addOns?: { name: string }[] };
    settings?: Record<string, unknown>;
  };
  const wiring = JSON.parse(fs.readFileSync(path.join(at.tree, 'factory.json'), 'utf8')) as { programs: Record<string, { run: string }> };
  return {
    addOns: (record.template?.addOns ?? []).map((one) => one.name),
    settings: record.settings ?? {},
    program: wiring.programs.land?.run ?? assert.fail(`${name} has no land program`),
    carried: path.join(at.tree, 'workflows', 'carried'),
  };
}

test('a factory that held github=true is upgraded onto github-landing, its landing settings carried and github said removed', () => {
  const on = held('on');
  assert.deepEqual(on.addOns, ['github-landing']);
  assert.equal(on.settings.ciCheck, 'gate');
  assert.equal(on.settings.landingRefresh, 'node x.ts cut');
  assert.equal(on.settings.landingDerives, 'a.json');
  assert.equal(on.settings.landingInstall, 'npm ci');
  assert.equal(Object.hasOwn(on.settings, 'github'), false);
  assert.ok(on.program.includes('--github true --check "gate" --refresh "node x.ts cut" --derives "a.json"'), on.program);
});

test('a factory that held github=false, or never set it, is upgraded onto local-landing', () => {
  for (const name of ['off', 'unset']) {
    const at = held(name);
    assert.deepEqual(at.addOns, ['local-landing'], name);
    assert.equal(Object.hasOwn(at.settings, 'github'), false, name);
    assert.ok(at.program.includes('--github false'), at.program);
  }
});

test('the upgraded GitHub factory lands a run on a fake remote by its own land program', () => {
  const on = held('on');
  const w = world('held');
  const tip = w.runs['r-1']?.tip ?? '';
  const run = served('r-1', {
    repo: w.repo,
    workspace: w.runs['r-1']?.run ?? null,
    startedAt: '2026-11-27T10:00:00Z',
    github: true,
    land: { turn: { status: 'True' }, ci: { status: 'True' } },
  });
  const views = [
    { when: 'title,body', out: JSON.stringify({ title: 'Add the thing', body: 'With its reasons.' }) },
    {
      when: 'statusCheckRollup',
      out: JSON.stringify({ statusCheckRollup: [{ name: 'gate', status: 'COMPLETED', conclusion: 'SUCCESS' }] }),
    },
    BASE_RULE,
    { when: 'pr list', out: JSON.stringify([listed('r-1', tip)]) },
  ];
  const r = pass([run], views, { rendered: { run: on.program, carried: on.carried } });
  assert.equal(r.code, 0, r.err);
  assert.deepEqual(
    r.written.map((one) => [one.name, one.status]),
    [['landed', 'True']],
    JSON.stringify(r.written),
  );
  assert.equal(
    r.calls.filter((call) => call.argv[0] === 'pr' && call.argv[1] === 'merge').length,
    1,
    'the pull request is merged on GitHub',
  );
  assert.equal(resultOf('r-1'), 'wf/r-1/run');
});

test('each upgraded checkout factory lands a run in a scratch repository with no remote by its own land program', () => {
  for (const name of ['off', 'unset']) {
    const at = held(name);
    const w = world('held');
    const run = served('r-1', { repo: w.repo, workspace: w.runs['r-1']?.run ?? null, startedAt: '2026-11-27T10:00:00Z', github: false });
    const r = pass([run], [], { rendered: { run: at.program, carried: at.carried } });
    assert.equal(r.code, 0, `${name}: ${r.err}`);
    assert.deepEqual(
      r.written.map((one) => [one.name, one.status]),
      [['landed', 'True']],
      `${name}: ${JSON.stringify(r.written)}`,
    );
    assert.equal(r.calls.length, 0, `${name}: no gh`);
  }
});

test('the plan of the upgrade says github and storeRoot removed, and neither drops one silently nor keeps it', async () => {
  const at = TREES.dry ?? assert.fail('dry');
  const plan = (await handled(storeEnv(path.dirname(at.store)), FACTORY_UPGRADE, ['dry', ...TO_NOW, '--dry-run'])) as {
    next: { removed?: readonly string[]; dropped: readonly string[] };
  };
  assert.deepEqual(plan.next.removed, ['github', 'storeRoot']);
  assert.deepEqual(
    plan.next.dropped.filter((name) => name === 'github' || name === 'storeRoot'),
    [],
  );
});
