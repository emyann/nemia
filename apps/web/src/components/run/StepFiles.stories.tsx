import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { http, HttpResponse } from 'msw';
import type { StepFiles as Page } from 'objects';
import { useState } from 'react';
import { expect, waitFor, within } from 'storybook/test';
import { Fold } from '@/components/look';
import { barValue } from '@/lib/bar';
import type { StepView } from '@/lib/runView';
import { GONE, HANDED_BY, IN_FOLDERS } from 'ui/stories/handed';
import { Button } from 'ui/ds';
import { atRest } from 'ui/stories/play';
import { refusal } from '../../../.storybook/fixtures/refusal';
import { STEP } from '../../../.storybook/viewer';
import { StepFiles } from './StepFiles';

/** What the step's files folder holds: a page of files and three gone, then what is left. */
const FIRST = [...GONE, ...IN_FOLDERS.slice(0, 6)];
const REST = IN_FOLDERS.slice(6);
const NEXT = 'logs/try-1/part-05.log';
const TOTALS = { count: FIRST.length + REST.length, size: 412_300, gone: GONE.length };

/** The api's answer of the step's files: `first`, or what is left from `NEXT`, each asked kept in `asked`. */
const answers = (first: Page, asked: string[] = []) =>
  http.get('/api/runs/:run/steps/:step', ({ request }) => {
    const from = new URL(request.url).searchParams.get('filesFrom');
    asked.push(from ?? '');
    return HttpResponse.json({ files: from === null ? first : { ...TOTALS, items: REST, next: null } });
  });

const PAGED: Page = { ...TOTALS, items: FIRST, next: NEXT };
const WHOLE: Page = { count: 6, size: 260_112, gone: 0, items: IN_FOLDERS.slice(0, 6), next: null };

/** The step, its closeout naming none of its files. */
const leaving = ({ count, size, gone }: Page, error: string | null = null) =>
  ({
    ...STEP,
    name: HANDED_BY.step,
    files: [],
    closeout: null,
    products: { count, size, gone, deeper: false, error },
  }) as unknown as StepView;

type Args = { step: StepView; width: number; folded?: boolean };

/** The files a step did not name, in a column `width` pixels wide, on a page whose address names its run. */
function Column({ step, width, folded = false }: Args) {
  const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { retry: false } } }));
  const files = <StepFiles run={HANDED_BY.run} step={step} />;
  return (
    <QueryClientProvider client={client}>
      <div style={{ width, maxWidth: '100%', padding: 16 }} data-place>
        {folded ? (
          <Fold name="unnamed" title={`${step.products?.count} files it did not name`}>
            {files}
          </Fold>
        ) : (
          files
        )}
      </div>
    </QueryClientProvider>
  );
}

const meta: Meta<Args> = {
  title: 'Run/StepFiles',
  tags: ['network'],
  args: { step: leaving(PAGED), width: 960 },
  parameters: { at: `/?bar=${barValue({ kind: 'run', run: HANDED_BY.run })}`, msw: [answers(PAGED)] },
  render: (args) => <Column {...args} />,
};
export default meta;

type Story = StoryObj<Args>;

/** The names of the files drawn. */
const drawn = (canvasElement: HTMLElement) => canvasElement.querySelectorAll('[data-artifact]').length;

/** That nothing in the column is wider than it. */
const fits = async (canvasElement: HTMLElement) => {
  const place = canvasElement.querySelector<HTMLElement>('[data-place]')!;
  await expect(place.scrollWidth).toBeLessThanOrEqual(place.clientWidth);
};

/** A page of files, three of them gone, and more to read. */
export const More: Story = {
  play: async ({ canvasElement }) => {
    await waitFor(() =>
      expect(canvasElement.querySelector('[data-files-totals]')).toHaveTextContent(`${TOTALS.count} files · 402.6 KB · 3 gone`),
    );
    await expect(drawn(canvasElement)).toBe(FIRST.length);
    await expect(canvasElement.querySelector('[data-artifact="removed"]')).toHaveTextContent('Removed · 3.4 MB');
    await expect(within(canvasElement).getByRole('button', { name: 'Show more' })).toBeVisible();
    await fits(canvasElement);
    atRest();
  },
};

