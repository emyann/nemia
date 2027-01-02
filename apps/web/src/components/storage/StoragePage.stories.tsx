import type { Meta, StoryObj } from '@storybook/react-vite';
import { useQueryClient } from '@tanstack/react-query';
import { http, HttpResponse } from 'msw';
import { type ReactNode, useState } from 'react';
import { expect, screen, userEvent, waitFor, within } from 'storybook/test';
import { factoriesQuery } from '@/lib/api/factories';
import { atRest } from 'ui/stories/play';
import { offering } from '../../../.storybook/fixtures/factories';
import {
  FIRST_FAILED,
  MANY_FACTORIES,
  NO_DAYS,
  NOT_MEASURED,
  NOTHING_BESIDE,
  ONE_FACTORY,
  RESCANNING,
  SCAN_FAILED,
  SCANNED,
  SCANNING,
  STOPPED,
  storageAnswered,
} from '../../../.storybook/fixtures/storage';
import { StoragePage } from './StoragePage';

/** The factories there are, as the frame's sidebar has read them: the page asks for none. */
function Sidebar({ children }: { children: ReactNode }) {
  const client = useQueryClient();
  useState(() =>
    client.setQueryData(
      factoriesQuery.queryKey,
      ['mill', 'harbour'].map((name) => ({ ...offering(), name })),
    ),
  );
  return children;
}

/** The page in a column `width` pixels wide. */
const InColumn = ({ width }: { width: number }) => (
  <div className="@container/page" style={{ width }}>
    <Sidebar>
      <StoragePage />
    </Sidebar>
  </div>
);

/**
 * The Storage page: the figures, the store's map and what is beside it, what leaves and what is the person's, and the days runs are kept.
 * Each story answers `/api/server` for its `storage` and its `scan` alone, so any other read of the page's fails it.
 */
const meta: Meta<typeof InColumn> = {
  title: 'Pages/StoragePage',
  component: InColumn,
  tags: ['network'],
  args: { width: 1136 },
  parameters: { msw: { handlers: storageAnswered(ONE_FACTORY) } },
};
export default meta;

type Story = StoryObj<typeof InColumn>;

/** The page once its reading is drawn, no part of it wider than its column. */
const drawn = async (canvasElement: HTMLElement) => {
  await waitFor(() => expect(canvasElement.querySelector('[data-storage-page="content"]')).not.toBeNull());
  await waitFor(() => expect(canvasElement.querySelector('[data-space-side="beside"] [data-slot="skeleton"]')).toBeNull());
  const page = canvasElement.querySelector('[data-storage-page]')!;
  const edge = page.getBoundingClientRect().right;
  for (const part of page.querySelectorAll('*:not(.sr-only)'))
    await expect(part.getBoundingClientRect().right).toBeLessThanOrEqual(edge + 1);
  return within(canvasElement);
};

/** What a figure of the page reads. */
const figure = (canvasElement: HTMLElement, name: string) => canvasElement.querySelector(`[data-storage-figure="${name}"]`);

