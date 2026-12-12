import fs from 'node:fs';
import path from 'node:path';
import type { Locator, Page } from 'playwright';
import { photograph, settingsOf, themeOf } from '../board.ts';
import { expectCount, expectVisible, idle, Refused, settled, WAIT_MS } from '../checks.ts';
import { FACTORIES, WORKFLOWS } from '../seed.ts';
import type { PageSpec } from '../visit.ts';
import { OUT, store, storeFactory, storedFactory } from '../world.ts';

/** The factory whose settings the page reads and writes: its first folder is the e2e's checkout. */
const FACTORY = FACTORIES.hiring.name;
/** The words the page keeps in the store. */
const WORDS = 'Run the checks before every commit, and say in the message why the change is made.';
/** The rules the page writes for the factory. */
const RULES = 'Never push on a Friday. A change comes with the test that proves it.';
/** A file of the checkout the page points the instruction at: the WORKFLOW.md of the workflow `dev`. */
const README = path.join('workflows', WORKFLOWS.good.name, 'WORKFLOW.md');

/** The route a press writes: the factory's words (its rules and instruction). */
const WORDS_ROUTE = `/api/factories/${FACTORY}/words`;

/** The answer to the next `method` on the words route. */
const answered = (page: Page, method: 'PUT') =>
  page.waitForResponse((r) => r.request().method() === method && new URL(r.url()).pathname === WORDS_ROUTE, { timeout: WAIT_MS });

/** Press `button` in `section`, wait for the api's answer to `method` on the words route, and refuse any but a 200. */
async function wrote(page: Page, section: Locator, button: string, method: 'PUT') {
  const [answer] = await Promise.all([answered(page, method), section.getByRole('button', { name: button, exact: true }).click()]);
  if (answer.status() !== 200) throw new Refused(`${button} writes — the api answered ${answer.status()}: ${await answer.text()}`);
  await idle(page);
}

/**
 * The factory's rules, above its instruction: none yet, and no Clear offered; written, they are the store's file, said saved, and read
 * again on a reload; cleared, asked twice, the file is gone. The instruction's block says it is Nemia's, told to no step.
 */
async function keepRules(page: Page, kept: string) {
  const section = page.locator('section[data-factory-rules]');
  const instruction = page.locator('section[data-factory-instruction]');
  const above = await section.evaluate(
    (el, other) => Boolean(other && el.compareDocumentPosition(other) & 4),
    await instruction.elementHandle(),
  );
  if (!above) throw new Refused("the factory's rules are drawn above its instruction");
  await expectVisible(
    section.locator('[data-rules-told]', {
      hasText:
        "Told to every agent hired into this factory, after its custom instructions and before the step's own policy. Runs already started keep what they were told.",
    }),
    'the rules say who is told them, where in the order, and that a run keeps what it was told',
  );
  await expectVisible(
    instruction.getByText('What Nemia is to know about this factory', { exact: false }),
    "the instruction's block says it is Nemia's",
  );
  await expectVisible(instruction.getByText('no step of a run is told it', { exact: false }), 'and that no step is told it');
  const shown = await section.locator('[data-rules-file]').textContent();
  if (shown !== kept) throw new Refused(`the rules name the file they are kept in, ${kept} — they name ${JSON.stringify(shown)}`);
  const words = section.getByRole('textbox', { name: 'Words' });
  if ((await words.inputValue()) !== '') throw new Refused(`a factory with no rules shows none — ${await words.inputValue()}`);
  await expectCount(section.getByRole('button', { name: 'Clear…' }), 0, 'with no rules kept, there is nothing to clear');
  await words.fill(RULES);
  await wrote(page, section, 'Save', 'PUT');
  if (!fs.existsSync(kept) || fs.readFileSync(kept, 'utf8') !== `${RULES}\n`)
    throw new Refused(`saved, the rules are ${kept}'s — it holds ${fs.existsSync(kept) ? fs.readFileSync(kept, 'utf8') : 'nothing'}`);
  await expectVisible(section.locator('[data-rules-done]', { hasText: 'Saved' }), 'the page says they are saved');
  await page.reload({ waitUntil: 'load' });
  await idle(page);
  await expectVisible(words, 'the rules, read again');
  if ((await words.inputValue()) !== RULES) throw new Refused(`reloaded, the rules are read again — ${await words.inputValue()}`);
  await settled(page);
  await photograph(page, path.join(OUT, `factory-settings-rules-${await themeOf(page)}.png`));
  await section.getByRole('button', { name: 'Clear…' }).click();
  await expectVisible(section.locator('[data-rules-clear-asks]'), 'Clear asks once more before it removes them');
  await settled(page);
  await photograph(section, path.join(OUT, `factory-settings-rules-clear-${await themeOf(page)}.png`));
  await wrote(page, section, 'Clear', 'PUT');
  if (fs.existsSync(kept)) throw new Refused(`cleared, ${kept} is gone`);
  if ((await words.inputValue()) !== '') throw new Refused(`cleared, the rules are empty — ${await words.inputValue()}`);
  await expectVisible(section.locator('[data-rules-done]', { hasText: 'Cleared' }), 'the page says they are cleared');
}

