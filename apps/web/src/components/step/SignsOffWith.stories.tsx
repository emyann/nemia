import type { Meta, StoryObj } from '@storybook/react-vite';
import type { ReactNode } from 'react';
import { expect } from 'storybook/test';
import { SIGNED_OFF } from '../../../.storybook/fixtures/files';
import { SignsOffWith } from './SignsOffWith';

/** The page's column at `width` pixels, as the frame's main is: the table lays out by the room it has. */
const column = (width: number, children: ReactNode) => (
  <div className="@container/page" style={{ width }}>
    {children}
  </div>
);

/** What a step signs off with, in one table: its agent's fields, then its own, each declarer linked to its schema file. */
const meta: Meta<typeof SignsOffWith> = {
  title: 'Pages/SignsOffWith',
  component: SignsOffWith,
  args: { output: SIGNED_OFF, folder: { from: 'repo', workflow: 'paper', place: { factory: 'nemia' } } },
  render: (args) => column(1100, <SignsOffWith {...args} />),
};
export default meta;
type Story = StoryObj<typeof meta>;

/** Wide: three columns, a row for each field in the order the api serves who declares it, and a rule between the two declarers. */
export const Wide: Story = {
  play: async ({ canvasElement }) => {
    const fields = [...canvasElement.querySelectorAll('[data-signs-row] [data-field]')].map((field) => field.textContent);
    await expect(fields).toEqual(['notes', 'again']);
    await expect(canvasElement.querySelectorAll('[data-signs-row][data-ruled]')).toHaveLength(1);
    await expect(canvasElement.querySelector('[data-signs-row="again"]')).toHaveAttribute('data-ruled');
    await expect(canvasElement.querySelector('[data-file-link="reviewer.schema.json"]')).toHaveAttribute(
      'href',
      expect.stringContaining('file=reviewer.schema.json'),
    );
  },
};

/** Narrow (360 px): each row stacks its field, type and requirement, its words and its declarer, and nothing runs past the column. */
export const Narrow: Story = {
  render: (args) => column(360, <SignsOffWith {...args} />),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth);
    await expect(canvasElement.querySelector('[role=columnheader]')).not.toBeVisible();
  },
};
