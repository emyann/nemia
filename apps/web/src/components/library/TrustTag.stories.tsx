import type { Meta, StoryObj } from '@storybook/react-vite';
import { CATALOG_TRUSTS } from 'objects';
import { TrustTag } from './TrustTag';

const meta = {
  title: 'Store/TrustTag',
  component: TrustTag,
  render: () => (
    <div className="flex gap-2">
      {CATALOG_TRUSTS.map((trust) => (
        <TrustTag key={trust} trust={trust} />
      ))}
    </div>
  ),
} satisfies Meta<typeof TrustTag>;
export default meta;

export const Labels: StoryObj<typeof meta> = { args: { trust: 'unreviewed' } };
