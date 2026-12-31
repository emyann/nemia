import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';
import { http, HttpResponse } from 'msw';
import { SnackbarRegion } from 'ui/ds';
import type { Run, RunRemoved } from 'objects';
import { TARGET_RUNS } from '../../../.storybook/fixtures/runs';
import { phone } from 'ui/stories/phone';
import { settled, snackbarShown } from 'ui/stories/play';
import { RemoveRun } from './RemoveRun';

/** The run asked about, with what it holds on the disk. */
const HOLDS = {
  ...TARGET_RUNS.x57v,
  status: {
    ...TARGET_RUNS.x57v.status,
    storage: {
      products: { count: 14, size: 2_621_440 },
      byproducts: { count: 5, size: 734_003_200, unmeasured: 0 },
      uploads: { count: 0, size: 0, unmeasured: 0 },
    },
  },
} satisfies Run;

/** The queries the removals of a story were sent with. */
const sent: string[] = [];

/** The api with the run, removed as asked: `left` its transcripts that stay, `waiting` its sessions still ending. */
const api = (left: RunRemoved['transcripts']['left'] = [], waiting = 0) => [
  http.get('/api/runs/:name', () => HttpResponse.json(HOLDS)),
  http.delete('/api/namespaces/:namespace/runs/:name', ({ params, request }) => {
    const query = new URL(request.url).searchParams;
    sent.push(query.toString());
    return HttpResponse.json({
      id: String(params.name),
      removed: true,
      engine: null,
      products: { fate: query.get('products') === 'keep' ? 'keep' : 'delete', files: 14, bytes: 2_621_440 },
      transcripts: { removed: 2, bytes: 4096, left, ...(waiting > 0 ? { waiting } : {}) },
    } satisfies RunRemoved);
  }),
];

/**
 * Remove, asked once a menu's Remove… was pressed: what goes and stays, what becomes of its files, then Cancel and Remove. Removed, the
 * frame's snackbar says so, and which transcripts stay. The popover it stands in is the menu's (`Run/RunMenu`), which rolls out of it.
 */
const meta: Meta<typeof RemoveRun> = {
  title: 'Run/RemoveRun',
  component: RemoveRun,
  tags: ['network'],
  args: { id: 'try-scribe-notes-c3d4', onClose: fn() },
  parameters: { msw: api() },
  beforeEach: () => {
    sent.length = 0;
  },
  render: (args) => (
    <div style={{ width: 400, minHeight: 420 }}>
      <RemoveRun {...args} />
      <SnackbarRegion />
    </div>
  ),
};
export default meta;

type Story = StoryObj<typeof meta>;

/** Its question is read, and nothing in it is cut sideways. */
const read = async (canvasElement: HTMLElement) => {
  const form = canvasElement.querySelector<HTMLElement>('[data-remove-run]')!;
  await waitFor(() => expect(form).toHaveTextContent('14 files · 2.5 MB'));
  await expect(form.scrollWidth).toBeLessThanOrEqual(form.clientWidth);
};

/** Asked: how many files and their size, Remove them chosen, then Cancel, which closes it, and Remove last. */
export const Asking: Story = {
  play: async ({ canvasElement, args }) => {
    await read(canvasElement);
    const page = within(canvasElement);
    await expect(page.getByRole('radio', { name: /^Remove/ })).toBeChecked();
    await expect(page.getAllByRole('button').map((button) => button.textContent)).toEqual(['Cancel', 'Remove']);
    await userEvent.click(page.getByRole('button', { name: 'Cancel' }));
    await expect(args.onClose).toHaveBeenCalled();
    await expect(sent).toEqual([]);
  },
};

/** The same in the 328 pixels its popover has in a phone's window: the choices stack and wrap. */
export const AskingNarrow: Story = {
  render: (args) => (
    <div style={{ width: 296 }}>
      <RemoveRun {...args} id="a-run-with-a-name-far-too-long-for-the-column-it-stands-in-c3d4" />
    </div>
  ),
  play: ({ canvasElement }) => read(canvasElement),
};

