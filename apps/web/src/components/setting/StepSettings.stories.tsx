import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, waitFor, within } from 'storybook/test';
import { SETTINGS, settingsAnswers, SettingsGround, type Sent } from '../../../.storybook/fixtures/factorySettings';
import { settled } from '../../../.storybook/play';
import { fits } from '../../../.storybook/settingRow';
import { StepSettings } from './StepSettings';

/** What each story is given: the step, the agent that fills it, whether they are folded, and the column's width. */
type Args = { step: string; agent: string | null; folded: boolean; width: number };

/** What the stand-in api was sent, newest last. */
const sent: Sent[] = [];

/** The names of the settings drawn, in order. */
const names = (root: HTMLElement) => [...root.querySelectorAll('[data-setting]')].map((row) => row.getAttribute('data-setting'));

/** The settings a step of the workflow `cast` reads, each edited in place. */
const meta: Meta<Args> = {
  title: 'Factory/Step settings',
  tags: ['network'],
  args: { step: 'pour', agent: 'smith', folded: false, width: 900 },
  parameters: { msw: settingsAnswers(sent) },
  beforeEach: () => {
    sent.length = 0;
  },
  render: ({ step, agent, folded, width }) => (
    <SettingsGround width={width}>
      {(read) => (
        <>
          <p>The step {step}</p>
          <StepSettings factory={read.factory} step={{ workflow: 'cast', step, agent }} folded={folded} />
        </>
      )}
    </SettingsGround>
  ),
};
export default meta;
type Story = StoryObj<typeof meta>;

/** The step's own settings, then those its agent reads, under the agent's name. */
export const OwnAndAgents: Story = {
  play: async ({ canvasElement }) => {
    await expect(names(canvasElement)).toEqual(['dust', 'heat', 'notes', 'courier']);
    await expect(canvasElement).toHaveTextContent('Read by its agent smith');
    await expect(canvasElement).toHaveTextContent('New runs only.');
  },
};

/** The same at 360 pixels: each row stacks. */
export const Narrow: Story = {
  args: { width: 360 },
  play: async ({ canvasElement }) => {
    await fits(canvasElement);
  },
};

/** A step that reads none: nothing is drawn. */
export const ReadsNone: Story = {
  args: { step: 'cool', agent: null },
  play: async ({ canvasElement }) => {
    await expect(names(canvasElement)).toEqual([]);
    await expect(canvasElement).not.toHaveTextContent('Settings');
  },
};

/** Folded behind one line with their count, opened by a press. */
export const Folded: Story = {
  args: { folded: true },
  play: async ({ canvasElement, userEvent }) => {
    const line = within(canvasElement).getByRole('button', { name: /^Settings/ });
    await expect(line).toHaveTextContent(`Settings${SETTINGS.settings.length - 1}`);
    await expect(canvasElement.querySelector('[data-setting="heat"]')).not.toBeVisible();
    await userEvent.click(line);
    await waitFor(() => expect(canvasElement.querySelector('[data-setting="heat"]')).toBeVisible());
    await settled(canvasElement);
  },
};
