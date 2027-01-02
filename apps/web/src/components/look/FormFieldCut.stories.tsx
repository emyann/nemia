import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import { Button } from 'ui/ds';
import { ON_PLAIN } from 'ui/stories/grounds';
import { atRest, fillsItsBox, tabTo } from 'ui/stories/play';
import { FormField } from './FormField';

/** What a form's text field takes around its value, and the widths it stands at. */
const meta: Meta<typeof FormField> = { title: 'Look/FormFieldCut', component: FormField };
export default meta;

type Story = StoryObj<typeof FormField>;

/** Text fixed ahead of what is typed, which its value does not hold; a long one is cut to half the field. */
export const Lead: Story = {
  args: { label: 'region', lead: 'region=' },
  render: (args) => (
    <div style={{ ...ON_PLAIN, width: 360 }} className="space-y-4">
      <FormField {...args} />
      <FormField label="A long key" lead="the-region-the-factory-of-the-night-shift-runs-in=" />
    </div>
  ),
  play: async ({ canvasElement, userEvent }) => {
    const [field, long] = within(canvasElement).getAllByRole('textbox');
    await userEvent.type(field, 'eu');
    await expect(field).toHaveValue('eu');
    const [lead, cut] = [...canvasElement.querySelectorAll('[data-slot=prefix]')].map((one) => one.getBoundingClientRect());
    const typed = field.getBoundingClientRect();
    await expect(typed.left, 'what is typed follows on the same line').toBeGreaterThanOrEqual(lead.right);
    await expect(typed.top).toBeLessThan(lead.bottom);
    await expect(long.getBoundingClientRect().width, 'half the field is left to type in').toBeGreaterThanOrEqual(cut.width - 1);
    atRest();
  },
};

/** Its label for a screen reader alone, where its place says what it is. */
export const HiddenLabel: Story = {
  args: { label: 'Filter by labels', hideLabel: true, placeholder: 'Filter by labels: team=core' },
  render: (args) => (
    <div style={{ ...ON_PLAIN, width: 420 }}>
      <FormField {...args} />
    </div>
  ),
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByRole('textbox', { name: 'Filter by labels' })).toBeVisible();
    await expect(canvasElement.querySelector('[data-slot=label]')).toBeNull();
  },
};

/**
 * A Filter at its end, set in from the right so the button's corner stands inside the cut. Tab to it and its focus ring is drawn inside
 * its own box, clear of the field's edge and its cut.
 */
export const WithEnd: Story = {
  args: { label: 'Filter by labels', hideLabel: true, placeholder: 'team=core' },
  render: (args) => (
    <div style={{ ...ON_PLAIN, width: 480 }}>
      <FormField
        {...args}
        data-filter-input
        end={
          <Button type="submit" size="xsmall" variant="tonal" data-filter-button>
            Filter
          </Button>
        }
      />
    </div>
  ),
  play: async ({ canvasElement, userEvent }) => {
    await tabTo(userEvent, 'filterButton');
    const button = document.activeElement as HTMLElement;
    const ring = getComputedStyle(button);
    await expect(ring.outlineStyle, 'the Filter has its focus ring with the keyboard on it').toBe('solid');
    const [reach, width] = [parseFloat(ring.outlineOffset), parseFloat(ring.outlineWidth)];
    await expect(reach + width <= 0, `its ring is drawn inside its own box: offset ${reach}, width ${width}`).toBe(true);
    await expect(canvasElement.querySelector('[data-slot=trailing-icon]')?.contains(button)).toBe(true);
    atRest();
  },
};

/** In a wide column the input spans the whole box, and a click at its right edge focuses it. */
export const Wide: Story = {
  args: { label: 'Source', placeholder: 'owner/repo or a URL' },
  render: (args) => (
    <div style={{ ...ON_PLAIN, width: 960 }}>
      <FormField {...args} />
    </div>
  ),
  play: async ({ canvasElement, userEvent }) => fillsItsBox(userEvent, within(canvasElement).getByRole('textbox', { name: 'Source' })),
};

/** In a narrow column a long label wraps, wholly above the box, and a click on it puts the focus in the field. */
export const Narrow: Story = {
  args: { label: 'The repository, owner/repo or a URL, that the night shift reads', placeholder: 'owner/repo or a URL' },
  render: (args) => (
    <div style={{ ...ON_PLAIN, width: 240 }}>
      <FormField {...args} />
    </div>
  ),
  play: async ({ canvasElement, userEvent }) => {
    const field = within(canvasElement).getByRole('textbox');
    const label = canvasElement.querySelector<HTMLElement>('[data-slot=label]')!;
    await expect(label.getBoundingClientRect().height, 'it takes two lines').toBeGreaterThan(30);
    await expect(label.getBoundingClientRect().bottom).toBeLessThanOrEqual(field.getBoundingClientRect().top);
    await userEvent.click(label);
    await expect(field).toHaveFocus();
  },
};