/** Keep pressed, then Remove: the api is told so, the question closes, and the snackbar names the run removed. */
export const Removed: Story = {
  play: async ({ canvasElement, args }) => {
    await read(canvasElement);
    const page = within(canvasElement);
    await userEvent.click(page.getByRole('radio', { name: /^Keep/ }));
    await userEvent.click(page.getByRole('button', { name: 'Remove' }));
    await waitFor(() => expect(args.onClose).toHaveBeenCalled());
    await expect(sent).toEqual(['whole=true&products=keep']);
    const said = await snackbarShown(canvasElement.ownerDocument.body);
    await expect(said).toHaveTextContent(args.id);
    await expect(within(said).queryByRole('button')).toBeNull();
  },
};

/** The question over the whole window's height, so the snackbar at its foot is in the picture. */
const whole = (args: Parameters<typeof RemoveRun>[0]) => (
  <div style={{ maxWidth: 400, minHeight: 'calc(100vh - 3rem)' }}>
    <RemoveRun {...args} />
    <SnackbarRegion />
  </div>
);

/** The snackbar `said` shows its words whole: the kit cuts what passes two lines. */
const uncut = async (said: HTMLElement) => {
  const words = said.querySelector<HTMLElement>('.line-clamp-2')!;
  await expect(words.scrollHeight).toBeLessThanOrEqual(words.clientHeight);
};

/** A transcript in the person's own folder: the snackbar says it stays until it is put away, and offers its path. */
export const LeavesATranscript: Story = {
  tags: ['overlay'],
  render: whole,
  parameters: { msw: api([{ path: '~/sessions/work-mill/5d2c.jsonl', reason: 'UsersOwn' }]) },
  play: async ({ canvasElement }) => {
    await read(canvasElement);
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Remove' }));
    const said = await snackbarShown(canvasElement.ownerDocument.body);
    await expect(sent).toEqual(['whole=true&products=delete']);
    await expect(said).toHaveTextContent('your own folder');
    await expect(within(said).getByRole('button', { name: 'Copy path' })).toBeVisible();
    await uncut(said);
    await settled(canvasElement);
  },
};

/** The same in a phone's window: its words are whole beside the press that copies the path. */
export const LeavesATranscriptNarrow: Story = { ...LeavesATranscript, beforeEach: phone };

/** Many transcripts in a phone's window, the longest the snackbar says: whole there too. */
export const LeavesManyNarrow: Story = {
  ...LeavesATranscript,
  parameters: {
    msw: api(Array.from({ length: 12 }, (_, i) => ({ path: `~/sessions/work-mill/${i}.jsonl`, reason: 'UsersOwn' as const }))),
  },
  beforeEach: phone,
  play: async ({ canvasElement }) => {
    await read(canvasElement);
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Remove' }));
    const said = await snackbarShown(canvasElement.ownerDocument.body);
    await expect(said).toHaveTextContent('12 transcripts');
    await uncut(said);
    await settled(canvasElement);
  },
};

/** Its session still ending, in a phone's window: the snackbar says its transcript may stay, and nothing in it is cut. */
export const SessionEndingNarrow: Story = {
  tags: ['overlay'],
  render: whole,
  parameters: { msw: api([], 1) },
  beforeEach: phone,
  play: async ({ canvasElement }) => {
    await read(canvasElement);
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Remove' }));
    const said = await snackbarShown(canvasElement.ownerDocument.body);
    await expect(said).toHaveTextContent('still ending');
    await uncut(said);
    await settled(canvasElement);
  },
};

/** Refused, as a run another one waits on is: the question stays, with the api's words. */
export const Refused: Story = {
  parameters: {
    msw: [
      http.delete('/api/namespaces/:namespace/runs/:name', () =>
        HttpResponse.json(
          {
            kind: 'Status',
            apiVersion: 'nemia/v1',
            status: 'Failure',
            code: 409,
            reason: 'Conflict',
            message: 'another run waits on this one: mend-the-press-k2p4. Remove that one first.',
          },
          { status: 409 },
        ),
      ),
      ...api(),
    ],
  },
  play: async ({ canvasElement, args }) => {
    await read(canvasElement);
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Remove' }));
    await waitFor(() => expect(canvasElement.querySelector('[data-remove-refused]')).toHaveTextContent('mend-the-press-k2p4'));
    await expect(args.onClose).not.toHaveBeenCalled();
  },
};
