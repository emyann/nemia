import fs from 'node:fs';
import path from 'node:path';
import type { Locator, Page } from 'playwright';
import { photograph, themeOf } from '../board.ts';
import { expectCount, expectVisible, idle, Refused, settled, watch } from '../checks.ts';
import { FACTORIES, worked } from '../seed.ts';
import type { PageSpec } from '../visit.ts';
import { OUT, storeStatus, dropStoredFactory, store, storeFactory } from '../world.ts';

/** The factory the page files, made from a template, and takes back at its end. */
const SHAPED = 'shaped';
/** The template it is made from, as `nemia factory add --template` writes it into its file, a folder's. */
const TEMPLATE = { source: '/drafts/mill', version: '0.1.0' };
/** The settings the factory holds: two of the template's four, both away from their defaults. */
const SETTINGS = { heat: 5, courier: 'bike' };
/** ConflictsPending as the daemon writes it while no upgrade is under way (`NO_CONFLICTS`). */
const NO_UPGRADE = {
  type: 'ConflictsPending',
  status: 'False',
  reason: 'NoUpgrade',
  message: 'No upgrade is under way, so no change waits to be merged.',
};
/** Applied as the daemon writes it once the base holds the template. */
const RENDERED = {
  type: 'Applied',
  status: 'True',
  reason: 'Rendered',
  message: `The base holds ${TEMPLATE.source} at ${TEMPLATE.version}; the tree is yours to change.`,
};
/** Applied as the daemon writes it once the template's folder moved on to a version the factory was not applied at. */
const DRIFTED = {
  type: 'Applied',
  status: 'False',
  reason: 'VersionDrift',
  message: `The template is at version 0.2.0, and ${SHAPED} was applied at ${TEMPLATE.version}: its base and tree are left as they are.`,
};
/** What the daemon last wrote of the factory, with the conditions `applied` gives. */
const statusOf = (applied: typeof RENDERED) => ({
  version: TEMPLATE.version,
  template: 'mill',
  digest: 'sha256:e2e',
  params: SETTINGS,
  conditions: [applied, NO_UPGRADE],
});

/** The template's manifest: two groups of settings and one of none, and the hire the factory changes. */
const MANIFEST = [
  'apiVersion: nemia.dev/v1alpha1',
  'kind: FactoryTemplate',
  'metadata:',
  '  name: mill',
  '  description: A small mill, cast and shipped.',
  'spec:',
  '  version: 0.1.0',
  '  settings:',
  '    heat: { type: number, description: How hot the furnace runs., default: 3, group: Mill floor }',
  '    shift: { type: string, description: Which shift the floor works., default: day, group: Mill floor }',
  '    courier: { type: string, description: How orders leave the mill., default: van, group: Dispatch }',
  '    notes: { type: string, description: A line the foreman keeps., default: none }',
  '  hires:',
  '    cast/pour: smith',
  '',
].join('\n');

/** The workflow and agents the template brings, each file's path under `workflows/` and its text. */
const MILL_FILES: ReadonlyArray<readonly [string, string]> = [
  ['cast/WORKFLOW.md', '---\ndescription: Pours an order into its mould and packs it.\n---\n'],
  ['cast/pour.md', '---\nkind: step\nplace: git\n---\nPour it.\n'],
  ['cast/pack.md', '---\nkind: step\nplace: git\nharness: claude\ngate: true\nafter: pour\n---\nPack it.\n'],
  ['agents/smith.md', '---\nrole: Caster\ndescription: Pours the metal.\nharness: claude\nmodel: sonnet\n---\nPour well.\n'],
  ['agents/courier.md', '---\nrole: Carrier\ndescription: Takes an order to its door.\nharness: claude\nmodel: sonnet\n---\nDeliver.\n'],
];

