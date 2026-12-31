import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import type { FactoryStorage } from 'objects';
import { SettingsGlance } from './SettingsGlance';
import { programs, settingsFactory } from '../../../.storybook/fixtures/settings';

const STORAGE: FactoryStorage = {
  products: { count: 412, size: 734_003_200 },
  byproducts: { count: 96, size: 21_474_836_480, unmeasured: 2 },
  uploads: { count: 3, size: 48_128, unmeasured: 0 },
  largest: [
    { run: 'a-page-that-says-what-each-order-weighs-k2p4', size: 6_442_450_944 },
    { run: 'one-shorter-m3q8', size: 3_221_225_472 },
    { run: 'the-totals-of-a-basket-read-once-z7t1', size: 1_073_741_824 },
  ],
};

/** The status line under a factory's name: Template, Programs, Nemia and Access, each a label over its value. */
const meta: Meta<typeof SettingsGlance> = {
  title: 'Factory/SettingsGlance',
  component: SettingsGlance,
  args: { factory: settingsFactory(), programs: programs(false), nemiaOn: true, storage: undefined },
  render: (args) => (
    <div className="@container/page" style={{ width: 720 }}>
      <SettingsGlance {...args} />
    </div>
  ),
};
export default meta;

type Story = StoryObj<typeof meta>;

/** A templated factory with a program running. */
export const WithTemplate: Story = {
  play: async ({ canvasElement }) => {
    const page = within(canvasElement);
    for (const label of ['Template', 'Programs', 'Nemia', 'Access'])
      await expect(page.getByRole('link', { name: new RegExp(label) })).toBeVisible();
    await expect(page.getByText('1 running')).toBeVisible();
  },
};

/** An upgrade waiting and a program Down. */
export const Upgrading: Story = {
  args: {
    factory: settingsFactory({ upgrade: { from: '3.10.0', to: '3.11.0', conflicts: [] }, access: 'refuse' }),
    programs: programs(true),
    nemiaOn: false,
  },
  play: async ({ canvasElement }) => {
    const page = within(canvasElement);
    await expect(page.getByText('Upgrading to 3.11.0')).toBeVisible();
    await expect(page.getByText('1 down')).toBeVisible();
    await expect(page.getByText('Enforce')).toBeVisible();
  },
};

/** No template: no Template and no Programs. */
export const WithoutTemplate: Story = {
  args: { factory: settingsFactory({ template: null }), programs: undefined },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).queryByRole('link', { name: /Template/ })).toBeNull();
  },
};

/** What its runs hold on the disk: files and folders apart, two folders with no size yet, and the largest runs as links. */
export const Disk: Story = {
  args: { storage: STORAGE },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-disk="files"]')).toHaveTextContent('412 files · 700.0 MB');
    await expect(canvasElement.querySelector('[data-disk="folders"]')).toHaveTextContent('96 folders · 20.00 GB · 2 not measured');
    const runs = within(within(canvasElement).getByRole('list', { name: 'Largest runs' })).getAllByRole('link');
    await expect(runs.map((run) => run.getAttribute('href'))).toEqual(STORAGE.largest.map(({ run }) => `/runs/${run}`));
  },
};

/** The same in a narrow column: the sums and the runs wrap, and nothing scrolls sideways. */
export const DiskNarrow: Story = {
  args: { storage: STORAGE },
  render: (args) => (
    <div className="@container/page" style={{ width: 328 }}>
      <SettingsGlance {...args} />
    </div>
  ),
  play: async ({ canvasElement }) => {
    const box = canvasElement.querySelector<HTMLElement>('[data-glance-disk]')!;
    await expect(box.scrollWidth).toBeLessThanOrEqual(box.clientWidth);
  },
};