/** Where the section says the instruction is kept, and the file it names. */
async function expectKept(section: Locator, kept: 'store' | 'folder', file: string, assertion: string) {
  await expectVisible(section.locator(`[data-instruction-kept="${kept}"]`), assertion);
  const shown = await section.locator('[data-instruction-file]').textContent();
  if (shown !== file) throw new Refused(`${assertion}: the file it names is ${file} — it names ${JSON.stringify(shown)}`);
}

/**
 * The factory's Settings control leads to its settings page, whose sidebar still has the factory open, and which reads the instruction from
 * `NEMIA.md`, no file there yet.
 */
async function followSettings(page: Page, section: Locator, checkout: string) {
  await settingsOf(page).click();
  await page.waitForURL((url) => url.pathname === `/factories/${FACTORY}/settings`, { timeout: WAIT_MS });
  await idle(page);
  await expectVisible(page.getByRole('heading', { level: 1, name: FACTORY }), "the page is headed with the factory's name");
  await expectCount(page.getByRole('heading', { name: 'Cost lines' }), 0, "cost lines are set on a workflow's page, not here");
  await expectCount(page.getByRole('textbox', { name: /cost line/i }), 0, 'and no cost line field is drawn');
  await expectKept(
    section,
    'folder',
    path.join(checkout, 'NEMIA.md'),
    "by default the instruction is read from NEMIA.md in the factory's folder",
  );
  await expectVisible(section.locator('[data-instruction-none]'), 'no file there yet, and the page says so');
  await expectCount(section.getByRole('button', { name: 'Back to NEMIA.md' }), 0, 'nor offers to go back where it already is');
  await settled(page);
  await photograph(page, path.join(OUT, `factory-settings-folder-${await themeOf(page)}.png`));
}

/** Pointed at a file of the folder, the instruction reads it, and the factory's file names it; Back to NEMIA.md undoes it. */
async function pointAtFile(page: Page, section: Locator, checkout: string, factoryName: string) {
  await section.getByRole('textbox', { name: /Or read it from a file/ }).fill(README);
  await wrote(page, section, 'Read this file', 'PUT');
  await expectKept(section, 'folder', path.join(checkout, README), 'pointed at a file, the instruction is read from it');
  await expectVisible(section.locator('[data-instruction-words]', { hasText: 'A second paragraph' }), "and the file's words are shown");
  const record = JSON.parse(storedFactory(factoryName)) as { instruction?: unknown };
  if (JSON.stringify(record.instruction) !== JSON.stringify({ path: README }))
    throw new Refused(`the factory's file names the path — it says ${JSON.stringify(record.instruction)}`);
  await settled(page);
  await photograph(page, path.join(OUT, `factory-settings-file-${await themeOf(page)}.png`));
  await wrote(page, section, 'Back to NEMIA.md', 'PUT');
  await expectKept(section, 'folder', path.join(checkout, 'NEMIA.md'), 'Back to NEMIA.md reads NEMIA.md again');
}

