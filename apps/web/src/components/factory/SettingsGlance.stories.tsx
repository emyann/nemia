import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import { SettingsGlance } from './SettingsGlance';
import { programs, settingsFactory, STORAGE } from '../../../.storybook/fixtures/settings';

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

/** What its runs hold on the disk: files and folders apart, two folders with no size yet, how long they are kept, and the largest runs. */
export const Disk: Story = {
  args: { storage: STORAGE },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-disk="files"]')).toHaveTextContent('412 files · 700.0 MB');
    await expect(canvasElement.querySelector('[data-disk="folders"]')).toHaveTextContent('96 folders · 20.00 GB · 2 not measured');
    const kept = within(within(canvasElement).getByRole('list', { name: 'Kept' })).getAllByRole('listitem');
    await expect(kept.map((line) => line.textContent)).toEqual([
      'Folders after success 3 days · set by server',
      'Folders after failure 10 days · set by factory',
      'Transcripts never go · set by factory',
    ]);
    const runs = within(within(canvasElement).getByRole('list', { name: 'Largest runs' })).getAllByRole('link');
    await expect(runs.map((run) => run.getAttribute('href'))).toEqual(STORAGE.largest.map(({ run }) => `/runs/${run}`));
  },
};

/** The same in a narrow column: the sums wrap, each run keeps one line with its size, and nothing scrolls sideways. */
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
    const runs = within(box).getAllByRole('listitem');
    const line = Number.parseFloat(getComputedStyle(box).lineHeight);
    for (const run of runs) await expect(run.getBoundingClientRect().height, 'one line').toBeLessThan(line * 1.5);
    await expect(within(box).getByTitle(STORAGE.largest[0].run).closest('a')).toHaveAttribute('href', `/runs/${STORAGE.largest[0].run}`);
  },
};
