import { useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { http, HttpResponse } from 'msw';
import type { FactoryDeletion } from 'objects';
import { phone } from 'ui/stories/phone';
import { grown, settled } from 'ui/stories/play';
import { factoryDeletionQuery } from '@/lib/api/factories';
import { FACTORY } from '../../../.storybook/fixtures/proposals';
import { REMOVED, REMOVING, STOPPED } from '../../../.storybook/fixtures/deletions';
import { listOf, TARGET_RUNS } from '../../../.storybook/fixtures/runs';
import { storageAnswer } from '../../../.storybook/fixtures/settings';
import { DeleteFactory, GoneFactory } from './DeleteFactory';

/** The queries the deletes of a story were sent with. */
const sent: string[] = [];

/** The api with what the factory holds, the runs `open` not finished, and its delete, which stays under way once asked. */
const api = (open: Parameters<typeof listOf>[0] = []) => [
  http.get('/api/namespaces/:namespace/runs', () => HttpResponse.json(listOf(open, { waiting: 0, inFlight: open.length, finished: 0 }))),
  http.get('/api/factories/:name/deletion', () => HttpResponse.json(REMOVING)),
  http.delete('/api/factories/:name', ({ request }) => {
    sent.push(new URL(request.url).searchParams.toString());
    return HttpResponse.json(REMOVING);
  }),
  storageAnswer,
];

/** The card in a column of the page's, the delete `deletion` known where one is; the page of a factory gone where it is `gone`. */
function OnSettings({ deletion, gone }: { deletion: FactoryDeletion | null; gone: boolean }) {
  const [client] = useState(() => {
    const cache = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
    if (deletion !== null) cache.setQueryData(factoryDeletionQuery(FACTORY).queryKey, deletion);
    return cache;
  });
  return (
    <QueryClientProvider client={client}>
      <div className="@container/page min-h-[43rem] max-w-xl">
        {gone ? <GoneFactory name={FACTORY} /> : <DeleteFactory factory={{ name: FACTORY, default: false, deleting: deletion !== null }} />}
      </div>
    </QueryClientProvider>
  );
}

/**
 * The delete of a factory, drawn on its card: the question it grows into, its runs in the way, how far it is, and what the page says
 * once it is over. Pictured under reduced motion, so each is drawn at rest; Storybook shows the surface grow out of the press and fold
 * back into it, once. Its counts do not move.
 */
const meta: Meta<typeof OnSettings> = {
  title: 'Factory/DeleteFactory',
  component: OnSettings,
  tags: ['network', 'overlay'],
  args: { deletion: null, gone: false },
  parameters: { msw: api() },
  beforeEach: () => {
    sent.length = 0;
  },
};
export default meta;

type Story = StoryObj<typeof OnSettings>;

/** Presses `press` and answers the surface it grew into. */
const open = async (root: HTMLElement, press: string) => {
  await userEvent.click(await within(root).findByRole('button', { name: press }));
  return grown(`Delete ${FACTORY}`);
};

/** The surface stands inside the window, and nothing in it is cut sideways. */
const fits = async (surface: HTMLElement) => {
  const box = surface.getBoundingClientRect();
  await expect(box.left).toBeGreaterThanOrEqual(0);
  await expect(box.right).toBeLessThanOrEqual(window.innerWidth);
  const body = surface.querySelector<HTMLElement>('[data-slot="grow-surface-body"]')!;
  await expect(body.scrollWidth).toBe(body.clientWidth);
};

/** Asked with every run finished: the files kept unless Remove is pressed, Cancel, then Delete last. */
const asked = async (canvasElement: HTMLElement) => {
  const surface = await open(canvasElement, 'Delete…');
  await waitFor(() => expect(surface).toHaveTextContent('412 files · 700.0 MB'));
  await fits(surface);
  await expect(within(surface).getByRole('radio', { name: /^Keep/ })).toBeChecked();
  await expect(
    within(surface)
      .getAllByRole('button')
      .map((button) => button.textContent),
  ).toEqual(['Cancel', 'Delete']);
  return surface;
};

/** Asked; Escape folds it, the focus back on its press. */
export const Asking: Story = {
  play: async ({ canvasElement }) => {
    const surface = await asked(canvasElement);
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(surface).not.toBeInTheDocument());
    await expect(within(canvasElement).getByRole('button', { name: 'Delete…' })).toHaveFocus();
    await asked(canvasElement);
    await expect(sent).toEqual([]);
  },
};

