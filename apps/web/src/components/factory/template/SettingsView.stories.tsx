import { expect, waitFor, within } from 'storybook/test';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { factorySettingsQuery } from '@/lib/api/settings';
import { type Width, noSideways, viewOf, shaped } from '../../../../.storybook/appliedTab';
import { atRest, settled } from '../../../../.storybook/play';
import { FLAT, MILL, appliedSeeded, millFactory } from '../../../../.storybook/fixtures/applied';
import { settingsAnswers, settingsOf, type Sent } from '../../../../.storybook/fixtures/factorySettings';

/** The part as the Template tab draws it, one story a state, wide and at 360 pixels. */
const meta: Meta<Width> = {
  title: 'Factory/TemplateSettingsView',
  parameters: { layout: 'fullscreen' },
};
export default meta;

type Story = StoryObj<typeof meta>;

/** The settings: "2 of 5 changed", the changed ones under the groups in the order the template names them. */
export const SettingsChanged: Story = {
  args: { width: 1100 },
  render: ({ width }) => shaped(appliedSeeded(millFactory(), {}), width, 'settings'),
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(viewOf(canvasElement)).toBe('settings'));
    await expect(canvasElement.querySelector('h2')?.textContent).toBe('2 of 5 changed');
    await expect([...canvasElement.querySelectorAll('[data-setting-heading]')].map((h) => h.getAttribute('data-setting-heading'))).toEqual([
      'Mill floor',
      'Dispatch',
    ]);
    await expect(canvasElement.querySelectorAll('[data-setting]').length).toBe(2);
  },
};

/** The same at 360 pixels: each row stacks its name, value and default. */
export const SettingsNarrow: Story = {
  args: { width: 360 },
  render: ({ width }) => shaped(appliedSeeded(millFactory(), {}), width, 'settings'),
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(viewOf(canvasElement)).toBe('settings'));
    await noSideways();
  },
};

/** All five settings, after the switch: ungrouped last. */
export const SettingsAll: Story = {
  args: { width: 1100 },
  render: ({ width }) => shaped(appliedSeeded(millFactory(), {}), width, 'settings'),
  play: async ({ canvasElement, userEvent }) => {
    await userEvent.click(await within(canvasElement).findByRole('radio', { name: /All/ }));
    await waitFor(() => expect(canvasElement.querySelectorAll('[data-setting]').length).toBe(5));
    await expect(canvasElement.querySelector('[data-setting="notes"]')?.hasAttribute('data-setting-group')).toBe(false);
  },
};

/** A factory that changed nothing: no switch, every setting shown. */
export const SettingsNothingChanged: Story = {
  args: { width: 1100 },
  render: ({ width }) => shaped(appliedSeeded(millFactory({ template: { ...millFactory().template!, settings: {} } })), width, 'settings'),
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(viewOf(canvasElement)).toBe('settings'));
    await expect(canvasElement.querySelector('h2')?.textContent).toBe('5 settings');
    await expect(canvasElement.querySelector('[data-show]'), 'no switch').toBeNull();
    await expect(canvasElement.querySelectorAll('[data-setting]').length).toBe(5);
  },
};

/** A template that names no group: a flat list under no heading. */
export const SettingsFlat: Story = {
  args: { width: 1100 },
  render: ({ width }) => shaped(appliedSeeded(millFactory(), { template: FLAT }), width, 'settings'),
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(viewOf(canvasElement)).toBe('settings'));
    await expect(canvasElement.querySelectorAll('[data-template-view="settings"] section').length, 'one list').toBe(1);
    await expect(canvasElement.querySelector('[data-template-view="settings"] h3'), 'no heading').toBeNull();
  },
};

/** A setting opened by the keyboard: its meaning, and its field. */
export const SettingOpened: Story = {
  args: { width: 1100 },
  render: ({ width }) => shaped(appliedSeeded(millFactory(), {}), width, 'settings'),
  play: async ({ canvasElement, userEvent }) => {
    await waitFor(() => expect(canvasElement.querySelector('[data-setting="heat"]')).not.toBeNull());
    const trigger = canvasElement.querySelector('[data-setting="heat"] button') as HTMLElement;
    trigger.focus();
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(canvasElement.querySelector('[data-setting="heat"] input')).toHaveValue('5'));
    atRest();
  },
};

