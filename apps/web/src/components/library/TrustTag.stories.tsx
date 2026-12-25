import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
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

/** The three labels, the most trusted the most ink. */
export const Labels: StoryObj<typeof meta> = {
  args: { trust: 'unreviewed' },
  play: async ({ canvasElement }) => {
    const tags = [...canvasElement.querySelectorAll<HTMLElement>('[data-trust]')];
    await expect(tags.map((tag) => [tag.dataset.trust, tag.dataset.rung])).toEqual([
      ['official', 'filled'],
      ['trusted', 'tonal'],
      ['unreviewed', 'dashed'],
    ]);
  },
};
