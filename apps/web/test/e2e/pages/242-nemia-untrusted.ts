import fs from 'node:fs';
import path from 'node:path';
import { bindNemiaIn, photograph, themeOf, unbindNemiaIn } from '../board.ts';
import { expectVisible, idle, Refused, settled, WAIT_MS } from '../checks.ts';
import { FACTORIES } from '../seed.ts';
import type { PageSpec } from '../visit.ts';
import { OUT, store } from '../world.ts';

export default {
  /**
   * Her role line in the sidebar leads to her page, where no line is said of her folder's trust while the keeper refused none: it
   * trusts her folder itself. The e2e's api keeps no keeper, so the page writes the keeper's record of a refused trust, as the keeper
   * writes it where Claude Code's own file does not read: the person binds her to Edit, and the refusal, which stands beside her
   * bindings, names the file to mend and nothing to copy, and her session reads untrusted. The binding taken back, nothing is owed her:
   * her session reads resting while the refusal still shows. The page removes the binding and the record it wrote.
   */
  name: 'nemia-untrusted',
  route: '/nemia',
  expect: async (page) => {
    const nemia = path.join(store!, 'nemia');
    const record = path.join(nemia, 'untrusted.json');
    const config = path.join(store!, 'claude', '.claude.json');
    const factory = FACTORIES.bare;
    const refused = `Claude Code did not take the trust of her folder ${nemia}: ${config} was left as it is, since it is not JSON. Where that is a file that does not read, make it read as a JSON object again, or move it aside; the keeper gives the trust at its next beat, and files her session`;
    try {
      await page.goto(new URL('/', page.url()).href, { waitUntil: 'load' });
      await idle(page);
      await page.getByRole('link', { name: /^Nemia's page: / }).click();
      await page.waitForURL((url) => url.pathname === '/nemia', { timeout: WAIT_MS });
      await idle(page);
      await expectVisible(page.getByRole('heading', { level: 1, name: 'Nemia' }), 'her role line leads to her page');
      const section = page.locator('[data-nemia-page]');
      await expectVisible(
        section.locator('[data-nemia-session][data-state="resting"]'),
        'her session rests, no binding names her: a message wakes her',
      );
      const trustLine = section.locator('[data-nemia-bindings] [data-nemia-trust]');
      if ((await trustLine.count()) !== 0) throw new Refused('nothing is said of her trust while none was refused: the keeper gives it');
      fs.mkdirSync(nemia, { recursive: true });
      fs.writeFileSync(record, `${JSON.stringify({ refused })}\n`);
      await bindNemiaIn(page, factory, 'edit');
      await page.reload({ waitUntil: 'load' });
      await idle(page);
      await expectVisible(section.locator('[data-nemia-binding="nemia"][data-role="edit"]'), 'her binding is listed');
      await expectVisible(section.locator('[data-nemia-session][data-state="untrusted"]'), 'her session is not filed');
      await expectVisible(trustLine, "the keeper's refusal is said beside her bindings");
      const words = (await trustLine.textContent()) ?? '';
      if (!words.includes(config)) throw new Refused(`the refusal names the file to mend, ${config} — it says ${JSON.stringify(words)}`);
      if ((await trustLine.locator('code, [data-copy]').count()) !== 0) throw new Refused('no command is offered to copy');
      await settled(page);
      await photograph(page, path.join(OUT, `nemia-untrusted-refused-${await themeOf(page)}.png`), { fullPage: true });
      await unbindNemiaIn(page, factory);
      await page.reload({ waitUntil: 'load' });
      await idle(page);
      await expectVisible(
        section.locator('[data-nemia-session][data-state="resting"]'),
        'with no binding and nothing owed, her session reads resting, as the machine says it',
      );
      await expectVisible(trustLine, 'while the refusal still stands beside her bindings');
    } finally {
      await unbindNemiaIn(page, factory);
      fs.rmSync(record, { force: true });
    }
  },
} satisfies PageSpec;
