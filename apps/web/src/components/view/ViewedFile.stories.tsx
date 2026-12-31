import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { http, HttpResponse } from 'msw';
import type { Run } from 'objects';
import { useState } from 'react';
import { expect, waitFor, within } from 'storybook/test';
import { refusal } from '../../../.storybook/fixtures/refusal';
import { readsOf, RUN, RUN_READS, STEP } from '../../../.storybook/viewer';
import { ViewedFile } from './ViewedFile';

/** The run, its step's files folder coming to `products`. */
const holding = (products: Run['status']['steps'][number]['products']) =>
  ({ ...RUN, status: { ...RUN.status, steps: [{ ...STEP, products }] } }) as Run;

/** The body of the sheet at `path`, the run's reads seeded and those of its files asked. */
function Body({ path, products }: { path: string; products?: Run['status']['steps'][number]['products'] }) {
  const [client] = useState(() => {
    const asked = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
    for (const [key, value] of products === undefined ? RUN_READS : readsOf(holding(products))) asked.setQueryData(key, value);
    return asked;
  });
  return (
    <QueryClientProvider client={client}>
      <div style={{ width: 640 }}>
        <ViewedFile run={RUN.metadata.name} at={{ of: 'step', step: STEP.name, path }} />
      </div>
    </QueryClientProvider>
  );
}

/** What the viewer's sheet draws of the file a person opened. */
const meta: Meta<typeof Body> = { title: 'Run/ViewedFile', component: Body };
export default meta;

type Story = StoryObj<typeof Body>;

/** A text whose read is refused: said in the reader, and no longer that it is being read. */
export const Refused: Story = {
  args: { path: 'notes.md' },
  tags: ['network'],
  parameters: { msw: [http.get('/api/*', () => HttpResponse.json(refusal(500, 'the file could not be opened'), { status: 500 }))] },
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(canvasElement.querySelector('[data-file-view]')).toHaveTextContent(/Could not read notes\.md/));
    await expect(within(canvasElement).queryByRole('status')).toBeNull();
  },
};

/** A file no viewer draws: its size and its download. */
export const Download: Story = {
  args: { path: 'trace.zip' },
  play: async ({ canvasElement }) => {
    const link = await within(canvasElement).findByRole('link', { name: 'Download' });
    await expect(link).toHaveAttribute('href', '/api/runs/r-1/steps/design/files/trace.zip');
  },
};

/** That the file is said gone in the words `why`, with no frame. */
const saysGone =
  (why: string) =>
  async ({ canvasElement }: { canvasElement: HTMLElement }) => {
    await waitFor(() => expect(canvasElement.querySelector('[data-file-view]')).toHaveTextContent(why));
    await expect(canvasElement.querySelector('[data-files-frame]')).toBeNull();
  };

/** A file Nemia removed: said in words, with its last size. */
export const Removed: Story = { args: { path: 'old/shot.png' }, play: saysGone('This file was removed.') };

/** A file whose bytes went missing: said lost, never removed. */
export const Lost: Story = {
  args: { path: 'draft.md' },
  play: saysGone('This file is lost: its bytes are no longer in the store.'),
};

/** A file in no page read yet, opened by its address: read alone, and beside the first page, whose folders are not counted yet. */
export const PastTheFirstPage: Story = {
  args: { path: 'z/last.zip', products: { count: 251, size: 9, gone: 0, deeper: false, error: null } },
  tags: ['network'],
  parameters: {
    msw: [
      http.get('/api/runs/:run/steps/:step', ({ request }) => {
        const last = new URL(request.url).searchParams.get('filesFrom') === 'z/last.zip';
        const file = (name: string) => ({ path: name, relativePath: name, state: 'kept', name, url: `/f/${name}`, kind: 'other', size: 9 });
        const items = last ? [file('z/last.zip')] : [file('a/first.zip')];
        return HttpResponse.json({ files: { count: 251, size: 9, gone: 0, items, next: last ? null : 'b' } });
      }),
    ],
  },
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(canvasElement.querySelector('[data-file-view]')).toHaveTextContent('last.zip'));
    await expect(canvasElement.querySelector('[data-file-row="a/first.zip"]')).toBeInTheDocument();
    await expect(canvasElement.querySelector('[data-file-row="a/"]')).not.toHaveTextContent('1');
    await expect(within(canvasElement).getByRole('button', { name: 'Show more' })).toBeVisible();
  },
};
