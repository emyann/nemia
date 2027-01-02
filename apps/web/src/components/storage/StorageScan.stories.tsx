import type { Meta, StoryObj } from '@storybook/react-vite';
import { http, HttpResponse } from 'msw';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { atRest } from 'ui/stories/play';
import { scanShown } from '@/lib/storageScan';
import {
  FIRST_FAILED,
  NEVER_SCANNED,
  NO_DAYS,
  NOTHING_BESIDE,
  RESCANNING,
  SCANNED,
  SCANNING,
  STOPPED,
  storageAnswered,
} from '../../../.storybook/fixtures/storage';
import { NothingBeside, ScanBlock, ScanLine, useFocusOnPress, useScan } from './StorageScan';

/** The scan as its page draws it, `width` pixels wide: the line once a whole one was read, the block before. */
function Scan({ width }: { width: number }) {
  const scanner = useScan();
  const { scan } = scanner;
  const shown = scan === undefined ? undefined : scanShown(scan.phase, scan.last !== null);
  const held = useFocusOnPress(shown?.press);
  return (
    <section {...held} aria-label="The scan" className="@container/page min-h-60" style={{ width }}>
      {scan !== undefined &&
        shown !== undefined &&
        (scan.last === null ? (
          <ScanBlock scanner={{ ...scanner, scan }} shown={shown} />
        ) : (
          <>
            <ScanLine scanner={{ ...scanner, scan }} shown={shown} last={scan.last} />
            {scan.last.folders.length === 0 && <NothingBeside last={scan.last} />}
          </>
        ))}
    </section>
  );
}

/**
 * The scan of what is beside the store: a press changes the block, or the line, over once in its place, and the focus goes to the press
 * that takes the other's. At once under reduced motion, as the stories run; `test/e2e/motion.test.ts` reads the move.
 */
const meta: Meta<typeof Scan> = {
  title: 'Store/StorageScan',
  component: Scan,
  tags: ['network'],
  args: { width: 224 },
};
export default meta;

type Story = StoryObj<typeof Scan>;

/** The press named `name`, once it is drawn. */
const press = (canvasElement: HTMLElement, name: string) => within(canvasElement).findByRole('button', { name });

/** The first scan, waited for by its one filled press. */
export const Block: Story = {
  parameters: { msw: { handlers: storageAnswered(NO_DAYS) } },
  play: async ({ canvasElement }) => {
    await expect(await press(canvasElement, 'Scan')).toBeVisible();
  },
};

/** Scan pressed, then Stop: the block stays, what it says changes, and the focus is on the press that took the other's place. */
export const Pressed: Story = {
  parameters: { msw: { handlers: storageAnswered(NO_DAYS) } },
  play: async ({ canvasElement }) => {
    await userEvent.click(await press(canvasElement, 'Scan'));
    const block = canvasElement.querySelector('[data-scan-block]');
    const stop = await press(canvasElement, 'Stop');
    await waitFor(() => expect(stop).toHaveFocus());
    await expect(within(canvasElement).getByText('Scanning')).toBeVisible();
    await userEvent.click(stop);
    const scan = await press(canvasElement, 'Scan');
    await waitFor(() => expect(scan).toHaveFocus());
    await expect(within(canvasElement).getByText('Stopped')).toBeVisible();
    await expect(canvasElement.querySelector('[data-scan-block]')).toBe(block);
    atRest();
  },
};

/** The line of a scan that read all it was asked. */
export const Line: Story = {
  args: { width: 900 },
  parameters: { msw: { handlers: storageAnswered(NO_DAYS, SCANNED) } },
  play: async ({ canvasElement }) => {
    await expect(await press(canvasElement, 'Scan again')).toBeVisible();
  },
};

/** The line of another scan at work, which ends by itself as its stop is asked. */
export const Rescanning: Story = {
  args: { width: 900 },
  parameters: { msw: { handlers: storageAnswered(NO_DAYS, RESCANNING, SCANNED) } },
  play: async ({ canvasElement }) => {
    await expect(await press(canvasElement, 'Stop')).toBeVisible();
  },
};

