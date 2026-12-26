import { useState } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, screen, waitFor, within } from 'storybook/test';
import { page } from 'vitest/browser';
import { Body } from '@/components/ui/ds';
import { barValue } from '@/lib/bar';
import { compared, holds } from '../../../.storybook/filesFrame';
import { closeoutRun } from '../../../.storybook/fixtures/closeout';
import { CHANGES, EVERY_KIND, HANDED_BY, HANDED_TEXTS } from '../../../.storybook/fixtures/handed';
import { atRestRun } from '../../../.storybook/fixtures/viewContext';
import { seeded } from '../../../.storybook/fixtures/proposals';
import { atRest } from '../../../.storybook/play';
import { Unread } from '../../../.storybook/unread';
import { ON_RUN, RUN, RUN_READS, STEP } from '../../../.storybook/viewer';
import { ViewerSheet } from '../view/ViewerSheet';
import { CloseoutReader } from './CloseoutReader';

/** A closeout whose author's view places its text, then the files `artifacts` it handed on. */
const withFiles = (artifacts: typeof CHANGES) =>
  closeoutRun({
    output: { report: 'The page keeps its cards, and the panel over them is gone.' },
    schema: { report: { type: 'string' } },
    shapes: {},
    artifacts,
    view: {
      source: 'authored',
      root: 'root',
      elements: {
        root: { type: 'Stack', props: {}, children: ['field:report', 'files'] },
        'field:report': { type: 'Prose', props: { text: { $state: '/output/report' } }, children: [] },
        files: { type: 'Files', props: { title: 'Files to look at' }, children: [] },
      },
    },
  });

/** The reader where the closeout's author placed the files its step handed on. Nothing moves but what the frame and the sheets move. */
const meta: Meta<{ run: ReturnType<typeof closeoutRun> }> = {
  title: 'Run/CloseoutReaderFiles',
  tags: ['overlay'],
  args: { run: withFiles(CHANGES) },
  parameters: { at: `/?bar=${barValue({ kind: 'run', run: HANDED_BY.run })}` },
  render: ({ run }) => (
    <Unread>
      <div style={{ height: 640 }}>
        <Body size="medium" component="p">
          The page, under the sheet.
        </Body>
        <CloseoutReader run={atRestRun(HANDED_BY.run)} step={run.step} gave={run.gave} isOpen onClose={() => undefined} />
      </div>
    </Unread>
  ),
};
export default meta;

type Story = StoryObj<{ run: ReturnType<typeof closeoutRun> }>;

/** The sheet, once opened. */
const opened = () => screen.findByRole('dialog');

/** The sheet with the files the view placed: their title once, the pair compared, a plate for each of the four changes, none cut off. */
async function filesPlaced() {
  const sheet = await opened();
  await compared(sheet);
  await expect(within(sheet).getAllByText('Files to look at')).toHaveLength(1);
  await expect(sheet.querySelectorAll('[data-files-frame]')).toHaveLength(1);
  await expect(sheet.querySelectorAll('[data-plate]')).toHaveLength(4);
  await expect(sheet.scrollWidth, 'the sheet never scrolls sideways').toBeLessThanOrEqual(sheet.clientWidth);
  return sheet;
}

/** A view that places the files its step handed on: the panel's frame, as wide as the sheet, past the text's reading column. */
export const Placed: Story = {
  play: async () => {
    const sheet = await filesPlaced();
    await expect(sheet.querySelector<HTMLElement>('[data-files-frame]')!.offsetWidth).toBeGreaterThan(512);
  },
};

/** The same in a phone's window. */
export const PlacedNarrow: Story = {
  beforeEach: async () => {
    const { innerWidth, innerHeight } = window;
    await page.viewport(360, 800);
    return async () => {
      await page.viewport(innerWidth, innerHeight);
    };
  },
  play: async () => {
    const sheet = await filesPlaced();
    await holds(sheet);
  },
};

/** That view where the step handed on no file: neither the title nor the frame, nor an empty box in their place. */
export const NoFile: Story = {
  args: { run: withFiles([]) },
  play: async () => {
    const sheet = await opened();
    const report = await waitFor(() => {
      const found = sheet.querySelector('[data-view-field="report"]');
      if (found === null) throw new Error('the view is not drawn');
      return found;
    });
    await expect(within(sheet).queryByText('Files to look at')).toBeNull();
    await expect(sheet.querySelector('[data-files-frame]')).toBeNull();
    await expect(report.nextElementSibling, 'no empty box').toBeNull();
  },
};

/** The reader over the page of the run its step is of, and the viewer's sheet mounted beside it, as the board's root mounts it. */
function ReaderOverRun() {
  const [client] = useState(() => seeded([...RUN_READS, ...HANDED_TEXTS]));
  const [open, setOpen] = useState(true);
  const { step, gave } = withFiles(EVERY_KIND);
  return (
    <QueryClientProvider client={client}>
      <div style={{ height: 640 }}>
        <Body size="medium" component="p">
          The page, under the sheets.
        </Body>
        <CloseoutReader
          run={atRestRun(RUN.metadata.name)}
          step={{ ...step, name: STEP.name }}
          gave={gave}
          isOpen={open}
          onClose={() => setOpen(false)}
        />
      </div>
      <ViewerSheet />
    </QueryClientProvider>
  );
}

/**
 * Open wide, from the reader: the viewer opens over it, and Escape closes the viewer alone, the focus back in the reader, whose
 * press opens it again. The focus is on the press, or on the reader itself where the viewer closes just as React Aria focuses a dialog
 * again, half a second after it opened.
 */
export const OpenWide: Story = {
  parameters: { at: ON_RUN },
  render: () => <ReaderOverRun />,
  play: async ({ userEvent: user }) => {
    const reader = await opened();
    await compared(reader);
    const press = within(reader).getByRole('link', { name: 'Open wide' });
    const opensWide = async () => {
      await user.click(press);
      const viewer = await screen.findByRole('dialog', { name: STEP.name });
      await compared(viewer);
      await expect(viewer.contains(reader)).toBe(false);
    };
    await opensWide();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog', { name: STEP.name })).toBeNull());
    await expect(screen.getByRole('dialog'), 'the reader still stands').toBe(reader);
    await waitFor(() => expect(reader.contains(document.activeElement), 'the focus is back in the reader').toBe(true));
    await opensWide();
    atRest();
  },
};
