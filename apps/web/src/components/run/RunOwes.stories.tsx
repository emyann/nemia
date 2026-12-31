import type { Meta, StoryObj } from '@storybook/react-vite';
import { QueryClientProvider } from '@tanstack/react-query';
import { http, HttpResponse } from 'msw';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import type { RunDetail } from '@/lib/runView';
import {
  DUE_LATER,
  FOLDER_LATER,
  LATE,
  LATE_FAILED,
  owesClient,
  SETUP_FAILED,
  THREE_LATE,
  UNHELD,
  UNSAVED,
} from '../../../.storybook/fixtures/owes';
import { MERGED } from '../../../.storybook/fixtures/runPage';
import { refusal } from '../../../.storybook/fixtures/refusal';
import { settled } from 'ui/stories/play';
import { RunOwes } from './RunOwes';

/** The two widths each state is drawn at: a narrow column and a wide window. */
const WIDTHS = [360, 1280];

/** What the api was asked, each skip by its duty and its answer. */
const asked: Array<{ duty: string; body: unknown }> = [];

/** The api taking a skip. */
const SKIPS = http.put('/api/namespaces/:namespace/runs/:name/conditions/:condition', async ({ params, request }) => {
  const duty = String(params.condition);
  asked.push({ duty, body: await request.json() });
  return HttpResponse.json({ duty: { name: duty, phase: 'teardown', try: 1, state: 'done', reason: null } });
});

/** What a run still owes, a story a state, each at a narrow column and at a wide window. */
const meta: Meta<{ run: RunDetail }> = {
  title: 'Run/RunOwes',
  beforeEach: () => {
    asked.length = 0;
  },
  render: ({ run }) => (
    <QueryClientProvider client={owesClient()}>
      <div className="space-y-6">
        {WIDTHS.map((width) => (
          <div key={width} data-width={width} style={{ width, maxWidth: '100%', containerType: 'inline-size', containerName: 'page' }}>
            <RunOwes run={run} onEmptied={() => undefined} />
          </div>
        ))}
      </div>
    </QueryClientProvider>
  ),
};
export default meta;
type Story = StoryObj<typeof meta>;

/** The boxes of the story, one a width, each checked to hold its rows with nothing past its edge. */
const boxesOf = async (canvas: HTMLElement) => {
  const boxes = await waitFor(async () => {
    const drawn = [...canvas.querySelectorAll<HTMLElement>('[data-run-owes]')];
    await expect(drawn).toHaveLength(WIDTHS.length);
    return drawn;
  });
  for (const box of boxes) await expect(box.scrollWidth).toBeLessThanOrEqual(box.clientWidth);
  return boxes;
};

/** A setup that failed: the run waits on it, and why. */
export const WaitingOnSetup: Story = {
  args: { run: SETUP_FAILED },
  play: async ({ canvasElement }) => {
    for (const box of await boxesOf(canvasElement)) {
      await expect(within(box).getByRole('heading', { name: 'Setup' })).toBeVisible();
      await expect(box.querySelector('[data-owes-message]')).toHaveTextContent('no space left on device');
      await expect(within(box).queryByRole('button')).toBeNull();
    }
  },
};

/** An ended run whose worktree goes at an instant to come. */
export const Due: Story = {
  args: { run: DUE_LATER },
  play: async ({ canvasElement }) => {
    for (const box of await boxesOf(canvasElement)) await expect(within(box).getByText('Goes 18 Nov 5:30 PM')).toBeVisible();
  },
};

/** An ended folder run whose work folder goes at an instant to come. */
export const FolderDue: Story = {
  args: { run: FOLDER_LATER },
  play: async ({ canvasElement }) => {
    for (const box of await boxesOf(canvasElement)) {
      await expect(within(box).getByText('work folder')).toBeVisible();
      await expect(within(box).getByText('Goes 18 Nov 5:30 PM')).toBeVisible();
    }
  },
};

/** An ended run whose worktree is kept, its work on no branch. */
export const KeptUnsaved: Story = {
  args: { run: UNSAVED },
  play: async ({ canvasElement }) => {
    for (const box of await boxesOf(canvasElement)) await expect(box.querySelector('[data-owes-message]')).toBeVisible();
  },
};

/** A late duty: its program, which is down, and Skip. */
export const LateDuty: Story = {
  args: { run: LATE },
  play: async ({ canvasElement }) => {
    for (const box of await boxesOf(canvasElement)) {
      await expect(box.querySelector('[data-program-phase]')).toHaveTextContent('Down');
      await expect(within(box).getByRole('button', { name: 'Skip preview-gone…' })).toBeEnabled();
      await expect(box.querySelector('[data-owes-message]')).toBeNull();
    }
  },
};

