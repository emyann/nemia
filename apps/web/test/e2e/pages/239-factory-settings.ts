import fs from 'node:fs';
import path from 'node:path';
import type { Locator, Page } from 'playwright';
import { factoriesAnswered, photograph, settingsOf, themeOf } from '../board.ts';
import { expectCount, expectTexts, expectVisible, idle, Refused, settled, WAIT_MS } from '../checks.ts';
import { FACTORIES, WORKFLOWS } from '../seed.ts';
import type { PageSpec } from '../visit.ts';
import { OUT, store, storeFactory, storedFactory } from '../world.ts';

/** The factory whose settings the page reads and writes: its first folder is the e2e's checkout. */
const FACTORY = FACTORIES.hiring.name;
/** The words the page keeps in the store as what Nemia reads. */
const WORDS = 'Run the checks before every commit, and say in the message why the change is made.';
/** The rule the page adds. */
const RULE = '- **Never push on a Friday.** A change comes with the test that proves it.';
/** The same rule, edited. */
const EDITED = '- **Never push on a Friday.** Say why in the message.';
/** A rules file of sections, as the store holds one: rules at the top, a section with a lead, a paragraph alone, and plain bullets. */
const SECTIONED = [
  '- **Ask first.** Nothing lands without a word.',
  '- **When a call your work needs is refused, do not route around it in silence**: sign off with it at the top.',
  '',
  '## Routing',
  '',
  'Cards go by what they ask.',
  '',
  '- **intake**: an idea still loose.',
  '',
  '## Effect',
  '',
  'Before you read a file that imports effect, read its docs.',
  '',
  '## Git',
  '',
  '- Commit on your branch.',
  '- **A step never pushes.** The run does it.',
  '',
].join('\n');
/** The entries the page lists for `SECTIONED`: four rules and three sections' own text. */
const SECTIONED_ENTRIES = 7;
/** A file of the checkout the page points what Nemia reads at: the WORKFLOW.md of the workflow `dev`. */
const README = path.join('workflows', WORKFLOWS.good.name, 'WORKFLOW.md');

/** The route a press writes: the factory's words (its rules and what Nemia reads). */
const WORDS_ROUTE = `/api/factories/${FACTORY}/words`;

/** Press `press` and wait for the api's answer to the next write to the words route, refusing any but a 200. */
async function wrote(page: Page, what: string, press: () => Promise<void>) {
  const [answer] = await Promise.all([
    page.waitForResponse((r) => r.request().method() === 'PUT' && new URL(r.url()).pathname === WORDS_ROUTE, { timeout: WAIT_MS }),
    press(),
  ]);
  if (answer.status() !== 200) throw new Refused(`${what} writes — the api answered ${answer.status()}: ${await answer.text()}`);
  await idle(page);
}

/** The tabs offered, each pressed in turn, its place in the address, and the tab kept on a reload. */
async function walkTabs(page: Page) {
  const base = `/factories/${FACTORY}/settings`;
  await expectVisible(page.getByRole('heading', { level: 1, name: FACTORY }), "the page is headed with the factory's name");
  await expectCount(page.getByRole('heading', { name: 'Cost lines' }), 0, "cost lines are set on a workflow's page, not here");
  await expectCount(page.locator('[data-factory-home]'), 0, 'the Home card is gone');
  const tabs = page.getByRole('tablist', { name: 'Settings' }).getByRole('tab');
  const names = (await tabs.allTextContents()).map((t) => t.replace(/\s*\d+$/, ''));
  if (JSON.stringify(names) !== JSON.stringify(['General', 'Automation', 'Rules']))
    throw new Refused(`a factory with no template offers General, Automation and Rules — it offers ${JSON.stringify(names)}`);
  for (const [tab, search] of [
    ['Rules', '?tab=rules'],
    ['Automation', '?tab=automation'],
    ['General', ''],
  ] as const) {
    await page.getByRole('tab', { name: new RegExp(`^${tab}`) }).click();
    await page.waitForURL((url) => url.pathname === base && url.search === search, { timeout: WAIT_MS });
    await expectVisible(page.getByRole('tab', { name: new RegExp(`^${tab}`), selected: true }), `${tab} is the open tab`);
  }
  await page.goto(new URL(`${base}?tab=rules`, page.url()).href, { waitUntil: 'load' });
  await idle(page);
  await expectVisible(page.locator('section[data-factory-rules]'), 'reloaded on ?tab=rules, the Rules tab is open');
  await page.getByRole('tab', { name: /^General/ }).click();
  await idle(page);
}