/** The same in a phone's column. */
export const MoreNarrow: Story = { ...More, args: { width: 360 } };

/** Every file on one page and none gone: no Show more, and nothing said of gone. */
export const Whole: Story = {
  args: { step: leaving(WHOLE) },
  parameters: { msw: [answers(WHOLE)] },
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(canvasElement.querySelector('[data-files-totals]')).toHaveTextContent(/^6 files · 254\.0 KB$/));
    await expect(within(canvasElement).queryByRole('button')).toBeNull();
    await fits(canvasElement);
    atRest();
  },
};

/** The same in a phone's column. */
export const WholeNarrow: Story = { ...Whole, args: { step: leaving(WHOLE), width: 360 } };

const ASKED: string[] = [];

/** Closed, its files are not asked; opened they are, and Show more brings the rest in under them, each file once. */
export const OpenedThenMore: Story = {
  args: { folded: true },
  parameters: { msw: [answers(PAGED, ASKED)] },
  play: async ({ canvasElement, userEvent }) => {
    ASKED.length = 0;
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: /it did not name/i }));
    await expect(ASKED.length).toBeLessThanOrEqual(1);
    await userEvent.click(await canvas.findByRole('button', { name: 'Show more' }));
    await waitFor(() => expect(drawn(canvasElement)).toBe(TOTALS.count));
    await expect(ASKED).toEqual(['', NEXT]);
    await expect(canvasElement.querySelectorAll('[data-files-page]')).toHaveLength(2);
    await expect(canvas.queryByRole('button', { name: 'Show more' })).toBeNull();
    atRest();
  },
};

/** A page that held only files the closeout named is read past with no press, to those it did not. */
export const ReadsOn: Story = {
  args: { step: { ...leaving(PAGED), closeout: { artifacts: FIRST } } as unknown as StepView },
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(drawn(canvasElement)).toBe(REST.length));
    await expect(within(canvasElement).queryByRole('button', { name: 'Show more' })).toBeNull();
    atRest();
  },
};

const AGAIN: string[] = [];

/** The step's files, and a button that has the step write one more. */
function Writing({ step, width }: Args) {
  const [written, setWritten] = useState(0);
  const count = TOTALS.count + written;
  return (
    <>
      <Button variant="outlined" onPress={() => setWritten(written + 1)}>
        Write a file
      </Button>
      <Column width={width} step={{ ...step, products: { ...TOTALS, count, deeper: false, error: null } }} />
    </>
  );
}

/** Two pages open as the step writes a file: both are read again, and neither closes. */
export const WrittenWhileOpen: Story = {
  parameters: { msw: [answers(PAGED, AGAIN)] },
  render: (args) => <Writing {...args} />,
  play: async ({ canvasElement, userEvent }) => {
    AGAIN.length = 0;
    const canvas = within(canvasElement);
    await userEvent.click(await canvas.findByRole('button', { name: 'Show more' }));
    await waitFor(() => expect(drawn(canvasElement)).toBe(TOTALS.count));
    const before = AGAIN.length;
    await userEvent.click(canvas.getByRole('button', { name: 'Write a file' }));
    await waitFor(() => expect(AGAIN.slice(before)).toEqual(['', NEXT]));
    await expect(drawn(canvasElement)).toBe(TOTALS.count);
    atRest();
  },
};

/** A read the api refuses: said in place of the files. */
export const Unread: Story = {
  parameters: {
    msw: [http.get('/api/runs/:run/steps/:step', () => HttpResponse.json(refusal(500, 'the folder could not be read'), { status: 500 }))],
  },
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(canvasElement.querySelector('[data-step-files]')).toHaveTextContent(/Could not read its files/));
    await fits(canvasElement);
  },
};

/** A folder the api could not read as the run was: its own words. */
export const UnreadNarrow: Story = {
  args: { step: leaving({ ...WHOLE, count: 0 }, 'Its files could not be read (EACCES: permission denied).'), width: 360 },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-files-unread]')).toHaveTextContent('EACCES');
    await fits(canvasElement);
  },
};
