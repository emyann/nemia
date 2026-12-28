import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import type { ViewPlain } from '../facts/viewContext.ts';
import type { View } from '../facts/viewParts.ts';
import { fits } from '../../stories/partAt.tsx';
import shaped from '../../stories/shaped.json' with { type: 'json' };
import { WholeView } from './WholeView.tsx';

const { view, ...data } = shaped;

/** What the view reads, as it would come over a wire. */
const PLAIN = { state: 'settled', data: { run: 'r-1', ...data } } as unknown as ViewPlain;

const Whole = ({ width }: { width: number }) => (
  <div style={{ width, maxWidth: '100%' }}>
    <WholeView view={view as unknown as View} plain={PLAIN} />
  </div>
);

/** A whole closeout drawn from plain data alone, no function handed: every shaped field, read only. */
const meta: Meta<typeof Whole> = { title: 'Run/WholeView', component: Whole, args: { width: 960 } };
export default meta;

type Story = StoryObj<typeof Whole>;

export const Read: Story = {
  play: async ({ canvas, canvasElement }) => {
    await expect(canvas.queryByRole('textbox')).toBeNull();
    await expect(canvas.queryByRole('checkbox')).toBeNull();
    await expect(canvasElement.querySelectorAll('[data-budget]')).toHaveLength(2);
    await expect(canvasElement.querySelectorAll('[data-ask]').length).toBeGreaterThan(0);
    await fits(canvasElement);
  },
};

/** In a phone's column. */
export const ReadNarrow: Story = { ...Read, args: { width: 360 } };
