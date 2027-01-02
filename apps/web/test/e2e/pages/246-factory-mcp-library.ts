import fs from 'node:fs';
import path from 'node:path';
import type { Page, Route } from 'playwright';
import type { McpServerList } from 'objects';
import { harnessFolder, photographBothWidths } from '../board.ts';
import { expectCount, expectVisible, idle, Refused, WAIT_MS } from '../checks.ts';
import { FACTORIES } from '../seed.ts';
import type { PageSpec } from '../visit.ts';
import { OUT, store } from '../world.ts';

/** The server of the library the page adds: Nemia's own builtin, which every library lists. */
const SERVER = 'github';

/**
 * The added `github` signed in from its row under From your library, on a page of its own. The e2e's api runs the real engine, whose
 * sign-in would open a real harness session against GitHub, so the page holds by `route` what it must not do for real: the servers' read,
 * fetched from the real api, which must list `github` as a builtin the factory added (the api end to end) and is then answered
 * `needs-auth`, or `connected` once the sign-in is taken; and the sign-in's own route, which answers a code, then waiting, then connected.
 * The row alone draws the chip and the sign-in, the factory's own section holds no `github`, and Sign in reads no states.
 * @param page The page whose address is the factory's MCP page, with `github` added.
 */
async function signsInAnAdd(page: Page) {
  const factory = FACTORIES.bare;
  const other = await page.context().newPage();
  try {
    let taken = false;
    let started: unknown;
    let reads = 0;
    const until = '2099-01-01T00:00:00.000Z';
    const answer = (route: Route, json: unknown) =>
      // oxlint-disable-next-line landmines-testing/no-test-doubles -- servers answered: a state the seed cannot plant
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(json) });
    await other.route(
      (url) => url.pathname === `/api/namespaces/${factory}/mcpservers`,
      async (route) => {
        reads += 1;
        const read = await route.fetch();
        const list = (await read.json()) as McpServerList;
        const github = list.items.find((s) => s.metadata.name === SERVER);
        if (github?.status?.origin !== 'builtin')
          throw new Refused(`the api lists the added ${SERVER} with origin builtin — it answered ${JSON.stringify(github?.status)}`);
        const items = list.items.map((s) =>
          s.metadata.name === SERVER ? { ...s, status: { ...s.status, state: taken ? 'connected' : 'needs-auth' } } : s,
        );
        await route.fulfill({ response: read, json: { ...list, items } });
      },
    );
    await other.route(
      (url) => url.pathname === `/api/namespaces/${factory}/mcpservers/${SERVER}/sign-in`,
      (route) => {
        if (route.request().method() === 'POST') {
          started = { route: 'device', userCode: 'WDJB-MJHT', verificationUri: 'https://github.com/login/device', until };
          return answer(route, started);
        }
        if (taken) return answer(route, { state: 'connected' });
        return answer(route, started === undefined ? { state: 'none' } : { state: 'waiting', until, started });
      },
    );
    await other.goto(page.url(), { waitUntil: 'load' });
    await idle(other);
    const row = other.locator(`[data-factory-library-servers] [data-library-server="${SERVER}"]`);
    await expectVisible(row.locator('[data-server-state="needs-auth"]'), 'an added server that needs a sign-in shows its state');
    await expectCount(
      other.locator(`section[data-factory-servers] [data-factory-server="${SERVER}"]`),
      0,
      "and is not a row of the factory's own servers",
    );
    const before = reads;
    await row.getByRole('button', { name: 'Sign in', exact: true }).click();
    const panel = row.locator('[data-server-sign-in="waiting"]');
    await expectVisible(panel.locator('[data-sign-in-code]', { hasText: 'WDJB-MJHT' }), 'Sign in shows the code');
    if (reads !== before) throw new Refused(`pressing Sign in reads no states — it read them ${reads - before} times`);
    taken = true;
    await expectVisible(row.locator('[data-server-state="connected"]'), 'once the sign-in is taken the row reads connected');
    await expectVisible(row.getByRole('button', { name: 'Sign out', exact: true }), 'and offers Sign out');
  } finally {
    await other.close();
  }
}

