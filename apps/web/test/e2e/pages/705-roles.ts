import path from 'node:path';
import { photograph, themeOf, ungrantedTakenBack } from '../board.ts';
import { expectCount, expectVisible, Refused, settled } from '../checks.ts';
import { FACTORIES } from '../seed.ts';
import type { PageSpec } from '../visit.ts';
import { OUT } from '../world.ts';

/** The factory the agent's call reaches. */
const FACTORY = FACTORIES.hiring.name;

/** The agent that makes the call, and the name its role and binding take. */
const AGENT = 'e2e-roles-operator';

/** The name of the agent's standing token, minted for the page and retired after it. */
const TOKEN = 'e2e-roles-ops';

export default {
  /**
   * What the Roles page shows and writes: the person mints a store-wide token for an agent, the agent lists a factory's runs with it
   * (no role grants it, so the api records the call), and the factory's Roles page lists the built-in roles, and the call, its command
   * word `get` beside it, offered as a new role. One press writes a ClusterRole and a ClusterRoleBinding named for the agent, which the
   * page lists, and the row then reads granted. The store's Roles page lists the same role and the call. It takes its writes back — the
   * role, the binding, the token and the record of the call — so each page after it reads the store as seeded.
   */
  name: 'roles',
  route: `/factories/${FACTORY}/roles`,
  expect: async (page) => {
    const api = (at: string) => new URL(at, page.url()).href;
    const minted = await page.request.post(api('/api/tokens'), { data: { name: TOKEN, agent: AGENT } });
    if (minted.status() !== 201)
      throw new Refused(`the person mints the agent a token of its own — it answered ${minted.status()}: ${await minted.text()}`);
    const { token } = (await minted.json()) as { token: string };
    try {
      const listed = await page.request.get(api(`/api/namespaces/${FACTORY}/runs`), { headers: { authorization: `Bearer ${token}` } });
      if (listed.status() !== 200)
        throw new Refused(`the agent lists the factory's runs by its own token — it answered ${listed.status()}: ${await listed.text()}`);
      await page.reload({ waitUntil: 'load' });
      const roles = page.locator('[data-roles-page="loaded"]');
      await expectVisible(roles, "the factory's Roles page, once its reads are in");
      for (const name of ['view', 'edit', 'admin'])
        await expectVisible(roles.locator(`tr[data-role="${name}"] [data-role-builtin]`), `the built-in role ${name}, marked built-in`);
      const row = roles.locator('tr[data-ungranted="list runs"]', { hasText: AGENT });
      await expectVisible(row, "the agent's call, listed with the verb and the resource");
      await expectVisible(row.locator('[data-ungranted-command]', { hasText: 'get' }), "the call's command word, beside it");
      await expectCount(row.locator('[data-offer-create]'), 1, 'a new role offered, since no role is bound to the agent');
      await expectVisible(row.getByText('in every factory', { exact: false }), 'saying, before the press, that the grant is store-wide');
      await settled(page);
      await photograph(page, path.join(OUT, `roles-offered-${await themeOf(page)}.png`), { fullPage: true });
      await row.getByRole('button', { name: 'Grant in a new role' }).click();
      await expectVisible(roles.locator(`[data-section="roles"] tr[data-role="${AGENT}"]`), 'the role the press wrote, among the roles');
      await expectVisible(roles.locator(`[data-section="bindings"] tr[data-binding="${AGENT}"]`), 'and its binding, among the bindings');
      await expectVisible(
        row.locator('[data-offer-granted]', { hasText: `Granted by ${AGENT}` }),
        'the call now read as granted by that role',
      );
      await settled(page);
      await page.goto(api('/roles'), { waitUntil: 'load' });
      const store = page.locator('[data-roles-page="loaded"]');
      await expectVisible(store.locator(`[data-section="roles"] tr[data-role="${AGENT}"]`), "the store's Roles page lists the role");
      await expectVisible(
        store.locator('tr[data-ungranted="list runs"]', { hasText: AGENT }).getByRole('link', { name: new RegExp(FACTORY) }),
        "and the call, leading to the factory's page, which reads that factory's roles",
      );
      await settled(page);
      await photograph(page, path.join(OUT, `roles-store-${await themeOf(page)}.png`), { fullPage: true });
    } finally {
      await page.request.delete(api(`/api/clusterrolebindings/${AGENT}`), { data: {} });
      await page.request.delete(api(`/api/clusterroles/${AGENT}`), { data: {} });
      await page.request.delete(api(`/api/tokens/${TOKEN}`), { data: {} });
      ungrantedTakenBack();
    }
  },
} satisfies PageSpec;
