import { focusManager, QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';
import { skillsQuery } from '@/lib/api/skills';
import { AgentForm } from './AgentForm';
import { scribe, skillPlaces } from '../../../.storybook/fixtures/agents';
import { seeded } from '../../../.storybook/fixtures/proposals';
import type { ViewPreviewAsked } from 'objects';
import { cleanDraft, GOOD_VIEW, previewAnswers, refusedView, WRONG_VIEW } from '../../../.storybook/fixtures/views';
import type { DraftChecked } from '@/lib/viewCheck';

/** An agent's form, the skills it can be given seeded: an agent of yours to write, the repository's read-only, and a new one. */
const meta: Meta<typeof AgentForm> = {
  title: 'Store/AgentForm',
  component: AgentForm,
  args: { listing: scribe, keyForm: undefined, saving: false, refusal: null, onSave: fn(), check: async () => ({ kind: 'unread' }) },
  render: (args) => (
    <QueryClientProvider client={seeded([[skillsQuery.queryKey, skillPlaces]])}>
      <AgentForm {...args} />
    </QueryClientProvider>
  ),
};
export default meta;

type Story = StoryObj<typeof AgentForm>;

/** Yours: every field written, Skill left out of its tools and the note that puts it in, and For experts opening on the last choice. */
export const Yours: Story = {
  play: async ({ canvasElement }) => {
    const form = within(canvasElement);
    await expect(form.getByRole('textbox', { name: 'Name' })).toHaveValue('scribe');
    await expect(form.getByRole('radio', { name: /^Code and files/ })).toBeChecked();
    await userEvent.click(form.getByRole('button', { name: 'For experts' }));
    await expect(form.getByRole('radio', { name: /^Mine only/ })).toBeVisible();
    await expect(form.getByRole('button', { name: 'Add Skill' })).toBeVisible();
  },
};

/** A new agent: nothing written yet, Create agent waiting for a change. */
export const New: Story = { args: { listing: null } };

/**
 * Its harness's recorded list: the model is picked from the ids it lists, not typed, and an alias is not among them. Its options are read
 * once the popover has settled from its fade in, which starts at opacity 0.
 */
export const PicksItsModel: Story = {
  args: {
    listing: { ...scribe, keys: { ...scribe.keys, harness: 'local', model: 'old-model' } },
    models: {
      harnesses: [
        {
          harness: 'local',
          at: '2026-11-26T09:00:00.000Z',
          models: [
            { id: 'model-one', aliases: ['a'], name: 'Model one', keepsAuto: true, efforts: null },
            { id: 'model-two', aliases: ['b'], name: 'Model two', keepsAuto: true, efforts: null },
          ],
        },
      ],
    },
  },
  play: async ({ canvasElement }) => {
    const form = within(canvasElement);
    await expect(form.queryByRole('textbox', { name: 'Model' })).toBeNull();
    await userEvent.click(form.getByRole('button', { name: /old-model/ }));
    const opened = await within(document.body).findByRole('listbox');
    await waitFor(() => expect(opened.closest('[data-entering]')).toBeNull());
    const listbox = within(opened);
    await expect(listbox.getByRole('option', { name: 'model-one' })).toBeVisible();
    await expect(listbox.getByRole('option', { name: 'model-two' })).toBeVisible();
    await expect(listbox.queryByRole('option', { name: 'b' })).toBeNull();
  },
};

/** The agent with both its views. */
const viewed = {
  ...scribe,
  keys: { ...scribe.keys, view: 'scribe.view.json', gateView: 'scribe.gate-view.json' },
  beside: {
    output: null,
    view: { file: 'scribe.view.json', text: GOOD_VIEW },
    gateView: { file: 'scribe.gate-view.json', text: GOOD_VIEW },
  },
};

/** The same, its gate's view one the catalog refuses. */
const viewedWrong = { ...viewed, beside: { ...viewed.beside, gateView: { file: 'scribe.gate-view.json', text: WRONG_VIEW } } };

/** What each preview was asked with, in the order the api heard them; and what lets a preview of each kind answer. */
const heard: ViewPreviewAsked[] = [];
const lets = { closeout: () => undefined as void, gate: () => undefined as void };

/** The box of a view by its label, and the drawing beside it. */
const rowOf = (canvasElement: HTMLElement, name: string) => {
  const box = within(canvasElement).getByRole('textbox', { name }).closest<HTMLElement>('[data-view-box]')!;
  return { box: within(box), drawing: within(box.parentElement!) };
};

/** Both views drawn, each `beside` its box or under it, inside the form's own column. */
const showsTheViews =
  (beside: boolean) =>
  async ({ canvasElement }: { canvasElement: HTMLElement }) => {
    await waitFor(() => expect(within(canvasElement).getAllByText('Example')).toHaveLength(2), { timeout: 5000 });
    await expect(within(canvasElement).getByText('Sample notes')).toBeVisible();
    await expect(within(canvasElement).getByText('Which option should it take?')).toBeVisible();
    const drawn = canvasElement.querySelector<HTMLElement>('[data-agent-form]')!;
    const roomOf = (marked: string) => [...drawn.querySelectorAll(marked)].map((each) => each.getBoundingClientRect());
    const drawings = roomOf('[data-view-preview]');
    await expect(drawings).toHaveLength(2);
    for (const [at, box] of roomOf('[data-view-box]').entries()) {
      await expect(box.height).toBeGreaterThan(0);
      if (beside) await expect(drawings[at]?.left).toBeGreaterThanOrEqual(box.right);
      else await expect(drawings[at]?.top).toBeGreaterThanOrEqual(box.bottom);
    }
    await expect(drawn.scrollWidth).toBeLessThanOrEqual(drawn.clientWidth);
  };

/** Both its views, each drawn beside its box where there is room. */
export const Viewed: Story = {
  tags: ['network'],
  args: { listing: viewed, check: async () => cleanDraft('scribe') },
  parameters: { msw: { handlers: previewAnswers() } },
  play: showsTheViews(true),
};

/** The same in a phone's column: each drawing under its box. */
export const ViewedNarrow: Story = {
  tags: ['network'],
  parameters: { msw: { handlers: previewAnswers() } },
  args: { listing: viewed, check: async () => cleanDraft('scribe') },
  decorators: [
    (Story) => (
      <div style={{ maxWidth: 360 }}>
        <Story />
      </div>
    ),
  ],
  play: showsTheViews(false),
};

/**
 * What the drawings ask of the api: nothing while the tab is hidden, not even a preview whose turn comes then; once it is in view, one
 * dry run, then a preview at a time; and for a burst of typing in one view, one dry run and one preview, the last good drawing standing
 * meanwhile and Save pressable throughout.
 */
export const ViewsAsked: Story = {
  tags: ['network'],
  args: { listing: viewed, check: fn(async () => cleanDraft('scribe')) },
  parameters: {
    msw: {
      handlers: previewAnswers({
        heard: (asked) => heard.push(asked),
        held: ({ use }) =>
          new Promise<void>((answers) => {
            lets[use] = answers;
          }),
      }),
    },
  },
  beforeEach: () => {
    heard.length = 0;
    focusManager.setFocused(false);
    return () => focusManager.setFocused(undefined);
  },
  play: async ({ canvasElement, args }) => {
    const save = within(canvasElement).getByRole('button', { name: 'Save' });
    const gate = rowOf(canvasElement, 'Gate view');
    const uses = () => heard.map(({ use }) => use);
    await expect(args.check).not.toHaveBeenCalled();
    focusManager.setFocused(true);
    await waitFor(() => expect(uses()).toEqual(['closeout']));
    await expect(gate.drawing.getByText('Waiting')).toBeVisible();
    focusManager.setFocused(false);
    lets.closeout();
    await waitFor(() => expect(rowOf(canvasElement, 'View').drawing.getByText('Sample notes')).toBeVisible());
    await expect(uses()).toEqual(['closeout']);
    focusManager.setFocused(true);
    await waitFor(() => expect(uses()).toEqual(['closeout', 'gate']));
    lets.gate();
    await waitFor(() => expect(gate.drawing.getByText('Which option should it take?')).toBeVisible());
    await expect(args.check).toHaveBeenCalledTimes(1);

    await userEvent.type(gate.box.getByRole('textbox'), '"burst":1,', { initialSelectionStart: 1, initialSelectionEnd: 1 });
    await expect(gate.drawing.getByText('Waiting')).toBeVisible();
    await expect(save).toBeEnabled();
    await waitFor(() => expect(uses()).toEqual(['closeout', 'gate', 'gate']), { timeout: 5000 });
    await expect(gate.drawing.getByText('Which option should it take?')).toBeVisible();
    await expect(save).toBeEnabled();
    lets.gate();
    await waitFor(() => expect(gate.drawing.getByText('Example')).toBeVisible());
    await expect(args.check).toHaveBeenCalledTimes(2);
    await expect(uses()).toEqual(['closeout', 'gate', 'gate']);
    await userEvent.tab();
  },
};

/** A sample of a person's own: where a broken one stops reading, the last good drawing standing; then what the preview is asked with. */
export const SampleTyped: Story = {
  tags: ['network'],
  args: { listing: viewed, check: async () => cleanDraft('scribe') },
  parameters: { msw: { handlers: previewAnswers({ heard: (asked) => heard.push(asked) }) } },
  beforeEach: () => {
    heard.length = 0;
  },
  play: async (context) => {
    const { canvasElement } = context;
    await showsTheViews(true)(context);
    const form = within(canvasElement);
    await userEvent.click(form.getByRole('button', { name: 'Edit sample' }));
    const sample = form.getByRole('textbox', { name: 'Sample' });
    await userEvent.clear(sample);
    await userEvent.type(sample, '{{ "notes": 3');
    await waitFor(() => expect(form.getAllByText('Previous')).toHaveLength(2), { timeout: 5000 });
    await expect(sample).toHaveAccessibleDescription(/line 1, column 13/);
    await expect(form.getByText('Sample notes')).toBeVisible();
    await expect(heard.every(({ output }) => output?.notes !== 3)).toBe(true);
    await userEvent.type(sample, ' }');
    await waitFor(() => expect(form.getByText(/must be string/)).toBeVisible(), { timeout: 5000 });
    await expect(heard.at(-1)?.output).toEqual({ notes: 3 });
    await expect(form.getByRole('button', { name: 'Save' })).toBeDisabled();
    await userEvent.tab();
  },
};

/** The form's two view boxes and its Save, once the gate view was checked and refused, and again after a character typed in it. */
const refusesTheGateView = async (canvasElement: HTMLElement) => {
  const [gate, view] = [rowOf(canvasElement, 'Gate view').box, rowOf(canvasElement, 'View').box];
  const save = within(canvasElement).getByRole('button', { name: 'Save' });
  await waitFor(() => expect(gate.getByRole('status')).toHaveTextContent('2 problems'));
  await userEvent.type(gate.getByRole('textbox'), 'x');
  await expect(gate.getByRole('status')).toHaveTextContent('Checking');
  await expect(save).toBeEnabled();
  await waitFor(() => expect(gate.getByRole('status')).toHaveTextContent('2 problems'), { timeout: 5000 });
  await expect(gate.getAllByRole('listitem')).toHaveLength(2);
  await expect(view.getByRole('status')).toHaveTextContent('Not checked');
  await expect(view.queryAllByRole('listitem')).toHaveLength(0);
  await expect(save).toBeEnabled();
  return { gate, view, save };
};

/** The gate view refused: its problems are under its own box alone, and Save is not held, since the api judges the save itself. */
export const ViewRefused: Story = {
  tags: ['network'],
  parameters: { msw: { handlers: previewAnswers() } },
  args: { listing: viewedWrong, check: async () => refusedView('gateView', null) },
  play: async ({ canvasElement }) => {
    await refusesTheGateView(canvasElement);
    await userEvent.tab();
  },
};

/** The same while a newer check is out: the last refusals stay under the gate view, and Save is still not held. */
export const ViewRefusedChecking: Story = {
  tags: ['network'],
  parameters: { msw: { handlers: previewAnswers() } },
  args: {
    listing: viewedWrong,
    check: async (draft) =>
      draft.beside.gateView?.text.endsWith('xy') ? new Promise<DraftChecked>(() => undefined) : refusedView('gateView', null),
  },
  play: async ({ canvasElement }) => {
    const { gate, view, save } = await refusesTheGateView(canvasElement);
    await userEvent.type(gate.getByRole('textbox'), 'y');
    await expect(gate.getByRole('status')).toHaveTextContent('Checking');
    await expect(gate.getAllByRole('listitem')).toHaveLength(2);
    await expect(view.queryAllByRole('listitem')).toHaveLength(0);
    await expect(save).toBeEnabled();
    await userEvent.tab();
  },
};

/** A person who may read but not edit: told once why no view is drawn, and the preview is not asked. */
export const ViewsBarred: Story = {
  tags: ['network'],
  args: { listing: viewed, check: async () => cleanDraft('scribe') },
  parameters: { msw: { handlers: previewAnswers({ may: false, heard: (asked) => heard.push(asked) }) } },
  beforeEach: () => {
    heard.length = 0;
  },
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(within(canvasElement).getByText('Only an editor can preview a view.')).toBeVisible());
    await waitFor(() => expect(rowOf(canvasElement, 'View').box.getByRole('status')).toHaveTextContent('Valid'));
    await expect(heard).toEqual([]);
  },
};
