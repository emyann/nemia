import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import type { SkillInstallPlan } from 'objects';
import { PlanFacts } from './AddFromSource';

/** What a look at a source found: where it is from, the commit it would pin, its license and the catalog's trust label. */
const PLAN = {
  name: 'tidy',
  description: 'Tidies a folder.',
  installed: {
    source: 'acme/team-skills',
    sourceType: 'github',
    url: 'https://github.com/acme/team-skills',
    ref: 'main',
    commit: '0123456789abcdef0123456789abcdef01234567',
    path: 'skills/tidy/SKILL.md',
    license: { name: 'MIT', file: 'LICENSE' },
    digest: 'abc',
    edited: false,
    catalog: { name: 'team-skills', trust: 'official' },
  },
} satisfies SkillInstallPlan;

/** The facts a look at a source shows before Add, one story a state: read, with no license and no catalog, reading and refused. */
const meta: Meta<typeof PlanFacts> = {
  title: 'Factory/AddFromSource',
  component: PlanFacts,
  decorators: [
    (Story) => (
      <div className="max-w-[640px] p-4">
        <Story />
      </div>
    ),
  ],
};
export default meta;

type Story = StoryObj<typeof PlanFacts>;

/** A source read: its source, the commit's first seven characters, its license and the catalog's trust label. */
export const Read: Story = {
  args: { state: { kind: 'read', plan: PLAN } },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-add-skill-commit]')).toHaveTextContent('0123456');
    await expect(within(canvasElement).getByText('MIT')).toBeVisible();
    await expect(canvasElement.querySelector('[data-trust="official"]')).not.toBeNull();
  },
};

/** A source with no license and in no catalog of yours says both. */
export const NoLicenseNoCatalog: Story = {
  args: {
    state: { kind: 'read', plan: { ...PLAN, installed: { ...PLAN.installed, license: { name: null, file: null }, catalog: undefined } } },
  },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByText(/No license found/)).toBeVisible();
    await expect(within(canvasElement).getByText('In no catalog of yours')).toBeVisible();
  },
};

/** The same at 360 px: the facts stack under their names and nothing scrolls sideways. */
export const Narrow: Story = {
  args: { state: { kind: 'read', plan: PLAN } },
  decorators: [
    (Story) => (
      <div style={{ width: 360 }}>
        <Story />
      </div>
    ),
  ],
  play: async ({ canvasElement }) => {
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth);
  },
};

/** The look is out. */
export const Reading: Story = { args: { state: { kind: 'reading' } } };

/** The look was refused: the api's words. */
export const Refused: Story = {
  args: { state: { kind: 'refused', error: new Error('Nothing could be fetched from /nowhere: check the path and try again.') } },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByText(/Nothing could be fetched/)).toBeVisible();
  },
};
