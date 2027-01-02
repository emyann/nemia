import path from 'node:path';
import { heldWrite, photograph, themeOf, ungrantedTakenBack } from '../board.ts';
import { expectVisible, Refused, settled } from '../checks.ts';
import { DIAMOND, FACTORIES } from '../seed.ts';
import { mintSessionToken } from '../served.ts';
import type { PageSpec } from '../visit.ts';
import { dropStoredKey, dropStoredSessionToken, OUT, store, storeFactory, storedFactory } from '../world.ts';

/** The factory whose access mode the page switches. */
const FACTORY = FACTORIES.hiring.name;

/** The agent that makes the call. */
const AGENT = 'e2e-access-operator';

export default {
  /**
   * A factory's access mode on its Settings, wired to the api: an agent's session is given a token, and the agent lists the factory's
   * runs (the call is recorded, no role grants it). The section reads record. Switching to refuse opens the dialog, which lists that call
   * with its offer to add a rule; confirming reads refuse, Home marks the factory's line refuse, and the agent's same call is answered
   * 403. Switching back to record waits in the tile asked for, refuse still chosen until the api answers, and answers it again. It takes
   * back its writes — the token, the records of the call, the mode's record and the factory's file, whose generation each switch counts —
   * so each page after it reads the store as seeded.
   */
  name: 'factory-access',
  route: `/factories/${FACTORY}/settings`,
  expect: async (page) => {
    const api = (at: string) => new URL(at, page.url()).href;
    const { token } = mintSessionToken(store!, {
      agent: AGENT,
      factory: FACTORY,
      run: DIAMOND.running.id,
      step: 'implement',
      task: `${DIAMOND.running.id}-implement`,
    });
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
      await section.locator('label', { hasText: 'Enforce' }).click();
      const dialog = page.getByRole('dialog', { name: 'Enforce access?' });
      await expectVisible(dialog, 'the dialog the switch to refuse opens');
      await expectVisible(
        dialog.locator('tr[data-ungranted="list runs"]', { hasText: AGENT }),
        "the agent's call, listed as one that would be refused",
      );
      await expectVisible(dialog.locator('[data-offer-create]'), 'with a rule offered to add');
      await settled(page);
      await photograph(page, path.join(OUT, `factory-access-dialog-${await themeOf(page)}.png`), { fullPage: true });
      await dialog.getByRole('button', { name: 'Enforce' }).click();
      await expectVisible(section.and(page.locator('[data-access-mode="refuse"]')), 'the factory reads refuse');
      const refused = await page.request.get(listing, asAgent);
      if (refused.status() !== 403) throw new Refused(`at refuse the agent's call is refused — it answered ${refused.status()}`);
      const reason = ((await refused.json()) as { details?: { causes?: { reason?: string }[] } }).details?.causes?.[0]?.reason;
      if (reason !== 'Ungranted') throw new Refused(`the refusal's first cause is Ungranted — it said ${String(reason)}`);
      await page.goto(api('/'), { waitUntil: 'load' });
      await expectVisible(
        page.locator(`[data-home-factory="${FACTORY}"] [data-factory-access="refuse"]`),
        "Home marks the factory's line refuse",
      );
      await page.goto(api(`/factories/${FACTORY}/settings`), { waitUntil: 'load' });
      const release = await heldWrite(page, 'PUT', `/api/factories/${FACTORY}/access`);
      const watch = page.locator(`[data-factory-access-section="${FACTORY}"]`).locator('label', { hasText: 'Watch' });
      await watch.click();
      await expectVisible(watch.locator('[data-pending]'), 'while the switch back is out, the tile asked for waits');
      if (!(await page.getByRole('radio', { name: 'Enforce' }).isChecked()))
        throw new Refused('and Enforce stays the one chosen until the api has answered');
      release();
      await expectVisible(page.locator('[data-access-mode="record"]'), 'switched back, the factory reads record');
      const again = await page.request.get(listing, asAgent);
      if (again.status() !== 200) throw new Refused(`back at record the agent's call is answered — it answered ${again.status()}`);
    } finally {
      dropStoredSessionToken(token);
      ungrantedTakenBack();
      dropStoredKey(`/registry/access/${FACTORY}`);
      storeFactory(FACTORY, fileText);
    }
  },
} satisfies PageSpec;
