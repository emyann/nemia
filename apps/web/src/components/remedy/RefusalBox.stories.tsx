import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { QueryClientProvider, useQuery } from '@tanstack/react-query';
import { http, HttpResponse } from 'msw';
import type { Act, RefusalFix } from 'objects';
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

/** A page that makes its own call again and keeps the refusal drawn until it is answered: `answer` answers it. */
function Holding({ width, fixes }: Args & { width: number }) {
  const [out, setOut] = useState(false);
  const [client] = useState(() => seeded([]));
  const remake = {
    command: 'factory upgrade',
    keys: ['sets', 'detach'],
    holds: ['factory'],
    make: (picked: readonly Picked[]) => {
      made.push(picked);
      setOut(true);
    },
    out,
  };
  return (
    <QueryClientProvider client={client}>
      <div data-width={width} style={{ width }} className="space-y-4">
        <Read />
        <RefusalBox
          refusal={{ message: 'night-shift 2.1.0 needs a value for region. Nothing was written.', remedies: waysOut(fixes), remake }}
          not="Not previewed"
          namespace="night-shift"
          onDone={() => undefined}
        />
        <Button variant="outlined" size="xsmall" onPress={() => setOut(false)}>
          Answer
        </Button>
      </div>
    </QueryClientProvider>
  );
}

/** How many times something else of the page was read. */
let reads = 0;

/** Something else of the page, read from the api: a press that moved it reads it again. */
function Read() {
  const read = useQuery({ queryKey: ['something'], queryFn: () => ++reads });
  return <span hidden>{read.data}</span>;
}

/** The refused call made again with `args`, of the factory `night-shift`. */
const upgraded = (name: string, args: Act['args']) =>
  ({ name, again: { command: 'factory upgrade', args: { factory: { value: 'night-shift' }, ...args } } }) satisfies RefusalFix;

/** Two ways out the page makes itself: a value after its key, and one the fix says whole. */
const HELD = {
  fixes: [
    upgraded('Set region', { sets: { open: 'text', before: 'region=' } }),
    upgraded('Go without audit', { detach: { value: ['audit'] } }),
  ],
};

/** A field with what is written ahead of it, which is sent with what is typed, narrow and wide. */
export const LeadText: Story = {
  args: HELD,
  render: (args) => (
    <div className="space-y-10">
      <Holding width={360} {...args} />
      <Holding width={1000} {...args} />
    </div>
  ),
  play: async ({ canvasElement }) => {
    for (const width of [360, 1000]) {
      const box = at(canvasElement, width);
      const field = await within(box).findByRole('textbox', { name: 'region' });
      await expect(box.querySelector('[data-field-lead]')).toHaveTextContent('region=');
      await userEvent.type(field, 'eu');
      await expect(box.querySelector('[data-fix-of="Set region"] [data-run-id]')).toHaveTextContent('--set region=eu');
      await expect(box.scrollWidth <= box.clientWidth, 'nothing scrolls sideways').toBe(true);
    }
    await userEvent.click(within(at(canvasElement, 360)).getByRole('button', { name: 'Set region' }));
    await waitFor(() =>
      expect(made).toEqual([
        [
          { key: 'factory', value: 'night-shift', was: null },
          { key: 'sets', value: 'region=eu', was: null },
        ],
      ]),
    );
  },
};

/**
 * A press with no command hands the page what the fix says and reads nothing again; while the page's call is out it waits, and so do the
 * others, and each is ready once it is answered.
 */
export const PageOut: Story = {
  args: HELD,
  render: (args) => <Holding width={360} {...args} />,
  play: async ({ canvasElement }) => {
    const box = within(canvasElement);
    await userEvent.type(await box.findByRole('textbox', { name: 'region' }), 'eu');
    const [without, set] = [box.getByRole('button', { name: 'Go without audit' }), box.getByRole('button', { name: 'Set region' })];
    const before = reads;
    await userEvent.click(without);
    await waitFor(() => expect(made.at(-1)).toContainEqual({ key: 'detach', value: 'audit', was: null }));
    await waitFor(() => expect(without.querySelector('[data-pending]')).not.toBeNull());
    await expect(set.querySelector('[data-pending]')).toBeNull();
    await expect(set).toBeDisabled();
    await expect(reads).toBe(before);
    await userEvent.click(box.getByRole('button', { name: 'Answer' }));
    await waitFor(() => expect(without.querySelector('[data-pending]')).toBeNull());
    await expect(set).toBeEnabled();
  },
};

/** No way out: the api's words alone. */
export const Words: Story = {
  args: { fixes: [] },
  play: async ({ canvasElement }) => {
    await expect(at(canvasElement, 360).querySelector('[data-refused="start"]')).toHaveTextContent('offers no workflow ship');
  },
};
