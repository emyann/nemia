import { expect, waitFor } from 'storybook/test';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { noSideways, type Width, shaped } from '../../../../.storybook/appliedTab';
import { BUILTIN, appliedSeeded, millFactory } from '../../../../.storybook/fixtures/applied';

/**
 * The template's own view while a change filed to the factory is still being applied: the upgrade's two versions under the wait's glyph,
 * or, where the template does not move, the change alone, in place of the offer to upgrade. Nothing moves but the glyph.
 */
const meta: Meta<Width> = {
  title: 'Factory/TemplateRootApplying',
  parameters: { layout: 'fullscreen' },
};
export default meta;

type Story = StoryObj<typeof meta>;

/** The factory's template with 2.1.0 asked for over the 2.0.0 applied. */
const template = { source: 'builtin:mill', version: '2.1.0', applied: '2.0.0', settings: {}, conditions: [] };

/** The row that says the change is being applied. */
const applying = (root: HTMLElement) => root.querySelector('[data-upgrade="applying"]');

/** An upgrade filed: the versions it moves between, and no press to upgrade again. */
export const Upgrading: Story = {
  args: { width: 1100 },
  render: ({ width }) => shaped(appliedSeeded(millFactory({ apply: 'applying', template }), { builtin: BUILTIN('2.1.0') }), width),
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(applying(canvasElement)).toHaveTextContent('Upgrading 2.0.0 → 2.1.0…'));
    await expect(applying(canvasElement)?.querySelector('[data-pending]')).not.toBeNull();
    await expect(canvasElement.querySelector('[data-upgrade-preview-press]')).toBeNull();
  },
};

/** The same, in a narrow column. */
export const UpgradingNarrow: Story = {
  ...Upgrading,
  args: { width: 360 },
  play: async (context) => {
    await Upgrading.play?.(context);
    await noSideways();
  },
};

/** A change that moves no version, an add-on's: it is being applied, naming none. */
export const Applying: Story = {
  args: { width: 1100 },
  render: ({ width }) => shaped(appliedSeeded(millFactory({ apply: 'applying' })), width),
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(applying(canvasElement)).toHaveTextContent('Applying…'));
  },
};
