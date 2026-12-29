import { useState } from 'react';
import { QueryClientProvider, type QueryClient } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { page } from 'vitest/browser';
import { Body, SnackbarRegion } from 'ui/ds';
import { factoriesQuery, factoryNamesQuery } from '@/lib/api/factories';
import { FORGE_FACTORY } from '../../../.storybook/fixtures/addOns';
import { upgradeHandler } from '../../../.storybook/fixtures/applied';
import { addPlan } from '../../../.storybook/fixtures/catalogs';
import { seeded } from '../../../.storybook/fixtures/proposals';
import { atRest, snackbarShown, takenForGood } from 'ui/stories/play';
import { CatalogAddSheet } from './CatalogAddSheet';

/** The query client the story drawn now reads, for its play to say how the factory stands. */
const reads: { client: QueryClient | null } = { client: null };

/** The factory forge read again, standing as `over` says. */
const forgeReads = (over: Partial<typeof FORGE_FACTORY>) =>
  reads.client?.setQueryData([...factoriesQuery.queryKey], [{ ...FORGE_FACTORY, ...over }]);

/** The catalog's page, with the sheet over it until it closes. */
function Page() {
  const [open, setOpen] = useState(true);
  return (
    <div className="min-h-svh p-6">
      <Body size="medium" component="p">
        The catalog's page, behind the sheet.
      </Body>
      {open && (
        <CatalogAddSheet
          shape="packages"
          catalog="nemia-packages"
          item={{ kind: 'workflow', name: 'writer' }}
          onClose={() => setOpen(false)}
        />
      )}
      <SnackbarRegion />
    </div>
  );
}

/** The sheet that adds a catalog's item once its add is filed: it waits until the factory has it, and says how it ended. */
const meta: Meta<{ phone: boolean }> = {
  title: 'Pages/CatalogAdding',
  tags: ['network', 'overlay'],
  parameters: { layout: 'fullscreen', msw: { handlers: [upgradeHandler(addPlan())] } },
  args: { phone: false },
  render: () => <Page />,
  decorators: [
    (Story) => {
      const [client] = useState(() => seeded([[factoryNamesQuery.queryKey, ['forge', 'mill']]]));
      reads.client = client;
      return (
        <QueryClientProvider client={client}>
          <Story />
        </QueryClientProvider>
      );
    },
  ],
};
export default meta;

type Story = StoryObj<typeof meta>;

/** The open sheet, once writer is filed to forge. */
const filed = async () => {
  const sheet = await within(document.body).findByRole('dialog', { name: 'Add writer' });
  await takenForGood(sheet);
  await userEvent.click(within(sheet).getByRole('button', { name: /Factory/ }));
  await userEvent.click(await within(document.body).findByRole('option', { name: 'forge' }));
  await waitFor(() => expect(sheet.querySelector('[data-upgrade-press]')).not.toBeNull());
  await userEvent.click(sheet.querySelector<HTMLElement>('[data-upgrade-press]')!);
  await waitFor(() => expect(sheet.querySelector('[data-adding]')).toHaveTextContent('Adding to forge…'));
  atRest();
  return sheet;
};

/** Filed: the form gives way to the wait, which stands while the factory is being changed. */
export const Adding: Story = {
  play: async () => {
    const sheet = await filed();
    forgeReads({ apply: 'applying' });
    await expect(sheet.querySelector('[data-adding] [data-pending]')).not.toBeNull();
    await expect(sheet.querySelector('[data-upgrade-press]')).toBeNull();
    await expect(sheet.querySelector('[data-adding]')).not.toBeNull();
  },
};

/** The same in a phone's window: nothing runs past it. */
export const AddingNarrow: Story = {
  ...Adding,
  args: { phone: true },
  beforeEach: async () => {
    const { innerWidth, innerHeight } = window;
    await page.viewport(360, 800);
    return async () => {
      await page.viewport(innerWidth, innerHeight);
    };
  },
  play: async (context) => {
    await Adding.play?.(context);
    await expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(window.innerWidth);
  },
};

/** The factory has it: the sheet closes by itself and a snackbar says so. */
export const Added: Story = {
  play: async () => {
    await filed();
    forgeReads({ apply: 'applied' });
    await expect(await snackbarShown(document.body)).toHaveTextContent('forge: writer added');
    await waitFor(() => expect(within(document.body).queryByRole('dialog', { name: 'Add writer' })).toBeNull());
  },
};

/** The daemon left the factory as it was: what it says of it, in place of the wait. */
export const Held: Story = {
  play: async () => {
    const sheet = await filed();
    forgeReads({
      apply: 'held',
      template: {
        source: 'mill',
        version: '2.0.0',
        settings: {},
        applied: '2.0.0',
        conditions: [{ type: 'Applied', status: 'False', reason: 'MergeBreaks', message: 'workflows/writer/WORKFLOW.md: no review step' }],
      },
    });
    await waitFor(() => expect(within(sheet).getByRole('alert')).toHaveTextContent('no review step'));
    await expect(sheet.querySelector('[data-adding]')).toBeNull();
  },
};
