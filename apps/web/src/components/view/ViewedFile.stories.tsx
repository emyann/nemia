import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { http, HttpResponse } from 'msw';
import { useState } from 'react';
import { expect, waitFor, within } from 'storybook/test';
import { refusal } from '../../../.storybook/fixtures/refusal';
import { RUN, RUN_READS, STEP } from '../../../.storybook/viewer';
import { ViewedFile } from './ViewedFile';

/** The body of the sheet at `path`, the run's reads seeded and those of its files asked. */
function Body({ path }: { path: string }) {
  const [client] = useState(() => {
    const asked = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
    for (const [key, value] of RUN_READS) asked.setQueryData(key, value);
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

/** A file a prune removed: said in words, with no frame. */
export const Pruned: Story = {
  args: { path: 'old/shot.png' },
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(canvasElement.querySelector('[data-file-view]')).toHaveTextContent(/removed by a prune/));
    await expect(canvasElement.querySelector('[data-files-frame]')).toBeNull();
  },
};
