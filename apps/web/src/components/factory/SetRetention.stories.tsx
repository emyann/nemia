import type { Meta, StoryObj } from '@storybook/react-vite';
import { http, HttpResponse } from 'msw';
import type { FactoryRetention, FactoryRetentionSet, Retention, RetentionClock } from 'objects';
import { expect, fn, waitFor, within } from 'storybook/test';
import { FormsFloat } from '@/components/look';
import { RetentionForm } from './SetRetention';
import { buttonsRight } from '../../../.storybook/buttonsRight';
import { FACTORY } from '../../../.storybook/fixtures/proposals';
import { retentionAnswer, STORAGE } from '../../../.storybook/fixtures/settings';

/** The form as its dialog holds it, `width` pixels wide. */
const inDialog = (args: Parameters<typeof RetentionForm>[0], width: number) => (
  <div role="dialog" aria-label="Folder retention" className="bg-surface-container p-4" style={{ width, maxWidth: '100%' }}>
    <FormsFloat>
      <RetentionForm {...args} />
    </FormsFloat>
  </div>
);

const GB = 1024 ** 3;

/** Every clock the server's. */
const FOLLOWS: Retention = {
  succeeded: { days: 3, by: 'server' },
  failed: { days: 7, by: 'server' },
  transcripts: { days: 30, by: 'server' },
};

/** Twelve runs past the days as they are, three more with fewer days after a success, and four fewer with more after a failure. */
const some = ({ succeeded, failed }: Retention) => {
  const early = (succeeded.days ?? 9) < 3 ? 3 : 0;
  const late = (failed.days ?? 99) > 7 ? 4 : 0;
  return { runs: 12 + early - late, bytes: (12 + early - late) * GB } satisfies FactoryRetention['past'];
};

const meta: Meta<typeof RetentionForm> = {
  title: 'Factory/SetRetention',
  component: RetentionForm,
  tags: ['network'],
  args: { factory: FACTORY, retention: FOLLOWS, onSave: fn(), onCancel: fn() },
  parameters: { msw: [retentionAnswer(FOLLOWS, some)] },
  render: (args) => inDialog(args, 528),
};
export default meta;
type Story = StoryObj<typeof meta>;

/** The choice and the field of one clock. */
const clockOf = (canvasElement: HTMLElement, clock: RetentionClock) => {
  const row = within(canvasElement.querySelector<HTMLElement>(`[data-retention-clock="${clock}"]`)!);
  return { choose: (word: string) => row.getByRole('radio', { name: word }), field: row.getByRole('textbox') };
};
const save = (canvasElement: HTMLElement) => within(canvasElement).getByRole('button', { name: 'Save' });

const heard: FactoryRetentionSet[] = [];

/**
 * The server's days for every clock: the focus is on the first choice, Save is off and what is past now is counted. A day after a success
 * is asked and saved as that clock alone, and what more goes than now is said in the failure ink.
 */
export const Following: Story = {
  parameters: { msw: [retentionAnswer(FOLLOWS, some, heard)] },
  play: async ({ canvasElement, args, userEvent }) => {
    const page = within(canvasElement);
    const { choose, field } = clockOf(canvasElement, 'succeeded');
    await expect(choose('Server')).toHaveFocus();
    await page.findByText('12 runs, 12.00 GB, are past these days.');
    await expect(save(canvasElement)).toBeDisabled();
    await expect(canvasElement.querySelector('[data-retention-more]')).toBeNull();
    await userEvent.click(choose('Days'));
    await expect(field).toHaveValue('3');
    await userEvent.clear(field);
    await expect(save(canvasElement)).toBeDisabled();
    await expect(page.queryByRole('status')).toBeNull();
    await userEvent.type(field, '1');
    await page.findByText('15 runs, 15.00 GB, are past these days.');
    const more = await page.findByText('3 more runs, 3.00 GB, than with the saved days.');
    await expect(more).toHaveClass('text-failure');
    await expect(heard).toContainEqual({ succeeded: 1 });
    await expect(heard.flatMap(Object.keys).every((key) => key === 'succeeded')).toBe(true);
    await userEvent.click(save(canvasElement));
    await expect(args.onSave).toHaveBeenCalledWith({ succeeded: 1 });
    await buttonsRight(page.getByRole('dialog'), ['Cancel', 'Save']);
  },
};

/** Days of its own, and never, each shown as it is held. Put back to the server, a clock shows the server's days and is saved as such. */
export const Own: Story = {
  args: { retention: STORAGE.retention },
  parameters: { msw: [retentionAnswer(STORAGE.retention, some)] },
  play: async ({ canvasElement, args, userEvent }) => {
    const failed = clockOf(canvasElement, 'failed');
    const transcripts = clockOf(canvasElement, 'transcripts');
    await expect(failed.choose('Days')).toBeChecked();
    await expect(failed.field).toHaveValue('10');
    await expect(transcripts.choose('Never')).toBeChecked();
    await expect(transcripts.field).toHaveValue('');
    await expect(transcripts.field).toBeDisabled();
    await expect(save(canvasElement)).toBeDisabled();
    await userEvent.click(failed.choose('Server'));
    await waitFor(() => expect(failed.field).toHaveValue('7'));
    await waitFor(() => expect(save(canvasElement)).toBeEnabled());
    await userEvent.click(save(canvasElement));
    await expect(args.onSave).toHaveBeenCalledWith({ failed: 'server' });
  },
};

