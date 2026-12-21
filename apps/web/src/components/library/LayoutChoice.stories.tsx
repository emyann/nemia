import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import { LayoutChoice, type Layout } from './LayoutChoice';

/** The choice of layout, Grid or List, that the Add-ons and Blocks tabs share. */
const meta: Meta<typeof LayoutChoice> = {
  title: 'Pages/LayoutChoice',
  component: LayoutChoice,
  args: { layout: 'grid' },
  render: (args) => {
    const [layout, setLayout] = useState<Layout>(args.layout);
    return (
      <div className="flex p-4">
        <LayoutChoice layout={layout} onLayout={setLayout} />
      </div>
    );
  },
};
export default meta;

type Story = StoryObj<typeof LayoutChoice>;

/** Grid chosen; pressing List chooses it. */
export const Choosing: Story = {
  play: async ({ canvasElement, userEvent }) => {
    const choice = within(canvasElement);
    await expect(await choice.findByRole('radio', { name: 'Grid' })).toBeChecked();
    await userEvent.click(choice.getByRole('radio', { name: 'List' }));
    await expect(choice.getByRole('radio', { name: 'List' })).toBeChecked();
  },
};
