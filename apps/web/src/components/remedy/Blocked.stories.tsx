import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { QueryClientProvider } from '@tanstack/react-query';
import { http, HttpResponse } from 'msw';
import type { Blocker } from 'objects';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { FIXES } from '@/lib/words';
import { seeded } from '../../../.storybook/fixtures/proposals';
import { refusal } from '../../../.storybook/fixtures/refusal';
import { CHOICE, EARLIER, FOR_GOOD, HINT, mayAll, OPEN, reviewed, SEVERAL, STOPPED } from '../../../.storybook/fixtures/remedies';
import { NAMESPACE } from '../../../.storybook/fixtures/served';
import { settled } from 'ui/stories/play';
import { Blocked } from './Blocked';

/** What a story draws. */
type Args = { blocker: Blocker };

/** What was sent, in order, each by the last part of its path and its body. */
const sent: Array<[string, unknown]> = [];

/** How many presses went to their end. */
const done = { count: 0 };

/** Takes a command, and keeps what it was sent with. */
const taken = async ({ request }: { request: Request }) => {
  sent.push([new URL(request.url).pathname.split('/').at(-1) ?? '', await request.json().catch(() => null)]);
  return HttpResponse.json({});
};

const RUN = `/api/namespaces/${NAMESPACE}/runs/${STOPPED.run}`;
const RETRY = `${RUN}/steps/${STOPPED.step}/retry`;

/** Every command is taken. */
const TAKES = [http.post(`${RUN}/labels`, taken), http.post(RETRY, taken), http.post(`${RUN}/cancel`, taken)];

/** The part in a column 360 pixels wide, its first press filled, then in a wide one, its presses quiet: a view fills one press. */
function Widths({ blocker }: Args) {
  const [client] = useState(() => seeded([]));
  const press = {
    namespace: NAMESPACE,
    stands: () => Promise.resolve(true),
    moved: () => Promise.resolve(),
    done: () => void (done.count += 1),
  };
  return (
    <QueryClientProvider client={client}>
      <div className="space-y-10">
        <div data-width="narrow" style={{ width: 360 }}>
          <Blocked blocker={blocker} press={{ ...press, lead: true }} />
        </div>
        <div data-width="wide" style={{ width: 1000 }}>
          <Blocked blocker={blocker} press={{ ...press, lead: false }} />
        </div>
      </div>
    </QueryClientProvider>
  );
}

/**
 * What blocks and the fixes of it, a story a state, each in a narrow column and in a wide one: a fix with a choice, several, an open
 * field, one this person may not do, a second command refused, a hint, and the record an earlier try leaves.
 */
const meta: Meta<Args> = {
  title: 'Run/Blocked',
  tags: ['network'],
  args: { blocker: CHOICE },
  parameters: { msw: [mayAll(), ...TAKES] },
  render: (args) => <Widths {...args} />,
  beforeEach: () => {
    sent.length = 0;
    reviewed.length = 0;
    done.count = 0;
  },
};
export default meta;

type Story = StoryObj<Args>;

/** The part at `width`. */
const at = (root: HTMLElement, width: 'narrow' | 'wide') => within(root.querySelector<HTMLElement>(`[data-width="${width}"]`)!);

/** The two widths, as a play reads each. */
const both = (root: HTMLElement) => [at(root, 'narrow'), at(root, 'wide')];

/** Waits until the press `name` can be pressed, then presses it. */
const pressed = async (part: ReturnType<typeof within>, name: string) => {
  const button = part.getByRole('button', { name });
  await waitFor(() => expect(button).toBeEnabled());
  await userEvent.click(button);
};

/** Picks `value` of a fix's one choice. */
const picked = async (part: ReturnType<typeof within>, value: string) => {
  await userEvent.click(part.getByRole('button', { name: /Labels/ }));
  await userEvent.click(await within(document.body).findByRole('option', { name: value }));
};

/** The fix of `CHOICE`. */
const SET = CHOICE.remedies[0].name;

/** The bodies one press of it sends, in order. */
const LABEL_THEN_CHECK = [
  ['labels', { labels: ['work=fix'] }],
  ['retry', { mode: 'recheck' }],
];

/** One fix with a choice: its commands in sight, the press waiting for the value. */
export const Choice: Story = {
  play: async ({ canvasElement }) => {
    await expect(at(canvasElement, 'narrow').getByText(FIXES.recommended)).toBeVisible();
    for (const part of both(canvasElement)) {
      await expect(part.getByRole('button', { name: SET })).toBeDisabled();
      await expect(part.getAllByRole('button', { name: /^Copy the command/ })).toHaveLength(2);
    }
    await expect(canvasElement.scrollWidth <= canvasElement.clientWidth, 'nothing scrolls sideways').toBe(true);
  },
};

/** A value picked and one press: the command follows the value, and both requests go, in order. */
export const Pressed: Story = {
  play: async ({ canvasElement }) => {
    const part = at(canvasElement, 'narrow');
    await picked(part, 'work=fix');
    await waitFor(() =>
      expect([...canvasElement.querySelectorAll('[data-width="narrow"] [data-run-id]')].map((line) => line.textContent)).toContainEqual(
        expect.stringMatching(/label runs.* work=fix$/),
      ),
    );
    await pressed(part, SET);
    await waitFor(() => expect(done.count).toBe(1));
    await expect(sent).toEqual(LABEL_THEN_CHECK);
    await settled(canvasElement);
  },
};