/** The status line's items, each a link to the tab it opens. */
async function followStatus(page: Page) {
  const line = page.locator('[data-settings-glance]');
  for (const item of ['nemia', 'access']) await expectVisible(line.locator(`[data-glance="${item}"]`), `the status line shows ${item}`);
  await expectCount(line.locator('[data-glance="template"]'), 0, 'a factory made from no template has no Template item');
  await line.locator('[data-glance="access"]').click();
  await page.waitForURL((url) => url.search === '', { timeout: WAIT_MS });
  await expectVisible(page.locator('[data-factory-access-section]'), 'the Access item opens General, where Access is');
}

/** The ⋯ beside the name holds the session command, where the api answers one. */
async function openMenu(page: Page) {
  const home = (await factoriesAnswered(page)).find((f) => f.name === FACTORY)?.commands.home ?? null;
  const menu = page.locator('[data-settings-menu]');
  if (home === null) return expectCount(menu, 0, 'a factory with no home has no ⋯');
  await menu.click();
  await expectVisible(page.getByRole('menuitem', { name: 'Copy session command' }), 'the ⋯ holds the session command');
  await page.keyboard.press('Escape');
}

/** The rules: none yet; one added, saved to the store's file; edited in place; cleared, asked twice. */
async function keepRules(page: Page, kept: string) {
  await page.goto(new URL(`/factories/${FACTORY}/settings?tab=rules`, page.url()).href, { waitUntil: 'load' });
  await idle(page);
  const section = page.locator('section[data-factory-rules]');
  const shown = await section.locator('[data-rules-file]').textContent();
  if (shown !== kept) throw new Refused(`the rules name the file they are kept in, ${kept} — they name ${JSON.stringify(shown)}`);
  await expectVisible(section.getByText('Nothing written yet.'), 'a factory with no rules says so');
  await section.getByRole('button', { name: 'Add a rule' }).click();
  await section.getByRole('textbox', { name: 'New rule' }).fill(RULE);
  await wrote(page, 'Save', () => section.getByRole('button', { name: 'Save', exact: true }).click());
  if (!fs.existsSync(kept) || fs.readFileSync(kept, 'utf8') !== `${RULE}\n`)
    throw new Refused(`saved, the rules are ${kept}'s — it holds ${fs.existsSync(kept) ? fs.readFileSync(kept, 'utf8') : 'nothing'}`);
  await expectVisible(section.locator('[data-outline-item="1"]'), 'the outline lists the rule');
  await page.reload({ waitUntil: 'load' });
  await idle(page);
  await expectVisible(section.locator('[data-reader-text]', { hasText: 'Never push on a Friday' }), 'the rule, read again');
  await section.getByRole('button', { name: 'Edit', exact: true }).click();
  const box = section.getByRole('textbox', { name: 'Words' });
  if ((await box.inputValue()) !== RULE) throw new Refused(`Edit holds the rule's own words — ${await box.inputValue()}`);
  await box.fill(EDITED);
  await wrote(page, 'Save', () => section.getByRole('button', { name: 'Save', exact: true }).click());
  if (fs.readFileSync(kept, 'utf8') !== `${EDITED}\n`)
    throw new Refused(`edited in place, the file holds the edit — ${fs.readFileSync(kept, 'utf8')}`);
  await settled(page);
  await photograph(page, path.join(OUT, `factory-settings-rules-${await themeOf(page)}.png`));
  await page.getByRole('button', { name: 'More about the rules' }).click();
  await page.getByRole('menuitem', { name: 'Clear…' }).click();
  await expectVisible(section.locator('[data-rules-clear-asks]'), 'Clear asks once more before it removes them');
  await wrote(page, 'Clear', () => section.getByRole('button', { name: 'Clear', exact: true }).click());
  if (fs.existsSync(kept)) throw new Refused(`cleared, ${kept} is gone`);
}

