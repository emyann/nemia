import { useState } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, screen, userEvent, waitFor, within } from 'storybook/test';
import { page } from 'vitest/browser';
import { Body } from '@/components/ui/ds';
import { INTENT, closeoutRun } from '../../../.storybook/fixtures/closeout';
import { CHANGES, EVERY_KIND, HANDED_BY, HANDED_TEXTS } from '../../../.storybook/fixtures/handed';
import { seeded } from '../../../.storybook/fixtures/proposals';
import { shapedRun } from '../../../.storybook/fixtures/viewParts';
import { compared, holds } from '../../../.storybook/filesFrame';
import { Unread } from '../../../.storybook/unread';
import { ON_RUN, RUN, RUN_READS, STEP } from '../../../.storybook/viewer';
import { barValue } from '@/lib/bar';
import { ViewerSheet } from '../view/ViewerSheet';
import { CloseoutReader } from './CloseoutReader';

/** The closeout a story opens, and the field it opens it at. */
type Opened = { run: ReturnType<typeof closeoutRun>; at?: string };

/**
 * A step's closeout read whole in the kit's modal side sheet: an outline of its own fields, each with its count, one part at a time,
 * and a note naming the fields left empty or not given. The outline is a column of tabs beside the part where the sheet has room, and
 * the kit's select above the part where it has not. Nothing moves but what the sheet does as the viewer's does.
 */
const meta: Meta<Opened> = {
  title: 'Run/CloseoutReader',
  tags: ['overlay'],
  args: { run: closeoutRun() },
  render: ({ run, at }) => (
    <Unread>
      <div style={{ height: 640 }}>
        <Body size="medium" component="p">
          The page, under the sheet.
        </Body>
        <CloseoutReader run={HANDED_BY.run} step={run.step} gave={run.gave} at={at ?? null} isOpen onClose={() => undefined} />
      </div>
    </Unread>
  ),
};
export default meta;

type Story = StoryObj<Opened>;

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
    await expect(trigger.right, 'within half a pixel').toBeLessThanOrEqual(sheet.getBoundingClientRect().right + 0.5);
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
    const reading = sheet.offsetWidth;
    await userEvent.click(within(sheet).getByRole('tab', { name: /Files/ }));
    await waitFor(() => expect(sheet.querySelector('[data-reader-wide]')).not.toBeNull());
    await waitFor(() => expect(sheet.offsetWidth).toBeGreaterThan(reading));
    await expect(sheet.offsetWidth).toBeLessThanOrEqual(innerWidth);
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

/** One finding of a review, a row of the table: where it is, the rule, and what is wrong. */
const finding = (file: string, rule: string, what: string) => ({ file, rule, what });

const FINDINGS = [
  finding('ship/implement.md', 'A step never pushes', 'The step says to push, and its fence refuses it.'),
  finding('agents/reviewer.md', 'A cited file exists', 'It names a skill file that is gone.'),
];

const CORRECTIONS = [
  { name: 'ship', action: 'update', body: 'The implement step says the run pushes', labels: ['area=team'] },
  { name: 'reviewer', action: 'update', body: 'The instructions name the skill that replaced it', labels: ['area=team', 'work=fix'] },
];

const REPORT =
  'Two texts a step reads cannot both be followed: its workflow asks for a push that its fence refuses, and its agent names a skill that was removed. Each has one correction below.';

const NOTES = 'Added by Nemia at the end: the view placed no field of this name.';

/**
 * A review's closeout as its author arranged it: the report, then a table of findings, the corrections and the open questions, each under
 * a title, with a tag of the author's own; a field shaped as budgets that no gate reads, so its own JSON is drawn; and a field the view
 * does not place, added at the end.
 */
const AUTHORED = {
  output: {
    report: REPORT,
    findings: FINDINGS,
    changes: CORRECTIONS,
    open: INTENT.output.open,
    spend: [{ step: 'fix', usd: 3 }],
    notes: NOTES,
  },
  schema: {
    report: { type: 'string' },
    findings: { type: 'array', items: { type: 'object' } },
    changes: { type: 'array', items: { type: 'object' } },
    open: { type: 'array' },
    spend: { type: 'array' },
    notes: { type: 'string' },
  },
  shapes: { changes: 'changes', open: 'questions', spend: 'budgets' },
  questions: [...INTENT.questions],
  view: {
    source: 'authored',
    root: 'root',
    elements: {
      root: { type: 'Stack', props: {}, children: ['field:report', 'found', 'corrections', 'asked', 'field:spend', 'field:notes'] },
      'field:report': { type: 'Prose', props: { text: { $state: '/output/report' } }, children: [] },
      found: { type: 'Group', props: { title: 'What disagrees' }, children: ['word', 'field:findings'] },
      word: { type: 'Tag', props: { word: 'two rules' }, children: [] },
      'field:findings': { type: 'Table', props: { rows: { $state: '/output/findings' } }, children: [] },
      corrections: { type: 'Group', props: { title: 'Corrections' }, children: ['field:changes'] },
      'field:changes': { type: 'Changes', props: { items: { $state: '/output/changes' } }, children: [] },
      asked: { type: 'Group', props: { title: 'Open questions' }, children: ['field:open'] },
      'field:open': { type: 'Questions', props: { field: 'open' }, children: [] },
      'field:spend': { type: 'Budgets', props: {}, children: [] },
      'field:notes': { type: 'Prose', props: { text: { $state: '/output/notes' } }, children: [] },
    },
  },
};

