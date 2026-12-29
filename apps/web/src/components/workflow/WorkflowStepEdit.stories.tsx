import type { Meta, StoryObj } from '@storybook/react-vite';
import { EditorView } from '@codemirror/view';
import { expect, waitFor, within } from 'storybook/test';
import { settled } from 'ui/stories/play';
import { CLEAN, EditGround, editAnswers, PLACE, PROBLEMS, SAVED_AS, type Sent } from '../../../.storybook/fixtures/stepEdit';
import { WorkflowStepEdit } from './WorkflowStepEdit';

/** What the stand-in api was sent, newest last; each story empties it as it starts. */
const sent: Sent[] = [];

/** Replaces the text of the editor, as typing does: the page reads it as a change a person made. */
const typeInto = async (canvasElement: HTMLElement, text: string) => {
  const content = await waitFor(
    () => {
      const found = canvasElement.querySelector<HTMLElement>('.cm-content');
      if (!found) throw new Error('the editor is not drawn yet');
      return found;
    },
    { timeout: 10000 },
  );
  const view = EditorView.findFromDOM(canvasElement)!;
  view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: text } });
  return content;
};

/** No sideways scroll: nothing runs past the column the page is drawn in. */
const fits = (canvasElement: HTMLElement) => {
  const column = canvasElement.querySelector<HTMLElement>('[data-ground]')!;
  return expect(column.scrollWidth, 'nothing runs past the column').toBeLessThanOrEqual(column.clientWidth);
};

/**
 * The page that edits a step's file: the trail ending at Edit, the step's name with Discard and Save, where the file comes from, the
 * markdown editor and Nemia's check beside it. Each pause in typing asks the api's dry run, and Save is offered for text it answered
 * clean. Below 3xl the check sits under the editor.
 */
const meta: Meta<typeof WorkflowStepEdit> = {
  title: 'Pages/WorkflowStepEdit',
  component: WorkflowStepEdit,
  tags: ['network'],
  args: { from: 'user', workflow: 'build', step: 'review', place: PLACE },
  parameters: { msw: editAnswers(sent) },
  beforeEach: () => {
    sent.length = 0;
  },
  render: (args) => (
    <EditGround from="user" width={1100}>
      <WorkflowStepEdit {...args} />
    </EditGround>
  ),
};
export default meta;
type Story = StoryObj<typeof meta>;

/** A file with three problems: each on its line, in the check's list, and Save stays off. */
export const Invalid: Story = {
  play: async ({ canvasElement }) => {
    await typeInto(canvasElement, PROBLEMS);
    const page = within(canvasElement);
    await waitFor(() => expect(canvasElement.querySelectorAll('.cm-lint-marker-error').length).toBe(3), { timeout: 8000 });
    await expect(canvasElement.querySelectorAll('[data-problem]').length).toBe(3);
    await expect(canvasElement.querySelector('[data-check-word]')).toHaveTextContent('3 problems');
    await expect(page.getByRole('button', { name: 'Save' })).toBeDisabled();
    await expect(sent.every((write) => write.dry)).toBe(true);
    await settled(canvasElement);
  },
};

/** A press on a problem's fix: the word is written in the text, the check is asked once more, and the editor has the focus. */
export const Fixed: Story = {
  play: async ({ canvasElement, userEvent }) => {
    await typeInto(canvasElement, PROBLEMS);
    const problems = () => canvasElement.querySelectorAll('[data-problem]:not([data-leaving])').length;
    const press = await within(canvasElement).findByRole('button', { name: 'Write medium' }, { timeout: 8000 });
    await waitFor(() => expect(press).toBeEnabled());
    const asked = sent.length;
    await userEvent.click(press);
    await waitFor(() => expect(problems()).toBe(2));
    await expect(sent.length).toBe(asked + 1);
    await expect(sent.at(-1)).toMatchObject({ dry: true, review: PROBLEMS.replace('medum', 'medium') });
    await expect(canvasElement.querySelector('.cm-content')).toHaveTextContent('effort: medium');
    await expect(canvasElement.querySelector('.cm-content')).toHaveFocus();
    await settled(canvasElement);
  },
};