/** Before any scan, in the frame's wide column, in a window 1440 pixels wide: the lists beside the maps, and the one filled press. */
export const Wide: Story = {
  play: async ({ canvasElement }) => {
    const page = await drawn(canvasElement);
    await expect(canvasElement.querySelector('[data-storage-figure="Free"]')).toHaveTextContent('Free84 GB of 301 GB');
    await expect(page.getByText('Kept 3 days, 7 if failed, transcripts 30')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Change' })).toHaveAttribute('href', '/factories/mill/settings');
    await expect(canvasElement.querySelector('[data-storage-row="Imported records"]')).toHaveTextContent('From 8 Jan');
    await expect(figure(canvasElement, 'Nemia')).toHaveTextContent('the store alone');
    await expect(canvasElement.querySelector('[data-space-legend]')).toHaveTextContent('Not scanned');
    await expect(page.getByRole('button', { name: 'Scan' })).toBeVisible();
  },
};

/** At 360 pixels: the figures two by two, the store's bars, the block under them, then the lists. */
export const Narrow: Story = {
  args: { width: 360 },
  play: async ({ canvasElement }) => {
    await drawn(canvasElement);
    await expect(canvasElement.querySelector('[data-space-block]')).not.toBeVisible();
  },
};

/** Factories whose days differ, one of them deleted: Change offers the two there are, each leading to its Settings. */
export const ManyFactories: Story = {
  parameters: { msw: { handlers: storageAnswered(MANY_FACTORIES) } },
  play: async ({ canvasElement }) => {
    const page = await drawn(canvasElement);
    await expect(page.getByText('Days differ by factory')).toBeVisible();
    await expect(page.getByText('old-quay: 3 days, 7 if failed, transcripts 30 · deleted factory')).toBeVisible();
    const change = page.getByRole('button', { name: 'Change' });
    await userEvent.click(change);
    const items = await screen.findAllByRole('menuitem');
    await expect(items.map((item) => item.getAttribute('href'))).toEqual(['/factories/harbour/settings', '/factories/mill/settings']);
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
    await waitFor(() => expect(change, 'the focus goes back to what opened the menu').toHaveFocus());
    atRest();
  },
};

/** The same at 360 pixels, every row of Yours to decide opened in place. */
export const ManyOpened: Story = {
  ...ManyFactories,
  args: { width: 360 },
  play: async ({ canvasElement }) => {
    const page = await drawn(canvasElement);
    const yours = canvasElement.querySelector('[data-storage-list="Yours to decide"]')!;
    await expect(yours.querySelectorAll('[data-storage-row]')).toHaveLength(8);
    await userEvent.click(page.getByRole('button', { name: /^and 3 more/ }));
    await waitFor(() => expect(yours.querySelectorAll('[data-storage-row]')).toHaveLength(11));
    atRest();
    await drawn(canvasElement);
  },
};

/** A server that removes nothing by age says so. */
export const NoDays: Story = {
  parameters: { msw: { handlers: storageAnswered(NO_DAYS) } },
  play: async ({ canvasElement }) => {
    const page = await drawn(canvasElement);
    await expect(page.getByText('Nothing leaves by age on this server')).toBeVisible();
    await expect(page.queryByText('Change')).toBeNull();
  },
};

/** No sweep has measured the store yet: words, no figure and no list, and a scan can start. */
export const NotMeasured: Story = {
  parameters: { msw: { handlers: storageAnswered(NOT_MEASURED) } },
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(within(canvasElement).getByText('Not measured yet.')).toBeVisible());
    await expect(canvasElement.querySelector('[data-storage-figure], [data-storage-list]')).toBeNull();
    await waitFor(() => expect(within(canvasElement).getByRole('button', { name: 'Scan' })).toBeVisible());
  },
};

/** The read refused, in the api's words. */
export const Failed: Story = {
  parameters: {
    msw: {
      handlers: [
        http.get('/api/server', () =>
          HttpResponse.json(
            {
              kind: 'Status',
              apiVersion: 'nemia/v1',
              status: 'Failure',
              reason: 'Forbidden',
              message: 'You may not read the server.',
              code: 403,
            },
            { status: 403 },
          ),
        ),
      ],
    },
  },
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(canvasElement.querySelector('[data-storage-page="trouble"]')).not.toBeNull());
  },
};

/** The first scan at work: what it has read, for how long, and no share of a whole nobody knows. */
export const Scanning: Story = {
  parameters: { msw: { handlers: storageAnswered(ONE_FACTORY, SCANNING) } },
  play: async ({ canvasElement }) => {
    const page = await drawn(canvasElement);
    await expect(page.getByText('184,000 files and folders read, 1 min 2 s')).toBeVisible();
    await expect(page.getByText('You can leave this page.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Stop' })).toBeVisible();
    await expect(page.queryByRole('progressbar', { name: /./ }), 'no share is drawn').toBeNull();
  },
};

/** After a scan: the second map on the store's scale, and the figures and the lists take in what it found. */
export const Scanned: Story = {
  parameters: { msw: { handlers: storageAnswered(ONE_FACTORY, SCANNED) } },
  play: async ({ canvasElement }) => {
    const page = await drawn(canvasElement);
    await expect(figure(canvasElement, 'Nemia')).toHaveTextContent('in the store, 25 GB beside it');
    await expect(figure(canvasElement, 'Yours to decide')).toHaveTextContent('2 things in the store, 1 beside it');
    await expect(canvasElement.querySelector('[data-storage-row="Store copy"]')).toHaveTextContent('Read-only volume of mill, harbour');
    await expect(canvasElement.querySelector('[data-storage-uncounted]')).toHaveTextContent('Your home folder');
    await expect(canvasElement.querySelector('[data-space-legend]')).not.toHaveTextContent('Not scanned');
    await expect(canvasElement.querySelectorAll('[data-storage-list] button')).toHaveLength(0);
    await expect(page.getByRole('button', { name: 'Scan again' })).toBeVisible();
  },
};