/** Stop pressed on a scan that had just ended by itself: its result is said, with no error, and the focus is on Scan again. */
export const StoppedTooLate: Story = {
  args: { width: 900 },
  parameters: { msw: { handlers: storageAnswered(NO_DAYS, SCANNING, SCANNED) } },
  play: async ({ canvasElement }) => {
    await userEvent.click(await press(canvasElement, 'Stop'));
    const again = await press(canvasElement, 'Scan again');
    await waitFor(() => expect(again).toHaveFocus());
    await expect(within(canvasElement).queryByRole('alert')).toBeNull();
    atRest();
  },
};

/** A start the api refused, in its words under the press, which stays. */
export const Refused: Story = {
  parameters: {
    msw: {
      handlers: [
        http.get('/api/server', () => HttpResponse.json({ scan: NEVER_SCANNED })),
        http.post('/api/server/scan', () =>
          HttpResponse.json(
            {
              kind: 'Status',
              apiVersion: 'nemia/v1',
              status: 'Failure',
              reason: 'Forbidden',
              message: 'You may not start a scan.',
              code: 403,
            },
            { status: 403 },
          ),
        ),
      ],
    },
  },
  play: async ({ canvasElement }) => {
    await userEvent.click(await press(canvasElement, 'Scan'));
    await expect(await within(canvasElement).findByRole('alert')).toHaveTextContent('You may not start a scan.');
    await expect(await press(canvasElement, 'Scan')).toBeVisible();
    atRest();
  },
};

/** The first scan, stopped: the block says so over the way to start another. */
export const Stopped: Story = {
  parameters: { msw: { handlers: storageAnswered(NO_DAYS, STOPPED) } },
  play: async ({ canvasElement }) => {
    await expect(await press(canvasElement, 'Scan')).toBeVisible();
    await expect(within(canvasElement).getByText('Stopped')).toBeVisible();
  },
};

/** The first scan failed: the block says so and why. */
export const FirstScanFailed: Story = {
  parameters: { msw: { handlers: storageAnswered(NO_DAYS, FIRST_FAILED) } },
  play: async ({ canvasElement }) => {
    await expect(await press(canvasElement, 'Scan')).toBeVisible();
    await expect(within(canvasElement).getByText('Scan failed: The daemon ended while it ran.')).toBeVisible();
  },
};

/** Where the scan whose stop is refused stands: the story ends it once the refusal is said. */
const stand = { now: RESCANNING };

/** A stop the api refused, of a scan that then ends by itself: the refusal is of the stop, and goes with the scan it was asked of. */
export const StopRefused: Story = {
  args: { width: 900 },
  beforeEach: () => {
    stand.now = RESCANNING;
  },
  parameters: {
    msw: {
      handlers: [
        http.get('/api/server', () => HttpResponse.json({ scan: stand.now })),
        http.delete('/api/server/scan', () =>
          HttpResponse.json(
            { kind: 'Status', apiVersion: 'nemia/v1', status: 'Failure', reason: 'InternalError', message: 'The stop broke.', code: 500 },
            { status: 500 },
          ),
        ),
      ],
    },
  },
  play: async ({ canvasElement }) => {
    await userEvent.click(await press(canvasElement, 'Stop'));
    await expect(await within(canvasElement).findByRole('alert')).toHaveTextContent('Not stopped. The api refused it:The stop broke.');
    stand.now = { ...RESCANNING, phase: 'Succeeded' };
    await waitFor(() => expect(within(canvasElement).getByRole('button', { name: 'Scan again' })).toBeVisible(), { timeout: 5_000 });
    await expect(within(canvasElement).queryByRole('alert')).toBeNull();
    atRest();
  },
};

/** A scan that found nothing outside the store says so in the map's place. */
export const NothingFound: Story = {
  args: { width: 900 },
  parameters: { msw: { handlers: storageAnswered(NO_DAYS, NOTHING_BESIDE) } },
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(within(canvasElement).getByText('Nothing is beside the store.')).toBeVisible());
  },
};
