import { QueryClientProvider, useQuery } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { http, HttpResponse } from 'msw';
import type { BareWrite, Wall } from 'objects';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { CutFrame } from '@/components/look';
import { wallQuery } from '@/lib/api/wall';
import { seeded } from '../../../.storybook/fixtures/proposals';
import { refusal } from '../../../.storybook/fixtures/refusal';
import { BARE, MISSING, WALLED, WALLED_WITH_A_WORD } from '../../../.storybook/fixtures/wall';
import { settled } from '../../../.storybook/play';
import { WallRow } from './WallRow';

/** What a story draws: the wall as it is read first, in a box as wide as `width`. */
type Args = { wall: Wall; width: number };

/** The writes the api was sent, in order: each its method, and its body where it has one. */
const sent: { method: string; body?: BareWrite }[] = [];

/** The row over the board's own read of the wall, so what a write answers is drawn. */
function Read() {
  const wall = useQuery(wallQuery).data;
  return wall && <WallRow wall={wall} />;
}

/** The api's two writes, each kept and answered as the machine without bubblewrap reads after it. */
const writes = [
  http.put('/api/wall/bare', async ({ request }) => {
    const body = (await request.json()) as BareWrite;
    sent.push({ method: 'PUT', body });
    return HttpResponse.json({ ...MISSING, bare: { at: '2025-11-16T14:05:00.000Z', by: 'ada', ...body } } satisfies Wall);
  }),
  http.delete('/api/wall/bare', () => {
    sent.push({ method: 'DELETE' });
    return HttpResponse.json(MISSING);
  }),
];

/**
 * The machine's wall in Setup's list, a story a word and a story a press: its commands, the person's switch, what is asked before
 * sessions run bare, and the api's refusal.
 */
const meta: Meta<Args> = {
  tags: ['network'],
  title: 'Store/WallRow',
  args: { wall: MISSING, width: 760 },
  parameters: { msw: writes },
  beforeEach: () => {
    sent.length = 0;
  },
  render: ({ wall, width }) => (
    <QueryClientProvider client={seeded([[wallQuery.queryKey, wall]])}>
      <div data-box style={{ width }}>
        <CutFrame size={12}>
          <ul style={{ padding: '0 16px' }}>
            <Read />
          </ul>
        </CutFrame>
      </div>
    </QueryClientProvider>
  ),
};
export default meta;

type Story = StoryObj<Args>;

/** The person's switch in `root`. */
const switchOf = (root: HTMLElement) => within(root).getByRole('switch', { name: 'Allow bare' });

/** The commands `root` shows. */
const commandsOf = (root: HTMLElement) => [...root.querySelectorAll('[data-copy-text]')].map((one) => one.getAttribute('data-copy-text'));

/** The ask, once the press on the switch opened it. */
const askOf = (root: HTMLElement) => within(root).findByRole('form', { name: 'Allow bare' });

/** The machine walls its sessions: the word alone, no command and no switch. */
export const Walled: Story = {
  args: { wall: WALLED },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-piece-word]')).toHaveTextContent('Walled');
    await expect(commandsOf(canvasElement)).toEqual([]);
    await expect(within(canvasElement).queryByRole('switch')).toBeNull();
  },
};

/** The machine walls its sessions and a word still stands: the switch is on, to take it back. */
export const WalledWithAStandingWord: Story = {
  args: { wall: WALLED_WITH_A_WORD },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-piece-word]')).toHaveTextContent('Walled');
    await expect(commandsOf(canvasElement)).toEqual([]);
    await expect(switchOf(canvasElement)).toBeChecked();
  },
};

/** The machine cannot wall: each command the api answers, and the switch off. */
export const Missing: Story = {
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-piece-word]')).toHaveTextContent('Missing');
    await expect(commandsOf(canvasElement)).toEqual(MISSING.fixes.map((fix) => fix.command));
    await expect(switchOf(canvasElement)).not.toBeChecked();
  },
};

/** The machine cannot wall and no command mends it: what it lacks, and the switch. */
export const MissingWithNoCommand: Story = {
  args: { wall: { ...MISSING, message: 'this kernel has no user namespaces', fixes: [] } },
  play: async ({ canvasElement }) => {
    await expect(commandsOf(canvasElement)).toEqual([]);
    await expect(switchOf(canvasElement)).not.toBeChecked();
  },
};

/** Sessions run bare: who allowed it is said, each command stays, and a press on the switch takes the word back. */
export const Bare: Story = {
  args: { wall: BARE },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-piece-word]')).toHaveTextContent('Bare');
    await expect(canvasElement.querySelector('[data-wall-allowed]')).toHaveTextContent(/^Allowed by ada .+: no root on this machine$/);
    await expect(commandsOf(canvasElement)).toEqual(BARE.fixes.map((fix) => fix.command));
    await expect(switchOf(canvasElement)).toBeChecked();
  },
};

