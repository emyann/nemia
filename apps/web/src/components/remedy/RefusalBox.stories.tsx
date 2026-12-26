import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { QueryClientProvider } from '@tanstack/react-query';
import { http, HttpResponse } from 'msw';
import type { RefusalFix } from 'objects';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { Button } from '@/components/ui/ds';
import { FIXES } from '@/lib/words';
import type { Picked } from '@/lib/refusal';
import { seeded } from '../../../.storybook/fixtures/proposals';
import { mayAll, pickWorkflow, waysOut } from '../../../.storybook/fixtures/remedies';
import { RefusalBox } from './RefusalBox';

/** What a story draws. */
type Args = { fixes: RefusalFix[] };

/** Another workflow for the refused start, one of two. */
const PICK = pickWorkflow(['mend', 'tidy']);

/** A hint, which no command answers. */
const TOLD: RefusalFix = { name: 'Attach the workflow', hint: 'Write its folder under the factory, then start again.' };

/** The refused run's card given a label, which the board sends itself. */
const LABEL: RefusalFix = {
  name: 'Set the label',
  acts: [{ command: 'label', args: { resource: { value: 'cards/fix-it' }, labels: { value: ['work=fix'] } } }],
};

/** What the call was made again with, a press after a press. */
const made: Array<readonly Picked[]> = [];

/**
 * The box in a column of `width`, under a page that can make its start again, with the workflow alone to change; not `asked`, no refusal
 * yet, under its Start.
 */
function Box({ width, fixes, asked = true }: Args & { width: number; asked?: boolean }) {
  const [out, setOut] = useState(!asked);
  const [client] = useState(() => seeded([]));
  return (
    <QueryClientProvider client={client}>
      <div data-width={width} style={{ width }}>
        {!asked && (
          <Button variant="outlined" size="xsmall" onPress={() => setOut(false)}>
            Start
          </Button>
        )}
        <RefusalBox
          refusal={
            out
              ? null
              : {
                  message: 'the factory night-shift offers no workflow ship',
                  remedies: waysOut(fixes),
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
  args: { fixes: [PICK, TOLD] },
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
  args: { fixes: [{ name: 'File it again', again: { command: 'inbox add', args: {} } }] },
  play: async ({ canvasElement }) => {
    const box = at(canvasElement, 360);
    await waitFor(() => expect(within(box).getByText(FIXES.terminal)).toBeVisible());
    await expect(within(box).queryByRole('button', { name: 'File it again' })).toBeNull();
  },
};

/** A way out this person may not take: greyed, and the role that can named under it, narrow and wide. */
export const Greyed: Story = {
  args: { fixes: [LABEL] },
  parameters: { msw: [mayAll(['create', 'update', 'patch'])] },
  play: async ({ canvasElement }) => {
    for (const width of [360, 1000]) {
      const press = await within(at(canvasElement, width)).findByRole('button', { name: 'Set the label' });
      await waitFor(() => expect(press).toHaveAccessibleDescription(FIXES.needs(['operator'])));
      await expect(press).toBeDisabled();
    }
  },
};

/** Brought by the press it answers: under reduced motion, as here, whole at once; it opens from it where motion is drawn. */
export const FromItsPress: Story = {
  render: (args) => <Box width={360} asked={false} {...args} />,
  play: async ({ canvasElement }) => {
    const box = at(canvasElement, 360);
    await expect(box.querySelector('[data-refused]')).toBeNull();
    await userEvent.click(within(box).getByRole('button', { name: 'Start' }));
    await expect(await within(box).findByRole('button', { name: 'Pick a workflow' })).toBeDisabled();
    await expect(getComputedStyle(box.querySelector('[data-refused]')!).opacity).toBe('1');
  },
};

/** No way out: the api's words alone. */
export const Words: Story = {
  args: { fixes: [] },
  play: async ({ canvasElement }) => {
    await expect(at(canvasElement, 360).querySelector('[data-refused="start"]')).toHaveTextContent('offers no workflow ship');
  },
};
