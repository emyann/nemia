import type { Meta, StoryObj } from '@storybook/react-vite';
import { EditorView } from '@codemirror/view';
import { expect, waitFor, within } from 'storybook/test';
import type { FactorySettings } from 'objects';
import { SETTINGS, settingsAnswers, type Sent } from '../../../.storybook/fixtures/factorySettings';
import { CLEAN, EditGround, editAnswers, PLACE } from '../../../.storybook/fixtures/stepEdit';
import { settled } from '../../../.storybook/play';
import { fits, pressed, valueSaid } from '../../../.storybook/settingRow';
import { WorkflowStepEdit } from './WorkflowStepEdit';

/** What the stand-in api was sent of the settings, newest last. */
const sent: Sent[] = [];

/** The settings of the factory, one read by the step the page edits. */
const READ: FactorySettings = {
  ...SETTINGS,
  settings: SETTINGS.settings.map((one) =>
    one.name === 'heat'
      ? { ...one, readers: [{ kind: 'step', name: 'review', workflow: 'build' }, ...one.readers] }
      : { ...one, readers: [] },
  ),
};

/** The page that edits a step's file, with the settings the step reads folded between its head and the editor. */
const meta: Meta<{ width: number }> = {
  title: 'Pages/WorkflowStepEdit settings',
  tags: ['network'],
  args: { width: 1100 },
  parameters: { msw: [...settingsAnswers(sent, READ), ...editAnswers([], { from: 'factory' })] },
  beforeEach: () => {
    sent.length = 0;
  },
  render: ({ width }) => (
    <EditGround from="factory" width={width} settings={READ}>
      <WorkflowStepEdit from="factory" workflow="build" step="review" place={PLACE} />
    </EditGround>
  ),
};
export default meta;
type Story = StoryObj<typeof meta>;

/** The editor, once it is drawn. */
const editorOf = (root: HTMLElement) =>
  waitFor(
    () => {
      const view = root.querySelector('.cm-content') && EditorView.findFromDOM(root);
      if (!view) throw new Error('the editor is not drawn yet');
      return view;
    },
    { timeout: 10000 },
  );

/** Opens the settings, then the one the step reads, and types `text` in its field. */
async function typeSetting(
  user: {
    click: (at: Element) => Promise<void>;
    clear: (at: Element) => Promise<void>;
    type: (at: Element, text: string) => Promise<void>;
  },
  root: HTMLElement,
  text: string,
) {
  await user.click(within(root).getByRole('button', { name: /^Settings/ }));
  await user.click(await waitFor(() => root.querySelector('[data-setting="heat"] button')!));
  const field = await waitFor(() => within(root.querySelector<HTMLElement>('[data-setting-body]')!).getByRole('textbox'));
  await user.clear(field);
  await user.type(field, text);
}

/** A setting saved beside a text half edited: the setting is written, and the text stays as it was typed. */
export const TextKept: Story = {
  play: async ({ canvasElement, userEvent }) => {
    const text = CLEAN.replace('model: sonnet', 'model: opus');
    const view = await editorOf(canvasElement);
    view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: text } });
    await typeSetting(userEvent, canvasElement, '7');
    const setting = canvasElement.querySelector<HTMLElement>('[data-setting="heat"]')!;
    await pressed(userEvent, setting, 'saved');
    await expect(sent[0]).toEqual({ settings: { heat: 7 }, at: 'factory-1' });
    await expect(valueSaid(canvasElement)).toBe('7');
    await expect((await editorOf(canvasElement)).state.doc.toString()).toBe(text);
    await settled(canvasElement);
  },
};

/** The page at 440 pixels with a setting opened: everything stacks, and nothing runs past the column. */
export const SettingNarrow: Story = {
  args: { width: 440 },
  play: async ({ canvasElement, userEvent }) => {
    await editorOf(canvasElement);
    await typeSetting(userEvent, canvasElement, '7');
    await fits(canvasElement);
    await settled(canvasElement);
  },
};
