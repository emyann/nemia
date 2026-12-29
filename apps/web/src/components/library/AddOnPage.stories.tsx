import { Suspense, type ComponentProps } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, waitFor, within } from 'storybook/test';
import { page } from 'vitest/browser';
import {
  BENCH_FACTORY,
  FORGE_FACTORY,
  MILL_FACTORY,
  PICTURED,
  iconHandler,
  marksIn,
  packagesSeeded,
} from '../../../.storybook/fixtures/addOns';
import { column } from '../../../.storybook/appliedTab';
import { filed, upgradeHandler, upgradePlan } from '../../../.storybook/fixtures/applied';
import { AddOnPage } from './AddOnPage';

/** An add-on's page in the Library, its reads seeded: `inspect`, for `mill`, and `ledger`, for any factory. */
const meta: Meta<ComponentProps<typeof AddOnPage> & { width: number }> = {
  title: 'Pages/AddOnPage',
  tags: ['network'],
  component: AddOnPage,
  args: { name: 'inspect', width: 1100 },
  parameters: { msw: { handlers: [upgradeHandler(upgradePlan({ addOns: [{ name: 'inspect', to: '1.2.0' }] }))] } },
  render: ({ width, ...args }) => (
    <Suspense>
      {width === 0 ? (
        <div className="@container/page">
          <AddOnPage {...args} />
        </div>
      ) : (
        column(width, <AddOnPage {...args} />)
      )}
    </Suspense>
  ),
  decorators: [
    (Story) => (
      <QueryClientProvider client={packagesSeeded(undefined, [MILL_FACTORY, FORGE_FACTORY, BENCH_FACTORY])}>
        <Story />
      </QueryClientProvider>
    ),
  ],
};
export default meta;

type Story = StoryObj<typeof meta>;

/** What the row of the factory `name` is. */
const rowOf = (canvasElement: HTMLElement, name: string) => {
  const row = canvasElement.querySelector<HTMLElement>(`[data-add-on-factory="${name}"]`);
  if (row === null) throw new Error(`no row for ${name}`);
  return row;
};

/** A phone's window for the story, put back after it: the portaled sheet lays out by the window, not by the page's column. */
const phone = async () => {
  const { innerWidth, innerHeight } = window;
  await page.viewport(360, 800);
  return async () => {
    await page.viewport(innerWidth, innerHeight);
  };
};

/** Nothing of the page runs past the phone's window: no sideways scroll, and each press inside it. */
const fits = async (canvasElement: HTMLElement) => {
  await expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(window.innerWidth);
  for (const press of canvasElement.querySelectorAll('[data-add-on-factory] button'))
    await expect(press.getBoundingClientRect().right).toBeLessThanOrEqual(window.innerWidth);
};

/** Resolves after `count` frames: the kit gives focus back to the press a frame after the sheet leaves. */
const frames = async (count: number) => {
  for (let k = 0; k < count; k++) await new Promise((done) => requestAnimationFrame(done));
};

const NOTE = 'Adding or removing it files a change you approve. Runs already started keep what they have.';

/**
 * `inspect`: the step it inserts and where, what it adds to the pouring, what it brings and its setting; and every factory with its press,
 * Add where it lacks `inspect` (a factory made by hand too), its version and Remove where it has it.
 */
export const Inspect: Story = {
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-add-on-place="inspect"]')).toHaveTextContent('Before pack, in cast');
    await expect(canvasElement.querySelector('[data-add-on-extends="cast/pour"]')).not.toBeNull();
    await expect(canvasElement.querySelector('[data-add-on-setting="strict"]')).not.toBeNull();
    await expect(rowOf(canvasElement, 'forge')).toHaveAttribute('data-offer', 'add');
    await expect(rowOf(canvasElement, 'bench')).toHaveAttribute('data-offer', 'add');
    await expect(rowOf(canvasElement, MILL_FACTORY.name)).toHaveAttribute('data-offer', 'remove');
    await expect(rowOf(canvasElement, MILL_FACTORY.name)).toHaveTextContent('1.2.0');
  },
};

/** `inspect` with a picture of its own, beside its name. */
export const WithPicture: Story = {
  parameters: { msw: { handlers: [iconHandler] } },
  decorators: [
    (Story) => (
      <QueryClientProvider client={packagesSeeded([PICTURED], [MILL_FACTORY])}>
        <Story />
      </QueryClientProvider>
    ),
  ],
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(marksIn(canvasElement)).toEqual([['picture', 44, 44]]));
    const page = canvasElement.querySelector('[data-add-on-page]')!;
    await expect(page.scrollWidth).toBeLessThanOrEqual(page.clientWidth);
  },
};

/** The same at 360 px. */
export const WithPictureNarrow: Story = { ...WithPicture, args: { name: 'inspect', width: 360 } };

/** `ledger`: nothing inserted, a workflow and an agent brought, for any factory, and no factory has it. */
export const Ledger: Story = {
  args: { name: 'ledger' },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-add-on-place]')).toBeNull();
    await expect(canvasElement.querySelector('[data-add-on-brings="workflows"]')).toHaveTextContent('ledger');
  },
};

