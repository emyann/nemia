import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import { CHART, LONG } from '../../../.storybook/fixtures/products';
import { FileOrigin } from './FileOrigin';

/** The run and the step a file came from. */
const meta: Meta<typeof FileOrigin> = {
  title: 'Store/FileOrigin',
  component: FileOrigin,
  args: { file: CHART },
  render: (args) => (
    <div style={{ width: 328 }}>
      <FileOrigin {...args} />
    </div>
  ),
};
export default meta;

type Story = StoryObj<typeof FileOrigin>;

/** Its run is there: each links to its page. */
export const There: Story = {
  play: async ({ canvasElement }) => {
    const links = within(canvasElement).getAllByRole('link');
    await expect(links.map((link) => link.getAttribute('href'))).toEqual([
      `/runs/${CHART.spec.run}`,
      `/runs/${CHART.spec.run}/steps/${CHART.spec.step}`,
    ]);
  },
};

/** Its run was deleted: named, a long name cut in its middle, and no link. */
export const Gone: Story = {
  args: { file: LONG },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).queryByRole('link')).toBeNull();
    const origin = canvasElement.querySelector('[data-file-origin="removed"]')!;
    await expect(origin.scrollWidth).toBeLessThanOrEqual(origin.clientWidth);
  },
};
