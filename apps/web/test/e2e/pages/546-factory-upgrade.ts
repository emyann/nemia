import fs from 'node:fs';
import path from 'node:path';
import type { Page } from 'playwright';
import { photograph, themeOf } from '../board.ts';
import { expectVisible, idle, Refused, settled, watch } from '../checks.ts';
import { worked } from '../seed.ts';
import type { PageSpec } from '../visit.ts';
import { OUT, storeStatus, dropStoredFactory, store, storeFactory } from '../world.ts';

/** The factory the page files, made from the builtin template, and takes back at its end. */
const BEHIND = 'behind';
/** The version its base holds, below every version Nemia ships. */
const OLD = '0.9.0';
/** Two add-ons Nemia ships, each held at a version below the one it ships now: the second goes before the step the first brings. */
const ADD_ONS = ['local-landing', 'accept-files'];
/** The template it is made from: a builtin one, whose newer version the board learns from the api's list, with its add-ons behind too. */
const TEMPLATE = {
  source: 'sdlc',
  version: OLD,
  addOns: ADD_ONS.map((name) => ({ name, source: name, version: OLD, digest: 'sha256:e2e' })),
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

/** Go to the template tab of the factory `name`'s settings, on the board `base` is an address of. */
async function templateOf(page: Page, name: string, base: string) {
  await page.goto(new URL(`/factories/${name}/settings?tab=template`, base).href, { waitUntil: 'load' });
  await idle(page);
}

export default {
  /**
   * A factory whose builtin template has a newer version shows its upgrade on the Template tab: a Preview press asks the api's dry run,
   * which refuses it for the add-ons that must move too, and its way out, pressed, previews the upgrade with them: the page
   * draws what it merges, what it installs and what it would break, with one press that files the upgrade with the plan's digest,
   * offered only where nothing breaks. Where it is held, the page says why and offers no press. It runs in a page of its own, whose watch
   * sees that one refusal and nothing else.
   */
  name: 'factory-upgrade',
  route: '/',
  expect: async (visited) => {
    const page = await visited.context().newPage();
    const { problems } = watch(page);
    const folder = path.join(store!, 'factories', BEHIND);
    try {
      storeFactory(BEHIND, `${JSON.stringify({ volumes: worked([path.join(store!, 'checkout')]), template: TEMPLATE }, null, 2)}\n`);
      plantBase(folder);
      storeStatus(BEHIND, STATUS);
      await templateOf(page, BEHIND, visited.url());
      const available = page.locator('[data-upgrade="available"]');
      await expectVisible(available, 'a newer builtin version than the one applied is offered');
      await expectVisible(available.locator('[data-upgrade-preview-press]'), 'with a Preview press');
      if ((await available.locator('[data-upgrade-plan]').count()) !== 0)
        throw new Refused('the plan is not asked before Preview is pressed');
      await available.locator('[data-upgrade-preview-press]').click();
      const refusal = available.locator('[data-refused="upgrade"]');
      const move = refusal.locator('[data-fix-press]');
      await expectVisible(move, 'Preview is refused with a way out to press');
      const why = await refusal.locator('[data-blocked-message]').innerText();
      for (const name of ADD_ONS) if (!why.includes(name)) throw new Refused(`the refusal names ${name}, which must move too: ${why}`);
      const plan = available.locator('[data-upgrade-plan]');
      if ((await plan.count()) !== 0) throw new Refused('no plan is drawn before the add-ons to move were seen');
      await move.click();
      await expectVisible(plan, "the way out draws the api's plan");
      const named = await plan.locator('[data-plan-section="addons"]').innerText();
      for (const name of ADD_ONS) if (!named.includes(name)) throw new Refused(`the plan names the move of ${name}`);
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
      for (const name of ADD_ONS) {
        const moved = held.addOns?.find((one) => one.name === name)?.version;
        if (moved === undefined || moved === OLD) throw new Refused(`the filed upgrade moves ${name}, the factory's record says ${moved}`);
      }
      await expectVisible(page.locator('[data-upgrade="applying"]'), 'and the page says it is being applied, until a pass has');
      await idle(page);
      const seen = problems();
      const refusals = seen.filter((one) => one.startsWith('request answered 422: POST ') && one.endsWith('/upgrade?dryRun=All'));
      const others = seen.filter((one) => !refusals.includes(one) && !(one.startsWith('console error: ') && one.includes('status of 422')));
      if (refusals.length !== 1 || others.length)
        throw new Refused(
          `the first preview is the one request refused, and nothing else fails — ${seen.length} seen:\n    ${seen.join('\n    ')}`,
        );
    } finally {
      await page.close();
      dropStoredFactory(BEHIND);
      fs.rmSync(folder, { recursive: true, force: true });
    }
  },
} satisfies PageSpec;
