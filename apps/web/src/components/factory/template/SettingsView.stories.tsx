import { expect, waitFor, within } from 'storybook/test';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { type Width, noSideways, viewOf, shaped } from '../../../../.storybook/appliedTab';
import { atRest } from '../../../../.storybook/play';
import { FLAT, appliedSeeded, millFactory } from '../../../../.storybook/fixtures/applied';

/** The part as the Template tab draws it, one story a state, wide and at 360 pixels. Nothing moves. */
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

/** A setting opened by the keyboard: its meaning, its whole value, and its default; nothing to edit. */
export const SettingOpened: Story = {
  args: { width: 1100 },
  render: ({ width }) => shaped(appliedSeeded(millFactory(), {}), width, 'settings'),
  play: async ({ canvasElement, userEvent }) => {
    await waitFor(() => expect(canvasElement.querySelector('[data-setting="heat"]')).not.toBeNull());
    const trigger = canvasElement.querySelector('[data-setting="heat"] button') as HTMLElement;
    trigger.focus();
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(canvasElement.querySelector('[data-setting="heat"] [data-setting-whole]')).not.toBeNull());
    await expect(canvasElement.querySelector('[data-setting="heat"] [data-setting-whole]')?.textContent).toBe('5');
    await expect(canvasElement.querySelector('[data-setting="heat"] input, [data-setting="heat"] textarea'), 'nothing to edit').toBeNull();
    atRest();
  },
};
