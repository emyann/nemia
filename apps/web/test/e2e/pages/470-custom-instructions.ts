import fs from 'node:fs';
import path from 'node:path';
import type { Page } from 'playwright';
import { photograph, themeOf } from '../board.ts';
import { expectCount, expectVisible, idle, Refused, settled, WAIT_MS, watch } from '../checks.ts';
import { AGENTS, checkoutIn, FACTORIES, WORKFLOWS } from '../seed.ts';
import type { PageSpec } from '../visit.ts';
import { OUT, store } from '../world.ts';

/**
 * The agent the page writes custom instructions for — yours, `scribe`: a repository's is read only in a factory on it, whose writes of
 * yours the api refuses, and `default` reads no repository — the words it saves, and the words the package refuses.
 */
const CUSTOM = {
  agent: AGENTS.seeded.name,
  words: 'Write every commit message in the imperative, under sixty columns.',
  frontmatter: '---\nmodel: opus\n---\nBe bold.',
} as const;

const route = `/api/agents/${CUSTOM.agent}/instructions`;

const answered = (page: Page, kind: 'save' | 'clear', at = route) =>
  page.waitForResponse(
    (r) =>
      r.request().method() === 'PUT' &&
      new URL(r.url()).pathname === at &&
      ((r.request().postDataJSON() as { words: string | null }).words === null) === (kind === 'clear'),
    { timeout: WAIT_MS },
  );

/**
 * A repository's agent's custom instructions, saved and cleared on its page in FACTORIES' `hiring`, the factory on the checkout: the
 * write goes to the store's level with the repository the agent was read from (`?repo=`), since the default namespace reads none of its
 * own, and the api answers what the page says — saved, the file written; cleared, gone.
 */
async function savedForRepoAgent(page: Page) {
  const { good } = WORKFLOWS;
  const agent = good.agent.name;
  const file = path.join(store!, 'custom-instructions', `${agent}.md`);
  const at = `/api/agents/${agent}/instructions`;
  const takeBack = checkoutIn(store!, [good.name]);
  try {
    await page.goto(new URL(`/agents/repo/${agent}?factory=${FACTORIES.hiring.name}`, page.url()).href, { waitUntil: 'load' });
    await idle(page);
    const panel = page.locator('section[data-custom-instructions]');
    await panel.getByRole('textbox', { name: 'Words' }).fill(CUSTOM.words);
    const [put] = await Promise.all([answered(page, 'save', at), panel.getByRole('button', { name: 'Save' }).click()]);
    if (put.status() !== 200)
      throw new Refused(
        `the api saves a repository's agent's words, as its page offers — it answered ${put.status()}: ${await put.text()}`,
      );
    if (!new URL(put.url()).searchParams.get('repo'))
      throw new Refused(`the write names the repository the agent was read from — it went to ${put.url()}`);
    if (!fs.existsSync(file)) throw new Refused(`saved, the words are ${file}'s — it is not there`);
    await expectVisible(panel.locator('[data-custom-done]', { hasText: 'Saved' }), `the panel says ${agent}'s words are saved`);
    await panel.getByRole('button', { name: 'Clear…' }).click();
    const asks = panel.locator('[data-custom-clear-asks]');
    const [cleared] = await Promise.all([answered(page, 'clear', at), asks.getByRole('button', { name: 'Clear', exact: true }).click()]);
    if (cleared.status() !== 200) throw new Refused(`the api clears ${agent}'s words — it answered ${cleared.status()}`);
    if (fs.existsSync(file)) throw new Refused(`cleared, ${file} is gone`);
    await idle(page);
  } finally {
    fs.rmSync(file, { force: true });
    takeBack();
  }
}

/**
 * On a second page, words opening with a frontmatter block are saved: the api answers 422 with the package's sentence, the panel shows it
 * word for word, nothing is written, and the page's watch sees that one refusal and nothing else.
 */
