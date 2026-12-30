import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, waitFor, within } from 'storybook/test';
import { asks, catalogForm, type CatalogFormArgs, millTile, nameIn, planIn, pressIn, regionIn } from '../../../.storybook/catalogForm';
import {
  factoryPlan,
  listedOut,
  listedServed,
  listedUnread,
  MILL_LISTED,
  MILL_SOURCE,
  planned,
  sent,
  UNFETCHED,
} from '../../../.storybook/fixtures/templates';
import { saysReading } from '../../../.storybook/unread';

/**
 * The form that creates a factory on a template a catalog lists, up to its plan: the settings it offers once the template is read, and what
 * stands in their place while it is not. Nothing moves as the fields come; the plan goes by its own motion as a field changes.
 */
const meta: Meta<CatalogFormArgs> = {
  tags: ['network'],
  title: 'Factory/CatalogSettings',
  args: { asked: MILL_SOURCE, width: 560, onMade: fn() },
  parameters: { msw: planned(factoryPlan()) },
  beforeEach: () => {
    sent.length = 0;
  },
  render: catalogForm,
};
export default meta;

type Story = StoryObj<typeof meta>;

/** What a template with no default asks is open and the rest folded; what is filled is previewed, and filed the same. */
export const Fields: Story = {
  play: async ({ args, canvasElement, userEvent }) => {
    const region = await regionIn(canvasElement);
    const form = within(canvasElement);
    await expect(canvasElement.querySelector('[data-template-gives]')).toHaveTextContent('WorkflowsgrindAgentsmiller');
    await expect(form.getByRole('button', { name: 'More settings' })).toHaveAttribute('aria-expanded', 'false');
    await expect(canvasElement.querySelector('[data-template-setting="heat"]')).toBeNull();
    await userEvent.type(region, 'eu');
    await userEvent.type(nameIn(canvasElement), 'my-app');
    await userEvent.click(pressIn(canvasElement, 'Preview')!);
    await waitFor(() => expect(planIn(canvasElement)).not.toBeNull());
    await expect(canvasElement.scrollWidth, 'nothing runs past its room').toBeLessThanOrEqual(canvasElement.clientWidth);
    await userEvent.click(pressIn(canvasElement, 'Create factory')!);
    await waitFor(() => expect(args.onMade).toHaveBeenCalledWith('my-app', 'template'));
    await expect(sent).toEqual([asks(['region=eu']).preview, asks(['region=eu']).filing]);
  },
};

/** The same at a phone's width. */
export const FieldsNarrow: Story = { ...Fields, args: { width: 312 } };

/** A field changed after a plan: the plan goes, and Preview is offered again. */
export const FieldChanged: Story = {
  play: async ({ canvasElement, userEvent }) => {
    const region = await regionIn(canvasElement);
    await userEvent.type(nameIn(canvasElement), 'my-app{Enter}');
    await waitFor(() => expect(planIn(canvasElement)).not.toBeNull());
    await userEvent.type(region, 'eu');
    await expect(planIn(canvasElement)).toBeNull();
    await expect(region).toHaveValue('eu');
    await expect(pressIn(canvasElement, 'Preview')).toBeEnabled();
    await expect(sent).toEqual([asks().preview]);
  },
};

/** Picked with a name typed: its fields come, and nothing is previewed until Preview is pressed. */
export const Picked: Story = {
  args: { asked: 'sdlc' },
  play: async ({ canvasElement, userEvent }) => {
    await userEvent.type(nameIn(canvasElement), 'my-app');
    await userEvent.click(millTile(canvasElement));
    await expect(await regionIn(canvasElement)).toHaveValue('');
    await expect(pressIn(canvasElement, 'Preview')).toBeEnabled();
    await expect(sent).toEqual([]);
  },
};

/** The template still being read: its place is held, and Preview waits. */
export const Reading: Story = {
  parameters: { msw: [listedOut, ...planned(factoryPlan())] },
  play: async (context) => {
    await context.userEvent.type(nameIn(context.canvasElement), 'my-app');
    await saysReading('Reading template…')(context);
    await expect(pressIn(context.canvasElement, 'Preview')).toBeDisabled();
  },
};

/** The template could not be read: the api's words in its fields' place, and no Preview. */
export const Unread: Story = {
  parameters: { msw: [listedUnread, ...planned(factoryPlan())] },
  play: async ({ canvasElement, userEvent }) => {
    await userEvent.type(nameIn(canvasElement), 'my-app');
    await waitFor(() => expect(canvasElement.querySelector('[data-read-trouble]')).toHaveTextContent(UNFETCHED));
    await expect(pressIn(canvasElement, 'Preview')).toBeDisabled();
  },
};

/** The template read with a problem: it is listed in the fields' place, and no factory is made from it. */
export const Broken: Story = {
  parameters: {
    msw: [
      listedServed({ ...MILL_LISTED, status: { ...MILL_LISTED.status, problems: ['workflows/grind: it names no step.'] } }),
      ...planned(factoryPlan()),
    ],
  },
  play: async ({ canvasElement, userEvent }) => {
    await userEvent.type(nameIn(canvasElement), 'my-app');
    await waitFor(() => expect(canvasElement.querySelector('[data-package-problems]')).toBeVisible());
    await expect(canvasElement.querySelector('[data-template-settings]')).toBeNull();
    await expect(pressIn(canvasElement, 'Preview')).toBeDisabled();
  },
};
