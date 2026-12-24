import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, waitFor, within } from 'storybook/test';
import { SETTINGS, settingsAnswers, SettingsGround, type Sent } from '../../../.storybook/fixtures/factorySettings';
import { settled } from '../../../.storybook/play';
import { fits } from '../../../.storybook/settingRow';
import type { FactorySettings } from 'objects';
import { StepSettings } from './StepSettings';

/** What each story is given: the step, the agent that fills it, whether they are folded, and the column's width. */
type Args = { step: string; agent: string | null; folded: boolean; width: number; read?: FactorySettings };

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
  render: ({ step, agent, folded, width, read: given }) => (
    <SettingsGround width={width} read={given}>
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

/** The settings where the template's own file was not read: no agent's reads are known. */
const UNREAD: FactorySettings = {
  ...SETTINGS,
  settings: SETTINGS.settings.map((one) => ({ ...one, readers: one.readers.filter(({ kind }) => kind === 'step') })),
  unread: [{ file: 'nemia.yaml', message: 'line 4 does not parse.' }],
};

/** A file was not read: the settings known are listed, and the file is named, in the api's words. */
export const FileUnread: Story = {
  args: { read: UNREAD },
  play: async ({ canvasElement }) => {
    await expect(names(canvasElement)).toEqual(['dust', 'heat', 'notes']);
    await expect(canvasElement).toHaveTextContent('nemia.yaml: line 4 does not parse.');
  },
};

/** A file was not read and no setting of the step is known: the file is named rather than nothing drawn. */
export const UnreadAlone: Story = {
  args: { read: UNREAD, step: 'cool', width: 360 },
  play: async ({ canvasElement }) => {
    await expect(names(canvasElement)).toEqual([]);
    await expect(canvasElement).toHaveTextContent('nemia.yaml: line 4 does not parse.');
    await fits(canvasElement);
  },
};

/** How far the chevron of the line `line` is turned. */
const turned = (line: Element) => getComputedStyle(line.querySelector('svg')!).rotate;

/** Folded behind one line with their count, opened by a press; each row's chevron turns with its own row alone. */
export const Folded: Story = {
  args: { folded: true },
  play: async ({ canvasElement, userEvent }) => {
    const line = within(canvasElement).getByRole('button', { name: /^Settings/ });
    await expect(line).toHaveTextContent(`Settings${SETTINGS.settings.length - 1}`);
    await expect(canvasElement.querySelector('[data-setting="heat"]')).not.toBeVisible();
    await userEvent.click(line);
    await waitFor(() => expect(canvasElement.querySelector('[data-setting="heat"]')).toBeVisible());
    const heat = canvasElement.querySelector('[data-setting="heat"] button')!;
    await waitFor(() => expect([turned(line), turned(heat)]).toEqual(['180deg', '0deg']));
    await userEvent.click(heat);
    await waitFor(() => expect(turned(heat)).toBe('180deg'));
    await userEvent.click(heat);
    await waitFor(() => expect(turned(heat)).toBe('0deg'));
    await settled(canvasElement);
  },
};
