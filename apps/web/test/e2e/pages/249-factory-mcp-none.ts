import type { Page } from 'playwright';
import { expectCount, expectVisible, idle, Refused } from '../checks.ts';
import type { PageSpec } from '../visit.ts';

/** A name no factory has. */
const UNKNOWN = 'no-such-factory';

/** The requests `page` sends to a factory's MCP servers, from now on. */
function serversReads(page: Page) {
  const seen: string[] = [];
  page.on('request', (request) => {
    if (/^\/api\/namespaces\/[^/]+\/mcpservers(\/|$)/.test(new URL(request.url()).pathname)) seen.push(request.url());
  });
  return (() => [...seen]) satisfies () => string[];
}

export default {
  /**
   * The MCP page of the default factory, which has no file and keeps no servers, and of a name no factory has: each says so, draws no
   * servers section and asks the api for none, so no refusal is seen on the way.
   */
  name: 'factory-mcp-none',
  route: '/',
  expect: async (page) => {
    const asked = serversReads(page);
    await page.goto(new URL('/factories/default/mcp', page.url()).href, { waitUntil: 'load' });
    await idle(page);
    await expectVisible(page.locator('[data-default-factory]'), 'the default factory says it keeps no MCP servers');
    await page.goto(new URL(`/factories/${UNKNOWN}/mcp`, page.url()).href, { waitUntil: 'load' });
    await idle(page);
    await expectVisible(page.locator(`[data-no-factory="${UNKNOWN}"]`), 'a name no factory has says no factory is named so');
    await expectCount(page.locator('section[data-factory-servers]'), 0, 'neither draws a servers section');
    if (asked().length) throw new Refused(`neither asks the api for servers — asked ${asked().join(', ')}`);
    await page.goto(new URL('/factories/default/mcp', page.url()).href, { waitUntil: 'load' });
    await idle(page);
  },
} satisfies PageSpec;
