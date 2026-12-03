import fs from 'node:fs';
import path from 'node:path';
import { photograph, themeOf } from '../board.ts';
import { expectVisible, idle, Refused, settled, WAIT_MS } from '../checks.ts';
import type { PageSpec } from '../visit.ts';
import { OUT, store } from '../world.ts';

export default {
  /**
   * Nemia's page with her off: Turn Nemia on is offered with the line that does it from the command line. Pressed, it writes Semi-auto,
   * one act, and the block goes, her level reading Semi-auto. The page takes her level back to Manual and removes the level file it wrote.
   */
  name: 'nemia-page-turn-on',
  route: '/nemia',
  expect: async (page) => {
    const levelFile = path.join(store!, 'nemia', 'level.json');
    try {
      await idle(page);
      const off = page.locator('[data-nemia-off]');
      await expectVisible(off, 'Nemia off is offered to be turned on');
      if ((await off.locator('code').textContent()) !== 'nemia level semi-auto')
        throw new Refused(`beside the command line that does it — it shows ${JSON.stringify(await off.locator('code').textContent())}`);
      await settled(page);
      await photograph(page, path.join(OUT, `nemia-page-turn-on-off-${await themeOf(page)}.png`));
      const [answered] = await Promise.all([
        page.waitForResponse((r) => r.request().method() === 'PUT' && new URL(r.url()).pathname === '/api/level', { timeout: WAIT_MS }),
        off.locator('[data-nemia-turn-on]').click(),
      ]);
      const asked = answered.request().postDataJSON() as unknown;
      if (JSON.stringify(asked) !== JSON.stringify({ level: 'semi-auto' }))
        throw new Refused(`Turn Nemia on asks Semi-auto and nothing else — it asked ${JSON.stringify(asked)}`);
      if (answered.status() !== 200)
        throw new Refused(`and it is written — the api answered ${answered.status()}: ${await answered.text()}`);
      await idle(page);
      await expectVisible(page.locator('[data-nemia-level="semi-auto"]'), 'her level reads Semi-auto');
      if (await page.locator('[data-nemia-turn-on]').count()) throw new Refused('once on, Turn Nemia on is offered no more');
      if (!fs.existsSync(levelFile)) throw new Refused(`her level is written — ${levelFile} is not there`);
      await settled(page);
      await photograph(page, path.join(OUT, `nemia-page-turn-on-on-${await themeOf(page)}.png`));
      const back = await page.request.put(new URL('/api/level', page.url()).href, { data: { level: 'manual' } });
      if (back.status() !== 200) throw new Refused(`her level is taken back to Manual — the api answered ${back.status()}`);
    } finally {
      fs.rmSync(levelFile, { force: true });
    }
  },
} satisfies PageSpec;
