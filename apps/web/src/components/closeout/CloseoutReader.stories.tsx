import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, screen, userEvent, waitFor, within } from 'storybook/test';
import { page } from 'vitest/browser';
import { Body } from '@/components/ui/ds';
import { INTENT, closeoutRun } from '../../../.storybook/fixtures/closeout';
import { shapedRun } from '../../../.storybook/fixtures/viewParts';
import { Unread } from '../../../.storybook/unread';
import { CloseoutReader } from './CloseoutReader';

/**
 * A step's closeout read whole in the kit's modal side sheet: an outline of its own fields, each with its count, one part at a time,
 * and a note naming the fields left empty or not given. The outline is a column of tabs beside the part where the sheet has room, and
 * the kit's select above the part where it has not. Nothing moves but what the sheet does as the viewer's does.
 */
const meta: Meta<{ run: ReturnType<typeof closeoutRun> }> = {
  title: 'Run/CloseoutReader',
  tags: ['overlay'],
  args: { run: closeoutRun() },
  render: ({ run }) => (
    <Unread>
      <div style={{ height: 640 }}>
        <Body size="medium" component="p">
          The page, under the sheet.
        </Body>
        <CloseoutReader step={run.step} gave={run.gave} isOpen onClose={() => undefined} />
      </div>
    </Unread>
  ),
};
export default meta;

type Story = StoryObj<{ run: ReturnType<typeof closeoutRun> }>;

/** The sheet, once opened. */
const opened = () => screen.findByRole('dialog');

/** A spec, wide: Goal first, its tabs each with a count, the empty and not-given fields in the note and no part for either. */
export const Spec: Story = {
  play: async () => {
    const sheet = await opened();
    await waitFor(() => expect(sheet.querySelectorAll('[data-reader-part]').length).toBe(1));
    await expect(sheet.querySelector('[data-reader-part]')).toHaveAttribute('data-reader-part', 'goal');
    await waitFor(() => expect(within(sheet).getByRole('tab', { name: /Constraints/ })).toBeVisible());
    await expect(within(sheet).queryByRole('tab', { name: /Risks/ }), 'an empty field has no tab').toBeNull();
    await expect(sheet.querySelector('[data-reader-note]')?.textContent).toBe('Risks is empty.');
    await expect(sheet.querySelector('[data-missing]')?.textContent).toBe('Not given: Decisions.');
    await userEvent.click(within(sheet).getByRole('tab', { name: /Changes/ }));
    await waitFor(() => expect(sheet.querySelector('[data-reader-part]')).toHaveAttribute('data-reader-part', 'changes'));
    await expect(sheet.querySelectorAll('[data-reader-part]').length).toBe(1);
  },
};

/** The same in a phone's window: the outline is the select above the part, and one part is drawn. */
export const Narrow: Story = {
  beforeEach: async () => {
    const { innerWidth, innerHeight } = window;
    await page.viewport(360, 800);
    return async () => {
      await page.viewport(innerWidth, innerHeight);
    };
  },
  play: async () => {
    const sheet = await opened();
    await waitFor(() => expect(sheet.querySelectorAll('[data-reader-part]').length).toBe(1));
    const trigger = within(sheet).getByRole('button', { name: /Part/ }).getBoundingClientRect();
    await expect(trigger.height, 'the select is drawn above the part').toBeGreaterThan(0);
    await expect(trigger.right).toBeLessThanOrEqual(sheet.getBoundingClientRect().right);
    await expect(within(sheet).queryByRole('tab', { name: /Constraints/ }), 'the tabs are folded into the select').toBeNull();
    await expect(sheet.scrollWidth).toBeLessThanOrEqual(sheet.clientWidth);
    await userEvent.click(within(sheet).getByRole('button', { name: /Part/ }));
    await userEvent.click(await screen.findByRole('option', { name: /Constraints/ }));
    await waitFor(() => expect(sheet.querySelector('[data-reader-part]')).toHaveAttribute('data-reader-part', 'constraints'));
  },
};

/** A review's replies to its findings, a part of their own after the fields. */
export const Replies: Story = {
  args: {
    run: closeoutRun({
      output: { summary: 'Two findings answered.' },
      schema: { summary: { type: 'string' } },
      replies: [
        { finding: 'The note is wrong.', answer: 'fixed', why: 'Reworded.' },
        { finding: 'Keep the alias.', answer: "won't fix", why: 'Nothing reads it.' },
      ],
    }),
  },
  play: async () => {
    const sheet = await opened();
    await userEvent.click(within(sheet).getByRole('tab', { name: /Replies/ }));
    await waitFor(() => expect(sheet.querySelectorAll('[data-answer]').length).toBe(2));
  },
};

/** One row of a wide table: a file, what changed in it, the lines it moved and how it was checked. */
const row = (path: string, what: string, lines: string, checked: string) => ({ path, what, lines, checked });

/**
 * A table too wide for a reading column: the sheet takes the table's width, up to the window, and a text part beside it keeps the
 * reading column.
 */
