import type { Meta, StoryObj } from '@storybook/react-vite';
import { FactoryMark } from './FactoryMark';

/** A factory's mark: its initial on a tile with its top right corner cut, at rest, open, at work and waiting. */
const meta: Meta<typeof FactoryMark> = { title: 'Look/FactoryMark', component: FactoryMark };
export default meta;

type Story = StoryObj<typeof FactoryMark>;

const AMONG = ['lathe', 'orchard', 'pipeline', 'quarry'];

/** The mark at the identity sheet's size and at a sidebar line's. */
const render: Story['render'] = (args) => (
  <div style={{ display: 'flex', alignItems: 'center', gap: 28, padding: 12 }} className="text-on-surface">
    <FactoryMark {...args} size={56} />
    <FactoryMark {...args} size={24} />
  </div>
);

/** At rest: the Control rung, in ink. */
export const Rest: Story = { args: { name: 'lathe', among: AMONG }, render };

/** Open: the tile turned over. */
export const Open: Story = { args: { name: 'orchard', among: AMONG, open: true }, render };

/** A session at work: the sign on its top left corner. */
export const AtWork: Story = { args: { name: 'quarry', among: AMONG, alive: true }, render };

/** One thing waits on you: the count past its foot, drawn on the large mark alone. */
export const Waiting: Story = {
  args: { name: 'pipeline', among: AMONG, waiting: 1 },
  render: (args) => (
    <div style={{ display: 'flex', alignItems: 'center', padding: 12 }} className="text-on-surface">
      <FactoryMark {...args} size={56} />
    </div>
  ),
};

/** The mark at 36 pixels, a factory's row on Home. */
export const Size36: Story = {
  args: { name: 'lathe', among: AMONG },
  render: (args) => (
    <div style={{ display: 'flex', alignItems: 'center', gap: 28, padding: 12 }} className="text-on-surface">
      <FactoryMark {...args} size={36} />
      <FactoryMark {...args} name="orchard" open size={36} />
      <FactoryMark {...args} name="orchard" among={['orchard', 'oven']} size={36} />
    </div>
  ),
};

/** Two factories with one initial take their first two letters. */
export const TwoLetters: Story = {
  args: { name: 'orchard', among: ['orchard', 'oven', 'lathe'] },
  render: (args) => (
    <div style={{ display: 'flex', alignItems: 'center', gap: 28, padding: 12 }} className="text-on-surface">
      <FactoryMark {...args} size={56} />
      <FactoryMark {...args} size={24} />
      <FactoryMark {...args} name="oven" size={56} />
      <FactoryMark {...args} name="oven" size={24} />
    </div>
  ),
};

/** The four states in a row on the Frame rung, as the identity sheet draws them; also held in the light theme. */
export const EveryState: Story = {
  args: { name: 'lathe', among: AMONG },
  render: (args) => (
    <div
      style={{ display: 'flex', alignItems: 'center', gap: 24, padding: '20px 16px' }}
      className="bg-surface-container-low text-on-surface"
    >
      <FactoryMark {...args} name="lathe" size={56} />
      <FactoryMark {...args} name="orchard" open size={56} />
      <FactoryMark {...args} name="quarry" alive size={56} />
      <FactoryMark {...args} name="pipeline" waiting={1} size={56} />
    </div>
  ),
};
