import { expect, waitFor } from 'storybook/test';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { type Width, shaped } from '../../../../.storybook/appliedTab';
import { MILL, BUILTIN, appliedSeeded, millFactory } from '../../../../.storybook/fixtures/applied';

/** The template's own view as the Template tab draws it, one story a state. Nothing moves. */
const meta: Meta<Width> = {
  title: 'Factory/TemplateRootView',
  parameters: { layout: 'fullscreen' },
};
export default meta;

type Story = StoryObj<typeof meta>;

/** An upgrade waiting on the person: its conflicts in the yours ink. */
export const RootUpgrading: Story = {
  args: { width: 1100 },
  render: ({ width }) =>
    shaped(
      appliedSeeded(millFactory({ upgrade: { from: '1.0.0', to: '2.0.0', conflicts: [{ at: 'agents/smith.md', proposal: null }] } })),
      width,
    ),
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(canvasElement.querySelector('[data-upgrade="waiting"]')?.textContent).toContain('1 conflict waits'));
  },
};

/** A newer builtin release than the one applied: the sentence that says so. */
export const RootNewer: Story = {
  args: { width: 1100 },
  render: ({ width }) => shaped(appliedSeeded(millFactory(), { builtin: BUILTIN('2.1.0') }), width),
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(canvasElement.querySelector('[data-upgrade="available"]')?.textContent).toContain('mill 2.1.0'));
  },
};

/** The template read refused: the api's words over the conditions, drift in the failure colour. */
export const NotApplied: Story = {
  args: { width: 1100 },
  render: ({ width }) =>
    shaped(
      appliedSeeded(
        millFactory({
          template: {
            source: 'builtin:mill',
            version: '2.0.0',
            settings: {},
            applied: '1.0.0',
            conditions: [
              { type: 'Applied', status: 'False', reason: 'VersionDrift', message: 'the template is at 2.0.0, applied at 1.0.0' },
            ],
          },
        }),
        {},
        'the template mill is not kept for this factory: apply it first',
      ),
      width,
    ),
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(canvasElement.querySelector('[data-read-trouble]')?.textContent).toContain('apply it first'));
    await expect(canvasElement.querySelector('[data-condition="Applied"]')?.hasAttribute('data-amiss')).toBe(true);
  },
};

/** Where the template's own name shows: the root's title. */
export const Named: Story = {
  args: { width: 1100 },
  render: ({ width }) => shaped(appliedSeeded(millFactory(), {}), width),
  play: async ({ canvasElement }) => {
    await waitFor(() =>
      expect(canvasElement.querySelector('[data-template-view="template"] h2')?.textContent).toContain(MILL.metadata.name),
    );
  },
};
