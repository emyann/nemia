import type { Page } from 'playwright';
import path from 'node:path';
import { photograph, themeOf, widthPast } from '../board.ts';
import { expectCount, expectTexts, expectVisible, idle, Refused, settled, WAIT_MS } from '../checks.ts';
import { mintStandingToken, SEAT_TOKEN } from '../served.ts';
import type { PageSpec } from '../visit.ts';
import { dropStoredStandingToken, OUT, store, storedStandingTokenNames } from '../world.ts';

/** The owner's token the page mints and retires. */
const RETIRED = 'e2e-retire';

/** The token of another user the page mints beside it: the user operator, which no binding names. */
const OTHER = { name: 'e2e-ops', user: 'operator' } as const;

/** The token the page creates from its form, and the one it plants with an expiry already past. */
const MADE = 'e2e-made';
const LAPSED = 'e2e-lapsed';

/** The sheet of the token `name`: the frame's one side sheet at `?bar=token:<name>`. */
const sheetOf = (page: Page, name: string) => page.locator(`[data-bar="token:${name}"]`);

/** Closes the side sheet by its Close button, and refuses unless it is gone. */
async function closes(page: Page) {
  await page.locator('[data-bar]').getByRole('button', { name: 'Close' }).first().click();
  await expectCount(page.locator('[data-bar]'), 0, 'Close closes the side sheet');
}

/**
 * Photographs the page as `tokens-<what>-<theme>.png` at 1440 and `tokens-<what>-phone-<theme>.png` at 390, each from the page as `open`
 * leaves it, opened afresh at that width and closed after: the sheet changes from docked to drawer across the widths and remounts, so a
 * state local to it never crosses one. The window is put back.
 */
async function pictured(page: Page, what: string, open: () => Promise<void>) {
  const size = page.viewportSize() ?? { width: 1280, height: 800 };
  const theme = await themeOf(page);
  try {
    for (const [width, height, tag] of [
      [1440, 900, ''],
      [390, 844, 'phone-'],
    ] as const) {
      await page.setViewportSize({ width, height });
      await settled(page);
      await open();
      await settled(page);
      await photograph(page, path.join(OUT, `tokens-${what}-${tag}${theme}.png`), { fullPage: true });
      if ((await page.locator('[data-bar]').count()) > 0) await closes(page);
    }
  } finally {
    await page.setViewportSize(size);
  }
}

/** The head's Create token opens the form in the sheet: the token made there, the user operator, 30 days, shown once, then listed. */
async function creates(page: Page) {
  await page.locator('[data-tokens-create]').click();
  const form = page.locator('[data-bar="token-new"] [data-new-token]');
  await expectVisible(form, 'Create token opens the new-token form in the side sheet');
  await form.getByRole('textbox', { name: 'Name' }).fill(MADE);
  await form.getByRole('textbox', { name: 'User' }).fill('operator');
  const [answered] = await Promise.all([
    page.waitForResponse((r) => r.request().method() === 'POST' && new URL(r.url()).pathname === '/api/tokens', { timeout: WAIT_MS }),
    form.locator('[data-new-token-create]').click(),
  ]);
  if (answered.status() !== 201) throw new Refused(`the api creates ${MADE} — POST answered ${answered.status()}`);
  await expectVisible(page.locator(`[data-new-token-created="${MADE}"]`), 'the token is shown once');
  await page.locator(`[data-new-token-created="${MADE}"]`).getByRole('button', { name: 'Done' }).click();
  await expectCount(page.locator('[data-new-token-created]'), 0, 'Done clears the token');
  await closes(page);
  const row = rowOf(page, MADE);
  await expectTexts(row.locator('[data-token-user]'), ['operator'], `${MADE} signs in operator`);
  await expectTexts(row.locator('[data-token-roles]'), ['none'], `${MADE} holds no role: nothing binds operator`);
  await expectCount(row.locator('[data-token-expires] time'), 1, `${MADE} says when it expires`);
}

/** The row of the token `name` in the page's table. */
const rowOf = (page: Page, name: string) => page.locator(`[data-tokens-page="loaded"] tr[data-token="${name}"]`);

/** The names of the standing tokens the store keeps. */
const tokenFiles = () => new Set(storedStandingTokenNames()) satisfies Set<string>;

/** Refuses unless the row of `name` says its user and its roles as the board words them. */
async function rowSays(page: Page, name: string, [user, roles]: readonly [string, string]) {
  const row = rowOf(page, name);
  await expectVisible(row, `the token ${name} is listed`);
  await expectTexts(row.locator('[data-token-user]'), [user], `${name} signs in ${user}`);
  await expectTexts(row.locator('[data-token-roles]'), [roles], `${name} holds ${roles}`);
  await expectCount(row.locator('[data-token-minted] time'), 1, `${name} says when it was minted`);
  const lines = await row.locator('[data-token-minted] time').evaluate((el) => el.getClientRects().length);
  if (lines !== 1) throw new Refused(`${name}'s Minted time is on ${lines} lines: every column reads whole`);
}

