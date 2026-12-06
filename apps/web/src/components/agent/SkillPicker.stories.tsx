import { QueryClientProvider } from '@tanstack/react-query';
import type { Decorator, Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, screen, userEvent, waitFor, within } from 'storybook/test';
import { skillsQuery } from '@/lib/api/skills';
import { SkillPicker } from './SkillPicker';
import { scribe, skillPlaces } from '../../../.storybook/fixtures/agents';
import { seeded } from '../../../.storybook/fixtures/proposals';
import { saysReading, Unread } from '../../../.storybook/unread';

/** The skills an agent of yours gives, and the side sheet of every skill it can be given, opened by Add a skill. */
const meta: Meta<typeof SkillPicker> = {
  title: 'Store/SkillPicker',
  component: SkillPicker,
  args: { skills: 'write-a-note', given: scribe.given, onSkills: fn(), layer: 'agent', body: 'You write notes.', onBody: fn() },
  render: (args) => (
    <QueryClientProvider client={seeded([[skillsQuery.queryKey, skillPlaces]])}>
      <SkillPicker {...args} />
    </QueryClientProvider>
  ),
};
export default meta;

type Story = StoryObj<typeof SkillPicker>;

/** A frame tall enough for the open sheet's rows, so the picture shows the line and its button. */
const tall: Decorator = (Story) => (
  <div style={{ minHeight: 900 }}>
    <Story />
  </div>
);

/** One skill given, the sheet closed. */
export const Given: Story = {};

/** None given. */
export const NoneGiven: Story = { args: { skills: '', given: [] } };

/**
 * The sheet open: your library's skills, one given and one to add, and Nemia's own to copy; Add hands the line back with it.
 */
export const SheetOpen: Story = {
  play: async ({ canvasElement, args }) => {
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Add a skill' }));
    const sheet = await screen.findByRole('dialog', { name: 'Add a skill' });
    await waitFor(() => expect(within(sheet).getByRole('button', { name: 'Copy grill-me' })).toBeVisible());
    await userEvent.click(within(sheet).getByRole('button', { name: 'Add ask-first' }));
    await expect(args.onSkills).toHaveBeenCalledWith('write-a-note, ask-first');
    await userEvent.click(within(sheet).getByRole('button', { name: 'Add grill-me' }));
    await expect(args.onSkills).toHaveBeenCalledWith('write-a-note, grill-me');
  },
};

/** A builtin skill given by name: its row says where it is found and no skill is missing; the sheet reads it given, with Copy beside. */
export const BuiltinGiven: Story = {
  args: { skills: 'grill-me', given: [] },
  play: async ({ canvasElement }) => {
    const page = within(canvasElement);
    await waitFor(() => expect(page.getByText('built into Nemia')).toBeVisible());
    await expect(canvasElement.querySelector('[data-given-error]')).toBeNull();
    await userEvent.click(page.getByRole('button', { name: 'Add a skill' }));
    const sheet = await screen.findByRole('dialog', { name: 'Add a skill' });
    await waitFor(() => expect(within(sheet).getByRole('button', { name: 'Copy grill-me' })).toBeVisible());
    await expect(within(sheet).queryByRole('button', { name: 'Add grill-me' })).toBeNull();
  },
};

/** Opened while the skills it may add are read: the shape of their places. */
export const ReadingTheSkills: Story = {
  args: { skills: '', given: [] },
  render: (args) => (
    <Unread>
      <div style={{ width: 560 }}>
        <SkillPicker {...args} />
      </div>
    </Unread>
  ),
  play: async (context) => {
    await userEvent.click(within(context.canvasElement).getByRole('button', { name: 'Add a skill' }));
    await saysReading('Reading the skills…')(context);
  },
};

/** Added, a skill offers the line that names it, prefilled from its description; Write the line hands the instructions back with it. */
export const LineOffered: Story = {
  decorators: [tall],
  play: async ({ canvasElement, args }) => {
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Add a skill' }));
    const sheet = await screen.findByRole('dialog', { name: 'Add a skill' });
    await waitFor(() => expect(within(sheet).getByRole('button', { name: 'Add ask-first' })).toBeVisible());
    await userEvent.click(within(sheet).getByRole('button', { name: 'Add ask-first' }));
    const line = within(sheet).getByRole('textbox', { name: 'Line for its instructions' });
    await expect(line).toHaveValue('Load the `ask-first` skill when the work calls for it: What ask-first does, as its SKILL.md says it.');
    await userEvent.click(within(sheet).getByRole('button', { name: 'Write the line' }));
    await expect(args.onBody).toHaveBeenCalledWith(
      'You write notes.\n\nLoad the `ask-first` skill when the work calls for it: What ask-first does, as its SKILL.md says it.\n',
    );
  },
};

/** Added where the instructions name the skill already: no line is offered, and the sheet says so. */
export const NamedAlready: Story = {
  decorators: [tall],
  args: { body: 'Load the `ask-first` skill when a decision is open.' },
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Add a skill' }));
    const sheet = await screen.findByRole('dialog', { name: 'Add a skill' });
    await waitFor(() => expect(within(sheet).getByRole('button', { name: 'Add ask-first' })).toBeVisible());
    await userEvent.click(within(sheet).getByRole('button', { name: 'Add ask-first' }));
    await expect(within(sheet).queryByRole('textbox', { name: 'Line for its instructions' })).toBeNull();
    await expect(within(sheet).getByText('Its instructions name this skill already.')).toBeVisible();
  },
};
