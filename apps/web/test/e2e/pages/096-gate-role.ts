import path from 'node:path';
import type { Page } from 'playwright';
import { fed, passTaken, photograph, themeOf } from '../board.ts';
import { expectCount, expectVisible, idle, Refused, settled } from '../checks.ts';
import { FACTORIES, REGATED, takeBackRegated, writeRegated } from '../seed.ts';
import type { PageSpec } from '../visit.ts';
import { OUT, store } from '../world.ts';

/** The factory the run is of. */
const FACTORY = FACTORIES.hiring.name;

/** The role build's gate names, and the user it is handed to. */
const ROLE = 'signer';
const TAKER = 'e2e-taker';

/** Puts `spec` at `at` as the person, refused where the api does not take it. */
const put = async (page: Page, at: string, spec: object) => {
  const res = await page.request.put(new URL(at, page.url()).href, { data: spec });
  if (res.status() !== 200) throw new Refused(`the api writes ${at} — it answered ${res.status()}: ${await res.text()}`);
};

export default {
  /**
   * A gate's role handed on and taken back at the gate: REGATED is written with build's gate naming the role `signer`, its Role and an
   * empty binding of that name. The gate's head names the owner; Hand on names the user and an end, typed in the form, and the head says
   * both once the run is read again; the factory's Roles page lists the binding with them; Take back removes the name. The run, the binding
   * and the Role are then taken back, from the runs page so no read finds the run gone: every page after reads the store as seeded.
   */
  name: 'gate-role',
  route: '/runs',
  expect: async (page) => {
    const at = (kind: string) => `/api/namespaces/${FACTORY}/${kind}/${ROLE}`;
    const goTo = async (to: string) => {
      await page.goto(new URL(to, page.url()).href, { waitUntil: 'load' });
      await idle(page);
    };
    const line = page.locator(`[data-gate-role="${ROLE}"]`);
    const taker = line.locator('[data-gate-holder]', { hasText: TAKER });
    const plate = page.getByRole('dialog', { name: `Hand on ${ROLE}` });
    try {
      await put(page, at('roles'), {
        rules: [
          { resources: ['runs/approve', 'runs/retry'], resourceNames: [], verbs: ['create'] },
          { resources: ['gates/answer'], resourceNames: [ROLE], verbs: ['create'] },
        ],
      });
      await put(page, at('rolebindings'), { roleRef: { kind: 'Role', name: ROLE }, subjects: [] });
      writeRegated(store!, Date.now(), { role: ROLE, factory: FACTORY });
      fed(REGATED.id, 'filed');
      await goTo(`/runs/${REGATED.id}`);
      await expectVisible(line.locator('[data-gate-holder]', { hasText: 'owner' }), "the gate's head says the owner holds its role");

      await line.getByRole('button', { name: 'Hand on' }).click();
      const user = plate.getByRole('combobox', { name: 'User' });
      await user.fill(TAKER);
      await user.press('Escape');
      await plate.getByRole('button', { name: 'Ends' }).click();
      await page.getByRole('option', { name: 'At', exact: true }).click();
      const time = plate.getByLabel('Time');
      await time.fill(`${new Date().getFullYear() + 1}-06-15T18:00`);
      await time.press('Enter');
      await expectVisible(
        taker.locator('[data-hold-end]', { hasText: 'until 15 Jun' }),
        'handed on: the head names the new holder, until the end',
      );
      await expectCount(plate, 0, 'and the form folds');
      await settled(page);
      await photograph(page, path.join(OUT, `gate-role-${await themeOf(page)}.png`));

      await goTo(`/factories/${FACTORY}/roles`);
      await expectVisible(
        page.locator(`tr[data-binding="${ROLE}"]`, { hasText: TAKER }).locator('[data-hold-end]', { hasText: 'until 15 Jun' }),
        "the factory's Roles page lists the binding, naming the new holder until the end",
      );

      await goTo(`/runs/${REGATED.id}`);
      await line.getByRole('button', { name: 'Hand on' }).click();
      await plate.getByRole('button', { name: `Take back from ${TAKER}` }).click();
      await expectCount(taker, 0, 'taken back: the head names them no more');
      await goTo('/runs');
    } finally {
      await page.request.delete(new URL(at('rolebindings'), page.url()).href, { data: {} });
      await page.request.delete(new URL(at('roles'), page.url()).href, { data: {} });
      await takeBackRegated(store!, () => passTaken(page));
      fed(REGATED.id, 'gone');
    }
  },
} satisfies PageSpec;