/** Kept in the store, the words are written there and read again on a reload; cleared, asked twice, the store keeps none. */
async function keepInStore(page: Page, section: Locator, stored: string) {
  await wrote(page, section, 'Keep it in the store instead', 'PUT');
  await expectKept(section, 'store', stored, 'kept in the store, the instruction is read from the store');
  if (await section.getByRole('button', { name: 'Read this file' }).isEnabled())
    throw new Refused('kept in the store, an empty path reads no file: Read this file waits for one');
  await section.getByRole('textbox', { name: 'Words' }).fill(WORDS);
  await wrote(page, section, 'Save', 'PUT');
  if (!fs.existsSync(stored) || fs.readFileSync(stored, 'utf8').trim() !== WORDS)
    throw new Refused(`saved, the words are ${stored}'s — it holds ${fs.existsSync(stored) ? fs.readFileSync(stored, 'utf8') : 'nothing'}`);
  await expectVisible(section.locator('[data-instruction-done]', { hasText: 'Saved.' }), 'the page says they are saved');
  await page.reload({ waitUntil: 'load' });
  await idle(page);
  const words = section.getByRole('textbox', { name: 'Words' });
  await expectVisible(words, 'the words, read again');
  if ((await words.inputValue()) !== WORDS) throw new Refused(`reloaded, the words are read again — ${await words.inputValue()}`);
  await settled(page);
  const theme = await themeOf(page);
  await photograph(page, path.join(OUT, `factory-settings-store-${theme}.png`));
  await onPhone(page, theme);

  await section.getByRole('button', { name: 'Clear…' }).click();
  await expectVisible(section.locator('[data-instruction-clear-asks]'), 'Clear asks once more before it removes them');
  await wrote(page, section, 'Clear', 'PUT');
  if (fs.existsSync(stored)) throw new Refused(`cleared, ${stored} is gone`);
  if ((await words.inputValue()) !== '') throw new Refused(`cleared, the words are empty — ${await words.inputValue()}`);
}

/** The settings page on a phone's screen, the words kept in the store, in a page of its own. */
async function onPhone(page: Page, theme: string) {
  const phone = await page.context().newPage();
  try {
    await phone.setViewportSize({ width: 390, height: 844 });
    await phone.goto(page.url(), { waitUntil: 'load' });
    await idle(phone);
    await expectVisible(phone.locator('[data-instruction-kept="store"]'), 'on a phone, the instruction kept in the store');
    await settled(phone);
    await photograph(phone, path.join(OUT, `factory-settings-store-phone-${theme}.png`), { fullPage: true });
  } finally {
    await phone.close();
  }
}

/** A factory's file as the door reads it: one written before the counter reads as generation 1, so writing it 1 changes nothing. */
const asRead = (text: string) => ({ generation: 1, ...(JSON.parse(text) as Record<string, unknown>) }) as Record<string, unknown>;

export default {
  /**
   * A factory's settings, reached by the Settings place of its pane. Its rules, drawn above its instruction: none yet; written, they are
   * the store's `RULES.md` for the factory, read again on a reload, then cleared, asked twice. Its instruction, said as Nemia's, read by
   * default from `NEMIA.md` in the factory's first folder, no file there yet. Pointed at a file of that folder, it reads that file and
   * the factory's file names its path; Back to NEMIA.md undoes it. Kept in the store, its words are saved to the store's file and read
   * again on a reload, then cleared, asked twice; Back to NEMIA.md leaves the factory's file as it was. The factory's file and the
   * store's folder for it are taken back whatever happens. It has no cost lines: a workflow's page sets them.
   */
  name: 'factory-settings',
  route: `/factories/${FACTORY}/runs`,
  expect: async (page) => {
    const checkout = path.join(store!, 'checkout');
    const factoryName = FACTORY;
    const folder = path.join(store!, 'factories', FACTORY);
    const stored = path.join(folder, 'NEMIA.md');
    const factoryText = storedFactory(factoryName);
    if (!fs.existsSync(path.join(checkout, README))) throw new Refused(`the checkout holds ${README} for the page to point at`);
    if (fs.existsSync(path.join(checkout, 'NEMIA.md'))) throw new Refused('the checkout holds no NEMIA.md: the page reads it as none yet');
    const section = page.locator('section[data-factory-instruction]');
    try {
      await followSettings(page, section, checkout);
      await keepRules(page, path.join(folder, 'RULES.md'));
      await pointAtFile(page, section, checkout, factoryName);
      await keepInStore(page, section, stored);
      await wrote(page, section, 'Back to NEMIA.md', 'PUT');
      await expectKept(section, 'folder', path.join(checkout, 'NEMIA.md'), 'Back to NEMIA.md reads NEMIA.md again');
      if (JSON.stringify(asRead(storedFactory(factoryName))) !== JSON.stringify(asRead(factoryText)))
        throw new Refused(`back to NEMIA.md, the factory's file is as it was — it holds ${storedFactory(factoryName)}`);
    } finally {
      storeFactory(factoryName, factoryText);
      fs.rmSync(folder, { recursive: true, force: true });
    }
  },
} satisfies PageSpec;