/** Add on `forge`: the sheet reads the dry run, draws what it attaches, and its press files the plan's digest. */
export const AddToFactory: Story = {
  play: async ({ canvasElement, userEvent }) => {
    filed.body = null;
    await userEvent.click(within(rowOf(canvasElement, 'forge')).getByRole('button', { name: 'Add' }));
    const sheet = await within(document.body).findByRole('dialog', { name: 'Add inspect to forge' });
    await expect(sheet.querySelector('[data-add-on-note]')).toHaveTextContent(NOTE);
    await waitFor(() => expect(sheet.querySelector('[data-plan-section="addons"]')).toHaveTextContent('Attach inspect'));
    await userEvent.click(sheet.querySelector<HTMLElement>('[data-upgrade-press]')!);
    await waitFor(() => expect(filed.body).toEqual({ addOns: [{ name: 'inspect' }], plan: 'sha256-fixture' }));
    await waitFor(() => expect(document.body.querySelector('[role="dialog"], [data-exiting]')).toBeNull());
    await frames(3);
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  },
};

/** Remove on the factory that has it: what it detaches, and the filing asks to detach alone. */
export const RemoveFromFactory: Story = {
  parameters: { msw: { handlers: [upgradeHandler(upgradePlan({ addOns: [{ name: 'inspect', from: '1.2.0' }] }))] } },
  play: async ({ canvasElement, userEvent }) => {
    filed.body = null;
    await userEvent.click(within(rowOf(canvasElement, MILL_FACTORY.name)).getByRole('button', { name: 'Remove' }));
    const sheet = await within(document.body).findByRole('dialog', { name: `Remove inspect from ${MILL_FACTORY.name}` });
    await waitFor(() => expect(sheet.querySelector('[data-plan-section="addons"]')).toHaveTextContent('Detach inspect 1.2.0'));
    await userEvent.click(sheet.querySelector<HTMLElement>('[data-upgrade-press]')!);
    await waitFor(() => expect(filed.body).toEqual({ detach: ['inspect'], plan: 'sha256-fixture' }));
    await waitFor(() => expect(document.body.querySelector('[role="dialog"], [data-exiting]')).toBeNull());
    await frames(3);
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  },
};

/** Add on a factory made by hand: the dry run answers that it goes onto the blank template, and the sheet says so. */
export const AddToHandMade: Story = {
  parameters: {
    msw: { handlers: [upgradeHandler(upgradePlan({ first: true, from: undefined, addOns: [{ name: 'inspect', to: '1.2.0' }] }))] },
  },
  play: async ({ canvasElement, userEvent }) => {
    filed.body = null;
    await userEvent.click(within(rowOf(canvasElement, 'bench')).getByRole('button', { name: 'Add' }));
    const sheet = await within(document.body).findByRole('dialog', { name: 'Add inspect to bench' });
    await waitFor(() => expect(sheet.querySelector('[data-plan-section="first"]')).toHaveTextContent('blank'));
    await userEvent.click(sheet.querySelector<HTMLElement>('[data-upgrade-press]')!);
    await waitFor(() => expect(filed.body).toEqual({ addOns: [{ name: 'inspect' }], plan: 'sha256-fixture' }));
    await waitFor(() => expect(document.body.querySelector('[role="dialog"], [data-exiting]')).toBeNull());
    await frames(3);
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  },
};

/** A plan that would break a workflow: the sheet says it is held and offers no press. */
export const AddHeld: Story = {
  parameters: {
    msw: {
      handlers: [
        upgradeHandler(upgradePlan({ addOns: [{ name: 'inspect', to: '1.2.0' }], breaks: ['workflows/cast/WORKFLOW.md: no pack step'] })),
      ],
    },
  },
  play: async ({ canvasElement, userEvent }) => {
    await userEvent.click(within(rowOf(canvasElement, 'forge')).getByRole('button', { name: 'Add' }));
    const sheet = await within(document.body).findByRole('dialog', { name: 'Add inspect to forge' });
    await waitFor(() => expect(sheet.querySelector('[data-upgrade-held]')).not.toBeNull());
    await expect(sheet.querySelector('[data-upgrade-press]')).toBeNull();
  },
};

/** Add on `forge` with the sheet left open on the plan it drew, held by its press. */
export const AddSheet: Story = {
  play: async ({ canvasElement, userEvent }) => {
    await userEvent.click(within(rowOf(canvasElement, 'forge')).getByRole('button', { name: 'Add' }));
    const sheet = await within(document.body).findByRole('dialog', { name: 'Add inspect to forge' });
    await waitFor(() => expect(sheet.querySelector('[data-upgrade-press]')).not.toBeNull());
  },
};

/** The same in a phone's window: the sheet fills the width the kit's scrim leaves, and nothing runs past it. */
export const AddSheetNarrow: Story = {
  ...AddSheet,
  args: { name: 'inspect', width: 0 },
  beforeEach: phone,
  play: async (context) => {
    await fits(context.canvasElement);
    await AddSheet.play?.(context);
    const sheet = await within(document.body).findByRole('dialog', { name: 'Add inspect to forge' });
    await waitFor(() => expect(sheet.getBoundingClientRect().right).toBeLessThanOrEqual(window.innerWidth));
    await expect(sheet.scrollWidth).toBeLessThanOrEqual(sheet.clientWidth);
  },
};
