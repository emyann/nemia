import type { Meta, StoryObj } from '@storybook/react-vite';
import { useQueryClient } from '@tanstack/react-query';
import { http, HttpResponse } from 'msw';
import { type ReactNode, useState } from 'react';
import { expect, screen, userEvent, waitFor, within } from 'storybook/test';
import { factoriesQuery } from '@/lib/api/factories';
import { atRest } from 'ui/stories/play';
import { offering } from '../../../.storybook/fixtures/factories';
import { MANY_FACTORIES, NO_DAYS, NOT_MEASURED, ONE_FACTORY, storageAnswered } from '../../../.storybook/fixtures/storage';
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
 * The Storage page: the figures, the map, what leaves and what is the person's, and the days runs are kept. Each story answers
 * `/api/server?include=storage` alone, so a second read of the page's fails it.
 */
const meta: Meta<typeof InColumn> = {
  title: 'Pages/StoragePage',
  component: InColumn,
  tags: ['network'],
  args: { width: 1136 },
  parameters: { msw: { handlers: [storageAnswered(ONE_FACTORY)] } },
};
export default meta;

type Story = StoryObj<typeof InColumn>;

/** The page once its reading is drawn, no part of it wider than its column. */
const drawn = async (canvasElement: HTMLElement) => {
  await waitFor(() => expect(canvasElement.querySelector('[data-storage-page="content"]')).not.toBeNull());
  const page = canvasElement.querySelector('[data-storage-page]')!;
  const edge = page.getBoundingClientRect().right;
  for (const part of page.querySelectorAll('*:not(.sr-only)'))
    await expect(part.getBoundingClientRect().right).toBeLessThanOrEqual(edge + 1);
  return within(canvasElement);
};

/** In the frame's wide column, in a window 1440 pixels wide: the lists beside the map. */
export const Wide: Story = {
  play: async ({ canvasElement }) => {
    const page = await drawn(canvasElement);
    await expect(canvasElement.querySelector('[data-storage-figure="Free"]')).toHaveTextContent('Free84 GB of 301 GB');
    await expect(page.getByText('Kept 3 days, 7 if failed, transcripts 30')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Change' })).toHaveAttribute('href', '/factories/mill/settings');
    await expect(canvasElement.querySelector('[data-storage-row="Imported records"]')).toHaveTextContent('From 8 Jan');
  },
};

/** At 360 pixels: the figures two by two, the bars, then the lists. */
export const Narrow: Story = {
  args: { width: 360 },
  play: async ({ canvasElement }) => {
    await drawn(canvasElement);
    await expect(canvasElement.querySelector('[data-space-block]')).not.toBeVisible();
  },
};

/** Factories whose days differ, one of them deleted: Change offers the two there are, each leading to its Settings. */
export const ManyFactories: Story = {
  parameters: { msw: { handlers: [storageAnswered(MANY_FACTORIES)] } },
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
  parameters: { msw: { handlers: [storageAnswered(NO_DAYS)] } },
  play: async ({ canvasElement }) => {
    const page = await drawn(canvasElement);
    await expect(page.getByText('Nothing leaves by age on this server')).toBeVisible();
    await expect(page.queryByText('Change')).toBeNull();
  },
};

/** No sweep has measured the store yet: words, and no figure. */
export const NotMeasured: Story = {
  parameters: { msw: { handlers: [storageAnswered(NOT_MEASURED)] } },
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(within(canvasElement).getByText('Not measured yet.')).toBeVisible());
    await expect(canvasElement.querySelector('[data-storage-figure]')).toBeNull();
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
