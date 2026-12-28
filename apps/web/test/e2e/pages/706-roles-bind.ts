import path from 'node:path';
import { photograph, themeOf } from '../board.ts';
import { atRest, expectCount, expectVisible, Refused, settled } from '../checks.ts';
import { FACTORIES } from '../seed.ts';
import type { PageSpec } from '../visit.ts';
import { OUT } from '../world.ts';

/** The factory whose access is changed. */
const FACTORY = FACTORIES.hiring.name;

/** The role the page creates, and the user it binds it to. */
const ROLE = 'e2e-page-role';
const TAKER = 'e2e-page-taker';

export default {
  /**
   * Access given and taken back on a factory's Roles page: the floating action's menu creates a role, whose row comes, then binds it to a
   * user, whom the bindings then name; Take back on that row takes the name away. The role's binding is written empty by the api between
   * the two, so that no read of the page is a 404. The role and the binding are then deleted: every page after reads the store as seeded.
   */
  name: 'roles-bind',
  route: `/factories/${FACTORY}/roles`,
  expect: async (page) => {
    const at = (kind: string) => new URL(`/api/namespaces/${FACTORY}/${kind}/${ROLE}`, page.url()).href;
    const roles = page.locator('[data-roles-page="loaded"]');
    const menu = page.getByRole('button', { name: 'Add access' });
    const row = roles.locator(`tr[data-binding="${ROLE}"]`);
    const asked = async (name: string) => {
      await atRest(menu, 'the floating action');
      await menu.click();
      const item = page.getByRole('button', { name, exact: true });
      await atRest(item, `the menu's item ${name}`);
      await item.click();
      const dialog = page.getByRole('dialog', { name });
      await atRest(dialog, `the dialog ${name}`);
      return dialog;
    };
    try {
      const create = await asked('Create a role');
      await create.getByRole('textbox', { name: 'Name', exact: true }).fill(ROLE);
      await create.getByRole('combobox', { name: 'Resource' }).fill('runs');
      await page.getByRole('option', { name: 'runs', exact: true }).click();
      await create.locator('label', { hasText: 'get' }).click();
      await create.getByRole('button', { name: 'Create', exact: true }).click();
      await expectCount(create, 0, 'the role is created and its dialog closes');
      await expectVisible(roles.locator(`tr[data-role="${ROLE}"]`), 'the new role, among the roles');

      const empty = await page.request.put(at('rolebindings'), { data: { roleRef: { kind: 'Role', name: ROLE }, subjects: [] } });
      if (empty.status() !== 200)
        throw new Refused(`the api writes the empty binding — it answered ${empty.status()}: ${await empty.text()}`);

      const bind = await asked('Bind a role');
      await bind.getByRole('button', { name: /Role/ }).click();
      await page.getByRole('option', { name: ROLE, exact: true }).click();
      const user = bind.getByRole('combobox', { name: 'User' });
      await user.fill(TAKER);
      await user.press('Enter');
      await expectCount(bind, 0, 'the role is bound and its dialog closes');
      await expectVisible(row.locator('[data-binding-subject]', { hasText: TAKER }), 'the binding, naming the user');
      await settled(page);
      await photograph(page, path.join(OUT, `roles-bind-bound-${await themeOf(page)}.png`), { fullPage: true });

      await row.getByRole('button', { name: `Take back ${ROLE} from ${TAKER}` }).click();
      await expectCount(row.locator('[data-binding-subject]', { hasText: TAKER }), 0, 'taken back: the binding names them no more');
      await expectVisible(row, 'and stands');
      await settled(page);
    } finally {
      await page.request.delete(at('rolebindings'), { data: {} });
      await page.request.delete(at('roles'), { data: {} });
    }
  },
} satisfies PageSpec;
