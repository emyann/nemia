import { QueryClientProvider, useQuery } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { delay, http, HttpResponse } from 'msw';
import type { BareWrite, Wall } from 'objects';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { CutFrame } from '@/components/look';
import { wallQuery } from '@/lib/api/wall';
import { seeded } from '../../../.storybook/fixtures/proposals';
import { refusal } from '../../../.storybook/fixtures/refusal';
import { BARE, MISSING, RESTRICTED, WALLED, WALLED_WITH_A_WORD } from '../../../.storybook/fixtures/wall';
import { settled } from '../../../.storybook/play';
import { onlyWaits } from '../../../.storybook/waits';
import { WallRow } from './WallRow';

/** What a story draws: the wall as it is read first, in a box as wide as `width`, and whether the api is read again (`reads`). */
type Args = { wall: Wall; width: number; reads?: boolean };

/** The writes the api was sent, in order: each its method, and its body where it has one. */
const sent: { method: string; body?: BareWrite }[] = [];

/** The row over the board's own read of the wall, so what a write answers is drawn. */
function Read() {
  const wall = useQuery(wallQuery).data;
  return wall && <WallRow wall={wall} />;
}

/** A client seeded with `wall`, which reads the api again once a write asks it to where `reads` says so. */
const clientOf = (wall: Wall, reads: boolean) => {
  const client = seeded([[wallQuery.queryKey, wall]]);
  if (reads) client.setDefaultOptions({ queries: { retry: false, staleTime: Infinity } });
  return client;
};

