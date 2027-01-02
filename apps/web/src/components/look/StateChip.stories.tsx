import type { Meta, StoryObj } from '@storybook/react-vite';
import { container, type Hue } from 'ui/facts/meaning';
import { CutTag } from 'ui/parts';
import { StateChip } from './StateChip';

/** The hues a chip is drawn in, in their order. */
const HUES: readonly Hue[] = ['yours', 'alive', 'failure', 'grey', 'sage'];

/** The small mono chip of a state, its colours its caller's. */
const meta: Meta<typeof StateChip> = {
  title: 'Look/StateChip',
  component: StateChip,
  args: { children: 'waiting' },
};
export default meta;

type Story = StoryObj<typeof StateChip>;

/** In each hue's container. */
export const Plain: Story = {
  render: ({ children }) => (
    <div className="flex flex-wrap items-center gap-3 bg-surface-container-low p-4">
      {HUES.map((hue) => (
        <StateChip key={hue} className={container[hue]}>
          {children}
        </StateChip>
      ))}
    </div>
  ),
};

/** In the look's cut: on a ground, and with no ground in the cut's own edge. */
export const Cut: Story = {
  render: ({ children }) => (
    <div className="flex flex-wrap items-center gap-3 bg-surface-container-low p-4">
      <CutTag>
        <StateChip className={container.yours}>{children}</StateChip>
      </CutTag>
      <CutTag edge>
        <StateChip className="text-on-surface-variant">{children}</StateChip>
      </CutTag>
    </div>
  ),
};
