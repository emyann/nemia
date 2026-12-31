import type { Meta, StoryObj } from '@storybook/react-vite';
import { QueryClientProvider } from '@tanstack/react-query';
import { expect, waitFor, within } from 'storybook/test';
import { FOLDER_LATER, owesClient } from '../../../.storybook/fixtures/owes';
import { RunOwes } from './RunOwes';

/** What an ended folder run still owes, its work folder and its transcripts, in a column `width` pixels wide. */
const meta: Meta<{ width: number }> = {
  title: 'Run/RunOwesFolder',
  args: { width: 1100 },
  render: ({ width }) => (
    <QueryClientProvider client={owesClient()}>
      <div data-place style={{ width, maxWidth: '100%', containerType: 'inline-size', containerName: 'page' }}>
        <RunOwes run={FOLDER_LATER} onEmptied={() => undefined} />
      </div>
    </QueryClientProvider>
  ),
};
export default meta;
type Story = StoryObj<typeof meta>;

/** A row each says the work folder and the transcripts go, and when, with nothing past the column's edge. */
const saysWhen = async (canvas: HTMLElement) => {
  await waitFor(() => expect(within(canvas).getByText('work folder')).toBeVisible());
  await waitFor(() => expect(within(canvas).getByText('Goes 18 Nov 5:30 PM')).toBeVisible());
  await expect(within(canvas).getByText('transcripts')).toBeVisible();
  await expect(within(canvas).getByText('Goes 11 Dec 5:30 PM')).toBeVisible();
  const place = canvas.querySelector<HTMLElement>('[data-place]')!;
  await expect(place.scrollWidth).toBeLessThanOrEqual(place.clientWidth);
};

/** At a wide column. */
export const Due: Story = { args: { width: 1100 }, play: ({ canvasElement }) => saysWhen(canvasElement) };

/** At a phone's column. */
export const DueNarrow: Story = { args: { width: 328 }, play: ({ canvasElement }) => saysWhen(canvasElement) };