/** The api's two writes, each kept and answered as the machine without bubblewrap reads after it. */
const writes = [
  http.put('/api/wall/bare', async ({ request }) => {
    const body = (await request.json()) as BareWrite;
    sent.push({ method: 'PUT', body });
    return HttpResponse.json({ ...MISSING, bare: { at: '2025-11-16T14:05:00.000Z', by: 'lee', ...body } } satisfies Wall);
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
  render: ({ wall, width, reads = false }) => (
    <QueryClientProvider client={clientOf(wall, reads)}>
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

/** What the row says of a write that failed, once it is said. */
const troubleOf = (root: HTMLElement) =>
  waitFor(() => root.querySelector<HTMLElement>('[role="alert"][data-wall-trouble]') ?? Promise.reject(new Error('no failure is said')));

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

/** Each command `root` shows, as a selection of it reads: its lines kept. */
const readsWhole = async (root: HTMLElement) => {
  await expect([...root.querySelectorAll<HTMLElement>('[data-copy-text] code')].map((one) => one.innerText)).toEqual(
    RESTRICTED.fixes.map((fix) => fix.command),
  );
};

/** A command of several lines is drawn line by line, as it is pasted. */
export const MissingWithLines: Story = {
  args: { wall: RESTRICTED },
  play: async ({ canvasElement }) => readsWhole(canvasElement),
};

/** The same at a phone's width: a long line wraps in the box. */
export const MissingWithLinesNarrow: Story = {
  args: { wall: RESTRICTED, width: 360 },
  play: async ({ canvasElement }) => {
    await readsWhole(canvasElement);
    const box = canvasElement.querySelector('[data-box]')!;
    await expect(box.scrollWidth).toBeLessThanOrEqual(box.clientWidth);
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
    await expect(canvasElement.querySelector('[data-wall-allowed]')).toHaveTextContent(/^Allowed by lee .+: no root on this machine$/);
    await expect(commandsOf(canvasElement)).toEqual(BARE.fixes.map((fix) => fix.command));
    await expect(switchOf(canvasElement)).toBeChecked();
  },
};

/**
 * A press on the switch sends nothing: it opens what is asked first, the focus on its field. Allow still out waits alone: Cancel is off,
 * the focus stays, and the switch still reads off, what the api last answered.
 */
export const Asking: Story = {
  parameters: { msw: [http.put('/api/wall/bare', () => delay('infinite'))] },
  play: async ({ canvasElement }) => {
    await userEvent.click(switchOf(canvasElement));
    const ask = await askOf(canvasElement);
    const why = within(ask).getByRole('textbox', { name: 'Why (optional)' });
    await expect(why).toHaveFocus();
    await expect(switchOf(canvasElement)).not.toBeChecked();
    await expect(sent).toEqual([]);
    await userEvent.type(why, 'no root here{Enter}');
    await onlyWaits(ask, 'Allow', ['Cancel']);
    await expect(why).toHaveFocus();
    await expect(switchOf(canvasElement)).not.toBeChecked();
    await settled(canvasElement);
  },
};

/**
 * The presses, one after another. Cancel, Escape and a second press each close the ask and send nothing; Allow with no why sends none; the
 * switch takes the word back; Allow sends the why as typed. After each the focus is on the switch.
 */
export const Allowed: Story = {
  play: async ({ canvasElement }) => {
    const reads = (word: string) => waitFor(() => expect(canvasElement.querySelector('[data-piece-word]')).toHaveTextContent(word));
    const focused = () => waitFor(() => expect(switchOf(canvasElement)).toHaveFocus());
    const folded = (name: string) => waitFor(() => expect(canvasElement.querySelector(`[data-wall-folds="${name}"]`)).toBeNull());
    const allow = async (why: string) => {
      await userEvent.click(switchOf(canvasElement));
      const ask = await askOf(canvasElement);
      if (why) await userEvent.type(within(ask).getByRole('textbox'), why);
      await userEvent.click(within(ask).getByRole('button', { name: 'Allow' }));
      await reads('Bare');
      await focused();
      await folded('ask');
    };
    const closes = [
      async (ask: HTMLElement) => userEvent.click(within(ask).getByRole('button', { name: 'Cancel' })),
      async () => userEvent.keyboard('{Escape}'),
      async () => userEvent.click(switchOf(canvasElement)),
    ];
    for (const close of closes) {
      await userEvent.click(switchOf(canvasElement));
      await close(await askOf(canvasElement));
      await focused();
      await folded('ask');
    }
    await expect(sent).toEqual([]);
    await allow('');
    await userEvent.click(switchOf(canvasElement));
    await reads('Missing');
    await focused();
    await folded('allowed');
    await allow('no root here');
    await expect(sent).toEqual([{ method: 'PUT', body: {} }, { method: 'DELETE' }, { method: 'PUT', body: { why: 'no root here' } }]);
    await settled(canvasElement);
  },
};

/** The api refuses: its words in an alert, the switch still off and the ask still open. */
export const Refused: Story = {
  parameters: {
    msw: [
      http.put('/api/wall/bare', () =>
        HttpResponse.json(refusal(403, 'only a person allows bare, never an agent', 'PersonOnly'), { status: 403 }),
      ),
    ],
  },
  play: async ({ canvasElement }) => {
    await userEvent.click(switchOf(canvasElement));
    await userEvent.click(within(await askOf(canvasElement)).getByRole('button', { name: 'Allow' }));
    const alert = await troubleOf(canvasElement);
    await expect(alert).toHaveTextContent('Not changed: only a person allows bare');
    await expect(switchOf(canvasElement)).not.toBeChecked();
    await expect(canvasElement.querySelector('[data-wall-folds="ask"]')).not.toBeNull();
    await waitFor(() => expect(switchOf(canvasElement)).toHaveFocus());
    await settled(canvasElement);
  },
};

/**
 * A write answered with what the board cannot read, which may have been taken. The first was: the wall read after it says Bare, and
 * neither the failure nor the ask stays. The second was not, and the row says it is not confirmed, never that nothing changed.
 */
export const Unread: Story = {
  args: { reads: true },
  parameters: {
    msw: [
      http.get('/api/wall', () => HttpResponse.json(sent.length === 1 ? BARE : MISSING)),
      http.put('/api/wall/bare', () => {
        sent.push({ method: 'PUT' });
        return HttpResponse.json({ state: 'missing' });
      }),
      ...writes.slice(1),
    ],
  },
  play: async ({ canvasElement }) => {
    const allow = async () => {
      await userEvent.click(switchOf(canvasElement));
      await userEvent.click(within(await askOf(canvasElement)).getByRole('button', { name: 'Allow' }));
    };
    const folded = () =>
      waitFor(() => expect(canvasElement.querySelector('[data-wall-trouble], [data-wall-folds="ask"], [data-leaving]')).toBeNull());
    await allow();
    await waitFor(() => expect(switchOf(canvasElement)).toBeChecked());
    await folded();
    await userEvent.click(switchOf(canvasElement));
    await waitFor(() => expect(switchOf(canvasElement)).not.toBeChecked());
    await folded();
    await allow();
    await expect(await troubleOf(canvasElement)).toHaveTextContent(/^Not confirmed: .*May be allowed already/);
    await expect(switchOf(canvasElement)).not.toBeChecked();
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
