import type { Meta, StoryObj } from '@storybook/react-vite';
import { MERGED } from '../../../.storybook/fixtures/runPage';
import { RunGone } from './RunGone';

/** In place of a run the store does not have. */
const meta: Meta<typeof RunGone> = { title: 'Look/RunGone', component: RunGone, args: { run: MERGED } };
export default meta;

type Story = StoryObj<typeof RunGone>;

/** Removed while its page was open: by its title. */
export const Removed: Story = {};

/** An address of no run of the store: by its id. */
export const NeverThere: StoryObj<{ id: string }> = { args: { id: 'the-morning-round-2e13' }, render: ({ id }) => <RunGone id={id} /> };
