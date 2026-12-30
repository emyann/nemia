import type { Meta, StoryObj } from '@storybook/react-vite';
import { http, HttpResponse } from 'msw';
import { expect, waitFor } from 'storybook/test';
import type { RunSaid } from 'objects';
import type { RunDetail } from '@/lib/runView';
import { TARGET_RUNS } from '../../../../.storybook/fixtures/runs';
import { CODES, PLAN, runOf, stepOf, tryOf } from '../../../../.storybook/fixtures/steps';
import { signedIn } from '../../../../.storybook/gateRole';
import { fitsColumn, sessionColumn } from '../../../../.storybook/sessionColumn';

/** A try of the step to come, nothing of it filed. */
const toCome = (n: number) => ({ ...tryOf(n, CODES.come, false, null), taskId: null });

/** A step not filed yet, its first try to come, with nothing said to it. */
const NOT_FILED = stepOf(CODES.come, [toCome(1)]);

/** Words kept for it, as a read of the run serves them: the viewer's, another person's and an agent's. */
const KEPT_READ = runOf({
  ...NOT_FILED,
  said: [
    {
      at: '2026-10-12T17:00:00.000Z',
      attempt: 1,
      text: 'Keep the old address working for one release.',
      after: null,
      ahead: true,
      by: 'owner, on laptop',
      actor: { kind: 'user', user: 'owner', token: 'laptop' },
    },
    {
      at: '2026-10-12T17:01:00.000Z',
      attempt: 1,
      text: 'The agent ann writes, not the person: The header is mine, I will move it.',
      after: null,
      ahead: true,
      by: 'ann',
      actor: { kind: 'user', user: 'ann' },
      from: { kind: 'agent', name: 'ann' },
      words: 'The header is mine, I will move it.',
    },
    {
      at: '2026-10-12T17:02:00.000Z',
      attempt: 1,
      text: 'The agent operator writes, not the person: The kit already has the column.',
      after: null,
      ahead: true,
      by: 'operator',
      actor: { kind: 'agent', agent: 'operator' },
      from: { kind: 'agent', name: 'operator' },
      words: 'The kit already has the column.',
    },
  ],
});

/** A step sent back, its next try not filed yet. */
const BETWEEN = runOf(stepOf(CODES.come, [tryOf(1, CODES.refused, true, PLAN, false), toCome(2)]));

/** How many words the story sent. */
let sent = 0;

/** The api's answers to words sent for a step not filed: kept, each a minute after the last. */
const keeps = [
  http.get('/api/runs/:name', () => HttpResponse.json(TARGET_RUNS['1sw7'])),
  http.post('/api/namespaces/:namespace/runs/r-1/steps/design/say', async ({ request }) => {
    const { text } = (await request.json()) as { text: string };
    const at = new Date(Date.UTC(2026, 9, 12, 17, sent++)).toISOString();
    return HttpResponse.json({ at, attempt: 1, text, after: null, kept: true, try: 1, taskId: null } satisfies RunSaid, { status: 202 });
  }),
];

/**
 * The session's page of a step not filed yet: words sent to it, and read back, each at a wide width and at a phone's; and one between two
 * tries, which takes none.
 */
const meta: Meta<{ run: RunDetail }> = { title: 'Run/SessionNotFiled', render: sessionColumn(1152) };
export default meta;

type Story = StoryObj<typeof meta>;

/** Not filed yet: words sent are taken, the box empties, and they rise in once as the viewer's, kept until the step starts. */
export const Sending: Story = {
  tags: ['network'],
  args: { run: runOf(NOT_FILED) },
  parameters: { msw: keeps },
  beforeEach: () => {
    sent = 0;
  },
  play: async ({ canvasElement, canvas, userEvent }) => {
    await waitFor(() => expect(canvas.getByText('Not filed yet.')).toBeVisible());
    const box = canvas.getByRole('textbox', { name: 'Message' });
    await userEvent.type(box, 'Keep the old address working for one release, then drop it with its redirect.{Enter}');
    await waitFor(() => expect(canvas.getByText(/You said, kept until it starts/)).toBeVisible());
    await expect(canvasElement.querySelector('[data-session-arriving]')).toHaveTextContent('Keep the old address');
    await waitFor(() => expect(box, 'the box is ready for more').toHaveValue(''));
    await expect(canvasElement.querySelector('[data-band]')).toBeNull();
    await fitsColumn(canvasElement);
  },
};

/** The same on a phone. */
export const SendingNarrow: Story = { ...Sending, args: { run: runOf(NOT_FILED) }, render: sessionColumn(360) };

/** Not filed, read again: the words kept for it are still there, each under who said it, and none of them moves. */
export const ReadBack: Story = {
  tags: ['network'],
  args: { run: KEPT_READ },
  parameters: { msw: [http.get('/api/selfsubjectreview', () => HttpResponse.json(signedIn('owner')))] },
  play: async ({ canvasElement, canvas }) => {
    await waitFor(() => expect(canvas.getByText(/ann said, kept until it starts/)).toBeVisible());
    await expect(canvas.getByText(/You said, kept until it starts/)).toBeVisible();
    await expect(canvas.getByText(/operator · agent, kept until it starts/)).toBeVisible();
    await expect(canvas.getByText('The header is mine, I will move it.')).toBeVisible();
    await expect(canvasElement.querySelector('[data-session-arriving]')).toBeNull();
    await expect(canvas.getByRole('textbox', { name: 'Message' })).toBeVisible();
    await fitsColumn(canvasElement);
  },
};

/** The same on a phone. */
export const ReadBackNarrow: Story = { ...ReadBack, args: { run: KEPT_READ }, render: sessionColumn(360) };

/** Between two tries, the next not filed: no box, since that try is handed no words, and the band says so. */
export const BetweenTries: Story = {
  args: { run: BETWEEN },
  play: async ({ canvasElement, canvas }) => {
    await expect(canvasElement.querySelector('[data-band="stopped"]')).toHaveTextContent('between two tries');
    await expect(canvas.queryByRole('textbox')).toBeNull();
    await fitsColumn(canvasElement);
  },
};