/** Writes the file `at` under `dir` with `text`, its folders made. */
function put(dir: string, at: string, text: string) {
  fs.mkdirSync(path.dirname(path.join(dir, at)), { recursive: true });
  fs.writeFileSync(path.join(dir, at), text);
}

/** The base the controller leaves (`applied/`) and the source it keeps (`applied-source/mill/`), as the api reads them. */
function plantBase(folder: string) {
  put(folder, 'applied/factory.json', JSON.stringify({ workflows: ['cast'], hires: { 'cast/pour': 'smith' } }));
  put(folder, 'tree/factory.json', JSON.stringify({ workflows: ['cast'], hires: { 'cast/pour': 'courier' } }));
  put(folder, 'applied-source/mill/nemia.yaml', MANIFEST);
  for (const [at, text] of MILL_FILES) {
    put(folder, `applied/workflows/${at}`, text);
    put(folder, `applied-source/mill/workflows/${at}`, text);
  }
}

/** Go to the page `at` of the factory `name`, its address for none, read again. */
async function factoryAt(page: Page, name: string, at = '') {
  await page.goto(new URL(`/factories/${name}${at}`, page.url()).href, { waitUntil: 'load' });
  await idle(page);
}

/** Go to the template tab of the factory `name`'s settings, read again. */
const settingsOf = (page: Page, name: string) => factoryAt(page, name, '/settings?tab=template');

/** Photograph the page `page` shows, as `what`, once it has settled. */
async function pictured(page: Page, what: string) {
  await settled(page);
  await photograph(page, path.join(OUT, `factory-template-${what}-${await themeOf(page)}.png`));
}

/** The text `text` is in `locator`, as `assertion` says. */
const expectText = (locator: Locator, text: string, assertion: string) => expectVisible(locator.filter({ hasText: text }), assertion);

/** The view the inspector draws, as it marks itself. */
const view = (page: Page, name: string) => page.locator(`[data-template-view="${name}"]`);