/** A late duty whose program answered that it failed: still late, and under it the program's reason alone, without the command. */
export const LateFailed: Story = {
  args: { run: LATE_FAILED },
  play: async ({ canvasElement }) => {
    for (const box of await boxesOf(canvasElement)) {
      await expect(within(box).getByText('Late')).toBeVisible();
      await expect(box.querySelector('[data-owes-message]')?.textContent).toBe('the preview host refused the connection');
      await expect(within(box).getByRole('button', { name: 'Skip preview-gone…' })).toBeEnabled();
    }
  },
};

/** A duty no program takes any more: Skip all the same. */
export const NoProgram: Story = {
  args: { run: UNHELD },
  play: async ({ canvasElement }) => {
    for (const box of await boxesOf(canvasElement)) {
      await expect(box.querySelector('[data-owes-program]')).toBeNull();
      await expect(within(box).getByRole('button', { name: 'Skip preview-gone…' })).toBeEnabled();
    }
  },
};

/** A run that owes nothing: no box. */
export const OwesNothing: Story = {
  args: { run: MERGED },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-run-owes]')).toBeNull();
  },
};

/**
 * Skip pressed: the row asks before it acts, its question holding the focus, and Keep it gives the focus back. Its Skip, pressed for
 * real, is how the row leaves moving and still (`test/e2e/motion.test.ts`).
 */
export const Asking: Story = {
  tags: ['network'],
  args: { run: THREE_LATE },
  parameters: { msw: [SKIPS] },
  play: async ({ canvasElement }) => {
    const [first] = await boxesOf(canvasElement);
    await userEvent.click(within(first).getByRole('button', { name: 'Skip preview-gone…' }));
    await userEvent.click(within(first).getByRole('button', { name: 'Keep it' }));
    await waitFor(() => expect(within(first).getByRole('button', { name: 'Skip preview-gone…' })).toHaveFocus());
    for (const box of await boxesOf(canvasElement)) {
      await userEvent.click(within(box).getByRole('button', { name: 'Skip preview-gone…' }));
      await waitFor(() => expect(within(box).getByRole('group', { name: 'Skip preview-gone?' })).toHaveFocus());
    }
    await settled(canvasElement);
    await boxesOf(canvasElement);
  },
};

/** Presses Skip on the duty `name` of the box `box`, and Skip again where it asks. */
const skip = async (box: HTMLElement, name: string) => {
  await userEvent.click(within(box).getByRole('button', { name: `Skip ${name}…` }));
  await userEvent.click(within(box).getByRole('button', { name: 'Skip' }));
};

/** The middle of three duties skipped: its row leaves, the two others stay, and the focus is on the next Skip. */
export const Skipped: Story = {
  tags: ['network'],
  args: { run: THREE_LATE },
  parameters: { msw: [SKIPS] },
  play: async ({ canvasElement }) => {
    for (const box of await boxesOf(canvasElement)) {
      await skip(box, 'database-dropped');
      await waitFor(() => expect(within(box).queryByText('database-dropped')).toBeNull());
      await expect([...box.querySelectorAll('[data-skip]')].map((one) => one.getAttribute('data-skip'))).toEqual([
        'preview-gone',
        'cache-cleared',
      ]);
      await expect(within(box).getByRole('button', { name: 'Skip cache-cleared…' })).toHaveFocus();
    }
    await expect(asked).toHaveLength(WIDTHS.length);
    await expect(asked[0]).toMatchObject({ duty: 'database-dropped', body: { status: 'True', try: 1 } });
    await settled(canvasElement);
  },
};

/** The api's words where it refuses a skip. */
const REFUSED = 'preview-gone is done already: it was answered a moment ago';

/** A skip refused: the row stays, and the api's words are said under it. */
export const SkipRefused: Story = {
  tags: ['network'],
  args: { run: LATE },
  parameters: {
    msw: [
      http.put('/api/namespaces/:namespace/runs/:name/conditions/:condition', () =>
        HttpResponse.json(refusal(409, REFUSED), { status: 409 }),
      ),
    ],
  },
  play: async ({ canvasElement }) => {
    for (const box of await boxesOf(canvasElement)) {
      await skip(box, 'preview-gone');
      await expect(await within(box).findByRole('alert')).toHaveTextContent(REFUSED);
      await expect(box.querySelectorAll('[data-owes]')).toHaveLength(1);
    }
    await settled(canvasElement);
    await boxesOf(canvasElement);
  },
};
