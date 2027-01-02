import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { FloatingColumn } from '@/components/look';
import { accessStands, acts, FACTORY, REFUSED_WORDS, ROWS, reads, refused } from '../../../.storybook/fixtures/roles';
import { settled } from 'ui/stories/play';
import { saysReading, Unread } from '../../../.storybook/unread';
import { RolesPage } from './RolesPage';

/** The roles page's body, its reads answered by MSW from typed fixtures: the store's level, a factory's, and reading or refused. */
const meta: Meta<typeof RolesPage> = {
  title: 'Pages/RolesPage',
  component: RolesPage,
  args: {},
  render: (args) => (
    <div style={{ width: 1040 }}>
      <RolesPage {...args} />
    </div>
  ),
};
export default meta;

type Story = StoryObj<typeof RolesPage>;

/** The page drawn in `canvas` once its reads are in. */
const loaded = async (canvas: HTMLElement) => {
  await waitFor(() => expect(canvas.querySelector('[data-roles-page="loaded"]')).not.toBeNull(), { timeout: 5000 });
  return canvas.querySelector<HTMLElement>('[data-roles-page="loaded"]')!;
};

/** To whom each binding of `page` grants, and where it reaches, in the order drawn. */
const boundOn = (page: HTMLElement) =>
  [...page.querySelectorAll('[data-section="bindings"] tr[data-binding]')].map((row) => [
    [...row.querySelectorAll('[data-binding-subject]')].map((one) => one.textContent).join(', '),
    row.querySelector('[data-binding-where]')?.textContent,
  ]);

/** The page in the frame's column of `width`, whose layer its action floats in. */
const inColumn = (width: number) => (args: { factory?: string }) => (
  <div className="@container/page flex flex-col" style={{ width }}>
    <FloatingColumn>
      <RolesPage {...args} />
    </FloatingColumn>
  </div>
);

/** Who has Take back on `page`, in the order drawn, by each button's name. */
const takenBack = (page: HTMLElement) =>
  [...page.querySelectorAll('[data-section="bindings"] button')].map((one) => one.getAttribute('aria-label'));

/**
 * The store's page: the ClusterRoles and their bindings, and every call, a call that reached a factory leading to that factory's page.
 * Its action floats as a factory's does, and Take back stands on the user of a binding a person wrote.
 */
export const Store: Story = {
  tags: ['network'],
  beforeEach: accessStands,
  render: inColumn(1040),
  parameters: { msw: [...acts(), ...reads([ROWS.storeWide, ROWS.other])] },
  play: async ({ canvas, canvasElement }) => {
    const page = await loaded(canvasElement);
    await canvas.findByRole('button', { name: 'Add access' });
    await expect(takenBack(page)).toEqual(['Take back operator from kim']);
    await expect([...page.querySelectorAll('[data-section="roles"] tr[data-role]')].map((r) => r.getAttribute('data-role'))).toEqual([
      'view',
      'edit',
      'admin',
      'operator',
    ]);
    await expect(boundOn(page)).toEqual([
      ['agent operator', 'store-wide'],
      ['program land in nemia', 'store-wide'],
      ['user owner, user kim', 'store-wide'],
    ]);
    await expect(page.querySelector('[data-offer="create"]')).not.toBeNull();
    await expect(page.querySelector('[data-offer="elsewhere"]')).not.toBeNull();
  },
};

/**
 * A factory's page: its Roles beside the ClusterRoles, its RoleBindings, and the calls that reached it, with the trail to its settings.
 * Its action floats, and Take back stands on the user of a binding a person wrote: not on the owner, an agent, a step, a program, or a
 * user of the template's binding.
 */
export const Factory: Story = {
  tags: ['network'],
  args: { factory: FACTORY },
  beforeEach: accessStands,
  render: inColumn(1040),
  parameters: { msw: [...acts(), ...reads([ROWS.create, ROWS.granted, ROWS.other])] },
  play: async ({ canvas, canvasElement }) => {
    const page = await loaded(canvasElement);
    await canvas.findByRole('button', { name: 'Add access' });
    await expect(takenBack(page)).toEqual(['Take back signer from kim']);
    await expect(page.querySelector('[data-section="roles"] tr[data-role="reviewer"]')).not.toBeNull();
    await expect(page.querySelector('[data-section="roles"] tr[data-role="operator"]')).toBeNull();
    await expect(boundOn(page)).toEqual([
      ['agent critic, step build.review', 'nemia'],
      ['program land', 'nemia'],
      ['user owner, user kim, agent critic', 'nemia'],
      ['user lee', 'nemia'],
    ]);
    await expect(page.querySelectorAll('[data-section="ungranted"] tr[data-ungranted]')).toHaveLength(2);
    await expect(page.querySelector('[data-offer="granted"]')).toHaveTextContent('Granted by reviewer');
    await expect(page.querySelector('[data-trail]')).toHaveTextContent('Settings');
  },
};

/** The same in a 360 px column: the action keeps to the column, and the page never scrolls sideways. */
export const FactoryNarrow: Story = {
  ...Factory,
  render: inColumn(360),
  play: async ({ canvas, canvasElement }) => {
    const page = await loaded(canvasElement);
    await canvas.findByRole('button', { name: 'Add access' });
    await expect(page.scrollWidth).toBeLessThanOrEqual(page.clientWidth);
  },
};

