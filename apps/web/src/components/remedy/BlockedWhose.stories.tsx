import { useState } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { http, HttpResponse } from 'msw';
import { settled } from 'ui/stories/play';
import { seeded } from '../../../.storybook/fixtures/proposals';
import { mayAll, ROUNDS, STOPPED } from '../../../.storybook/fixtures/remedies';
import { NAMESPACE } from '../../../.storybook/fixtures/served';
import { Blocked } from './Blocked';

/** What each press was sent with. */
const sent: unknown[] = [];

/** What blocks, its fixes pressed in a column `width` wide, with the room at its edges every surface that draws it leaves. */
function Column({ width }: { width: number }) {
  const [client] = useState(() => seeded([]));
  const press = {
    namespace: NAMESPACE,
    lead: true,
    stands: () => Promise.resolve(true),
    moved: () => Promise.resolve(),
    done: () => undefined,
  };
  return (
    <QueryClientProvider client={client}>
      <div data-holder className="p-3" style={{ width, maxWidth: '100%' }}>
        <Blocked blocker={ROUNDS} press={press} />
      </div>
    </QueryClientProvider>
  );
}

/** A fix that answers, with whose decision it is said beside its press; one that answers nothing has no such link. */
const meta: Meta<typeof Column> = {
  title: 'Run/BlockedWhose',
  component: Column,
  tags: ['network'],
  args: { width: 680 },
  parameters: {
    msw: [
      mayAll(),
      http.post(`/api/namespaces/${NAMESPACE}/runs/${STOPPED.run}/steps/${STOPPED.step}/approve`, async ({ request }) => {
        sent.push(await request.json());
        return HttpResponse.json({});
      }),
    ],
  },
  beforeEach: () => {
    sent.length = 0;
  },
};
export default meta;

type Story = StoryObj<typeof Column>;

/** The fix that approves, once its reason is typed. */
const reasoned = async (root: HTMLElement) => {
  const fix = within(root.querySelector<HTMLElement>('[data-fix-of="Approve the work as it stands"]')!);
  await userEvent.type(fix.getByRole('textbox', { name: 'Reason' }), 'Good enough.');
  const press = fix.getByRole('button', { name: 'Approve the work as it stands' });
  await waitFor(() => expect(press).toBeEnabled());
  return { fix, press };
};

/** Pressed with nothing said: the person's own decision, which the line shows before the press. */
export const Own: Story = {
  play: async ({ canvasElement, canvas }) => {
    await expect(await canvas.findAllByRole('button', { name: 'For someone else' })).toHaveLength(1);
    const { fix, press } = await reasoned(canvasElement);
    await expect(fix.getByRole('button', { name: /^Copy the command .* --own$/ })).toBeVisible();
    await userEvent.click(press);
    await waitFor(() => expect(sent).toEqual([{ message: 'Good enough.', decided: { how: 'own' } }]));
    await settled(canvasElement);
  },
};

/** On a user's word, in a phone's column: the press waits for the name, and nothing runs past the column. */
export const RelayedNarrow: Story = {
  args: { width: 328 },
  play: async ({ canvasElement }) => {
    const { fix, press } = await reasoned(canvasElement);
    await userEvent.click(fix.getByRole('button', { name: 'For someone else' }));
    await expect(press).toBeDisabled();
    await userEvent.keyboard('ann');
    await expect(fix.getByRole('button', { name: /^Copy the command .* --word-of ann$/ })).toBeVisible();
    const holder = canvasElement.querySelector('[data-holder]')!;
    await expect(holder.scrollWidth).toBeLessThanOrEqual(holder.clientWidth);
    await settled(canvasElement);
    await userEvent.click(press);
    await waitFor(() => expect(sent).toEqual([{ message: 'Good enough.', decided: { how: 'relayed', of: 'ann' } }]));
    await settled(canvasElement);
  },
};