/** A rules file of sections: every section's heading in the file's order, every entry counted, and Next walking to the last. */
async function readSections(page: Page, kept: string) {
  fs.mkdirSync(path.dirname(kept), { recursive: true });
  fs.writeFileSync(kept, SECTIONED);
  try {
    await page.reload({ waitUntil: 'load' });
    await idle(page);
    const section = page.locator('section[data-factory-rules]');
    await expectTexts(section.locator('[data-outline-group]'), ['Routing', 'Effect', 'Git'], "each section's heading, in the file's order");
    await expectCount(section.locator('[data-outline-item]'), SECTIONED_ENTRIES, "every rule and each section's own text listed");
    await expectTexts(section.locator('[data-reader-place]'), [`1 of ${SECTIONED_ENTRIES}`], 'the count counts them all');
    for (let n = 1; n < SECTIONED_ENTRIES; n++) await section.getByRole('button', { name: 'Next', exact: true }).click();
    await expectTexts(
      section.locator('[data-reader-place]'),
      [`${SECTIONED_ENTRIES} of ${SECTIONED_ENTRIES}`],
      'Next walks across the sections',
    );
  } finally {
    fs.rmSync(kept, { force: true });
  }
}

/** At 360 pixels, what waits on the person (a rules file that does not read) stands above what the runs hold on the disk. */
async function waitsAboveDisk(page: Page, kept: string) {
  const size = page.viewportSize()!;
  fs.mkdirSync(path.dirname(kept), { recursive: true });
  fs.writeFileSync(kept, '---\nmodel: none\n---\n');
  try {
    await page.setViewportSize({ width: 360, height: size.height });
    await page.reload({ waitUntil: 'load' });
    await idle(page);
    const [waits, disk] = [page.locator('[data-settings-waits]'), page.locator('[data-glance-disk]')];
    await expectVisible(waits, 'rules that do not read wait on the person');
    await expectVisible(disk, 'what the runs hold on the disk is shown');
    const [above, below] = await Promise.all([waits.boundingBox(), disk.boundingBox()]);
    if (!above || !below || above.y + above.height > below.y)
      throw new Refused(
        `narrow, what waits stands above the disk — it ends at ${above && above.y + above.height}, the disk starts at ${below?.y}`,
      );
  } finally {
    fs.rmSync(kept, { force: true });
    await page.setViewportSize(size);
  }
}

/** Where the reader says what Nemia reads is kept, and the file it names. */
async function expectKept(section: Locator, kept: 'store' | 'folder', file: string, assertion: string) {
  await expectVisible(section.locator(`[data-instruction-kept="${kept}"]`), assertion);
  const said = await section.locator('[data-instruction-file]').textContent();
  if (!said?.endsWith(file)) throw new Refused(`${assertion}: the file it names is ${file} — it names ${JSON.stringify(said)}`);
}

/** What Nemia reads: opened from the Nemia card, read from NEMIA.md, pointed at a file, kept in the store and edited, then cleared. */
async function keepWhatNemiaReads(page: Page, checkout: string, stored: string, factoryName: string) {
  await page.goto(new URL(`/factories/${FACTORY}/settings`, page.url()).href, { waitUntil: 'load' });
  await idle(page);
  await page.locator('[data-nemia-reads-link]').click();
  await page.waitForURL((url) => url.search === '?open=instruction', { timeout: WAIT_MS });
  const section = page.locator('section[data-factory-instruction]');
  await expectVisible(section.getByText('No step is told it', { exact: false }), 'it says no step is told it');
  await expectKept(section, 'folder', path.join(checkout, 'NEMIA.md'), "by default it is read from NEMIA.md in the factory's folder");
  await expectCount(page.getByRole('button', { name: 'Edit', exact: true }), 0, 'a folder-kept file is read only');
  await page.getByRole('button', { name: 'Where it is kept' }).click();
  await page.getByRole('menuitem', { name: 'Read another file…' }).click();
  await section.getByRole('textbox', { name: 'File path' }).fill(README);
  await wrote(page, 'Read', () => section.getByRole('button', { name: 'Read' }).click());
  await expectKept(section, 'folder', path.join(checkout, README), 'pointed at a file, it is read from it');
  await expectVisible(section.locator('[data-reader-text]'), "and the file's words are shown");
  const record = JSON.parse(storedFactory(factoryName)) as { instruction?: unknown };
  if (JSON.stringify(record.instruction) !== JSON.stringify({ path: README }))
    throw new Refused(`the factory's file names the path — it says ${JSON.stringify(record.instruction)}`);
  await wrote(page, 'Back to NEMIA.md', async () => {
    await page.getByRole('button', { name: 'Where it is kept' }).click();
    await page.getByRole('menuitem', { name: 'Back to NEMIA.md' }).click();
  });
  await expectKept(section, 'folder', path.join(checkout, 'NEMIA.md'), 'Back to NEMIA.md reads NEMIA.md again');
  await wrote(page, 'Keep in store', async () => {
    await page.getByRole('button', { name: 'Where it is kept' }).click();
    await page.getByRole('menuitem', { name: 'Keep in store' }).click();
  });
  await expectKept(section, 'store', stored, 'kept in the store, it is read from the store');
  await section.getByRole('button', { name: 'Edit', exact: true }).click();
  await section.getByRole('textbox', { name: 'Words' }).fill(WORDS);
  await wrote(page, 'Save', () => section.getByRole('button', { name: 'Save', exact: true }).click());
  if (!fs.existsSync(stored) || fs.readFileSync(stored, 'utf8').trim() !== WORDS)
    throw new Refused(`saved, the words are ${stored}'s — it holds ${fs.existsSync(stored) ? fs.readFileSync(stored, 'utf8') : 'nothing'}`);
  await settled(page);
  await photograph(page, path.join(OUT, `factory-settings-store-${await themeOf(page)}.png`));
  await wrote(page, 'Clear', async () => {
    await page.getByRole('button', { name: 'Where it is kept' }).click();
    await page.getByRole('menuitem', { name: 'Clear…' }).click();
    await section.getByRole('button', { name: 'Clear', exact: true }).click();
  });
  if (fs.existsSync(stored)) throw new Refused(`cleared, ${stored} is gone`);
  await wrote(page, 'Back to NEMIA.md', async () => {
    await page.getByRole('button', { name: 'Where it is kept' }).click();
    await page.getByRole('menuitem', { name: 'Back to NEMIA.md' }).click();
  });
}

