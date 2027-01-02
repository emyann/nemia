import { expect, waitFor, within } from 'storybook/test';
import type { Meta, StoryObj } from '@storybook/react-vite';
import type { Width } from '../../../../.storybook/appliedTab';
import { newer, pressed } from '../../../../.storybook/appliedUpgrade';
import { filed, STALE, UNSET, upgradePlan } from '../../../../.storybook/fixtures/applied';

/**
 * The template's own view where an upgrade is refused for what the person gave it: a setting with no value, or a plan that has moved. The
 * refusal opens from the press that asked and the plan rises where it goes; under reduced motion each is drawn at once.
 */
const meta: Meta<Width> = {
  title: 'Factory/TemplateRootRefused',
  parameters: { layout: 'fullscreen' },
};
export default meta;

type Story = StoryObj<typeof meta>;

/** Nothing runs past the column. */
const fits = async (root: HTMLElement) => {
  const box = root.querySelector<HTMLElement>('[data-refused]')!;
  await expect(box.scrollWidth, 'nothing scrolls sideways').toBeLessThanOrEqual(box.clientWidth);
};

/** Two settings the version requires: one is filled after its name, the other chosen. */
export const SettingsAsked: Story = {
  args: { width: 1000 },
  ...newer(1000, upgradePlan(), undefined, UNSET),
  play: async ({ canvasElement, userEvent }) => {
    await pressed(canvasElement, userEvent, 'data-upgrade-preview-press', 'data-fix-press');
    await expect(within(canvasElement).getByRole('textbox', { name: /^region/ })).toHaveValue('');
    await expect(within(canvasElement).getByRole('button', { name: 'Set region' })).toBeDisabled();
    await expect(canvasElement.querySelector('[data-fix-of="Set region"] [data-run-id]')).toHaveTextContent(
      / upgrade nemia --to 2\.1\.0 --set 'region=<text>' --dry-run$/,
    );
    await fits(canvasElement);
  },
};

/** The same, in a narrow column. */
export const SettingsAskedNarrow: Story = { ...SettingsAsked, ...newer(360, upgradePlan(), undefined, UNSET), args: { width: 360 } };

/** One set, and refused again for the other: the first is kept, and the new refusal takes the focus; the other set, the plan does. */
export const SettingsGiven: Story = {
  ...SettingsAsked,
  args: { width: 1000 },
  play: async ({ canvasElement, userEvent }) => {
    const view = within(canvasElement);
    await pressed(canvasElement, userEvent, 'data-upgrade-preview-press', 'data-fix-press');
    await userEvent.type(view.getByRole('textbox', { name: /^region/ }), 'eu');
    await userEvent.click(view.getByRole('button', { name: 'Set region' }));
    await waitFor(() => expect(canvasElement.querySelector('[data-fix-of="Set region"]')).toBeNull());
    await expect(filed.previewed).toEqual({ to: '2.1.0', sets: ['region=eu'] });
    await waitFor(() => expect(document.activeElement).toContainElement(canvasElement.querySelector('[data-refused]')));
    await userEvent.click(await view.findByRole('button', { name: 'Choose nightly' }));
    await userEvent.click(await within(document.body).findByRole('option', { name: 'true' }));
    await userEvent.click(view.getByRole('button', { name: 'Set nightly' }));
    await waitFor(() => expect(canvasElement.querySelector('[data-upgrade-plan]')).not.toBeNull());
    await expect(filed.previewed).toEqual({ to: '2.1.0', sets: ['region=eu', 'nightly=true'] });
    await waitFor(() => expect(document.activeElement).toHaveAttribute('data-plan-versions'));
  },
};

/** A filing refused since its plan has moved: the plan goes, and one press previews the same upgrade again, whose filing is refused too. */
export const FilingRefused: Story = {
  args: { width: 1000 },
  ...newer(1000, upgradePlan(), STALE),
  play: async ({ canvasElement, userEvent }) => {
    await pressed(canvasElement, userEvent, 'data-upgrade-preview-press', 'data-upgrade-press');
    await pressed(canvasElement, userEvent, 'data-upgrade-press', 'data-fix-press');
    await expect(canvasElement.querySelector('[data-refused]')).toHaveTextContent('Not upgraded');
    await expect(canvasElement.querySelector('[data-upgrade-plan]')).toBeNull();
    filed.previewed = null;
    await pressed(canvasElement, userEvent, 'data-fix-press', 'data-upgrade-plan');
    await expect(filed.previewed).toEqual({ to: '2.1.0' });
    await expect(canvasElement.querySelector('[data-refused]')).toBeNull();
    await pressed(canvasElement, userEvent, 'data-upgrade-press', 'data-fix-press');
    await expect(canvasElement.querySelector('[data-refused]')).toHaveTextContent('Not upgraded');
  },
};
