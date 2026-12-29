import { QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';
import { skillsQuery } from '@/lib/api/skills';
import { AgentForm } from './AgentForm';
import { scribe, skillPlaces } from '../../../.storybook/fixtures/agents';
import { seeded } from '../../../.storybook/fixtures/proposals';
import { GOOD_VIEW, refusedView, WRONG_VIEW } from '../../../.storybook/fixtures/views';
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

/** The agent with both its views, its gate's one the catalog refuses once anything is typed. */
const viewed = {
  ...scribe,
  keys: { ...scribe.keys, view: 'scribe.view.json', gateView: 'scribe.gate-view.json' },
  beside: {
    output: null,
    view: { file: 'scribe.view.json', text: GOOD_VIEW },
    gateView: { file: 'scribe.gate-view.json', text: WRONG_VIEW },
  },
};

/** Opens at the views, inside the form's own column. */
const showsTheViews: Story['play'] = async ({ canvasElement }) => {
  const form = within(canvasElement);
  await expect(form.getByRole('textbox', { name: 'View' })).toHaveValue(GOOD_VIEW);
  await expect(form.getByRole('textbox', { name: 'Gate view' })).toHaveValue(WRONG_VIEW);
  const drawn = canvasElement.querySelector<HTMLElement>('[data-agent-form]')!;
  await expect(drawn.scrollWidth).toBeLessThanOrEqual(drawn.clientWidth);
};

/** Both its views, side by side where there is room. */
export const Viewed: Story = { args: { listing: viewed }, play: showsTheViews };

/** The same in a phone's column: one under the other. */
export const ViewedNarrow: Story = {
  args: { listing: viewed },
  decorators: [
    (Story) => (
      <div style={{ maxWidth: 360 }}>
        <Story />
      </div>
    ),
  ],
  play: showsTheViews,
};

/** The form's two view boxes and its Save, once a character typed in the gate view was checked and refused. */
const refusesTheGateView = async (canvasElement: HTMLElement) => {
  const form = within(canvasElement);
  const boxOf = (name: string) => within(form.getByRole('textbox', { name }).closest<HTMLElement>('[data-view-box]')!);
  const [gate, view, save] = [boxOf('Gate view'), boxOf('View'), form.getByRole('button', { name: 'Save' })];
  await expect(gate.getByRole('status')).toHaveTextContent('');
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
  args: { listing: viewed, check: async () => refusedView('gateView', null) },
  play: async ({ canvasElement }) => {
    await refusesTheGateView(canvasElement);
    await userEvent.tab();
  },
};

/** The same while a newer check is out: the last refusals stay under the gate view, and Save is still not held. */
export const ViewRefusedChecking: Story = {
  args: {
    listing: viewed,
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
