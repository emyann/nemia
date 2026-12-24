import { expect, waitFor } from 'storybook/test';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { type Width, shaped } from '../../../../.storybook/appliedTab';
import { newer, pressed, sections } from '../../../../.storybook/appliedUpgrade';
import { appliedSeeded, BEHIND, DRIFT, filed, millFactory, MOVED, MOVES, STUCK } from '../../../../.storybook/fixtures/applied';

/**
 * The template's own view where the factory's add-ons have other versions than it has, one story a state. The add-ons to move, and the
 * plan with them, each rise in once from the press that asked; under reduced motion each is drawn at once.
 */
const meta: Meta<Width> = {
  title: 'Factory/TemplateRootAddOns',
  parameters: { layout: 'fullscreen' },
};
export default meta;

type Story = StoryObj<typeof meta>;

/** The version needs add-ons moved too: each with its versions, on the plain ground, and the one press that previews it with them. */
export const NeedsAddOns: Story = {
  args: { width: 1100 },
  ...newer(1100, MOVED, undefined, BEHIND),
  play: async ({ canvasElement, userEvent }) => {
    await pressed(canvasElement, userEvent, 'data-upgrade-preview-press', 'data-upgrade-moves');
    const moves = [...canvasElement.querySelectorAll('[data-upgrade-move]')].map((li) => li.textContent);
    await expect(moves).toEqual(['night-shift 1.0.0 → 2.2.0', 'weigh-twice 2.0.0 → 2.2.0']);
    await expect(canvasElement.querySelector('[data-upgrade-moves-press]')).not.toBeNull();
    await expect(canvasElement.querySelector('[data-refused]')).toBeNull();
    await expect(canvasElement.querySelector('[data-upgrade-plan]')).toBeNull();
  },
};

/** The same, in a narrow column. */
export const NeedsAddOnsNarrow: Story = { ...NeedsAddOns, args: { width: 360 }, ...newer(360, MOVED, undefined, BEHIND) };

/** Previewed with them: the plan names each move and takes the focus. */
export const WithAddOns: Story = {
  args: { width: 1100 },
  ...newer(1100, MOVED, undefined, BEHIND),
  play: async ({ canvasElement, userEvent }) => {
    await pressed(canvasElement, userEvent, 'data-upgrade-preview-press', 'data-upgrade-moves');
    await pressed(canvasElement, userEvent, 'data-upgrade-moves-press', 'data-upgrade-plan');
    await expect(filed.previewed).toEqual({ to: '2.1.0', addOns: MOVES.map((one) => one.given) });
    await expect(sections(canvasElement)).toEqual(['addons', 'merged']);
    await expect(canvasElement.querySelector('[data-plan-section="addons"]')?.textContent).toContain('Move weigh-twice 2.0.0 → 2.2.0');
    await expect(canvasElement.querySelector('[data-upgrade-moves]')).toBeNull();
    await expect(document.activeElement?.hasAttribute('data-plan-versions')).toBe(true);
  },
};

/** The same, in a narrow column. */
export const WithAddOnsNarrow: Story = { ...WithAddOns, args: { width: 360 }, ...newer(360, MOVED, undefined, BEHIND) };

/** Filed: the version and the add-ons previewed go together, under the plan's digest. */
export const FiledWithAddOns: Story = {
  args: { width: 1100 },
  ...newer(1100, MOVED, undefined, BEHIND),
  play: async ({ canvasElement, userEvent }) => {
    await pressed(canvasElement, userEvent, 'data-upgrade-preview-press', 'data-upgrade-moves');
    await pressed(canvasElement, userEvent, 'data-upgrade-moves-press', 'data-upgrade-plan');
    await userEvent.click(canvasElement.querySelector('[data-upgrade-press]') as Element);
    await waitFor(() => expect(filed.body).toEqual({ to: '2.1.0', addOns: MOVES.map((one) => one.given), plan: 'sha256-fixture' }));
    await waitFor(() => expect(canvasElement.querySelector('[data-upgrade-plan]')).toBeNull());
  },
};

/** An add-on no move settles: the api's words name it and what to do, and no press offers to move it. */
export const AddOnStuck: Story = {
  args: { width: 1100 },
  ...newer(1100, MOVED, undefined, STUCK),
  play: async ({ canvasElement, userEvent }) => {
    await pressed(canvasElement, userEvent, 'data-upgrade-preview-press', 'data-refused');
    await expect(canvasElement.querySelector('[data-refused]')?.textContent).toContain('night-shift');
    await expect(canvasElement.querySelector('[data-upgrade-moves-press]')).toBeNull();
  },
};

/** The same, in a narrow column. */
export const AddOnStuckNarrow: Story = { ...AddOnStuck, args: { width: 360 }, ...newer(360, MOVED, undefined, STUCK) };

/** The template is the newest and only its add-ons have other versions: their preview is offered, and it is not up to date. */
export const AddOnsBehind: Story = {
  args: { width: 1100 },
  render: ({ width }) =>
    shaped(
      appliedSeeded(
        millFactory({
          template: {
            source: 'builtin:mill',
            version: '2.0.0',
            settings: {},
            applied: '2.0.0',
            conditions: [
              {
                type: 'Applied',
                status: 'False',
                reason: 'AddOnDrift',
                message: DRIFT,
              },
            ],
          },
        }),
      ),
      width,
    ),
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(canvasElement.querySelector('[data-upgrade="add-ons"] [data-upgrade-preview-press]')).not.toBeNull());
    await expect(canvasElement.querySelector('[data-upgrade="newest"]')).toBeNull();
  },
};