/** The same page at 440 pixels: the check sits under the editor, and nothing runs past the column. */
export const InvalidNarrow: Story = {
  render: (args) => (
    <EditGround from="user" width={440}>
      <WorkflowStepEdit {...args} />
    </EditGround>
  ),
  play: async ({ canvasElement }) => {
    await typeInto(canvasElement, PROBLEMS);
    await waitFor(() => expect(canvasElement.querySelectorAll('[data-problem]').length).toBe(3), { timeout: 8000 });
    const [editor, check] = [canvasElement.querySelector('[data-markdown-editor]')!, canvasElement.querySelector('[data-step-check]')!];
    await expect(check.getBoundingClientRect().top).toBeGreaterThanOrEqual(editor.getBoundingClientRect().bottom);
    await fits(canvasElement);
    await settled(canvasElement);
  },
};

/** A change the check answers clean: Save turns on, and a press sends the write with no dry run. */
export const Ready: Story = {
  play: async ({ canvasElement, userEvent }) => {
    await typeInto(canvasElement, CLEAN.replace('model: sonnet', 'model: opus'));
    const save = () => within(canvasElement).getByRole('button', { name: 'Save' });
    await waitFor(() => expect(save()).toBeEnabled(), { timeout: 8000 });
    await expect(canvasElement.querySelector('[data-check-word]')).toHaveTextContent('Valid');
    await userEvent.click(save());
    await waitFor(() => expect(sent.at(-1)?.dry).toBe(false));
    await expect(sent.at(-1)?.review).toContain('model: opus');
    await waitFor(() => expect(canvasElement.querySelector('[data-check-word]')).toHaveTextContent('Saved'));
    await settled(canvasElement);
  },
};

/** The workflow changed since the file was read: nothing is written, the text is kept, and Compare shows theirs against yours. */
export const Conflict: Story = {
  parameters: { msw: editAnswers(sent, { stale: true, theirs: CLEAN.replace('effort: high', 'effort: low') }) },
  play: async ({ canvasElement, userEvent }) => {
    await typeInto(canvasElement, CLEAN.replace('model: sonnet', 'model: opus'));
    const page = within(canvasElement);
    await waitFor(() => expect(canvasElement.querySelector('[data-step-conflict]')).not.toBeNull(), { timeout: 8000 });
    await expect(page.getByRole('button', { name: 'Save' })).toBeDisabled();
    const compare = await page.findByRole('button', { name: 'Compare' });
    await waitFor(() => expect(compare).toBeEnabled());
    await userEvent.click(compare);
    await expect(canvasElement.querySelector('[data-compare]')).toHaveTextContent('effort: low');
    await settled(canvasElement);
  },
};

/** Take theirs puts the workflow as it is now in place of the text, and the note goes. */
export const TakeTheirs: Story = {
  parameters: { msw: editAnswers(sent, { stale: true, theirs: CLEAN.replace('effort: high', 'effort: low') }) },
  play: async ({ canvasElement, userEvent }) => {
    await typeInto(canvasElement, CLEAN.replace('model: sonnet', 'model: opus'));
    const page = within(canvasElement);
    const take = await page.findByRole('button', { name: 'Take theirs' }, { timeout: 8000 });
    await waitFor(() => expect(take).toBeEnabled());
    await userEvent.click(take);
    await waitFor(() => expect(canvasElement.querySelector('[data-step-conflict]')).toBeNull());
    await expect(canvasElement.querySelector('.cm-content')).toHaveTextContent('effort: low');
    await settled(canvasElement);
  },
};

/** A workflow Nemia comes with: the text is source, there is no Save, and one line says why. */
export const ReadOnlyBuiltin: Story = {
  render: (args) => (
    <EditGround from="builtin" width={1100}>
      <WorkflowStepEdit {...args} from="builtin" />
    </EditGround>
  ),
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(canvasElement.querySelector('.cm-content')).not.toBeNull(), { timeout: 10000 });
    await expect(canvasElement.querySelector('[data-edit-way]')).toHaveTextContent('Comes with Nemia: read only.');
    await expect(within(canvasElement).getByRole('button', { name: 'Save' })).toBeDisabled();
    await expect(canvasElement.querySelector('.cm-content')).toHaveAttribute('contenteditable', 'false');
    await settled(canvasElement);
  },
};

