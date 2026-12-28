import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { ON_CARD } from '../../stories/grounds.ts';
import { Json } from './Json.tsx';

/** A value drawn as the JSON it came as, for want of a part of its own. */
const meta: Meta<typeof Json> = {
  title: 'Run/Json',
  component: Json,
  args: { value: { till: 'open', drawers: [1, 2], note: 'counted at closing time and signed by the person who counted it' } },
  render: (args) => (
    <div style={{ ...ON_CARD, width: 328 }}>
      <Json {...args} />
    </div>
  ),
};
export default meta;

/** A value of several fields: it wraps in its room, and nothing scrolls sideways. */
export const AnObject: StoryObj<typeof Json> = {
  play: async ({ canvasElement }) => {
    const pre = canvasElement.querySelector('pre')!;
    await expect(pre).toHaveTextContent('"till": "open"');
    await expect(pre.scrollWidth).toBeLessThanOrEqual(pre.clientWidth);
  },
};