/** Take back pressed: the user goes from the row, which keeps the others, and the action never leaves the page as it is read again. */
export const TakenBack: Story = {
  ...Factory,
  play: async ({ canvas, canvasElement }) => {
    const page = await loaded(canvasElement);
    const fab = await canvas.findByRole('button', { name: 'Add access' });
    await userEvent.click(canvas.getByRole('button', { name: 'Take back signer from kim' }));
    await waitFor(() => expect(boundOn(page)).toContainEqual(['user owner, agent critic', 'nemia']));
    await expect(fab).toBeInTheDocument();
    await settled(canvasElement);
  },
};

/** Opens the dialog `name` from the floating action. */
const asked = async (canvas: ReturnType<typeof within>, name: string) => {
  await userEvent.click(await canvas.findByRole('button', { name: 'Add access' }));
  const body = within(document.body);
  await userEvent.click(await body.findByRole('button', { name }));
  return within(await body.findByRole('dialog', { name }));
};

/** What `act` had the dialogs say of a name taken or a role held, at any moment until no dialog is left. */
const saidBy = async (act: () => Promise<unknown>) => {
  const said = new Set<string>();
  const watch = new MutationObserver(() => {
    for (const one of document.body.querySelectorAll('[role="dialog"] :is([role="alert"], [role="status"])')) said.add(one.textContent);
  });
  watch.observe(document.body, { subtree: true, childList: true, characterData: true });
  await act();
  await waitFor(() => expect(document.body.querySelector('[role="dialog"]')).toBeNull());
  watch.disconnect();
  return [...said].filter((words) => /taken|holds/.test(words));
};

/** A role created, then bound: each is on the page as its dialog closes, and neither dialog says its own write is in the way. */
export const Added: Story = {
  ...Factory,
  play: async ({ canvas, canvasElement }) => {
    const page = await loaded(canvasElement);
    const body = within(document.body);
    const create = await asked(canvas, 'Create a role');
    await userEvent.type(create.getByRole('textbox', { name: 'Name' }), 'planner');
    await userEvent.type(create.getByRole('combobox', { name: 'Resource' }), 'runs');
    await userEvent.click(await body.findByRole('option', { name: 'runs' }));
    await userEvent.click(await create.findByRole('checkbox', { name: 'get' }));
    await expect(await saidBy(() => userEvent.click(create.getByRole('button', { name: 'Create' })))).toEqual([]);
    await expect(page.querySelector('tr[data-role="planner"]')).not.toBeNull();
    const bind = await asked(canvas, 'Bind a role');
    await userEvent.click(bind.getByRole('button', { name: /Role/ }));
    await userEvent.click(await body.findByRole('option', { name: 'planner' }));
    await userEvent.type(bind.getByRole('combobox', { name: 'User' }), 'sam');
    await expect(await saidBy(() => userEvent.keyboard('{Enter}'))).toEqual([]);
    await expect(boundOn(page)).toContainEqual(['user sam', 'nemia']);
    await waitFor(() => expect(canvas.getByRole('button', { name: 'Add access' })).toHaveFocus());
    await settled(canvasElement);
  },
};

/** A viewer whose roles write neither a role nor a binding: no action floats, and nobody has Take back. */
export const FactoryNotYours: Story = {
  ...Factory,
  parameters: { msw: [...acts({ no: ['roles', 'rolebindings'] }), ...reads([ROWS.granted])] },
  play: async ({ canvas, canvasElement }) => {
    const page = await loaded(canvasElement);
    await expect(takenBack(page)).toEqual([]);
    await expect(canvas.queryByRole('button', { name: 'Add access' })).toBeNull();
    await expect(canvasElement.querySelector('[data-floating-layer]')).toBeEmptyDOMElement();
  },
};

/** A narrow column (360 px): the sections stack, each table scrolls inside its own box, and the page never scrolls sideways. */
export const StoreNarrow: Story = {
  ...Store,
  render: inColumn(360),
  play: async ({ canvas, canvasElement }) => {
    const page = await loaded(canvasElement);
    await canvas.findByRole('button', { name: 'Add access' });
    await expect(page.scrollWidth).toBeLessThanOrEqual(page.clientWidth);
  },
};

/** A wide window (1100 px, inside the 1200 px the pictures are drawn at): the tables fill the width, and the frame caps a wider one. */
export const StoreWide: Story = {
  ...Store,
  render: inColumn(1100),
  play: async ({ canvas, canvasElement }) => {
    const page = await loaded(canvasElement);
    await canvas.findByRole('button', { name: 'Add access' });
    await expect(page.querySelectorAll('[data-ungranted]').length).toBeGreaterThan(0);
  },
};

/** The reads still out: each section's shape. */
export const Reading: Story = {
  render: () => (
    <Unread>
      <div style={{ width: 1040 }}>
        <RolesPage factory={FACTORY} />
      </div>
    </Unread>
  ),
  play: saysReading('Reading roles…'),
};

/** A read the api refuses: its words, said where the section was, under a head that counts nothing. */
export const Unreadable: Story = {
  tags: ['network'],
  parameters: { msw: [...refused, ...reads([])] },
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(canvasElement.querySelector('[data-roles-page="refused"]')).not.toBeNull(), { timeout: 5000 });
    await expect(canvasElement.querySelector('[data-read-trouble]')).toHaveTextContent(REFUSED_WORDS);
    const heads = [...canvasElement.querySelectorAll('section:has([data-read-trouble]) [data-count-chip]')].map((head) => head.textContent);
    await expect(heads).toContain('Roles');
    await expect(
      heads.filter((head) => /\d/.test(head ?? '')),
      'a section whose read failed counts nothing',
    ).toEqual([]);
  },
};