/** The repository's workflow: read only, edited in the repository. */
export const ReadOnlyRepo: Story = {
  render: (args) => (
    <EditGround from="repo" width={1100}>
      <WorkflowStepEdit {...args} from="repo" />
    </EditGround>
  ),
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(canvasElement.querySelector('.cm-content')).not.toBeNull(), { timeout: 10000 });
    await expect(canvasElement.querySelector('[data-edit-way]')).toHaveTextContent("The repository's file: edit it there.");
    await settled(canvasElement);
  },
};

/** A factory's own workflow, where the caller's save is approved at once: the press is Save, and the proposal it filed is linked. */
export const FactorySave: Story = {
  parameters: { msw: editAnswers(sent, { from: 'factory', savesApproved: true }) },
  render: (args) => (
    <EditGround from="factory" width={1100} savesApproved>
      <WorkflowStepEdit {...args} from="factory" />
    </EditGround>
  ),
  play: async ({ canvasElement, userEvent }) => {
    await typeInto(canvasElement, CLEAN.replace('model: sonnet', 'model: opus'));
    const save = () => within(canvasElement).getByRole('button', { name: 'Save' });
    await waitFor(() => expect(save()).toBeEnabled(), { timeout: 8000 });
    await expect(canvasElement.querySelector('[data-edit-way]')).toHaveTextContent('Saved as an approved proposal.');
    await userEvent.click(save());
    await waitFor(() => expect(sent.at(-1)).toMatchObject({ route: 'save', dry: false }));
    await waitFor(() => expect(canvasElement.querySelector('[data-check-word]')).toHaveTextContent('Saved'));
    await waitFor(() => expect(canvasElement.querySelector('[data-saved-as]')).toHaveTextContent(SAVED_AS));
    await settled(canvasElement);
  },
};

/** The same save at 440 pixels: the head wraps, the check sits under the editor, and nothing runs past the column. */
export const FactorySaveNarrow: Story = {
  parameters: { msw: editAnswers(sent, { from: 'factory', savesApproved: true }) },
  render: (args) => (
    <EditGround from="factory" width={440} savesApproved>
      <WorkflowStepEdit {...args} from="factory" />
    </EditGround>
  ),
  play: async ({ canvasElement }) => {
    await typeInto(canvasElement, CLEAN.replace('model: sonnet', 'model: opus'));
    await waitFor(() => expect(within(canvasElement).getByRole('button', { name: 'Save' })).toBeEnabled(), { timeout: 8000 });
    const [editor, check] = [canvasElement.querySelector('[data-markdown-editor]')!, canvasElement.querySelector('[data-step-check]')!];
    await expect(check.getBoundingClientRect().top).toBeGreaterThanOrEqual(editor.getBoundingClientRect().bottom);
    await fits(canvasElement);
    await settled(canvasElement);
  },
};

/** A factory's own workflow where another approves: the press is Propose, the check is the proposals' dry run, nothing is saved. */
export const FactoryPropose: Story = {
  parameters: { msw: editAnswers(sent, { from: 'factory', savesApproved: false }) },
  render: (args) => (
    <EditGround from="factory" width={1100} savesApproved={false}>
      <WorkflowStepEdit {...args} from="factory" />
    </EditGround>
  ),
  play: async ({ canvasElement, userEvent }) => {
    await typeInto(canvasElement, CLEAN.replace('model: sonnet', 'model: opus'));
    const propose = () => within(canvasElement).getByRole('button', { name: 'Propose' });
    await waitFor(() => expect(propose()).toBeEnabled(), { timeout: 8000 });
    await expect(canvasElement.querySelector('[data-edit-way]')).toHaveTextContent('Propose files it for another to approve.');
    await expect(sent.every((write) => write.route === 'proposal' && write.dry)).toBe(true);
    await userEvent.click(propose());
    await waitFor(() => expect(sent.at(-1)).toMatchObject({ route: 'proposal', dry: false }));
    await expect(sent.some((write) => write.route === 'save')).toBe(false);
    await waitFor(() =>
      expect(canvasElement.ownerDocument.querySelector('[data-story-ground]')?.getAttribute('data-at')).toContain(`/proposals/${SAVED_AS}`),
    );
    await settled(canvasElement);
  },
};
