import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { http, HttpResponse } from 'msw';
import { expect, waitFor, within } from 'storybook/test';
import { TextFile } from './ViewedFile';
import { refusal } from '../../../.storybook/fixtures/refusal';

/** What the viewer's sheet draws of the text file a person opened. */
const meta: Meta<typeof TextFile> = {
  title: 'Run/ViewedFile',
  component: TextFile,
  args: {
    viewer: 'markdown',
    file: {
      path: '/wf/runs/r-1/artifacts/design/plan.md',
      relativePath: 'plan.md',
      name: 'plan.md',
      url: '/api/runs/r-1/steps/design/files/plan.md',
      kind: 'text',
      size: 2_048,
    },
  },
  render: (args) => (
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <div style={{ width: 640 }}>
        <TextFile {...args} />
      </div>
    </QueryClientProvider>
  ),
};
export default meta;

/** Its read refused: said in the file's place, and no longer that it is being read. */
export const Refused: StoryObj<typeof meta> = {
  tags: ['network'],
  parameters: { msw: [http.get('*/api/*', () => HttpResponse.json(refusal(500, 'the file could not be opened'), { status: 500 }))] },
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(canvasElement.querySelector('[data-read-trouble]')).toHaveTextContent('plan.md'));
    await expect(within(canvasElement).queryByRole('status')).toBeNull();
  },
};
