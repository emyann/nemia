/** What the Roles page's own actions do on a real api, at a factory's level or the store's: the one sequence both levels' pages run. */
import type { Page } from 'playwright';
import { atRest, expectCount, expectVisible, Refused, settled } from './checks.ts';

/**
 * Access given and taken back on the Roles page `page` shows: the floating action's menu creates the role, whose row comes, then binds it
 * to the user, whom the bindings then name; Take back on that row takes the name away. The role's binding is written empty by the api
 * between the two, so that no read of the page is a 404. The role and the binding are then deleted, so every page after reads the store as
 * seeded. For the whole store the form says, before Bind, that it reaches every factory; in a factory it says nothing of it.
 */
export async function givenAndTakenBack(
  page: Page,
  { factory, role, user, bound }: { factory: string | null; role: string; user: string; bound: () => Promise<void> },
) {
  const [kind, plurals] = factory === null ? ['ClusterRole', 'cluster'] : ['Role', `namespaces/${factory}/`];
  const at = (plural: string) => new URL(`/api/${plurals}${plural}/${role}`, page.url()).href;
  const roles = page.locator('[data-roles-page="loaded"]');
  const menu = page.getByRole('button', { name: 'Add access' });
  const row = roles.locator(`tr[data-binding="${role}"]`);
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
    await create.getByRole('textbox', { name: 'Name', exact: true }).fill(role);
    await create.getByRole('combobox', { name: 'Resource' }).fill('runs');
    await page.getByRole('option', { name: 'runs', exact: true }).click();
    await create.locator('label', { hasText: 'get' }).click();
    await create.getByRole('button', { name: 'Create', exact: true }).click();
    await expectCount(create, 0, 'the role is created and its dialog closes');
    await expectVisible(roles.locator(`tr[data-role="${role}"]`), 'the new role, among the roles');

    const empty = await page.request.put(at('rolebindings'), { data: { roleRef: { kind, name: role }, subjects: [] } });
    if (empty.status() !== 200)
      throw new Refused(`the api writes the empty binding — it answered ${empty.status()}: ${await empty.text()}`);

    const bind = await asked('Bind a role');
    await expectCount(bind.locator('[data-bind-reach]'), factory === null ? 1 : 0, 'the reach said for the whole store alone');
    await bind.getByRole('button', { name: /Role/ }).click();
    await page.getByRole('option', { name: role, exact: true }).click();
    const field = bind.getByRole('combobox', { name: 'User' });
    await field.fill(user);
    await field.press('Enter');
    await expectCount(bind, 0, 'the role is bound and its dialog closes');
    await expectVisible(row.locator('[data-binding-subject]', { hasText: user }), 'the binding, naming the user');
    await settled(page);
    await bound();

    await row.getByRole('button', { name: `Take back ${role} from ${user}` }).click();
    await expectCount(row.locator('[data-binding-subject]', { hasText: user }), 0, 'taken back: the binding names them no more');
    await expectVisible(row, 'and stands');
    await settled(page);
  } finally {
    await page.request.delete(at('rolebindings'), { data: {} });
    await page.request.delete(at('roles'), { data: {} });
  }
}
