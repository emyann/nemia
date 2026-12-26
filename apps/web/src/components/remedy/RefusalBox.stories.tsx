import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { QueryClientProvider } from '@tanstack/react-query';
import { http, HttpResponse } from 'msw';
import type { RefusalRemedy } from 'objects';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { FIXES } from '@/lib/words';
import type { Picked } from '@/lib/refusal';
import { seeded } from '../../../.storybook/fixtures/proposals';
import { mayAll } from '../../../.storybook/fixtures/remedies';
import { RefusalBox } from './RefusalBox';

/** What a story draws. */
type Args = { remedies: RefusalRemedy[] };

/** The refused call picked again: another workflow, one of two. */
const PICK: RefusalRemedy = {
  name: 'Pick a workflow',
  acts: [],
  again: { command: 'start', args: { workflows: { choice: ['mend', 'tidy'] } }, line: 'nemia start "<workflows>" "<brief>"' },
};

/** A hint, which no command answers. */
const TOLD: RefusalRemedy = { name: 'Attach the workflow', hint: 'Write its folder under the factory, then start again.' };

/** What the call was made again with, a press after a press. */
const made: Array<readonly Picked[]> = [];

/** The box in a column of `width`, under a page that can make its start again, with the workflow alone to change. */
function Box({ width, remedies }: Args & { width: number }) {
  const [out, setOut] = useState(false);
  const [client] = useState(() => seeded([]));
  return (
    <QueryClientProvider client={client}>
      <div data-width={width} style={{ width }}>
        <RefusalBox
          refusal={
            out
              ? null
              : {
                  message: 'the factory night-shift offers no workflow ship',
                  remedies,
                  remake: { command: 'start', keys: ['workflows'], make: (picked) => void made.push(picked) },
                }
          }
          not="Not started"
          of="start"
          namespace="night-shift"
          onDone={() => setOut(true)}
        />
      </div>
    </QueryClientProvider>
  );
}

/** A write the api refused, as its page draws it: narrow, then wide; its words alone, or with its ways out to press. */
const meta: Meta<Args> = {
  title: 'Run/RefusalBox',
  tags: ['network'],
  args: { remedies: [PICK, TOLD] },
  parameters: { msw: [mayAll(), http.post('/api/namespaces/:namespace/runs', () => HttpResponse.json({}))] },
  beforeEach: () => {
    made.length = 0;
  },
  render: (args) => (
    <div className="space-y-10">
      <Box width={360} {...args} />
      <Box width={1000} {...args} />
    </div>
  ),
};
export default meta;

type Story = StoryObj<Args>;

/** The box `width` wide. */
const at = (root: HTMLElement, width: number) => root.querySelector<HTMLElement>(`[data-width="${width}"]`)!;

/** Ways out: the call to make again waits for what it needs, a hint is read, and nothing scrolls sideways. */
export const WaysOut: Story = {
  play: async ({ canvasElement }) => {
    for (const width of [360, 1000]) {
      const box = at(canvasElement, width);
      const press = await within(box).findByRole('button', { name: 'Pick a workflow' });
      await expect(press).toBeDisabled();
      await expect(box.scrollWidth <= box.clientWidth, 'nothing scrolls sideways').toBe(true);
    }
  },
};

/** One picked and pressed: the page makes its call again with that alone, and the box goes. */
export const MadeAgain: Story = {
  play: async ({ canvasElement }) => {
    const box = at(canvasElement, 360);
    await userEvent.click(await within(box).findByRole('button', { name: /Workflows/ }));
    await userEvent.click(await within(document.body).findByRole('option', { name: 'tidy' }));
    const press = within(box).getByRole('button', { name: 'Pick a workflow' });
    await waitFor(() => expect(press).toBeEnabled());
    await userEvent.click(press);
    await waitFor(() => expect(made).toEqual([[{ key: 'workflows', value: 'tidy', was: null }]]));
    await waitFor(() => expect(box.querySelector('[data-refused]')).toBeNull());
  },
};

/** A call the page cannot make again, since it holds no such field: its line is there to copy, with no press. */
export const Typed: Story = {
  args: { remedies: [{ ...PICK, again: { command: 'inbox add', args: {}, line: 'nemia inbox add "<text>"' } }] },
  play: async ({ canvasElement }) => {
    const box = at(canvasElement, 360);
    await expect(await within(box).findByText(FIXES.terminal)).toBeVisible();
    await expect(within(box).queryByRole('button', { name: 'Pick a workflow' })).toBeNull();
  },
};

/** No way out: the api's words alone. */
export const Words: Story = {
  args: { remedies: [] },
  play: async ({ canvasElement }) => {
    await expect(at(canvasElement, 360).querySelector('[data-refused="start"]')).toHaveTextContent('offers no workflow ship');
  },
};