/** A factory's file as the door reads it: one written before the counter reads as generation 1, so writing it 1 changes nothing. */
const asRead = (text: string) => ({ generation: 1, ...(JSON.parse(text) as Record<string, unknown>) }) as Record<string, unknown>;

export default {
  /**
   * A factory's settings, reached by the Settings place of its pane: General, Automation and Rules for a factory made from no template,
   * each tab pressed with its place in the address and kept on a reload; the status line's items opening their tab; the ⋯ holding the
   * session command. Its rules: none yet, one added, edited in place, then cleared, asked twice; a file of sections, every entry
   * listed; one that does not read, which waits above the disk's lines on a phone. What Nemia reads, opened from the
   * Nemia card: read from NEMIA.md, pointed at a file of the folder, then kept in the store and edited there, cleared, and put back.
   * The factory's file and the store's folder for it are taken back whatever happens.
   */
  name: 'factory-settings',
  route: `/factories/${FACTORY}/runs`,
  expect: async (page) => {
    const checkout = path.join(store!, 'checkout');
    const folder = path.join(store!, 'factories', FACTORY);
    const factoryText = storedFactory(FACTORY);
    if (!fs.existsSync(path.join(checkout, README))) throw new Refused(`the checkout holds ${README} for the page to point at`);
    if (fs.existsSync(path.join(checkout, 'NEMIA.md'))) throw new Refused('the checkout holds no NEMIA.md: the page reads it as none yet');
    try {
      await settingsOf(page).click();
      await page.waitForURL((url) => url.pathname === `/factories/${FACTORY}/settings`, { timeout: WAIT_MS });
      await idle(page);
      await walkTabs(page);
      await followStatus(page);
      await openMenu(page);
      await settled(page);
      await photograph(page, path.join(OUT, `factory-settings-general-${await themeOf(page)}.png`));
      await keepRules(page, path.join(folder, 'RULES.md'));
      await readSections(page, path.join(folder, 'RULES.md'));
      await waitsAboveDisk(page, path.join(folder, 'RULES.md'));
      await keepWhatNemiaReads(page, checkout, path.join(folder, 'NEMIA.md'), FACTORY);
      if (JSON.stringify(asRead(storedFactory(FACTORY))) !== JSON.stringify(asRead(factoryText)))
        throw new Refused(`back to NEMIA.md, the factory's file is as it was — it holds ${storedFactory(FACTORY)}`);
    } finally {
      storeFactory(FACTORY, factoryText);
      fs.rmSync(folder, { recursive: true, force: true });
    }
  },
} satisfies PageSpec;
