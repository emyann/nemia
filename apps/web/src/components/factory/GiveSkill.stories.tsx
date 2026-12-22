import { useState, type ComponentProps } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';
import { skillHoldersQuery, type SkillGiven, type SkillHolderRow } from '@/lib/skillGives';
import { seeded } from '../../../.storybook/fixtures/proposals';
import { phone } from '../../../.storybook/phone';
import { GiveSkill, GiveSkillList } from './GiveSkill';

/** An agent of the factory's own that names no skill, but for what a story says. */
const agent = (name: string, extra: Partial<SkillHolderRow> = {}) =>
  ({ kind: 'agent', name, workflow: null, origin: 'factory', skills: [], asked: [], ...extra }) satisfies SkillHolderRow;

/** A step of the factory's own workflow `release`, but for what a story says. */
const step = (name: string, extra: Partial<SkillHolderRow> = {}) =>
  ({ kind: 'step', name, workflow: 'release', origin: 'factory', skills: [], asked: [], ...extra }) satisfies SkillHolderRow;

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

/** The list as the sheet draws it once `reviewer`'s press has filed a proposal and the holders are read again. */
function FiledAtThePress(args: ComponentProps<typeof GiveSkillList>) {
  const [filed, setFiled] = useState(false);
  const asked = [{ proposal: 'edit-reviewer-1', skills: ['agent-browser'] }];
  return (
    <GiveSkillList
      {...args}
      holders={args.holders.map((one) => (filed && one.name === 'reviewer' ? { ...one, asked } : one))}
      give={async () => {
        setFiled(true);
        return { kind: 'proposed', proposal: 'edit-reviewer-1' };
      }}
    />
  );
}

/** The save is another's to approve: the row says Proposed, links the proposal and keeps the focus. */
export const FiledAsProposal: Story = {
  render: (args) => <FiledAtThePress {...args} />,
  play: async ({ canvasElement }) => {
    await userEvent.click(row(canvasElement, 'reviewer').getByRole('button'));
    const link = await row(canvasElement, 'reviewer').findByRole('link', { name: 'Proposed' });
    await expect(link).toHaveAttribute('href', '/factories/forge/proposals/edit-reviewer-1');
    await waitFor(() => expect(link).toHaveFocus());
    await expect(row(canvasElement, 'builder').getByRole('button')).toBeEnabled();
  },
};

/** Opened while proposals wait: a give and a take back say Proposed, with nothing to press twice; a change of other skills says nothing. */
export const Waiting: Story = {
  args: {
    holders: [
      agent('builder', { skills: ['agent-browser'], asked: [{ proposal: 'edit-builder-1', skills: [] }] }),
      agent('reviewer', { asked: [{ proposal: 'edit-reviewer-1', skills: ['agent-browser'] }] }),
      agent('writer', { asked: [{ proposal: 'edit-writer-1', skills: ['effect'] }] }),
    ],
  },
  play: async ({ canvasElement }) => {
    for (const name of ['builder', 'reviewer']) {
      await expect(row(canvasElement, name).getByRole('link', { name: 'Proposed' })).toBeVisible();
      await expect(row(canvasElement, name).queryByRole('button')).toBeNull();
    }
    await expect(row(canvasElement, 'writer').getByRole('button', { name: 'Give agent-browser to writer' })).toBeEnabled();
  },
};

/** The sheet itself over the page, one agent and one step given: nothing runs past the window. */
export const Sheet: Story = {
  tags: ['overlay'],
  render: ({ factory, skill, holders }) => (
    <QueryClientProvider client={seeded([[skillHoldersQuery(factory).queryKey, holders]])}>
      <div className="h-[800px]" />
      <GiveSkill factory={factory} skill={skill} onClose={() => {}} />
    </QueryClientProvider>
  ),
  play: async () => {
    const sheet = within(await within(document.body).findByRole('dialog', { name: 'Give agent-browser' }));
    await waitFor(() => expect(sheet.getByRole('button', { name: 'Take back agent-browser from builder' })).toBeVisible());
    await expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(window.innerWidth);
    for (const press of sheet.getAllByRole('button'))
      await waitFor(() => expect(press.getBoundingClientRect().right).toBeLessThanOrEqual(window.innerWidth));
  },
};

/** The sheet in a phone's window. */
export const SheetNarrow: Story = { ...Sheet, beforeEach: phone };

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
