import { QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';
import type { SkillGiven, SkillHolderRow } from '@/lib/skillGives';
import { seeded } from '../../../.storybook/fixtures/proposals';
import { GiveSkillList } from './GiveSkill';

/** An agent of the factory's own that names no skill, but for what a story says. */
const agent = (name: string, extra: Partial<SkillHolderRow> = {}) =>
  ({ kind: 'agent', name, workflow: null, origin: 'factory', skills: [], ...extra }) satisfies SkillHolderRow;

/** A step of the factory's own workflow `release`, but for what a story says. */
const step = (name: string, extra: Partial<SkillHolderRow> = {}) =>
  ({ kind: 'step', name, workflow: 'release', origin: 'factory', skills: [], ...extra }) satisfies SkillHolderRow;

/** Agents and steps of every origin, one agent and one step of the factory's own given the skill. */
const HOLDERS = [
  agent('scribe', { origin: 'user' }),
  agent('builder', { skills: ['effect', 'agent-browser'] }),
  agent('reviewer'),
  agent('auditor', { origin: 'builtin' }),
  step('implement', { skills: ['agent-browser'] }),
  step('review'),
  step('triage', { workflow: 'weekly-triage', origin: 'user' }),
  step('sweep', { workflow: 'nightly-sweep', origin: 'repo', skills: ['agent-browser'] }),
];

/** The Give sheet's list, one story a state: every origin, a press, a proposal filed, a refusal, and none. */
const meta: Meta<typeof GiveSkillList> = {
  title: 'Factory/GiveSkill',
  component: GiveSkillList,
  args: {
    skill: 'agent-browser',
    factory: 'forge',
    holders: HOLDERS,
    give: fn(async () => ({ kind: 'saved' }) satisfies SkillGiven),
  },
  decorators: [
    (Story) => (
      <QueryClientProvider client={seeded([])}>
        <div className="max-w-[400px] p-4">
          <Story />
        </div>
      </QueryClientProvider>
    ),
  ],
};
export default meta;

type Story = StoryObj<typeof GiveSkillList>;

/** The row of an agent or a step. */
const row = (canvasElement: HTMLElement, key: string) =>
  within(canvasElement.querySelector<HTMLElement>(`[data-give-holder="${key}"]`) as HTMLElement);

/** One agent and one step have it: the factory's own are given it or have it taken back, a library's is opened, the rest only read. */
export const Mixed: Story = {
  play: async ({ canvasElement }) => {
    await expect(row(canvasElement, 'builder').getByRole('button', { name: 'Take back agent-browser from builder' })).toBeEnabled();
    await expect(row(canvasElement, 'reviewer').getByRole('button', { name: 'Give agent-browser to reviewer' })).toBeEnabled();
    await expect(row(canvasElement, 'release/implement').getByRole('button')).toHaveTextContent('Take back');
    await expect(row(canvasElement, 'release/review').getByRole('button')).toHaveTextContent('Give');
    await expect(row(canvasElement, 'scribe').getByRole('link')).toHaveAttribute('href', '/agents/user/scribe');
    await expect(row(canvasElement, 'weekly-triage/triage').getByRole('link').getAttribute('href')).toMatch(
      /^\/workflows\/user\/weekly-triage/,
    );
    await expect(row(canvasElement, 'auditor').queryByRole('button')).toBeNull();
    await expect(row(canvasElement, 'nightly-sweep/sweep').getByText('Given')).toBeVisible();
    await expect(row(canvasElement, 'nightly-sweep/sweep').queryByRole('button')).toBeNull();
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth);
  },
};

/** The same at 360 px: the names wrap and nothing scrolls sideways. */
export const Narrow: Story = {
  ...Mixed,
  decorators: [
    (Story) => (
      <div style={{ width: 360 }}>
        <Story />
      </div>
    ),
  ],
};

/** The same in a wide window: the list keeps the sheet's width. */
export const Wide: Story = {
  ...Mixed,
  decorators: [
    (Story) => (
      <div style={{ width: 1100 }}>
        <Story />
      </div>
    ),
  ],
};

/** Give, then Take back: each press writes its own row alone. */
export const Pressed: Story = {
  play: async ({ canvasElement, args }) => {
    await userEvent.click(row(canvasElement, 'release/review').getByRole('button'));
    await expect(args.give).toHaveBeenLastCalledWith(expect.objectContaining({ workflow: 'release', name: 'review' }), true);
    await userEvent.click(row(canvasElement, 'builder').getByRole('button'));
    await waitFor(() => expect(args.give).toHaveBeenLastCalledWith(expect.objectContaining({ name: 'builder' }), false));
  },
};

/** The save is another's to approve: the row says Proposed, links the proposal and keeps the focus. */
export const FiledAsProposal: Story = {
  args: { give: async () => ({ kind: 'proposed', proposal: 'edit-reviewer-1' }) },
  play: async ({ canvasElement }) => {
    await userEvent.click(row(canvasElement, 'reviewer').getByRole('button'));
    const link = await row(canvasElement, 'reviewer').findByRole('link', { name: 'Proposed' });
    await expect(link).toHaveAttribute('href', '/factories/forge/proposals/edit-reviewer-1');
    await waitFor(() => expect(link).toHaveFocus());
    await expect(row(canvasElement, 'builder').getByRole('button')).toBeEnabled();
  },
};

/** One press refused: the api's words are on its own row, and the others still work. */
export const Refused: Story = {
  args: {
    give: async (holder) => {
      if (holder.name === 'reviewer') throw new Error('reviewer gives a skill, and its tools: leaves out Skill: add Skill to tools:.');
      return { kind: 'saved' };
    },
  },
  play: async ({ canvasElement }) => {
    await userEvent.click(row(canvasElement, 'reviewer').getByRole('button'));
    await expect(await row(canvasElement, 'reviewer').findByRole('alert')).toHaveTextContent(/leaves out Skill/);
    await userEvent.click(row(canvasElement, 'release/review').getByRole('button'));
    await expect(within(canvasElement).getAllByRole('alert')).toHaveLength(1);
  },
};

/** A factory with no agent and no step says so. */
export const None: Story = {
  args: { holders: [] },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-give-none]')).not.toBeNull();
  },
};