/** One clock shorter and one longer: fewer runs are past in all, and those that newly are are said all the same. */
export const Traded: Story = {
  play: async ({ canvasElement, userEvent }) => {
    const page = within(canvasElement);
    await page.findByText('12 runs, 12.00 GB, are past these days.');
    await userEvent.click(clockOf(canvasElement, 'failed').choose('Never'));
    await page.findByText('8 runs, 8.00 GB, are past these days.');
    await expect(canvasElement.querySelector('[data-retention-more]')).toBeNull();
    const { choose, field } = clockOf(canvasElement, 'succeeded');
    await userEvent.click(choose('Days'));
    await userEvent.clear(field);
    await userEvent.type(field, '1');
    await page.findByText('11 runs, 11.00 GB, are past these days.');
    await page.findByText('3 more runs, 3.00 GB, than with the saved days.');
  },
};

/** The count of new values still out: no earlier number stands under them, nothing jumps, and neither Save nor Enter sends. */
export const Counting: Story = {
  parameters: {
    msw: [retentionAnswer(FOLLOWS, (then) => (then.succeeded.days === 1 ? new Promise<never>(() => {}) : some(then)))],
  },
  play: async ({ canvasElement, args, userEvent }) => {
    const page = within(canvasElement);
    await page.findByText('12 runs, 12.00 GB, are past these days.');
    const tall = page.getByRole('dialog').getBoundingClientRect().height;
    const { choose, field } = clockOf(canvasElement, 'succeeded');
    await userEvent.click(choose('Days'));
    await userEvent.clear(field);
    await userEvent.type(field, '1');
    await expect(page.getByRole('status')).toHaveTextContent('Counting…');
    await expect(page.queryByText(/past these days/)).toBeNull();
    await expect(page.getByRole('dialog').getBoundingClientRect().height, 'nothing jumps').toBe(tall);
    await userEvent.keyboard('{Enter}');
    await expect(save(canvasElement)).toBeDisabled();
    await expect(args.onSave).not.toHaveBeenCalled();
  },
};

/** Nothing is past the values chosen, and they may be saved. */
export const NonePast: Story = {
  parameters: { msw: [retentionAnswer(FOLLOWS, () => ({ runs: 0, bytes: 0 }))] },
  play: async ({ canvasElement, userEvent }) => {
    await userEvent.click(clockOf(canvasElement, 'transcripts').choose('Never'));
    await within(canvasElement).findByText('No run is past these days.');
    await waitFor(() => expect(save(canvasElement)).toBeEnabled());
  },
};

/** No day at all is not one the form sets: the field says its bound, nothing is counted, and Save is off. */
export const OutOfBound: Story = {
  play: async ({ canvasElement, userEvent }) => {
    const { choose, field } = clockOf(canvasElement, 'failed');
    await userEvent.click(choose('Days'));
    await userEvent.clear(field);
    await userEvent.type(field, '0');
    await expect(field).toHaveAttribute('aria-invalid', 'true');
    await expect(field).toHaveAccessibleDescription(/1 to 99998/);
    await expect(within(canvasElement).queryByRole('status')).toBeNull();
    await expect(save(canvasElement)).toBeDisabled();
  },
};

const REFUSAL = 'Only the admin role sets how long a factory keeps folders.';

/** The count refused, in the api's words: Save stays off, and Try again asks once more. */
export const Refused: Story = {
  parameters: {
    msw: [
      http.put('/api/factories/:name/retention', () =>
        HttpResponse.json({ kind: 'Status', reason: 'Forbidden', error: REFUSAL, message: REFUSAL, code: 403 }, { status: 403 }),
      ),
    ],
  },
  play: async ({ canvasElement }) => {
    const page = within(canvasElement);
    await page.findByText(REFUSAL);
    await expect(page.getByText(/Not counted/)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Try again' })).toBeEnabled();
    await expect(save(canvasElement)).toBeDisabled();
  },
};

/** In a window 360 pixels wide: each field stands under its choices, the buttons at the right, and nothing is wider than its box. */
export const Narrow: Story = {
  render: (args) => inDialog(args, 328),
  play: async ({ canvasElement, userEvent }) => {
    const page = within(canvasElement);
    const { choose, field } = clockOf(canvasElement, 'succeeded');
    await userEvent.click(choose('Days'));
    await userEvent.clear(field);
    await userEvent.type(field, '1');
    await page.findByText('3 more runs, 3.00 GB, than with the saved days.');
    await expect(field.getBoundingClientRect().top).toBeGreaterThanOrEqual(choose('Days').getBoundingClientRect().bottom);
    const box = page.getByRole('dialog');
    await expect(box.scrollWidth).toBeLessThanOrEqual(box.clientWidth);
    await buttonsRight(box, ['Cancel', 'Save']);
  },
};