/** The word taken back: one press sends it, and the row reads Missing with the focus still on the switch. */
export const TakenBack: Story = {
  args: { wall: BARE },
  play: async ({ canvasElement }) => {
    await userEvent.click(switchOf(canvasElement));
    await waitFor(() => expect(canvasElement.querySelector('[data-piece-word]')).toHaveTextContent('Missing'));
    await expect(sent).toEqual([{ method: 'DELETE' }]);
    await waitFor(() => expect(switchOf(canvasElement)).toHaveFocus());
    await settled(canvasElement);
  },
};

/** A press on the switch sends nothing: it opens what is asked first, the focus on its field. */
export const Asking: Story = {
  play: async ({ canvasElement }) => {
    await userEvent.click(switchOf(canvasElement));
    const ask = await askOf(canvasElement);
    await expect(within(ask).getByRole('textbox', { name: 'Why (optional)' })).toHaveFocus();
    await expect(switchOf(canvasElement)).not.toBeChecked();
    await expect(sent).toEqual([]);
    await settled(canvasElement);
  },
};

/** Cancel, Escape and a second press each close the ask and send nothing, the focus back on the switch. */
export const Cancelled: Story = {
  play: async ({ canvasElement }) => {
    const closes = [
      async (ask: HTMLElement) => userEvent.click(within(ask).getByRole('button', { name: 'Cancel' })),
      async () => userEvent.keyboard('{Escape}'),
      async () => userEvent.click(switchOf(canvasElement)),
    ];
    for (const close of closes) {
      await userEvent.click(switchOf(canvasElement));
      await close(await askOf(canvasElement));
      await expect(switchOf(canvasElement)).toHaveFocus();
      await waitFor(() => expect(canvasElement.querySelector('[data-wall-ask]')).toBeNull());
    }
    await expect(sent).toEqual([]);
    await settled(canvasElement);
  },
};

/** Allow sends the why as typed, the ask closes and the row reads Bare, the focus on the switch. */
export const Allowed: Story = {
  play: async ({ canvasElement }) => {
    await userEvent.click(switchOf(canvasElement));
    const ask = await askOf(canvasElement);
    await userEvent.type(within(ask).getByRole('textbox'), 'no root here');
    await userEvent.click(within(ask).getByRole('button', { name: 'Allow' }));
    await waitFor(() => expect(canvasElement.querySelector('[data-piece-word]')).toHaveTextContent('Bare'));
    await expect(sent).toEqual([{ method: 'PUT', body: { why: 'no root here' } }]);
    await waitFor(() => expect(switchOf(canvasElement)).toHaveFocus());
    await waitFor(() => expect(canvasElement.querySelector('[data-wall-ask]')).toBeNull());
    await settled(canvasElement);
  },
};

/** Allow with no why sends none, not an empty one. */
export const AllowedWithNoWhy: Story = {
  play: async ({ canvasElement }) => {
    await userEvent.click(switchOf(canvasElement));
    await userEvent.click(within(await askOf(canvasElement)).getByRole('button', { name: 'Allow' }));
    await waitFor(() => expect(sent).toEqual([{ method: 'PUT', body: {} }]));
    await waitFor(() => expect(canvasElement.querySelector('[data-wall-ask]')).toBeNull());
    await settled(canvasElement);
  },
};

/** The api refuses: its words in an alert, the switch still off and the ask still open. */
export const Refused: Story = {
  parameters: {
    msw: [
      http.put('/api/wall/bare', () =>
        HttpResponse.json(refusal(403, 'only a person allows bare: ask yours to type nemia bare allow', 'PersonOnly'), { status: 403 }),
      ),
    ],
  },
  play: async ({ canvasElement }) => {
    await userEvent.click(switchOf(canvasElement));
    await userEvent.click(within(await askOf(canvasElement)).getByRole('button', { name: 'Allow' }));
    const alert = await waitFor(() => {
      const said = within(canvasElement).queryAllByRole('alert');
      return said.find((one) => one.hasAttribute('data-wall-refused')) ?? Promise.reject(new Error('no refusal is said'));
    });
    await expect(alert).toHaveTextContent('Not changed: only a person allows bare');
    await expect(switchOf(canvasElement)).not.toBeChecked();
    await expect(canvasElement.querySelector('[data-wall-ask]')).not.toBeNull();
    await waitFor(() => expect(switchOf(canvasElement)).toHaveFocus());
    await settled(canvasElement);
  },
};

/** The ask open in a phone's width: the commands wrap and nothing runs past the box. */
export const Narrow: Story = {
  args: { width: 360 },
  play: async ({ canvasElement }) => {
    await userEvent.click(switchOf(canvasElement));
    await askOf(canvasElement);
    const box = canvasElement.querySelector('[data-box]')!;
    const edge = box.getBoundingClientRect().right;
    await expect(box.scrollWidth).toBeLessThanOrEqual(box.clientWidth);
    for (const one of box.querySelectorAll('p, code, button, label, input'))
      await expect(one.getBoundingClientRect().right).toBeLessThanOrEqual(edge);
    await settled(canvasElement);
  },
};
