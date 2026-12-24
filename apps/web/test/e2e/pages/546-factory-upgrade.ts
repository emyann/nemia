import fs from 'node:fs';
import path from 'node:path';
import type { Page } from 'playwright';
import { photograph, themeOf } from '../board.ts';
import { expectVisible, idle, Refused, settled } from '../checks.ts';
import { worked } from '../seed.ts';
import type { PageSpec } from '../visit.ts';
import { OUT, storeStatus, dropStoredFactory, store, storeFactory } from '../world.ts';

/** The factory the page files, made from the builtin template, and takes back at its end. */
const BEHIND = 'behind';
/** The version its base holds, below every version Nemia ships. */
const OLD = '1.0.0';
/** An add-on Nemia ships, held at a version below the one it ships now. */
const ADD_ON = 'approve-candidates';
/** The template it is made from: a builtin one, whose newer version the board learns from the api's list, with an add-on behind too. */
const TEMPLATE = {
  source: 'sdlc',
  version: OLD,
  addOns: [{ name: ADD_ON, source: ADD_ON, version: OLD, digest: 'sha256:e2e' }],
};
/** What the daemon last wrote of the factory: the base at the old version, no upgrade under way. */
const STATUS = {
  version: OLD,
  template: 'sdlc',
  digest: 'sha256:e2e',
  params: {},
  observedGeneration: 1,
  conditions: [
    { type: 'Applied', status: 'True', reason: 'Rendered', message: `The base holds sdlc at ${OLD}; the tree is yours to change.` },
    {
      type: 'ConflictsPending',
      status: 'False',
      reason: 'NoUpgrade',
      message: 'No upgrade is under way, so no change waits to be merged.',
    },
  ],
};

/** Writes the file `at` under `dir` with `text`, its folders made. */
function put(dir: string, at: string, text: string) {
  fs.mkdirSync(path.dirname(path.join(dir, at)), { recursive: true });
  fs.writeFileSync(path.join(dir, at), text);
}

/** The base the controller leaves: an empty tree at the old version, and the manifest it was rendered from. */
function plantBase(folder: string) {
  put(folder, 'applied/factory.json', JSON.stringify({ workflows: [], hires: {} }));
  put(folder, 'tree/factory.json', JSON.stringify({ workflows: [], hires: {} }));
  put(
    folder,
    'applied-source/sdlc/nemia.yaml',
    ['apiVersion: nemia.dev/v1alpha1', 'kind: FactoryTemplate', 'metadata:', '  name: sdlc', 'spec:', `  version: ${OLD}`, ''].join('\n'),
  );
}

/** Go to the template tab of the factory `name`'s settings, read again. */
async function templateOf(page: Page, name: string) {
  await page.goto(new URL(`/factories/${name}/settings?tab=template`, page.url()).href, { waitUntil: 'load' });
  await idle(page);
}

export default {
  /**
   * A factory whose builtin template has a newer version shows its upgrade on the Template tab: a Preview press asks the api's dry run,
   * which names the add-on that must move too, and the press under it previews the upgrade with it: the page
   * draws what it merges, what it installs and what it would break, with one press that files the upgrade with the plan's digest,
   * offered only where nothing breaks. Where it is held, the page says why and offers no press.
   */
  name: 'factory-upgrade',
  route: '/',
  expect: async (page) => {
    const folder = path.join(store!, 'factories', BEHIND);
    try {
      storeFactory(BEHIND, `${JSON.stringify({ volumes: worked([path.join(store!, 'checkout')]), template: TEMPLATE }, null, 2)}\n`);
      plantBase(folder);
      storeStatus(BEHIND, STATUS);
      await templateOf(page, BEHIND);
      const available = page.locator('[data-upgrade="available"]');
      await expectVisible(available, 'a newer builtin version than the one applied is offered');
      await expectVisible(available.locator('[data-upgrade-preview-press]'), 'with a Preview press');
      if ((await available.locator('[data-upgrade-plan]').count()) !== 0)
        throw new Refused('the plan is not asked before Preview is pressed');
      await available.locator('[data-upgrade-preview-press]').click();
      const moves = available.locator('[data-upgrade-moves]');
      await expectVisible(moves.locator(`[data-upgrade-move="${ADD_ON}"]`), 'Preview names the add-on that must move too');
      const plan = available.locator('[data-upgrade-plan]');
      if ((await plan.count()) !== 0) throw new Refused('no plan is drawn before the add-on to move was seen');
      await moves.locator('[data-upgrade-moves-press]').click();
      await expectVisible(plan, "Preview with it draws the api's plan");
      if (!(await plan.locator('[data-plan-section="addons"]').innerText()).includes(ADD_ON))
        throw new Refused(`the plan names the move of ${ADD_ON}`);
      await expectVisible(plan.locator('[data-plan-section="merged"]'), 'with the files that merge cleanly');
      await expectVisible(plan.locator('[data-plan-section="installs"]'), 'what it installs, read from the files');
      if ((await available.locator('[data-upgrade-held]').count()) !== 0) throw new Refused('a clean merge is not held');
      await settled(page);
      await photograph(page, path.join(OUT, `factory-upgrade-preview-${await themeOf(page)}.png`));
      const newest = (await available.locator('h3').first().innerText()).split('→')[1]?.trim() ?? '';
      const filed = page.waitForResponse(
        (r) => r.request().method() === 'POST' && !r.url().includes('dryRun') && new URL(r.url()).pathname.endsWith('/upgrade'),
      );
      await available.locator('[data-upgrade-press]').click();
      const answer = await filed;
      if (answer.status() !== 200)
        throw new Refused(`Upgrade files the plan's digest — the api answered ${answer.status()} ${await answer.text()}`);
      type Held = { version?: string; addOns?: { name: string; version: string }[] };
      const held = await page.evaluate(async (name) => {
        const read = await fetch(`/api/factories/${name}`);
        return ((await read.json()) as { spec?: { template?: Held } }).spec?.template;
      }, BEHIND);
      if (held?.version !== newest) throw new Refused(`the filed upgrade wants ${newest}, the factory's record says ${held?.version}`);
      const moved = held.addOns?.find((one) => one.name === ADD_ON)?.version;
      if (moved === undefined || moved === OLD) throw new Refused(`the filed upgrade moves ${ADD_ON}, the factory's record says ${moved}`);
      await expectVisible(page.locator('[data-upgrade="applying"]'), 'and the page says it is being applied, until a pass has');
      await idle(page);
    } finally {
      dropStoredFactory(BEHIND);
      fs.rmSync(folder, { recursive: true, force: true });
    }
  },
} satisfies PageSpec;
