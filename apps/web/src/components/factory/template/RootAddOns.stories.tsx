import { expect, waitFor } from 'storybook/test';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { type Width, shaped } from '../../../../.storybook/appliedTab';
import { newer, pressed, sections } from '../../../../.storybook/appliedUpgrade';
import {
  appliedSeeded,
  BEHIND,
  DRIFT,
  filed,
  millFactory,
  MOVED,
  MOVES,
  STUCK,
  upgradePlan,
} from '../../../../.storybook/fixtures/applied';

/**
 * The template's own view where an upgrade is refused for its add-ons, one story a state: they have other versions, or one cannot be read.
 * The refusal opens from the press that asked and the plan rises where it goes; under reduced motion each is drawn at once.
 */
const meta: Meta<Width> = {
  title: 'Factory/TemplateRootAddOns',
  parameters: { layout: 'fullscreen' },
};
export default meta;

type Story = StoryObj<typeof meta>;

/** Nothing runs past the column. */
const fits = async (root: HTMLElement) => {
  const box = root.querySelector<HTMLElement>('[data-refused]')!;
  await expect(box.scrollWidth, 'nothing scrolls sideways').toBeLessThanOrEqual(box.clientWidth);
};

/** The version needs add-ons moved too: the api's words, and the one press that previews it with them. */
export const NeedsAddOns: Story = {
  args: { width: 1000 },
  ...newer(1000, MOVED, undefined, BEHIND),
  play: async ({ canvasElement, userEvent }) => {
    await pressed(canvasElement, userEvent, 'data-upgrade-preview-press', 'data-fix-press');
    await expect(canvasElement.querySelector('[data-blocked-message]')).toHaveTextContent('weigh-twice 2.0.0 → 2.2.0');
    await expect(canvasElement.querySelectorAll('[data-fix-press]')).toHaveLength(1);
    await expect(canvasElement.querySelector('[data-upgrade-plan]')).toBeNull();
    await fits(canvasElement);
  },
};

/** The same, in a narrow column. */
export const NeedsAddOnsNarrow: Story = { ...NeedsAddOns, args: { width: 360 }, ...newer(360, MOVED, undefined, BEHIND) };

/** Previewed with them: the plan names each move and takes the focus. */
export const WithAddOns: Story = {
  args: { width: 1100 },
  ...newer(1100, MOVED, undefined, BEHIND),
  play: async ({ canvasElement, userEvent }) => {
    await pressed(canvasElement, userEvent, 'data-upgrade-preview-press', 'data-fix-press');
    await pressed(canvasElement, userEvent, 'data-fix-press', 'data-upgrade-plan');
    await expect(filed.previewed).toEqual({ to: '2.1.0', addOns: MOVES });
    await expect(sections(canvasElement)).toEqual(['addons', 'merged']);
    await expect(canvasElement.querySelector('[data-plan-section="addons"]')?.textContent).toContain('Move weigh-twice 2.0.0 → 2.2.0');
    await expect(canvasElement.querySelector('[data-refused]')).toBeNull();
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
    await pressed(canvasElement, userEvent, 'data-upgrade-preview-press', 'data-fix-press');
    await pressed(canvasElement, userEvent, 'data-fix-press', 'data-upgrade-plan');
    await userEvent.click(canvasElement.querySelector('[data-upgrade-press]') as Element);
    await waitFor(() => expect(filed.body).toEqual({ to: '2.1.0', addOns: MOVES, plan: 'sha256-fixture' }));
    await waitFor(() => expect(canvasElement.querySelector('[data-upgrade-plan]')).toBeNull());
  },
};

/** An add-on no move settles: what brings it back is read, and one press goes without it. */
export const AddOnStuck: Story = {
  args: { width: 1000 },
  ...newer(1000, upgradePlan({ addOns: [{ name: 'night-shift', from: '1.0.0' }] }), undefined, STUCK),
  play: async ({ canvasElement, userEvent }) => {
    await pressed(canvasElement, userEvent, 'data-upgrade-preview-press', 'data-fix-press');
    await expect([...canvasElement.querySelectorAll('[data-fix-of]')].map((one) => one.getAttribute('data-fix-of'))).toEqual([
      'Put night-shift back',
      'Go without night-shift',
    ]);
    await fits(canvasElement);
  },
};

/** The same, in a narrow column. */
export const AddOnStuckNarrow: Story = { ...AddOnStuck, ...newer(360, MOVED, undefined, STUCK), args: { width: 360 } };

/** Gone without: the version asked is kept, and the plan detaches it. */
export const WithoutAddOn: Story = {
  ...AddOnStuck,
  args: { width: 1000 },
  play: async ({ canvasElement, userEvent }) => {
    await pressed(canvasElement, userEvent, 'data-upgrade-preview-press', 'data-fix-press');
    await pressed(canvasElement, userEvent, 'data-fix-press', 'data-upgrade-plan');
    await expect(filed.previewed).toEqual({ to: '2.1.0', detach: ['night-shift'] });
    await expect(canvasElement.querySelector('[data-refused]')).toBeNull();
  },
};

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
