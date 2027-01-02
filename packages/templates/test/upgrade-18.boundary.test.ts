/**
 * A factory of sdlc 17 upgraded onto sdlc as it ships, past 18, where each landing became an add-on: one that held `github=true` gets
 * the add-on github and one that held `github=false`, or never set it, local-landing, each with the landing settings it set carried over,
 * the one program its add-on brings, and `github` said removed, as is each setting a later sdlc took away.
 * What each program does is `land.boundary.test.ts` and `programs.boundary.test.ts`, and the declaration read at an upgrade is the
 * orchestrator's (`declared.test.ts`). sdlc 17 is read from git's history (`history.ts`).
 */
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { FACTORY_UPGRADE } from 'agent-orchestrator';
import { factoryText } from 'agent-orchestrator/testing';
import { shippedAt } from './history.ts';
import { copyOf, handled, rendered, SDLC, storeEnv } from './template.ts';

const OLD = shippedAt('sdlc', '17.');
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
  { name: 'dry', template: copyOf(OLD), sets: ['github=true', 'storeRoot=//srv/nemia-store', 'radiusLessons=docs/'] },
  { name: 'off', template: copyOf(OLD), sets: ['github=false', 'localCheck=true'], upgrades: [TO_NOW] },
  { name: 'unset', template: copyOf(OLD), sets: ['localCheck=true'], upgrades: [TO_NOW] },
]);

/** What the factory `name` holds after its upgrade: its add-ons, its settings, and its programs. */
function held(name: string) {
  const at = TREES[name] ?? assert.fail(name);
  assert.ok(at.tree, `${name} was upgraded and rendered: ${JSON.stringify(at.conditions)}`);
  const record = JSON.parse(factoryText(at.store, name) ?? '{}') as {
    template?: { addOns?: { name: string }[] };
    settings?: Record<string, unknown>;
  };
  const wiring = JSON.parse(fs.readFileSync(path.join(at.tree, 'factory.json'), 'utf8')) as { programs: object };
  return {
    addOns: (record.template?.addOns ?? []).map((one) => one.name),
    settings: record.settings ?? {},
    programs: Object.keys(wiring.programs),
  };
}

test('a factory that held github=true is upgraded onto the add-on github, its landing settings carried and github said removed', () => {
  const on = held('on');
  assert.deepEqual(on.addOns, ['github']);
  assert.equal(on.settings.ciCheck, 'gate');
  assert.equal(on.settings.landingRefresh, 'node x.ts cut');
  assert.equal(on.settings.landingDerives, 'a.json');
  assert.equal(on.settings.landingInstall, 'npm ci');
  assert.equal(Object.hasOwn(on.settings, 'github'), false);
  assert.deepEqual(on.programs, ['github']);
});

test('a factory that held github=false, or never set it, is upgraded onto local-landing', () => {
  for (const name of ['off', 'unset']) {
    const at = held(name);
    assert.deepEqual(at.addOns, ['local-landing'], name);
    assert.equal(Object.hasOwn(at.settings, 'github'), false, name);
    assert.deepEqual(at.programs, ['land'], name);
  }
});

const GONE = ['github', 'radiusAgentFacing', 'radiusCheckAffecting', 'radiusLessons', 'storeRoot'];

test('the plan of the upgrade says each setting this sdlc took away removed, one the factory set itself too, and drops none silently', async () => {
  const at = TREES.dry ?? assert.fail('dry');
  const plan = (await handled(storeEnv(path.dirname(at.store)), FACTORY_UPGRADE, ['dry', ...TO_NOW, '--dry-run'])) as {
    next: { removed?: readonly string[]; dropped: readonly string[] };
  };
  assert.deepEqual(plan.next.removed, GONE);
  assert.deepEqual(
    plan.next.dropped.filter((name) => GONE.includes(name)),
    [],
  );
});

test('REFUSED: a --set of a setting this sdlc took away, its way out the same upgrade without it', async () => {
  const at = TREES.dry ?? assert.fail('dry');
  await assert.rejects(
    handled(storeEnv(path.dirname(at.store)), FACTORY_UPGRADE, ['dry', ...TO_NOW, '--set', 'radiusLessons=docs/', '--dry-run']),
    (refused: { _tag?: string; details?: { causes?: { field: string }[]; remedies?: { command?: string }[] } }) => {
      assert.deepEqual([refused._tag, refused.details?.causes?.map(({ field }) => field)], ['Invalid', ['settings.radiusLessons']]);
      const ways = refused.details?.remedies?.map(({ command }) => command ?? '') ?? [];
      assert.ok(ways.length > 0 && ways.every((line) => !line.includes('radiusLessons')), ways.join('\n'));
      return true;
    },
  );
});
