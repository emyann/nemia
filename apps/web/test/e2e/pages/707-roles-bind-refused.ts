import path from 'node:path';
import { photograph, themeOf } from '../board.ts';
import { atRest, expectVisible, idle, Refused, settled, WAIT_MS, watch } from '../checks.ts';
import { FACTORIES } from '../seed.ts';
import type { PageSpec } from '../visit.ts';
import { OUT } from '../world.ts';

/** The factory whose access is asked to change. */
const FACTORY = FACTORIES.hiring.name;

/** The role that goes after the page read it, who holds it, and who it is asked to be bound to. */
const ROLE = 'e2e-gone-role';
const HOLDER = 'e2e-gone-holder';
const TAKER = 'e2e-gone-taker';

export default {
  /**
   * A bind the api refuses, on purpose: a role bound to a user is read by the page, then deleted, its binding left. Bound from the page to
   * another user, the api refuses the write, since the role it names is not there; the dialog says so in the api's words, stays with what
   * was typed, and the binding names its one user still. Its page counts exactly that refusal; the binding is deleted after.
   */
  name: 'roles-bind-refused',
  route: '/runs',
  expect: async (page) => {
    const at = (kind: string) => new URL(`/api/namespaces/${FACTORY}/${kind}/${ROLE}`, page.url()).href;
    const taken = async (what: string, answered: Promise<{ status: () => number; text: () => Promise<string> }>) => {
      const res = await answered;
      if (res.status() !== 200) throw new Refused(`the api ${what} — it answered ${res.status()}: ${await res.text()}`);
    };
    const spec = { roleRef: { kind: 'Role', name: ROLE }, subjects: [{ kind: 'User', name: HOLDER }] };
    const refused = await page.context().newPage();
    try {
      await taken(
        'writes the role',
        page.request.put(at('roles'), { data: { rules: [{ resources: ['runs'], resourceNames: [], verbs: ['get'] }] } }),
      );
      await taken('writes its binding', page.request.put(at('rolebindings'), { data: spec }));
      const { problems } = watch(refused);
      await refused.goto(new URL(`/factories/${FACTORY}/roles`, page.url()).href, { waitUntil: 'load' });
      await idle(refused);
      await refused.getByRole('button', { name: 'Add access' }).click();
      const item = refused.getByRole('button', { name: 'Bind a role', exact: true });
      await atRest(item, "the menu's item");
      await item.click();
      const dialog = refused.getByRole('dialog', { name: 'Bind a role' });
      await atRest(dialog, 'the dialog');
      await dialog.getByRole('button', { name: /Role/ }).click();
      await refused.getByRole('option', { name: ROLE, exact: true }).click();
      const user = dialog.getByRole('combobox', { name: 'User' });
      await user.fill(TAKER);
      await taken('deletes the role', page.request.delete(at('roles'), { data: {} }));
      const [answered] = await Promise.all([
        refused.waitForResponse((r) => r.request().method() === 'PUT' && r.url() === at('rolebindings'), { timeout: WAIT_MS }),
        user.press('Enter'),
      ]);
      const { message } = (await answered.json()) as { message?: string };
      const status = answered.status();
      if (status < 400 || status >= 500 || !message) throw new Refused(`the api refuses the bind — it answered ${status}: ${message}`);
      const said = dialog.locator('[data-refused]');
      await expectVisible(said, 'the dialog says the refusal');
      if (!(await said.textContent())?.includes(message))
        throw new Refused(`in the api's words — it says ${JSON.stringify(await said.textContent())}`);
      if ((await user.inputValue()) !== TAKER) throw new Refused('and keeps what was typed');
      const left = (await (await page.request.get(at('rolebindings'))).json()) as { spec: typeof spec };
      if (JSON.stringify(left.spec.subjects) !== JSON.stringify(spec.subjects))
        throw new Refused(`the binding stands as it was — it names ${JSON.stringify(left.spec.subjects)}`);
      await settled(refused);
      await photograph(refused, path.join(OUT, `roles-bind-refused-says-${await themeOf(refused)}.png`), { fullPage: true });
      await idle(refused);
      const expected = `request answered ${status}: PUT ${answered.url()}`;
      const seen = problems();
      const console4xx = `console error: Failed to load resource: the server responded with a status of ${status}`;
      if (!seen.includes(expected) || seen.some((p) => p !== expected && !p.startsWith(console4xx)))
        throw new Refused(`the refused page saw its one refusal and nothing else — it saw:\n    ${seen.join('\n    ')}`);
    } finally {
      await refused.close();
      await page.request.delete(at('rolebindings'), { data: {} });
      await page.request.delete(at('roles'), { data: {} });
    }
  },
} satisfies PageSpec;
