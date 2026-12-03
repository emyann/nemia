import path from 'node:path';
import { photograph, themeOf, ungrantedTakenBack } from '../board.ts';
import { expectVisible, Refused, settled } from '../checks.ts';
import { FACTORIES } from '../seed.ts';
import type { PageSpec } from '../visit.ts';
import { dropStoredKey, OUT, storeFactory, storedFactory } from '../world.ts';

/** The factory whose access mode the page switches. */
const FACTORY = FACTORIES.hiring.name;

/** The agent that makes the call. */
const AGENT = 'e2e-access-operator';

/** The name of the agent's standing token, minted for the page and retired after it. */
const TOKEN = 'e2e-access-ops';

export default {
  /**
   * A factory's access mode on its Settings, wired to the api: the person mints an agent a token, and the agent lists the factory's
   * runs (the call is recorded, no role grants it). The section reads record. Switching to refuse opens the dialog, which lists that
   * call with its offer to add a rule; confirming reads refuse, the Factories page marks the factory's block refuse, and the agent's
   * same call is answered 403. Switching back to record answers it again. It takes back its writes — the token, the records of the
   * call, the mode's record and the factory's file, whose generation each switch counts — so each page after it reads the store as seeded.
   */
  name: 'factory-access',
  route: `/factories/${FACTORY}/settings`,
  expect: async (page) => {
    const api = (at: string) => new URL(at, page.url()).href;
    const minted = await page.request.post(api('/api/tokens'), { data: { name: TOKEN, agent: AGENT } });
    if (minted.status() !== 201)
      throw new Refused(`the person mints the agent a token — it answered ${minted.status()}: ${await minted.text()}`);
    const { token } = (await minted.json()) as { token: string };
    const asAgent = { headers: { authorization: `Bearer ${token}` } };
    const listing = api(`/api/namespaces/${FACTORY}/runs`);
    const fileText = storedFactory(FACTORY);
    try {
      const first = await page.request.get(listing, asAgent);
      if (first.status() !== 200) throw new Refused(`at record the agent's call is answered — it answered ${first.status()}`);
      await page.reload({ waitUntil: 'load' });
      const section = page.locator(`[data-factory-access-section="${FACTORY}"]`);
      await expectVisible(section.and(page.locator('[data-access-mode="record"]')), 'the factory reads record');
      await settled(page);
      await photograph(page, path.join(OUT, `factory-access-record-${await themeOf(page)}.png`), { fullPage: true });
      await section.getByRole('button', { name: 'Switch to refuse' }).click();
      const dialog = page.locator('[data-access-dialog]');
      await expectVisible(dialog, 'the dialog the switch to refuse opens');
      await expectVisible(
        dialog.locator('tr[data-ungranted="list runs"]', { hasText: AGENT }),
        "the agent's call, listed as one that would be refused",
      );
      await expectVisible(dialog.locator('[data-offer-create]'), 'with a rule offered to add');
      await settled(page);
      await photograph(page, path.join(OUT, `factory-access-dialog-${await themeOf(page)}.png`), { fullPage: true });
      await dialog.getByRole('button', { name: 'Refuse' }).click();
      await expectVisible(section.and(page.locator('[data-access-mode="refuse"]')), 'the factory reads refuse');
      const refused = await page.request.get(listing, asAgent);
      if (refused.status() !== 403) throw new Refused(`at refuse the agent's call is refused — it answered ${refused.status()}`);
      const reason = ((await refused.json()) as { reason?: string }).reason;
      if (reason !== 'ungranted') throw new Refused(`the refusal's reason is ungranted — it said ${String(reason)}`);
      await page.goto(api('/'), { waitUntil: 'load' });
      await expectVisible(
        page.locator(`[data-factory="${FACTORY}"] [data-factory-access="refuse"]`),
        "the Factories page marks the factory's block refuse",
      );
      await page.goto(api(`/factories/${FACTORY}/settings`), { waitUntil: 'load' });
      await page.locator(`[data-factory-access-section="${FACTORY}"]`).getByRole('button', { name: 'Switch to record' }).click();
      await expectVisible(page.locator('[data-access-mode="record"]'), 'switched back, the factory reads record');
      const again = await page.request.get(listing, asAgent);
      if (again.status() !== 200) throw new Refused(`back at record the agent's call is answered — it answered ${again.status()}`);
    } finally {
      await page.request.delete(api(`/api/tokens/${TOKEN}`), { data: {} });
      ungrantedTakenBack();
      dropStoredKey(`/registry/access/${FACTORY}`);
      storeFactory(FACTORY, fileText);
    }
  },
} satisfies PageSpec;
