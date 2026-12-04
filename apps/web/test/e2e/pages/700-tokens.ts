import path from 'node:path';
import type { Page } from 'playwright';
import { photograph, themeOf } from '../board.ts';
import { expectCount, expectTexts, expectVisible, idle, Refused, settled, WAIT_MS } from '../checks.ts';
import { mintPersonToken, SEAT_TOKEN } from '../served.ts';
import type { PageSpec } from '../visit.ts';
import { dropStoredKey, OUT, store, storedKeys } from '../world.ts';

/** The person's token the page mints and retires. */
const RETIRED = 'e2e-retire';

/** The agent's token the page mints beside it: bound to no factory, holding the role view. */
const AGENT = { name: 'e2e-ops', agent: 'operator' } as const;

/** The token the page creates from its form, and the one it plants with an expiry already past. */
const MADE = 'e2e-made';
const LAPSED = 'e2e-lapsed';

/** The form's token made: every factory, the role view, 30 days. The token is shown once, then the row lists its roles and an expiry. */
async function creates(page: Page) {
  const form = page.locator('[data-new-token]');
  await form.getByRole('textbox', { name: 'Name' }).fill(MADE);
  await form
    .locator('label')
    .filter({ hasText: /Every factory/ })
    .click();
  await form
    .locator('label')
    .filter({ hasText: /read everything/ })
    .click();
  await settled(page);
  await photograph(page, path.join(OUT, `tokens-new-${await themeOf(page)}.png`));
  const [answered] = await Promise.all([
    page.waitForResponse((r) => r.request().method() === 'POST' && new URL(r.url()).pathname === '/api/tokens', { timeout: WAIT_MS }),
    form.locator('[data-new-token-create]').click(),
  ]);
  if (answered.status() !== 201) throw new Refused(`the api creates ${MADE} — POST answered ${answered.status()}`);
  await expectVisible(page.locator(`[data-new-token-created="${MADE}"]`), 'the token is shown once');
  const row = rowOf(page, MADE);
  await expectTexts(row.locator('[data-token-roles]'), ['view'], `${MADE} holds view`);
  await expectCount(row.locator('[data-token-expires] time'), 1, `${MADE} says when it expires`);
  await page.locator(`[data-new-token-created="${MADE}"]`).getByRole('button', { name: 'Done' }).click();
  await expectCount(page.locator('[data-new-token-created]'), 0, 'Done clears the token');
}

/** The row of the token `name` in the page's table. */
const rowOf = (page: Page, name: string) => page.locator(`[data-tokens-page="loaded"] tr[data-token="${name}"]`);

/** The standing tokens' records the store keeps, by key. */
const tokenFiles = () => new Set(storedKeys('/registry/persontokens/')) satisfies Set<string>;

/** Refuses unless the row of `name` says its holder and its factory as the board words them. */
async function rowSays(page: Page, name: string, [holder, factory]: readonly [string, string]) {
  const row = rowOf(page, name);
  await expectVisible(row, `the token ${name} is listed`);
  await expectTexts(row.locator('[data-token-holder]'), [holder], `${name} is held by ${holder}`);
  await expectTexts(row.locator('[data-token-factory]'), [factory], `${name} reaches ${factory}`);
  await expectCount(row.locator('[data-token-minted] time'), 1, `${name} says when it was minted`);
}

/** The Retire of `name`, asked once and confirmed: `DELETE /api/tokens/{name}` answered 200, its row and its record gone. */
async function retires(page: Page, name: string) {
  const held = tokenFiles().size;
  await rowOf(page, name).locator(`[data-token-retire="${name}"]`).click();
  const confirm = page.locator(`[data-token-confirm="${name}"]`);
  await expectVisible(confirm, 'Retire asks once before anything is sent');
  await settled(page);
  await photograph(page, path.join(OUT, `tokens-confirm-${await themeOf(page)}.png`));
  const [answered] = await Promise.all([
    page.waitForResponse(
      (r) => r.request().method() === 'DELETE' && new URL(r.url()).pathname === `/api/tokens/${encodeURIComponent(name)}`,
      { timeout: WAIT_MS },
    ),
    confirm.locator('[data-token-confirm-press]').click(),
  ]);
  if (answered.status() !== 200) throw new Refused(`the api retires ${name} — DELETE answered ${answered.status()}`);
  await expectCount(rowOf(page, name), 0, `${name} is gone from the list, read again`);
  await expectCount(confirm, 0, 'and the ask is closed');
  const gone = held - tokenFiles().size;
  if (gone !== 1) throw new Refused(`the store keeps no record of ${name} once retired — ${gone} records went, not one`);
}

export default {
  /**
   * Settings' Tokens lists the store's standing tokens: the seat's own, the person's (`yours`, store-wide), and an agent's
   * minted beside it by hand (its agent's name, store-wide), each with when it was minted. A person's token minted
   * for the page is retired from its row, asked once, and is gone from the list and the store; the agent's is taken back at the end.
   */
  name: 'tokens',
  route: '/tokens',
  expect: async (page) => {
    const before = tokenFiles();
    try {
      mintPersonToken(store!, RETIRED);
      mintPersonToken(store!, AGENT.name, {
        kind: 'agent',
        agent: AGENT.agent,
        factory: null,
        roles: [{ kind: 'ClusterRole', name: 'view' }],
      });
      mintPersonToken(store!, LAPSED, undefined, false, '2020-01-01T00:00:00.000Z');
      await page.reload({ waitUntil: 'load' });
      await idle(page);
      await rowSays(page, SEAT_TOKEN, ['yours', 'store-wide']);
      await rowSays(page, RETIRED, ['yours', 'store-wide']);
      await rowSays(page, AGENT.name, [AGENT.agent, 'store-wide']);
      await expectCount(rowOf(page, LAPSED).locator('[data-token-expired]'), 1, `${LAPSED} says it has expired`);
      await creates(page);
      await settled(page);
      await photograph(page, path.join(OUT, `tokens-list-${await themeOf(page)}.png`));
      await retires(page, RETIRED);
      await expectVisible(rowOf(page, SEAT_TOKEN), "the seat's own token is still listed, and this browser still reads with it");
    } finally {
      for (const key of tokenFiles()) if (!before.has(key)) dropStoredKey(key);
    }
    await page.reload({ waitUntil: 'load' });
    await idle(page);
    await expectCount(rowOf(page, AGENT.name), 0, "the agent's token is taken back");
  },
} satisfies PageSpec;