/** The sheet with the authored view drawn whole: every field once, in the view's order, and each shaped field from its own value. */
async function authored() {
  const sheet = await opened();
  await waitFor(() => expect(sheet.querySelector('[data-closeout-view="authored"]')).not.toBeNull());
  const fields = [...sheet.querySelectorAll('[data-view-field]')].map((field) => field.getAttribute('data-view-field'));
  await expect(fields, 'the field the view did not place closes it').toEqual(['report', 'findings', 'changes', 'open', 'spend', 'notes']);
  await expect(sheet.querySelectorAll('[data-view-field="changes"] [data-card]').length).toBe(2);
  await expect(sheet.querySelector('[data-questions="open"]')).not.toBeNull();
  await expect(sheet.querySelector('[data-view-field="spend"]')?.textContent, 'its own value, not another field’s').toContain('usd');
  await expect(sheet.scrollWidth, 'the sheet never scrolls sideways').toBeLessThanOrEqual(sheet.clientWidth);
  return sheet;
}

/** The width an element of the sheet is laid out at, in whole pixels: its drawn box is off by a rounding while the sheet slides in. */
const widthOf = (sheet: HTMLElement, selector: string) => sheet.querySelector<HTMLElement>(selector)?.offsetWidth ?? 0;

/**
 * An authored view drawn whole, wide: every field under its title, each group's title over its fields, a text in a reading column, a
 * table as wide as the sheet, and a tag as wide as its word.
 */
export const Authored: Story = {
  args: { run: closeoutRun(AUTHORED) },
  play: async () => {
    const sheet = await authored();
    const groups = [...sheet.querySelectorAll('[data-view-group]')].map((group) => group.getAttribute('data-view-group'));
    await expect(groups).toEqual(['What disagrees', 'Corrections', 'Open questions']);
    await expect(sheet.querySelector('[role="tablist"]'), 'no outline: the view is drawn whole').toBeNull();
    await expect(widthOf(sheet, '[data-view-field="report"] > div')).toBeLessThanOrEqual(512);
    await expect(widthOf(sheet, '[data-table]')).toBeGreaterThan(512);
    await expect(widthOf(sheet, '[data-words]')).toBeLessThan(160);
  },
};

/** The same in a phone's window: one column, nothing clipped, and the table alone scrolls, inside its own box. */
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
    const sheet = await authored();
    const box = sheet.querySelector('[data-table]')?.closest('.overflow-x-auto');
    await expect(box?.scrollWidth, 'the table scrolls in its box').toBeGreaterThan(box?.clientWidth ?? 0);
  },
};

/** Opened at a field, as the gate's way to the whole of a list does: that field's tab is the one picked. */
export const AtAField: Story = {
  args: { at: 'constraints' },
  play: async () => {
    const sheet = await opened();
    await waitFor(() => expect(sheet.querySelector('[data-reader-part]')).toHaveAttribute('data-reader-part', 'constraints'));
    await waitFor(() => expect(within(sheet).getByRole('tab', { name: /Constraints/ })).toHaveAttribute('aria-selected', 'true'));
  },
};

/** The same where the author wrote the closeout's view, in a low window: it is drawn whole, scrolled to the field. */
export const AuthoredAtAField: Story = {
  args: { run: closeoutRun(AUTHORED), at: 'open' },
  beforeEach: async () => {
    const { innerWidth, innerHeight } = window;
    await page.viewport(1024, 480);
    return async () => {
      await page.viewport(innerWidth, innerHeight);
    };
  },
  play: async () => {
    const sheet = await authored();
    const from = () => sheet.querySelector('[data-view-field="open"]')!.getBoundingClientRect().top - sheet.getBoundingClientRect().top;
    await waitFor(() => expect(from()).toBeLessThan(160));
    await expect(from(), 'under the sheet’s own title').toBeGreaterThan(40);
  },
};

/** A closeout whose author's view places its text, then the files `artifacts` it handed on. */
const withFiles = (artifacts: typeof CHANGES) =>
  closeoutRun({
    output: { report: REPORT },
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

/** The page of the run the files are of, so the frame opens them wide over it. */
const ON_THE_RUN = { at: `/?bar=${barValue({ kind: 'run', run: HANDED_BY.run })}` };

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
export const FilesPlaced: Story = {
  args: { run: withFiles(CHANGES) },
  parameters: ON_THE_RUN,
  play: async () => {
    const sheet = await filesPlaced();
    await expect(widthOf(sheet, '[data-files-frame]')).toBeGreaterThan(512);
  },
};

/** The same in a phone's window. */
export const FilesPlacedNarrow: Story = {
  args: { run: withFiles(CHANGES) },
  parameters: ON_THE_RUN,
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
export const NoFilePlaced: Story = {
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
          run={RUN.metadata.name}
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

/** Open wide, from the reader: the viewer opens over it, and Escape closes the viewer alone, the reader still standing. */
export const FilesOpenWide: Story = {
  parameters: { at: ON_RUN },
  render: () => <ReaderOverRun />,
  play: async ({ userEvent: user }) => {
    const reader = await opened();
    await compared(reader);
    await user.click(within(reader).getByRole('link', { name: 'Open wide' }));
    const viewer = await screen.findByRole('dialog', { name: STEP.name });
    await compared(viewer);
    await expect(viewer.contains(reader)).toBe(false);
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog', { name: STEP.name })).toBeNull());
    await expect(reader.isConnected, 'the reader still stands').toBe(true);
    await expect(screen.getByRole('dialog')).toBe(reader);
    await expect(reader.querySelector('[data-files-frame]')).toBeVisible();
    await user.click(within(reader).getByText(REPORT));
    await waitFor(() => expect(screen.queryByRole('tooltip'), 'the way back to the press said its name').toBeNull());
  },
};