/** Pressing a row opens its sheet: by pointer, by Enter and by Space, each showing the token's details. */
async function opens(page: Page) {
  await rowOf(page, OTHER.name).click();
  const sheet = sheetOf(page, OTHER.name);
  await expectVisible(sheet, 'a press on the row opens the token in the side sheet');
  await expectTexts(sheet.locator('[data-token-sheet] dd').first(), [OTHER.user], `the sheet says ${OTHER.name} signs in ${OTHER.user}`);
  await expectCount(sheet.locator('[data-token-sheet] time'), 1, 'the sheet says when it was minted');
  await expectCount(sheet.locator('[data-token-expired]'), 0, 'a token not past its expiry says nothing of it');
  await rowOf(page, SEAT_TOKEN).focus();
  await page.keyboard.press('Enter');
  await expectVisible(sheetOf(page, SEAT_TOKEN), 'Enter on a row opens it');
  await closes(page);
  await rowOf(page, LAPSED).focus();
  await page.keyboard.press(' ');
  await expectCount(sheetOf(page, LAPSED).locator('[data-token-expired]'), 1, 'Space on a row opens it, and it says it has expired');
  await closes(page);
}

/** The Retire of `name` in its sheet, asked once and confirmed: DELETE answered 200, the sheet closed, its row and record gone. */
async function retires(page: Page, name: string) {
  const held = tokenFiles().size;
  await rowOf(page, name).click();
  const retire = sheetOf(page, name).locator(`[data-token-retire="${name}"]`);
  await retire.click();
  const confirm = page.locator(`[data-token-confirm="${name}"]`);
  await expectVisible(confirm, 'Retire asks once before anything is sent');
  const [answered] = await Promise.all([
    page.waitForResponse(
      (r) => r.request().method() === 'DELETE' && new URL(r.url()).pathname === `/api/tokens/${encodeURIComponent(name)}`,
      { timeout: WAIT_MS },
    ),
    confirm.locator('[data-token-confirm-press]').click(),
  ]);
  if (answered.status() !== 200) throw new Refused(`the api retires ${name} — DELETE answered ${answered.status()}`);
  await expectCount(page.locator('[data-bar]'), 0, 'the sheet closes once the token is retired');
  await expectCount(rowOf(page, name), 0, `${name} is gone from the list, read again`);
  const gone = held - tokenFiles().size;
  if (gone !== 1) throw new Refused(`the store keeps no record of ${name} once retired — ${gone} records went, not one`);
}

/** At 390 wide a row press opens the token in the modal sheet, and the page never scrolls sideways. */
async function onAPhone(page: Page) {
  const size = page.viewportSize() ?? { width: 1280, height: 800 };
  await page.setViewportSize({ width: 390, height: 844 });
  try {
    await settled(page);
    await rowOf(page, OTHER.name).click();
    await expectVisible(page.getByRole('dialog', { name: 'Token' }), 'at 390 the sheet is the drawer, named Token');
    await closes(page);
    const past = await widthPast(page);
    if (past > 0) throw new Refused(`at 390 the page scrolls sideways, ${past} px past the window`);
  } finally {
    await page.setViewportSize(size);
  }
}

export default {
  /**
   * Settings' Tokens lists the store's standing tokens: the seat's own, the owner's (`owner`, holding admin), and one of the user
   * operator minted beside it by hand (holding no role), each with when it was minted on one line. The page holds no form and no
   * Retire: a row opens its token in the side sheet, by pointer, Enter or Space, and the owner's token minted for the page is retired
   * there, asked once, and is gone from the list and the store. The head's Create token makes one in the sheet; the other is taken
   * back at the end.
   */
  name: 'tokens',
  route: '/tokens',
  expect: async (page) => {
    const before = tokenFiles();
    try {
      mintStandingToken(store!, RETIRED);
      mintStandingToken(store!, OTHER.name, OTHER.user);
      mintStandingToken(store!, LAPSED, 'owner', false, '2020-01-01T00:00:00.000Z');
      await page.reload({ waitUntil: 'load' });
      await idle(page);
      await expectCount(page.locator('[data-tokens-page] [data-new-token]'), 0, 'the page holds no form');
      await expectCount(page.locator('[data-tokens-page] [data-token-retire]'), 0, 'the table holds no Retire');
      const lead = (await page.locator('[data-tokens-page] header p').textContent()) ?? '';
      if (lead.includes('Retire one here')) throw new Refused('the lead line still says Retire one here');
      await rowSays(page, SEAT_TOKEN, ['owner', 'admin']);
      await rowSays(page, RETIRED, ['owner', 'admin']);
      await rowSays(page, OTHER.name, [OTHER.user, 'none']);
      await expectCount(rowOf(page, LAPSED).locator('[data-token-expired]'), 1, `${LAPSED} says it has expired`);
      await settled(page);
      await pictured(page, 'list', async () => {});
      await pictured(page, 'new', async () => {
        await page.locator('[data-tokens-create]').click();
        await expectVisible(page.locator('[data-bar="token-new"] [data-new-token]'), 'the form is open to be pictured');
      });
      await pictured(page, 'confirm', async () => {
        await rowOf(page, RETIRED).click();
        await sheetOf(page, RETIRED).locator(`[data-token-retire="${RETIRED}"]`).click();
        await expectVisible(page.locator(`[data-token-confirm="${RETIRED}"]`), 'the ask is open to be pictured');
      });
      await opens(page);
      await pictured(page, 'sheet', async () => {
        await rowOf(page, OTHER.name).click();
        await expectVisible(sheetOf(page, OTHER.name), 'the sheet is open to be pictured');
      });
      await onAPhone(page);
      await creates(page);
      await retires(page, RETIRED);
      await expectVisible(rowOf(page, SEAT_TOKEN), "the seat's own token is still listed, and this browser still reads with it");
    } finally {
      for (const name of tokenFiles()) if (!before.has(name)) dropStoredStandingToken(name);
    }
    await page.reload({ waitUntil: 'load' });
    await idle(page);
    await expectCount(rowOf(page, OTHER.name), 0, "the other user's token is taken back");
  },
} satisfies PageSpec;