/** Several fixes: the first alone recommended and filled, and one question asks what the person may do of them all. */
export const Several: Story = {
  args: { blocker: SEVERAL },
  play: async ({ canvasElement }) => {
    for (const part of both(canvasElement)) {
      await waitFor(() => expect(part.getByRole('button', { name: 'Check again' })).toBeEnabled());
    }
    await expect(at(canvasElement, 'narrow').getAllByText(FIXES.recommended)).toHaveLength(1);
    await expect(at(canvasElement, 'wide').queryByText(FIXES.recommended), 'and none where another blocker leads').toBeNull();
    await expect(reviewed.map((one) => one.resourceAttributes.map((call) => call.subresource))).toEqual([['retry', 'labels']]);
  },
};

/** A fix that asks an amount: a short field, the press waiting for it; an amount that is none keeps it waiting. */
export const OpenField: Story = {
  args: { blocker: OPEN },
  play: async ({ canvasElement }) => {
    const part = at(canvasElement, 'wide');
    const button = part.getByRole('button', { name: OPEN.remedies[0].name });
    const field = part.getByRole('textbox', { name: 'Amount' });
    await userEvent.type(field, 'some');
    await expect(button).toBeDisabled();
    await userEvent.clear(field);
    await userEvent.type(field, '6.50');
    await waitFor(() => expect(button).toBeEnabled());
    await userEvent.click(button);
    await waitFor(() => expect(sent).toEqual([['retry', { budget: 6.5 }]]));
    await settled(canvasElement);
  },
};

/** A fix this person may not do: greyed, and the role that can named under it. */
export const Greyed: Story = {
  parameters: { msw: [mayAll(['create']), ...TAKES] },
  play: async ({ canvasElement }) => {
    for (const part of both(canvasElement)) {
      const button = part.getByRole('button', { name: SET });
      await waitFor(() => expect(button).toHaveAccessibleDescription(FIXES.needs(['operator'])));
      await expect(button).toBeDisabled();
    }
  },
};

/** The roles cannot be read: the press stays, since the api decides. */
export const RolesUnread: Story = {
  args: { blocker: SEVERAL },
  parameters: {
    msw: [
      http.post('/api/selfsubjectaccessreviews', () => HttpResponse.json(refusal(500, 'The roles do not read.'), { status: 500 })),
      ...TAKES,
    ],
  },
  play: async ({ canvasElement }) => {
    for (const part of both(canvasElement)) await waitFor(() => expect(part.getByRole('button', { name: 'Check again' })).toBeEnabled());
  },
};

/** What the api refuses a second check with. */
const REFUSED = 'The step is at work: wait for it to end, then check again.';

/** The second command refused: the first ticked, the refusal under the second, the choice kept; a second press sends the second alone. */
export const SecondRefused: Story = {
  parameters: {
    msw: [
      mayAll(),
      http.post(RETRY, async ({ request }) => {
        await taken({ request });
        return HttpResponse.json(refusal(409, REFUSED), { status: 409 });
      }),
      ...TAKES,
    ],
  },
  play: async ({ canvasElement }) => {
    for (const part of both(canvasElement)) {
      sent.length = 0;
      await picked(part, 'work=fix');
      await pressed(part, SET);
      await waitFor(() => expect(part.getByRole('alert')).toHaveTextContent(`${FIXES.refused}: ${REFUSED}`));
      await expect(sent).toEqual(LABEL_THEN_CHECK);
      await expect(part.getAllByRole('img', { name: FIXES.sent })).toHaveLength(1);
      await expect(part.getByRole('button', { name: /Labels/ })).toHaveTextContent('work=fix');
      await pressed(part, SET);
      await waitFor(() => expect(sent).toEqual([...LABEL_THEN_CHECK, LABEL_THEN_CHECK[1]]));
      await waitFor(() => expect(part.getByRole('alert')).toBeVisible());
    }
    await settled(canvasElement);
  },
};

/** A fix that is words and a link, read and not pressed, beside one to press. */
export const Hint: Story = {
  args: { blocker: HINT },
  play: async ({ canvasElement }) => {
    for (const part of both(canvasElement)) {
      await waitFor(() => expect(part.getByRole('button', { name: 'Check again' })).toBeEnabled());
      await expect(part.getByRole('link', { name: FIXES.link })).toHaveAttribute('href', 'https://example.com/disk');
      await expect(part.queryByRole('button', { name: 'Free some disk' })).toBeNull();
    }
  },
};

/** An earlier try: what was offered, with nothing to press. */
export const EarlierTry: Story = {
  args: { blocker: EARLIER },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-fix-press]')).toBeNull();
    for (const part of both(canvasElement)) await expect(part.getByText(FIXES.offered)).toBeVisible();
    await expect(reviewed, 'and nobody is asked what they may do').toEqual([]);
  },
};

/** A command that cannot be undone is asked about first: Back sends nothing, and the yes sends it. */
export const Confirmed: Story = {
  args: { blocker: FOR_GOOD },
  tags: ['overlay'],
  render: (args) => (
    <div style={{ minHeight: 768 }}>
      <Widths {...args} />
    </div>
  ),
  play: async ({ canvasElement }) => {
    const part = at(canvasElement, 'wide');
    const name = FOR_GOOD.remedies[0].name;
    const asked = () => within(document.body).findByRole('alertdialog', { name: `${name}? This cannot be undone.` });
    await pressed(part, name);
    await userEvent.click(within(await asked()).getByRole('button', { name: FIXES.cancel }));
    await waitFor(() => expect(within(document.body).queryByRole('alertdialog')).toBeNull());
    await expect(sent).toEqual([]);
    await pressed(part, name);
    await userEvent.click(within(await asked()).getByRole('button', { name }));
    await waitFor(() => expect(sent.map(([to]) => to)).toEqual(['cancel']));
    await waitFor(() => expect(within(document.body).queryByRole('alertdialog')).toBeNull());
    await pressed(part, name);
    await waitFor(async () => expect(await asked()).toBeVisible());
    await settled(document.body);
  },
};
