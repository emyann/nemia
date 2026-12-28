import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import { saysPending } from '../../../.storybook/unread';
import { PlanFacts } from './SkillSource';

/** What a look at a skill's source found, before it is added: here one whose repository says no license. */
const meta: Meta<typeof PlanFacts> = {
  title: 'Store/SkillSource',
  component: PlanFacts,
  args: {
    state: {
      kind: 'read',
      plan: {
        name: 'tidy',
        description: null,
        installed: {
          source: 'acme/team-skills',
          sourceType: 'github',
          url: 'https://github.com/acme/team-skills',
          ref: 'main',
          commit: '0123456789abcdef0123456789abcdef01234567',
          path: 'skills/tidy/SKILL.md',
          license: { name: null, file: null },
          digest: 'abc',
          edited: false,
        },
      },
    },
  },
};
export default meta;

type Story = StoryObj<typeof PlanFacts>;

/** No license: the facts say to check before it is used. */
export const NoLicense: Story = {
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByText(/No license found/)).toBeVisible();
    await expect(within(canvasElement).getByText('None'), 'and it is in no catalog').toBeVisible();
  },
};

/** The source looked at: the wait's glyph and what it reads. */
export const Looking: Story = { args: { state: { kind: 'reading' } }, play: saysPending('Reading source…') };