export default {
  /**
   * A factory's MCP page, on FACTORIES' `bare`, a factory with no adds recorded: From your library says nothing is added yet. Add an MCP
   * server opens the Add box with no server chosen and Add held; `github` is chosen and Add is free (pictured at both widths). Added,
   * its row is in the section with a Remove (pictured at both widths), the Library says the factory uses it, and the factory's settings
   * hold no section from the library. Its harness session's files are taken back (`harnessFolder`). An added server that needs a sign-in
   * is signed in from its row (`signsInAnAdd`). Remove takes the row away and the empty line is back; the factory's record of adds is
   * then taken back, so each visit reads the store as seeded.
   */
  name: 'factory-mcp-library',
  route: `/factories/${FACTORIES.bare}/mcp`,
  expect: async (page) => {
    const factory = FACTORIES.bare;
    const record = path.join(store!, 'factories', factory, 'library.json');
    const section = page.locator('[data-factory-library-servers]');
    const harnessWas = [harnessFolder(), harnessFolder(path.join(store!, 'factories', factory, 'harness', 'claude'))];
    try {
      await expectVisible(section, "From your library, on the factory's MCP page");
      await expectVisible(section.locator('[data-server-add-none]'), 'nothing is added from the library yet');
      await page.locator('[data-add-server-open]').click();
      const box = page.getByRole('dialog', { name: 'Add a server' });
      await expectVisible(box, 'Add a server opens the Add box');
      await expectCount(box.locator('input[type="radio"]:checked'), 0, 'no server is chosen at first');
      await expectCount(box.getByRole('button', { name: 'Add', exact: true, disabled: true }), 1, 'and Add waits');
      await box.locator(`[data-add-server-choice="${SERVER}"]`).click();
      await expectCount(box.getByRole('button', { name: 'Add', exact: true, disabled: false }), 1, 'Add is free once a server is chosen');
      await photographBothWidths(page, OUT, 'factory-mcp', 'add');
      const answered = page.waitForResponse(
        (r) => r.request().method() === 'GET' && new URL(r.url()).pathname === `/api/namespaces/${factory}/mcpservers`,
        { timeout: WAIT_MS },
      );
      await box.getByRole('button', { name: 'Add', exact: true }).click();
      const read = (await (await answered).json()) as McpServerList;
      const said = read.items.find((s) => s.metadata.name === SERVER)?.status?.state ?? 'unread';
      const row = section.locator(`[data-library-server="${SERVER}"]`);
      await expectVisible(row, `${SERVER} is in From your library`);
      await expectCount(row.locator('[data-add-state]'), 0, 'and resolves');
      await expectVisible(section.locator(`[data-server-remove="${SERVER}"]`), 'and has a Remove');
      await expectVisible(row.locator(`[data-server-state="${said}"]`), 'and shows the state the api answered for it');
      await photographBothWidths(page, OUT, 'factory-mcp', 'added');
      await signsInAnAdd(page);

      await page.goto(new URL('/library', page.url()).href, { waitUntil: 'load' });
      await idle(page);
      const link = page.locator(`[data-library-item="McpServer.${SERVER}"]`).getByRole('link', { name: factory });
      await expectVisible(link, `the Library says ${factory} uses ${SERVER}`);
      await link.click();
      await idle(page);
      await expectVisible(section, "the Library's link leads to the factory's MCP page");

      await page.goto(new URL(`/factories/${factory}/settings`, page.url()).href, { waitUntil: 'load' });
      await idle(page);
      await expectVisible(page.locator('article'), "the factory's settings are drawn");
      await expectCount(page.locator('[data-library-adds]'), 0, 'and hold no section from the library');
      await expectCount(page.getByRole('heading', { name: 'From the library' }), 0, 'under no such heading');

      await page.goto(new URL(`/factories/${factory}/mcp`, page.url()).href, { waitUntil: 'load' });
      await idle(page);
      await section.locator(`[data-server-remove="${SERVER}"]`).click();
      await expectCount(section.locator(`[data-library-server="${SERVER}"]`), 0, `Remove takes ${SERVER} away`);
      await expectVisible(section.locator('[data-server-add-none]'), 'and the empty line is back');
    } finally {
      for (const takeBack of harnessWas) takeBack();
      fs.rmSync(record, { force: true });
    }
  },
} satisfies PageSpec;
