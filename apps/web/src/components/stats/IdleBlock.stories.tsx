import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, waitFor } from 'storybook/test';
import { idleHandlers, idleNever, idleUnmeasured, idleWeek } from '../../../.storybook/fixtures/idle';
import { IdleBlock } from './IdleBlock';

/**
 * How long no factory was at work over a range, and why: the time, its share, its change against the window before and a bar split by
 * reason, wide and in a narrow column. Nothing moves: the figures change only with the range, and are drawn at once.
 */
const meta: Meta<typeof IdleBlock> = {
  title: 'Pages/StatsIdle',
  component: IdleBlock,
  tags: ['network'],
  args: { range: 7, span: { from: '2026-12-05', to: '2026-12-11' } },
  parameters: { msw: { handlers: idleHandlers(idleWeek) } },
};
export default meta;

type Story = StoryObj<typeof IdleBlock>;

/** A column of `width` pixels. */
const at = (width: number) => [
  (Story: () => React.JSX.Element) => (
    <div style={{ width }}>
      <Story />
    </div>
  ),
];

/** The block says `words` once it is read. */
const says = (words: string) =>
  (async ({ canvasElement }) => {
    await waitFor(() => expect(canvasElement.querySelector('[data-stats-idle]')).toHaveTextContent(words), { timeout: 5000 });
  }) satisfies Story['play'];

/** The four reasons, the longest first. */
export const Wide: Story = { decorators: at(1136), play: says('Waiting on you · 48%') };

/** At 360 pixels the reasons wrap under the bar. */
export const Narrow: Story = { decorators: at(360), play: Wide.play };

/** Work at every moment: no bar. */
export const NeverIdle: Story = {
  decorators: at(360),
  parameters: { msw: { handlers: idleHandlers(idleNever) } },
  play: says('0% of the time'),
};

/** Nothing measured, as on the day the measure starts: it says so, and never 0%. */
export const NothingMeasured: Story = {
  decorators: at(360),
  parameters: { msw: { handlers: idleHandlers(idleUnmeasured) } },
  play: says('Nothing measured yet.'),
};