/** The api could not read every setting the template declares: what it could not read is said, and the others stay editable. */
export const SettingsUnread: Story = {
  args: { width: 1100 },
  render: ({ width }) => {
    const client = appliedSeeded(millFactory(), {});
    const read = settingsOf(MILL, millFactory());
    client.setQueryData(factorySettingsQuery(read.factory).queryKey, {
      ...read,
      settings: read.settings.filter(({ name }) => name !== 'courier'),
      unread: [{ file: 'nemia.yaml', message: 'line 4 does not parse.' }],
    });
    return shaped(client, width, 'settings');
  },
  play: async ({ canvasElement }) => {
    await waitFor(() =>
      expect(canvasElement.querySelector('[data-settings-unread]')).toHaveTextContent('nemia.yaml: line 4 does not parse.'),
    );
    await expect(canvasElement.querySelector('[data-setting="heat"]')).not.toBeNull();
    await expect(canvasElement.querySelector('h2')?.textContent, 'the one not read is still counted').toBe('2 of 5 changed');
  },
};

/** What the stand-in api was sent, newest last. */
const sent: Sent[] = [];

/** A changed setting put back to its default: it folds out of the changed ones, and a line over them says it was saved, with the focus. */
export const LeavesTheChanged: Story = {
  args: { width: 1100 },
  tags: ['network'],
  parameters: { msw: settingsAnswers(sent, settingsOf(MILL, millFactory())) },
  beforeEach: () => {
    sent.length = 0;
  },
  render: ({ width }) => shaped(appliedSeeded(millFactory(), {}), width, 'settings'),
  play: async ({ canvasElement, userEvent }) => {
    await userEvent.click(await waitFor(() => canvasElement.querySelector('[data-setting="heat"] button')!));
    await userEvent.click(await within(canvasElement).findByRole('button', { name: 'Default' }));
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(canvasElement.querySelector('[data-setting-saved="heat"]')).toHaveFocus());
    await waitFor(() => expect(canvasElement.querySelector('[data-setting="heat"]'), 'the row has gone').toBeNull());
    await expect(canvasElement.querySelector('h2')?.textContent).toBe('1 of 5 changed');
    await settled(canvasElement);
  },
};

/** Opens the row of the setting `name` and answers what it holds. */
const openRow = async (user: { click: (at: Element) => Promise<void> }, root: HTMLElement, name: string) => {
  await user.click(await waitFor(() => root.querySelector(`[data-setting="${name}"] button`)!));
  return within(await waitFor(() => root.querySelector<HTMLElement>(`[data-setting="${name}"] [data-setting-body]`)!));
};

/** The mill with every setting at its default. */
const untouched = () => millFactory({ template: { ...millFactory().template!, settings: {} } });

/** The first setting changed on a factory that changed none: its row stays open with what the save came to, and the others stay listed. */
export const FirstChanged: Story = {
  args: { width: 1100 },
  tags: ['network'],
  parameters: { msw: settingsAnswers(sent, settingsOf(MILL, untouched())) },
  beforeEach: () => {
    sent.length = 0;
  },
  render: ({ width }) => shaped(appliedSeeded(untouched(), {}), width, 'settings'),
  play: async ({ canvasElement, userEvent }) => {
    const row = await openRow(userEvent, canvasElement, 'courier');
    await userEvent.type(row.getByRole('textbox'), 's');
    await userEvent.click(row.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(canvasElement.querySelector('[data-setting="courier"] [data-setting-outcome="saved"]')).toHaveFocus());
    await waitFor(() => expect(canvasElement.querySelector('h2')?.textContent).toBe('1 of 5 changed'));
    await expect(canvasElement.querySelector('[data-setting="courier"] [data-setting-outcome="saved"]')).toBeVisible();
    await expect(canvasElement.querySelectorAll('[data-setting]:not([data-leaving] *)').length).toBe(5);
    await settled(canvasElement);
  },
};

/** After a setting went back to its default: the next edit takes the saved line off, and its draft outlives the switch, its row open. */
export const DraftOverSwitch: Story = {
  ...LeavesTheChanged,
  args: { width: 1100 },
  play: async (context) => {
    const { canvasElement, userEvent } = context;
    await LeavesTheChanged.play!(context);
    await userEvent.type((await openRow(userEvent, canvasElement, 'courier')).getByRole('textbox'), 's');
    await expect(canvasElement.querySelector('[data-setting-saved]')).toBeNull();
    const drafted = canvasElement.querySelector('[data-setting-change]')!.textContent;
    await userEvent.click(within(canvasElement).getByRole('radio', { name: /All/ }));
    await waitFor(() => expect(canvasElement.querySelectorAll('[data-setting]').length).toBe(5));
    await expect(canvasElement.querySelector('[data-setting="courier"] [data-setting-change]')?.textContent).toBe(drafted);
    await settled(canvasElement);
  },
};
