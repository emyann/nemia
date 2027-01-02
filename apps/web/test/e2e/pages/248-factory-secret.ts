import { expectCount, expectVisible, idle, Refused, settled } from '../checks.ts';
import type { PageSpec } from '../visit.ts';
import { dropStoredFactory, storeFactory, storeServers } from '../world.ts';

/** The factory the page files for itself, whose one server names a key that has no value. */
const FACTORY = 'secretive';
const NOTES = {
  type: 'stdio',
  package: { registryType: 'npm', identifier: '@acme/none-such', version: '1.2.3' },
  args: [],
  env: { TOKEN: { valueFrom: { secretKeyRef: { name: 'github', key: 'token' } } } },
};
const VALUE = 'marker-e2e-51f0';

export default {
  /**
   * A key of a Secret set from the row of the server that awaits it: the row says Awaited and Set, the dialog takes the value, and once it
   * is written the row awaits nothing, the settings page's Secrets card offers Replace, and no answer the page was given holds the value.
   * Removed there, the Secret is awaited again, its removal having said by whom. The factory is dropped after.
   */
  name: 'factory-secret',
  route: '/',
  expect: async (page) => {
    const answers: Promise<string>[] = [];
    page.on('response', (response) => {
      if (new URL(response.url()).pathname.includes('/secrets')) answers.push(response.text().catch(() => ''));
    });
    storeFactory(FACTORY, `${JSON.stringify({ volumes: [], instruction: { store: true } }, null, 2)}\n`);
    storeServers(FACTORY, { notes: NOTES });
    try {
      await page.goto(new URL(`/factories/${FACTORY}/mcp`, page.url()).href, { waitUntil: 'load' });
      await idle(page);
      const row = page.locator('[data-factory-server="notes"]');
      await expectVisible(row.locator('[data-secret-awaited]'), 'the row says its key is awaited');
      await row.getByRole('button', { name: 'Set github/token' }).click();
      const box = page.getByRole('dialog');
      await box.getByLabel('Value').fill(VALUE);
      await box.getByRole('button', { name: 'Set', exact: true }).click();
      await expectCount(box, 0, 'the dialog closes once the key is set');
      await idle(page);
      await expectCount(row.locator('[data-secret-awaited]'), 0, 'and the row awaits nothing');
      await page.goto(new URL(`/factories/${FACTORY}/settings`, page.url()).href, { waitUntil: 'load' });
      await idle(page);
      const key = page.locator(`[data-factory-secrets="${FACTORY}"] [data-secret-key="github/token"]`);
      await expectVisible(key.getByRole('button', { name: 'Replace token' }), 'the Secrets card holds the key as set');
      await settled(page);
      await page.getByRole('button', { name: 'Remove github', exact: true }).click();
      await expectVisible(page.locator('[data-secret-users]', { hasText: 'notes as TOKEN' }), 'the removal names who will wait');
      await page.getByRole('alertdialog', { name: 'Remove github for good?' }).getByRole('button', { name: 'Remove', exact: true }).click();
      await expectVisible(key.locator('[data-secret-awaited]'), 'and the key is awaited again');
      if ((await Promise.all(answers)).some((text) => text.includes(VALUE)) || (await page.content()).includes(VALUE))
        throw new Refused('no answer and no page holds the value of a Secret: one of them does');
    } finally {
      dropStoredFactory(FACTORY);
    }
  },
} satisfies PageSpec;