export default {
  /**
   * A factory made from a template shows it as a tree with an inspector on its Settings, read through the template it applied: the root
   * (what is yours, the upgrade state and each condition the daemon wrote), a workflow with the hire that is the factory's own marked
   * YOURS, an agent with the steps it is hired into, and Settings, "N of M changed", under the template's groups, a row opened to its
   * line. Where the template cannot be read yet, the api's words stand over the conditions, drift in the failure colour. A factory made
   * from none has no Template tab. Each state photographed.
   */
  name: 'factory-template',
  route: '/',
  expect: async (page) => {
    const file = SHAPED;
    const folder = path.join(store!, 'factories', SHAPED);
    const tab = page.locator(`[data-template-tab="${SHAPED}"]`);
    try {
      storeFactory(
        file,
        `${JSON.stringify({ volumes: worked([path.join(store!, 'checkout')]), template: TEMPLATE, settings: SETTINGS }, null, 2)}\n`,
      );
      await factoryAt(page, SHAPED, '/runs');
      await expectCount(page.locator('[data-template-tab]'), 0, "the factory's Runs draw no template");

      storeStatus(SHAPED, statusOf(DRIFTED));
      const refused = await page.context().newPage();
      try {
        const { problems } = watch(refused);
        await refused.goto(new URL(`/factories/${SHAPED}/settings?tab=template`, page.url()).href, { waitUntil: 'load' });
        await idle(refused);
        await expectVisible(refused.getByRole('tab', { name: 'Template', selected: true }), 'the Template tab is the open one');
        await expectVisible(
          view(refused, 'template').locator('[data-read-trouble]'),
          'before the base is kept, the api says why it cannot be read',
        );
        await expectVisible(
          refused
            .locator(`[data-template-tab="${SHAPED}"]`)
            .locator('[data-condition="Applied"][data-condition-status="False"][data-amiss] [data-color="error"]'),
          'Applied False, the template drifted, is amiss, in the destructive colour',
        );
        await expectVisible(refused.getByText(DRIFTED.message), 'with what the daemon says');
        await pictured(refused, 'refused');
        const others = problems().filter((p) => !/\b404\b/.test(p));
        if (others.length)
          throw new Refused(`the refused page saw its unreadable template and nothing else — it saw:\n    ${others.join('\n    ')}`);
      } finally {
        await refused.close();
      }

      plantBase(folder);
      storeStatus(SHAPED, statusOf(RENDERED));
      await settingsOf(page, SHAPED);
      await expectVisible(view(page, 'template'), 'read, the tab opens on the template itself');
      await expectVisible(view(page, 'template').getByText('A small mill, cast and shipped.'), "with the template's description");
      await expectText(
        view(page, 'template').locator('[data-yours-hire="cast/pour"]'),
        'courier',
        'the hire that differs is listed as yours',
      );
      await expectVisible(view(page, 'template').getByText('2 settings changed'), 'with the settings changed');
      await expectVisible(
        tab.locator('[data-condition="Applied"]:not([data-amiss]) [data-color="secondary"]'),
        'Applied True is as it should be',
      );
      await expectCount(tab.locator('[data-template-node="mcp"][data-empty]'), 1, 'an empty branch is dimmed');
      await pictured(page, 'root');

      await tab.locator('[data-template-node="workflow:cast"]').click();
      await expectVisible(view(page, 'workflow'), 'picking a workflow opens its steps');
      await expectVisible(view(page, 'workflow').locator('[data-step="pour"] [data-yours-tag]'), "the factory's own hire is marked YOURS");
      await expectText(view(page, 'workflow').locator('[data-step="pack"]'), 'Gate', 'a gate says so');
      await pictured(page, 'workflow');

      await tab.locator('[data-template-node="agents"]').click();
      await view(page, 'agents').locator('[data-node-link="agent:courier"]').click();
      await expectVisible(view(page, 'agent'), 'picking an agent opens it');
      await expectText(view(page, 'agent').locator('[data-agent-line="Hired into"]'), 'cast/pour', 'with the step it is hired into');
      await pictured(page, 'agent');

      await tab.locator('[data-template-node="settings"]').click();
      await expectText(view(page, 'settings').locator('h2'), '2 of 4 changed', 'Settings says how many changed');
      await expectCount(view(page, 'settings').locator('[data-setting]'), 2, 'the changed ones first');
      await pictured(page, 'settings');
      await view(page, 'settings').locator('[data-show="all"]').click();
      await expectCount(view(page, 'settings').locator('[data-setting]'), 4, 'the switch shows all');
      const headings = await view(page, 'settings')
        .locator('[data-setting-heading]')
        .evaluateAll((els) => els.map((e) => e.getAttribute('data-setting-heading')));
      if (headings.join() !== 'Mill floor,Dispatch')
        throw new Error(`the groups come in the order the template names them, not ${headings.join()}`);
      await expectText(view(page, 'settings').locator('[data-setting]').last(), 'notes', 'the setting of no group comes last');
      await view(page, 'settings').locator('[data-setting="heat"] button').first().click();
      await expectText(
        view(page, 'settings').locator('[data-setting="heat"]'),
        '--set heat=5 --dry-run',
        'a row opens to the line to copy',
      );
      await expectCount(view(page, 'settings').locator('input, textarea'), 0, 'nothing is edited here');
      await pictured(page, 'setting-opened');

      await settingsOf(page, FACTORIES.hiring.name);
      await expectVisible(page.locator(`[data-factory-settings="${FACTORIES.hiring.name}"]`), "the untemplated factory's Settings");
      await expectCount(page.locator('[data-template-tab]'), 0, 'a factory made from no template shows none');
      await expectCount(page.getByRole('tab', { name: 'Template' }), 0, 'and has no Template tab');
    } finally {
      dropStoredFactory(file);
      fs.rmSync(folder, { recursive: true, force: true });
    }
  },
} satisfies PageSpec;