/** The same at 360 pixels: the bars of what is beside the store under the store's own. */
export const ScannedNarrow: Story = { ...Scanned, args: { width: 360 } };

/** Another scan at work: the last result stays. */
export const Rescanning: Story = {
  parameters: { msw: { handlers: storageAnswered(ONE_FACTORY, RESCANNING) } },
  play: async ({ canvasElement }) => {
    const page = await drawn(canvasElement);
    await expect(canvasElement.querySelector('[data-scan-line]')).toHaveTextContent('Scanning');
    await expect(page.getByRole('region', { name: 'Beside the store' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Stop' })).toBeVisible();
  },
};

/** A scan that failed after a whole one: it says so and why, and the last result stays. */
export const ScanFailed: Story = {
  parameters: { msw: { handlers: storageAnswered(ONE_FACTORY, SCAN_FAILED) } },
  play: async ({ canvasElement }) => {
    const page = await drawn(canvasElement);
    await expect(page.getByText('Scan failed: The daemon ended while it ran.')).toBeVisible();
    await expect(page.getByRole('region', { name: 'Beside the store' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Scan again' })).toBeVisible();
  },
};

/** The first scan failed: the block says so and why, over the way to start another. */
export const FirstScanFailed: Story = {
  parameters: { msw: { handlers: storageAnswered(ONE_FACTORY, FIRST_FAILED) } },
  play: async ({ canvasElement }) => {
    const page = await drawn(canvasElement);
    await expect(page.getByText('Scan failed: The daemon ended while it ran.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Scan' })).toBeVisible();
  },
};

/** The first scan, stopped. */
export const Stopped: Story = {
  parameters: { msw: { handlers: storageAnswered(ONE_FACTORY, STOPPED) } },
  play: async ({ canvasElement }) => {
    const page = await drawn(canvasElement);
    await expect(page.getByText('Stopped')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Scan' })).toBeVisible();
  },
};

/** A scan that found nothing outside the store says so in the map's place. */
export const NothingBeside: Story = {
  parameters: { msw: { handlers: storageAnswered(ONE_FACTORY, NOTHING_BESIDE) } },
  play: async ({ canvasElement }) => {
    const page = await drawn(canvasElement);
    await expect(page.getByText('Nothing is beside the store.')).toBeVisible();
  },
};

/** Scan pressed, then Stop: the block changes over in its place each time, and the focus goes to the press that takes the other's. */
export const Pressed: Story = {
  parameters: { msw: { handlers: storageAnswered(ONE_FACTORY) } },
  play: async ({ canvasElement }) => {
    const page = await drawn(canvasElement);
    const block = canvasElement.querySelector('[data-scan-block]')!;
    await userEvent.click(page.getByRole('button', { name: 'Scan' }));
    await waitFor(() => expect(page.getByText('Scanning')).toBeVisible());
    await expect(canvasElement.querySelector('[data-scan-block]'), 'the block stays, and what it says changes').toBe(block);
    const stop = page.getByRole('button', { name: 'Stop' });
    await waitFor(() => expect(stop).toHaveFocus());
    await userEvent.click(stop);
    await waitFor(() => expect(page.getByText('Stopped')).toBeVisible());
    await waitFor(() => expect(page.getByRole('button', { name: 'Scan' })).toHaveFocus());
    atRest();
  },
};

/** Stop pressed on a scan that had just ended by itself: its result is drawn, with no error, and the focus is on Scan again. */
export const StoppedTooLate: Story = {
  parameters: { msw: { handlers: storageAnswered(ONE_FACTORY, SCANNING, SCANNED) } },
  play: async ({ canvasElement }) => {
    const page = await drawn(canvasElement);
    await userEvent.click(page.getByRole('button', { name: 'Stop' }));
    await waitFor(() => expect(page.getByRole('region', { name: 'Beside the store' })).toBeVisible());
    await expect(page.queryByRole('alert')).toBeNull();
    await waitFor(() => expect(page.getByRole('button', { name: 'Scan again' })).toHaveFocus());
    atRest();
  },
};