export const Wide: Story = {
  args: {
    run: closeoutRun({
      output: {
        summary: 'Four files changed.',
        files: [
          row('apps/web/src/components/closeout/CloseoutReader.tsx', 'The sheet takes the width of the part it shows', '+18 −6', 'stories'),
          row('apps/web/src/components/closeout/CloseoutReader.stories.tsx', 'A story of a wide table', '+31 −0', 'stories'),
          row('apps/web/src/components/field/widgets/FieldWidgetView.tsx', 'Nothing drawn differently', '+0 −0', 'check'),
          row('apps/web/test/candidates/run-closeoutreader--wide.png', 'The picture of the wide table', 'new', 'by eye'),
        ],
      },
      schema: { summary: { type: 'string' }, files: { type: 'array', items: { type: 'object' } } },
    }),
  },
  play: async () => {
    const sheet = await opened();
    const reading = sheet.getBoundingClientRect().width;
    await userEvent.click(within(sheet).getByRole('tab', { name: /Files/ }));
    await waitFor(() => expect(sheet.querySelector('[data-reader-wide]')).not.toBeNull());
    await waitFor(() => expect(sheet.getBoundingClientRect().width).toBeGreaterThan(reading));
    await expect(sheet.getBoundingClientRect().width).toBeLessThanOrEqual(innerWidth);
  },
};

/** An intent's open questions, drawn read-only in the part of their own field: each option, the recommended one marked. */
export const Questions: Story = {
  args: {
    run: closeoutRun({
      thing: 'intent',
      output: { ...INTENT.output },
      schema: { ...INTENT.schema },
      shapes: { ...INTENT.shapes },
      questions: [...INTENT.questions],
    }),
  },
  play: async () => {
    const sheet = await opened();
    await userEvent.click(within(sheet).getByRole('tab', { name: /Open/ }));
    await waitFor(() => expect(sheet.querySelector('[data-questions="open"]')).not.toBeNull());
    await expect(sheet.querySelector('[data-recommended]')).not.toBeNull();
    await expect(sheet.querySelectorAll('[data-reader-part]').length).toBe(1);
  },
};

/**
 * A step waiting at its gate whose closeout lists a change to a definition: the Changes part shows the change as the gate judged it,
 * each definition a fold over its diff, read only, since the gate takes the answer.
 */
export const Changes: Story = {
  args: { run: shapedRun() },
  play: async () => {
    const sheet = await opened();
    await userEvent.click(await within(sheet).findByRole('tab', { name: /Changes/ }));
    await waitFor(() => expect(sheet.querySelector('[data-reader-part]')).toHaveAttribute('data-reader-part', 'changes'));
    await expect(sheet.querySelectorAll('[data-change-object]').length).toBe(2);
    await expect(sheet.querySelector('[data-gate-changes] input[type="checkbox"]'), 'the reader only shows').toBeNull();
    await userEvent.click(within(sheet).getByRole('button', { name: /build/ }));
    await waitFor(() => expect(sheet.querySelectorAll('[data-line]').length).toBeGreaterThan(0));
    await expect(sheet.querySelector('[data-reader-wide]')).not.toBeNull();
  },
};

/**
 * A review's closeout as its author arranged it: the report, then findings under a title, and a field the view does not place added at
 * the end.
 */
const AUTHORED = {
  output: {
    report: 'Two texts a step reads cannot both be followed.',
    findings: ['The rules say push; the fence refuses it.', 'A skill names a file that is gone.'],
    notes: 'Added by Nemia at the end: the view placed no field of this name.',
  },
  schema: { report: { type: 'string' }, findings: { type: 'array', items: { type: 'string' } }, notes: { type: 'string' } },
  shapes: {},
  view: {
    source: 'authored',
    root: 'root',
    elements: {
      root: { type: 'Stack', props: {}, children: ['field:report', 'group', 'field:notes'] },
      'field:report': { type: 'Prose', props: { text: 'Two texts a step reads cannot both be followed.' }, children: [] },
      group: { type: 'Group', props: { title: 'What disagrees' }, children: ['field:findings'] },
      'field:findings': {
        type: 'List',
        props: { items: ['The rules say push; the fence refuses it.', 'A skill names a file that is gone.'] },
        children: [],
      },
      'field:notes': { type: 'Prose', props: { text: 'Added by Nemia at the end: the view placed no field of this name.' }, children: [] },
    },
  },
};

/** An authored view drawn whole, wide: every field present under its title, the group's title over its field, the unplaced field last. */
export const Authored: Story = {
  args: { run: closeoutRun(AUTHORED) },
  play: async () => {
    const sheet = await opened();
    await waitFor(() => expect(sheet.querySelector('[data-closeout-view="authored"]')).not.toBeNull());
    await expect(sheet.querySelectorAll('[data-view-field]').length).toBe(3);
    await expect(sheet.querySelector('[data-view-group]')).toHaveAttribute('data-view-group', 'What disagrees');
    const fields = [...sheet.querySelectorAll('[data-view-field]')].map((field) => field.getAttribute('data-view-field'));
    await expect(fields.at(-1), 'the field the view did not place closes it').toBe('notes');
    await expect(sheet.querySelector('[role="tablist"]'), 'no outline: the view is drawn whole').toBeNull();
  },
};

/** The same in a phone's window: one column, nothing clipped, and no sideways scroll. */
export const AuthoredNarrow: Story = {
  args: { run: closeoutRun(AUTHORED) },
  beforeEach: async () => {
    const { innerWidth, innerHeight } = window;
    await page.viewport(360, 800);
    return async () => {
      await page.viewport(innerWidth, innerHeight);
    };
  },
  play: async () => {
    const sheet = await opened();
    await waitFor(() => expect(sheet.querySelector('[data-closeout-view="authored"]')).not.toBeNull());
    await expect(sheet.scrollWidth).toBeLessThanOrEqual(sheet.clientWidth);
    await expect(sheet.querySelectorAll('[data-view-field]').length).toBe(3);
  },
};
