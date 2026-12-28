import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import { page } from 'vitest/browser';
import { BuiltinTag } from './BuiltinTag';

/** The tag a factory's list puts on a definition Nemia comes with: linked to the definition's page in the Library. */
const meta: Meta<typeof BuiltinTag> = {
  title: 'Store/BuiltinTag',
  component: BuiltinTag,
  args: { kind: 'workflow', name: 'stats-review' },
  render: (args) => (
    <div className="flex p-4">
      <BuiltinTag {...args} />
    </div>
  ),
};
export default meta;

type Story = StoryObj<typeof BuiltinTag>;

/** A workflow's tag, linked to the workflow's page. */
export const Workflow: Story = {
  play: async ({ canvasElement }) => {
    const link = await within(canvasElement).findByRole('link', { name: 'Built in: stats-review, in the Library' });
    await expect(link).toHaveAttribute('href', '/workflows/builtin/stats-review');
  },
};

/** At 360 px, beside a long name: the tag stays whole and wraps with what it sits beside. */
export const Narrow: Story = {
  beforeEach: async () => {
    const { innerWidth, innerHeight } = window;
    await page.viewport(360, 800);
    return async () => {
      await page.viewport(innerWidth, innerHeight);
    };
  },
  render: (args) => (
    <div className="flex flex-wrap items-center gap-2 p-4">
      <span className="font-mono">a-very-long-definition-name-that-fills-the-line</span>
      <BuiltinTag {...args} />
    </div>
  ),
  play: async ({ canvasElement }) => {
    await within(canvasElement).findByRole('link', { name: 'Built in: stats-review, in the Library' });
    await expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(document.documentElement.clientWidth);
  },
};
