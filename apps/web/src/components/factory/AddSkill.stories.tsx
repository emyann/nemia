import { QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';
import { AddSkill, AddSkillForm } from './AddSkill';
import { factorySkillTableQuery, librarySkillChoicesQuery, type LibrarySkillChoice } from '../../lib/api/skills';
import { seeded } from '../../../.storybook/fixtures/proposals';
import { phone } from 'ui/stories/phone';
import { floating } from '../../../.storybook/floating';

/** The skills of the library the box offers: one of yours, with its words, and one of Nemia's own. */
const SKILLS = [
  { name: 'shell-tips', description: 'Shell habits that keep a session out of trouble', origin: 'user', error: null, found: null },
  { name: 'grilling', description: 'Interview a person until an idea is settled', origin: 'builtin', error: null, found: null },
  { name: 'write-a-decision', description: null, origin: 'user', error: null, found: null },
] satisfies LibrarySkillChoice[];

/**
 * The Add box's form, one story a state: nothing chosen yet, a choice made and pressed, a narrow column, a wide one, nothing to offer,
 * and a refusal of the api.
 */
const meta: Meta<typeof AddSkillForm> = {
  title: 'Factory/AddSkill',
  component: AddSkillForm,
  args: { skills: SKILLS, onAdd: fn(), onCancel: fn() },
  decorators: [
    floating,
    (Story) => (
      <div className="max-w-[640px] p-4">
        <Story />
      </div>
    ),
  ],
};
export default meta;

type Story = StoryObj<typeof AddSkillForm>;

/** Nothing is chosen: no tile of either group is checked, and Add waits. */
export const Asks: Story = {
  play: async ({ canvasElement }) => {
    const page = within(canvasElement);
    const tiles = [...canvasElement.querySelectorAll('[data-add-skill-choice], [data-add-skill-gets]')];
    await expect(tiles.length).toBe(SKILLS.length + 2);
    for (const radio of page.getAllByRole('radio', { name: /shell-tips|grilling|write-a-decision|Every run|Only where named/ }))
      await expect(radio).not.toBeChecked();
    await expect(page.getByRole('button', { name: 'Add' })).toBeDisabled();
    await expect(page.queryByRole('textbox')).toBeNull();
    await expect(page.getByRole('link', { name: 'Add to Library' })).toHaveAttribute('href', '/library?add=skill');
  },
};

/** A skill and Every run chosen, Add pressed: the caller is told the skill's name and who gets it. */
export const Chosen: Story = {
  play: async ({ canvasElement, args }) => {
    const page = within(canvasElement);
    await userEvent.click(page.getByRole('radio', { name: /shell-tips/ }));
    await expect(page.getByRole('button', { name: 'Add' })).toBeDisabled();
    await userEvent.click(page.getByRole('radio', { name: /Every run/ }));
    await expect(page.getByRole('button', { name: 'Add' })).toBeEnabled();
    await userEvent.click(page.getByRole('button', { name: 'Add' }));
    await expect(args.onAdd).toHaveBeenCalledWith({ name: 'shell-tips', gets: 'every-run' });
  },
};

/** Picks a skill of the library and who gets it. */
const pick = async (canvasElement: HTMLElement) => {
  const page = within(canvasElement);
  await userEvent.click(page.getByRole('radio', { name: /shell-tips/ }));
  await userEvent.click(page.getByRole('radio', { name: /Only where named/ }));
  await expect(page.getByRole('button', { name: 'Add' })).toBeEnabled();
};

/** A skill picked in a narrow column (360 px): the tiles stack and nothing scrolls sideways. */
export const Narrow: Story = {
  decorators: [
    (Story) => (
      <div style={{ width: 360 }}>
        <Story />
      </div>
    ),
  ],
  play: async ({ canvasElement }) => {
    await pick(canvasElement);
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth);
    await expect(within(canvasElement).getByRole('button', { name: 'Cancel' })).toBeVisible();
  },
};

/** A skill picked in a wide window: the form keeps its own width. */
export const Wide: Story = {
  decorators: [
    (Story) => (
      <div style={{ width: 1100 }}>
        <Story />
      </div>
    ),
  ],
  play: async ({ canvasElement }) => {
    await pick(canvasElement);
  },
};

/** Every skill of the library is in the list already: the box says so, and links to the Library for another. */
export const Nothing: Story = {
  args: { skills: [] },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-add-skill-none]')).not.toBeNull();
    await expect(canvasElement.querySelectorAll('[data-add-skill-choice]').length).toBe(0);
    await expect(within(canvasElement).getByRole('link', { name: 'Add to Library' })).toHaveAttribute('href', '/library?add=skill');
  },
};

/** The api refused the add: its words are shown above the buttons. */
export const Refused: Story = {
  args: { error: new Error('shell-tips is held by the factory already.') },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByText('shell-tips is held by the factory already.')).toBeVisible();
  },
};

/** The box itself over the factory's page, a skill of the library picked. */
export const Box: Story = {
  tags: ['overlay'],
  render: ({ skills }) => (
    <QueryClientProvider
      client={seeded([
        [librarySkillChoicesQuery().queryKey, skills],
        [factorySkillTableQuery('forge').queryKey, []],
      ])}
    >
      <div className="h-[800px]" />
      <AddSkill factory="forge" isOpen onClose={() => {}} />
    </QueryClientProvider>
  ),
  play: async () => {
    const box = within(await within(document.body).findByRole('dialog', { name: 'Add a skill to forge' }));
    await userEvent.click(await box.findByRole('radio', { name: /shell-tips/ }));
    await userEvent.click(box.getByRole('radio', { name: /Only where named/ }));
    await waitFor(() => expect(box.getByRole('button', { name: 'Add' })).toBeEnabled());
    await expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(window.innerWidth);
  },
};

/** The box in a phone's window. */
export const BoxNarrow: Story = { ...Box, beforeEach: phone };
