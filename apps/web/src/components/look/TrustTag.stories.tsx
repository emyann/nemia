import type { Meta, StoryObj } from '@storybook/react-vite';
import { TrustTag } from './TrustTag';

/** A catalog's trust label, drawn by its rank: the most trusted takes the most ink. */
const meta: Meta<typeof TrustTag> = { title: 'Look/TrustTag', component: TrustTag, args: { trust: 'official' } };
export default meta;

type Story = StoryObj<typeof TrustTag>;

/** The most trusted. */
export const Official: Story = {};

/** The one between. */
export const Trusted: Story = { args: { trust: 'trusted' } };

/** The least: nobody has read it. */
export const Unreviewed: Story = { args: { trust: 'unreviewed' } };
