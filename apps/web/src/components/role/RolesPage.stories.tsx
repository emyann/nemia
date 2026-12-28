import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, waitFor } from 'storybook/test';
import { FACTORY, REFUSED_WORDS, ROWS, reads, refused } from '../../../.storybook/fixtures/roles';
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
    row.querySelector('[data-binding-subjects]')?.textContent,
    row.querySelector('[data-binding-where]')?.textContent,
  ]);

/** The store's page: the ClusterRoles and their bindings, and every call, a call that reached a factory leading to that factory's page. */
export const Store: Story = {
  tags: ['network'],
  parameters: { msw: reads([ROWS.storeWide, ROWS.other]) },
  play: async ({ canvasElement }) => {
    const page = await loaded(canvasElement);
    await expect([...page.querySelectorAll('[data-section="roles"] tr[data-role]')].map((r) => r.getAttribute('data-role'))).toEqual([
      'view',
      'edit',
      'admin',
      'operator',
    ]);
    await expect(boundOn(page)).toEqual([
      ['agent operator', 'store-wide'],
      ['program land in nemia', 'store-wide'],
    ]);
    await expect(page.querySelector('[data-offer="create"]')).not.toBeNull();
    await expect(page.querySelector('[data-offer="elsewhere"]')).not.toBeNull();
  },
};

/** A factory's page: its Roles beside the ClusterRoles, its RoleBindings, and the calls that reached it, with the trail to its settings. */
export const Factory: Story = {
  tags: ['network'],
  args: { factory: FACTORY },
  parameters: { msw: reads([ROWS.create, ROWS.granted, ROWS.other]) },
  play: async ({ canvasElement }) => {
    const page = await loaded(canvasElement);
    await expect(page.querySelector('[data-section="roles"] tr[data-role="reviewer"]')).not.toBeNull();
    await expect(page.querySelector('[data-section="roles"] tr[data-role="operator"]')).toBeNull();
    await expect(boundOn(page)).toEqual([
      ['agent critic, step build.review', 'nemia'],
      ['program land', 'nemia'],
    ]);
    await expect(page.querySelectorAll('[data-section="ungranted"] tr[data-ungranted]')).toHaveLength(2);
    await expect(page.querySelector('[data-offer="granted"]')).toHaveTextContent('Granted by reviewer');
    await expect(page.querySelector('[data-trail]')).toHaveTextContent('Settings');
  },
};

/** A narrow column (360 px): the sections stack, each table scrolls inside its own box, and the page never scrolls sideways. */
export const StoreNarrow: Story = {
  tags: ['network'],
  parameters: { msw: reads([ROWS.storeWide, ROWS.other]) },
  render: (args) => (
    <div className="@container/page" style={{ width: 360 }}>
      <RolesPage {...args} />
    </div>
  ),
  play: async ({ canvasElement }) => {
    const page = await loaded(canvasElement);
    await expect(page.scrollWidth).toBeLessThanOrEqual(page.clientWidth);
  },
};

/** A wide window (1100 px, inside the 1200 px the pictures are drawn at): the tables fill the width, and the frame caps a wider one. */
export const StoreWide: Story = {
  tags: ['network'],
  parameters: { msw: reads([ROWS.storeWide, ROWS.other]) },
  render: (args) => (
    <div className="@container/page" style={{ width: 1100 }}>
      <RolesPage {...args} />
    </div>
  ),
  play: async ({ canvasElement }) => {
    const page = await loaded(canvasElement);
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