async function refusedOn(page: Page, file: string) {
  const refused = await page.context().newPage();
  try {
    const { problems } = watch(refused);
    await refused.goto(page.url(), { waitUntil: 'load' });
    await idle(refused);
    const panel = refused.locator('section[data-custom-instructions]');
    await panel.getByRole('textbox', { name: 'Words' }).fill(CUSTOM.frontmatter);
    const [put] = await Promise.all([answered(refused, 'save'), panel.getByRole('button', { name: 'Save' }).click()]);
    const { message: error } = (await put.json()) as { message?: string };
    if (put.status() !== 422 || !error?.includes('opens with a frontmatter block'))
      throw new Refused(`the package refuses words opening with ---, as 422 — the api answered ${put.status()}: ${JSON.stringify(error)}`);
    const shown = panel.locator('[data-custom-refused] p.font-mono');
    await expectVisible(shown, 'the refusal is shown under the words, not swallowed');
    if ((await shown.textContent()) !== error)
      throw new Refused(`the panel shows the package's sentence, verbatim — it shows ${JSON.stringify(await shown.textContent())}`);
    if (fs.existsSync(file)) throw new Refused(`nothing is written on a refusal — ${file} is there`);
    await settled(refused);
    await photograph(
      refused.locator('section[data-custom-instructions]'),
      path.join(OUT, `custom-instructions-refused-${await themeOf(refused)}.png`),
    );
    await idle(refused);
    const expected = `request answered 422: PUT ${put.url()}`;
    const seen = problems();
    const others = seen.filter(
      (p) => p !== expected && !/^console error: Failed to load resource: the server responded with a status of 422\b/.test(p),
    );
    if (!seen.includes(expected) || others.length)
      throw new Refused(`the refused page saw its one refusal and nothing else — it saw:\n    ${seen.join('\n    ')}`);
  } finally {
    await refused.close();
  }
}

export default {
  /**
   * A person's custom instructions for an agent, yours `scribe`, on its page, between the form and Try. The panel says a run already
   * started keeps the words it froze, and that there are none yet, in the store's `custom-instructions/`. Words opening with a frontmatter
   * block are refused in the package's words, on a page of their own. Saved, the words are the file's, and read again on a reload; cleared,
   * asked twice, the file is gone and the panel says none again — so each visit reads the store as seeded. Then a repository's agent's
   * words are saved and cleared on its page in a factory, as that page offers.
   */
  name: 'custom-instructions',
  route: `/agents/user/${CUSTOM.agent}`,
  expect: async (page) => {
    const file = path.join(store!, 'custom-instructions', `${CUSTOM.agent}.md`);
    if (fs.existsSync(file)) throw new Refused(`the store holds no custom instructions before the page writes any — ${file} is there`);
    const panel = page.locator('section[data-custom-instructions]');
    try {
      await expectVisible(
        panel.locator('[data-custom-frozen]', { hasText: 'A run already started keeps the words it froze' }),
        'the panel says a run already started keeps the words it froze',
      );
      await expectVisible(panel.locator('[data-custom-file]', { hasText: `${file} — none yet` }), 'and where they would be, none yet');
      await expectVisible(
        page.locator('article > section[data-custom-instructions] + section[aria-label="Try it"]'),
        'the panel comes just before Try',
      );

      await refusedOn(page, file);

      await panel.getByRole('textbox', { name: 'Words' }).fill(CUSTOM.words);
      const [put] = await Promise.all([answered(page, 'save'), panel.getByRole('button', { name: 'Save' }).click()]);
      if (put.status() !== 200) throw new Refused(`the api saves the words — it answered ${put.status()}: ${await put.text()}`);
      if (!fs.existsSync(file) || fs.readFileSync(file, 'utf8').trim() !== CUSTOM.words)
        throw new Refused(
          `saved, the words are ${file}'s — it holds ${fs.existsSync(file) ? JSON.stringify(fs.readFileSync(file, 'utf8')) : 'nothing'}`,
        );
      await expectVisible(panel.locator('[data-custom-done]', { hasText: 'Saved' }), 'the panel says they are saved, for runs from now');

      await page.reload({ waitUntil: 'load' });
      await idle(page);
      const words = panel.getByRole('textbox', { name: 'Words' });
      await expectVisible(words, 'the words, read again');
      if ((await words.inputValue()) !== CUSTOM.words)
        throw new Refused(`reloaded, the panel reads the words again — it holds ${JSON.stringify(await words.inputValue())}`);
      await expectCount(panel.locator('[data-custom-file]', { hasText: 'none yet' }), 0, 'and no longer says none yet');
      await settled(page);
      await photograph(panel, path.join(OUT, `custom-instructions-written-${await themeOf(page)}.png`));

      await panel.getByRole('button', { name: 'Clear…' }).click();
      const asks = panel.locator('[data-custom-clear-asks]');
      await expectVisible(asks, 'Clear asks once more before it removes them');
      const [cleared] = await Promise.all([answered(page, 'clear'), asks.getByRole('button', { name: 'Clear', exact: true }).click()]);
      if (cleared.status() !== 200)
        throw new Refused(`the api clears the words — it answered ${cleared.status()}: ${await cleared.text()}`);
      if (fs.existsSync(file)) throw new Refused(`cleared, ${file} is gone`);
      await expectVisible(panel.locator('[data-custom-file]', { hasText: 'none yet' }), 'cleared, the panel says none yet again');
      await idle(page);

      await savedForRepoAgent(page);
    } finally {
      fs.rmSync(file, { force: true });
    }
  },
} satisfies PageSpec;
