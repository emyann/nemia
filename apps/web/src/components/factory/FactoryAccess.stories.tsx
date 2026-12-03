import type { Meta, StoryObj } from '@storybook/react-vite';
import { http, HttpResponse } from 'msw';
import { expect, waitFor, within } from 'storybook/test';
import { FACTORY, ROWS, reads } from '../../../.storybook/fixtures/roles';
import { atRest } from '../../../.storybook/play';
import { FactoryAccess } from './FactoryAccess';

/**
 * A factory's access mode on its settings page, a story a state: at record and at refuse; a switch to refuse that lists the calls it
 * would refuse, each offered as a rule to add, and one that would refuse none. Each write the story's api took is kept, to see the
 * dry run and the switch were two requests.
 */
const meta: Meta<typeof FactoryAccess> = {
  title: 'Factory/FactoryAccess',
  component: FactoryAccess,
  args: { factory: { name: FACTORY, access: 'record' } },
  render: (args) => (
    <div style={{ width: 640 }}>
      <FactoryAccess {...args} />
    </div>
  ),
};
export default meta;

type Story = StoryObj<typeof FactoryAccess>;

/** Each write the story's api took: its query and its body. */
const taken: Array<{ dryRun: string | null; body: { mode: string } }> = [];

/** The handler of the switch: it keeps the request and answers the factory's mode with `refused` for a preview of refuse. */
const switching = (refused: unknown[]) =>
  http.put('/api/factories/:name/access', async ({ request, params }) => {
    const body = (await request.json()) as { mode: string };
    const dryRun = new URL(request.url).searchParams.get('dryRun');
    taken.push({ dryRun, body });
    return HttpResponse.json({
      factory: String(params.name),
      mode: body.mode,
      dryRun: dryRun !== null,
      refused: dryRun === null ? [] : refused,
    });
  });

/** At record, which every factory starts at: it says so, and offers the switch to refuse. */
export const Record: Story = {
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-access-mode="record"]')).not.toBeNull();
    await expect(within(canvasElement).getByRole('button', { name: 'Switch to refuse' })).toBeEnabled();
    atRest();
  },
};

/** At refuse: it says so, and a press on Switch to record writes the mode at once, no dialog between. */
export const Refuse: Story = {
  tags: ['network'],
  args: { factory: { name: FACTORY, access: 'refuse' } },
  parameters: { msw: [switching([])] },
  play: async ({ canvasElement, userEvent }) => {
    taken.length = 0;
    await expect(canvasElement.querySelector('[data-access-mode="refuse"]')).not.toBeNull();
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Switch to record' }));
    await waitFor(() => expect(taken).toEqual([{ dryRun: null, body: { mode: 'record' } }]));
  },
};

/** A switch to refuse that would refuse a call: the dialog lists it with its offer, and Refuse writes the mode after the preview. */
export const SwitchWithCalls: Story = {
  tags: ['network', 'overlay'],
  parameters: { msw: [switching([ROWS.create]), ...reads([])] },
  play: async ({ canvasElement, userEvent }) => {
    taken.length = 0;
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Switch to refuse' }));
    const dialog = await waitFor(() => {
      const found = document.querySelector<HTMLElement>('[data-access-dialog]');
      if (found === null) throw new Error('the dialog is not open');
      return found;
    });
    await waitFor(() => expect(within(dialog).getAllByText(/planner/).length).toBeGreaterThan(0));
    await expect(dialog.querySelector('[data-access-warning]')).not.toBeNull();
    await expect(taken).toEqual([{ dryRun: 'All', body: { mode: 'refuse' } }]);
    await userEvent.click(within(dialog).getByRole('button', { name: 'Refuse' }));
    await waitFor(() => expect(taken).toHaveLength(2));
    await expect(taken[1]).toEqual({ dryRun: null, body: { mode: 'refuse' } });
  },
};

/** A switch to refuse that would refuse nothing: the dialog says so, and Not now closes it with nothing written. */
export const SwitchWithNone: Story = {
  tags: ['network', 'overlay'],
  parameters: { msw: [switching([]), ...reads([])] },
  play: async ({ canvasElement, userEvent }) => {
    taken.length = 0;
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Switch to refuse' }));
    await waitFor(() => expect(document.querySelector('[data-access-none]')).not.toBeNull());
    await userEvent.click(within(document.querySelector<HTMLElement>('[data-access-dialog]')!).getByRole('button', { name: 'Not now' }));
    await waitFor(() => expect(document.querySelector('[data-access-dialog]')).toBeNull());
    await expect(taken).toHaveLength(1);
  },
};