/** The same in a phone's window: the choices stack. */
export const AskingNarrow: Story = {
  beforeEach: phone,
  play: async ({ canvasElement }) => {
    await asked(canvasElement);
  },
};

/** Two runs not finished, named: Delete waits for the box that cancels them. */
const unfinished = async (canvasElement: HTMLElement) => {
  const surface = await open(canvasElement, 'Delete…');
  await waitFor(() => expect(surface.querySelector('[data-delete-unfinished="2"]')).toHaveTextContent(TARGET_RUNS.lgll.metadata.name));
  await waitFor(() => expect(surface).toHaveTextContent('412 files · 700.0 MB'));
  await fits(surface);
  await expect(within(surface).getByRole('button', { name: 'Delete' })).toBeDisabled();
  return surface;
};

/** Runs not finished, in a phone's window: their long names break. */
export const UnfinishedNarrow: Story = {
  parameters: { msw: api([TARGET_RUNS.lgll, TARGET_RUNS['1sw7']]) },
  beforeEach: phone,
  play: async ({ canvasElement }) => {
    await unfinished(canvasElement);
  },
};

/** Runs not finished, cancelled first and the files removed: the api is told both, and the surface says how far it is. */
export const Unfinished: Story = {
  parameters: { msw: api([TARGET_RUNS.lgll, TARGET_RUNS['1sw7']]) },
  play: async ({ canvasElement }) => {
    const surface = await unfinished(canvasElement);
    await userEvent.click(within(surface).getByRole('checkbox', { name: 'Cancel them first' }));
    await userEvent.click(within(surface).getByRole('radio', { name: /^Remove/ }));
    await userEvent.click(within(surface).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(sent).toEqual(['products=delete&cancelRuns=true']));
    await waitFor(() => expect(surface.querySelector('[data-delete-progress="2"]')).not.toBeNull());
  },
};

/** Under way when the page opens, in a phone's window: how many runs are left, and the one it waits on with why. */
export const RemovingNarrow: Story = {
  args: { deletion: REMOVING },
  beforeEach: phone,
  play: async ({ canvasElement }) => {
    const surface = await open(canvasElement, 'Deleting…');
    await fits(surface);
    await expect(surface.querySelector('[data-delete-waits]')).toHaveTextContent('k2p4');
  },
};

/** Stopped on a file it cannot remove, no run left: the surface says why, and that it tries again. */
export const Stopped: Story = {
  args: { deletion: STOPPED },
  parameters: { msw: [http.get('/api/factories/:name/deletion', () => HttpResponse.json(STOPPED)), ...api()] },
  play: async ({ canvasElement }) => {
    const surface = await open(canvasElement, 'Deleting…');
    await fits(surface);
    await expect(surface.querySelector('[data-delete-stopped]')).toHaveTextContent('order-totals.png');
  },
};

/** The same in a phone's window: the path breaks, and nothing is cut. */
export const StoppedNarrow: Story = { ...Stopped, beforeEach: phone };

/** Refused, a run having started since: the question stays, with the api's words. */
export const Refused: Story = {
  parameters: {
    msw: [
      http.delete('/api/factories/:name', () =>
        HttpResponse.json(
          {
            kind: 'Status',
            apiVersion: 'nemia/v1',
            status: 'Failure',
            code: 409,
            reason: 'Conflict',
            message: `the factory ${FACTORY} has 1 run not finished: mend-the-press-k2p4.`,
          },
          { status: 409 },
        ),
      ),
      ...api(),
    ],
  },
  play: async ({ canvasElement }) => {
    const surface = await asked(canvasElement);
    await userEvent.click(within(surface).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(surface.querySelector('[data-delete-refused]')).toHaveTextContent('mend-the-press-k2p4'));
  },
};

/** Over, on the page it had: the runs gone, the files kept and where they are listed, and the transcripts left with their folder. */
export const Deleted: Story = {
  tags: ['!overlay'],
  args: { deletion: REMOVED, gone: true },
  play: async ({ canvasElement }) => {
    const said = canvasElement.querySelector<HTMLElement>('[data-factory-deleted]')!;
    for (const word of ['12 runs', '412 files', 'default', '~/sessions/work-mill']) await expect(said).toHaveTextContent(word);
    await expect(within(said).getByRole('link', { name: /412 files/ })).toHaveAttribute('href', `/files?from=${FACTORY}`);
    await expect(said).not.toHaveTextContent('nemia get');
    await settled(canvasElement);
  },
};

/** The same in a phone's window: the paths break, and nothing is cut. */
export const DeletedNarrow: Story = {
  ...Deleted,
  beforeEach: phone,
};
