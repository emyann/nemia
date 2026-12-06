import path from 'node:path';
import { photograph, themeOf, unbindNemiaIn } from '../board.ts';
import { expectCount, expectVisible, idle, Refused, settled, WAIT_MS } from '../checks.ts';
import { FACTORIES } from '../seed.ts';
import type { PageSpec } from '../visit.ts';
import { OUT } from '../world.ts';

export default {
  /**
   * Nemia's page with her off: Turn Nemia on is offered with the line that does it from the command line, and with no factory chosen its
   * button is off. Choosing a factory turns it on; pressed, it writes the RoleBinding `nemia` in that factory alone, naming the agent
   * `nemia` to Edit, and no ClusterRoleBinding; the block goes and her page lists the binding. The page takes the binding back.
   */
  name: 'nemia-page-turn-on',
  route: '/nemia',
  expect: async (page) => {
    const factory = FACTORIES.bare;
    try {
      await idle(page);
      const off = page.locator('[data-nemia-off]');
      await expectVisible(off, 'Nemia off is offered to be turned on');
      if ((await off.locator('code').textContent()) !== 'nemia apply -f binding.yaml -n <factory>')
        throw new Refused(`beside the command line that does it — it shows ${JSON.stringify(await off.locator('code').textContent())}`);
      const turnOn = off.locator('[data-nemia-turn-on]');
      if (!(await turnOn.isDisabled())) throw new Refused('with no factory chosen, Turn Nemia on is off');
      await expectVisible(off.locator('[data-nemia-choose]'), 'and says to choose a factory');
      await settled(page);
      await photograph(page, path.join(OUT, `nemia-page-turn-on-off-${await themeOf(page)}.png`));
      await off.locator(`[data-nemia-factory-choice="${factory}"]`).click();
      const [answered] = await Promise.all([
        page.waitForResponse((r) => r.request().method() === 'PUT' && /\/rolebindings\//.test(new URL(r.url()).pathname), {
          timeout: WAIT_MS,
        }),
        turnOn.click(),
      ]);
      if (new URL(answered.url()).pathname !== `/api/namespaces/${factory}/rolebindings/nemia`)
        throw new Refused(`Turn Nemia on writes the RoleBinding nemia in ${factory} alone — it wrote ${new URL(answered.url()).pathname}`);
      const asked = answered.request().postDataJSON() as unknown;
      if (
        JSON.stringify(asked) !==
        JSON.stringify({ roleRef: { kind: 'ClusterRole', name: 'edit' }, subjects: [{ kind: 'Agent', name: 'nemia' }] })
      )
        throw new Refused(`it binds the agent nemia to Edit and nothing else — it asked ${JSON.stringify(asked)}`);
      if (answered.status() !== 200)
        throw new Refused(`and it is written — the api answered ${answered.status()}: ${await answered.text()}`);
      await idle(page);
      await expectVisible(page.locator('[data-nemia-binding="nemia"][data-role="edit"]'), 'her page lists her binding');
      await expectCount(page.locator('[data-nemia-turn-on]'), 0, 'once on, Turn Nemia on is offered no more');
      const cluster = await page.request.get(new URL('/api/clusterrolebindings', page.url()).href);
      if (cluster.status() === 200 && (await cluster.text()).includes('"nemia"'))
        throw new Refused('no ClusterRoleBinding names her: she is never bound store-wide');
      await settled(page);
      await photograph(page, path.join(OUT, `nemia-page-turn-on-on-${await themeOf(page)}.png`));
    } finally {
      await unbindNemiaIn(page, factory);
    }
  },
} satisfies PageSpec;
