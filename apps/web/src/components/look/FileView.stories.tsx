import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import type { ReactNode } from 'react';
import type { FileKey } from '@/lib/fileKeys';
import { settled } from '../../../.storybook/play';
import { Body, Title } from '@/components/ui/ds';
import { Markdown } from '../markdown/Markdown';
import { FileView } from './FileView';
import { Glyph } from './Glyph';
import { MarkOutline } from './GraphMark';

/**
 * The board's one file reader: a header with Read and Source, the keys a file sets in a table, each value drawn by its type, then the
 * file's body; or the file as written. The data is story data: a step's file, an agent's file and a card.
 */
const NOTES = Array.from({ length: 57 }, (_, i) => `note-${i + 1}-on-the-runs-page`);

const STEP_SOURCE = [
  '---',
  'kind: step',
  'place: folder',
  'owner: Sam',
  'output: draft.schema.json',
  'reviewers: [mara, ines]',
  `notes: [${NOTES.join(', ')}]`,
  '---',
].join('\n');

const MEANINGS: Readonly<Record<string, string>> = {
  kind: 'What the node is.',
  place: 'Where the step works.',
  owner: 'Who answers for the file.',
  output: 'A schema file beside it.',
  reviewers: 'Who reads it before it is done.',
  notes: 'Every note the file keeps.',
};

const stepKeys: FileKey[] = [
  { key: 'kind', meaning: MEANINGS.kind, value: { type: 'mark', word: 'step', kind: 'step' } },
  { key: 'place', meaning: MEANINGS.place, value: { type: 'text', text: 'folder', mono: true } },
  { key: 'owner', meaning: MEANINGS.owner, value: { type: 'text', text: 'Sam' } },
  { key: 'output', meaning: MEANINGS.output, value: { type: 'file', name: 'draft.schema.json', open: () => {} } },
  { key: 'reviewers', meaning: MEANINGS.reviewers, value: { type: 'chips', items: ['mara', 'ines'], many: 'reviewers' } },
  { key: 'notes', meaning: MEANINGS.notes, value: { type: 'chips', items: NOTES, many: 'notes' } },
];

const AGENT_SOURCE = [
  '---',
  'role: Copy editor',
  'skills: proofread, tidy-up',
  'notes: [' + NOTES.join(', ') + ']',
  'output: editor.schema.json',
  '---',
  '',
  'You are the editor. **Ask** before you cut, and keep each question short.',
].join('\n');

const agentKeys: FileKey[] = [
  { key: 'role', meaning: null, value: { type: 'text', text: 'Copy editor' } },
  {
    key: 'skills',
    meaning: 'The skills its sessions are given.',
    value: { type: 'chips', items: ['proofread', 'tidy-up'], many: 'skills' },
  },
  { key: 'notes', meaning: MEANINGS.notes, value: { type: 'chips', items: NOTES, many: 'notes' } },
  { key: 'output', meaning: MEANINGS.output, value: { type: 'file', name: 'editor.schema.json', open: () => {} } },
];

const CARD_SOURCE = ['---', 'workflow: tidy', 'model: write=opus', '---', 'Fix the typo on the runs page.'].join('\n');

const cardKeys: FileKey[] = [
  { key: 'workflow', meaning: 'what runs the card when it is started', value: { type: 'text', text: 'tidy', mono: true } },
  {
    key: 'model',
    meaning: 'the model a step runs on in the run it starts',
    value: { type: 'chips', items: ['write=opus'], many: 'model' },
  },
];

const body = (children: ReactNode) => (
  <Body size="medium" component="div" className="space-y-2">
    {children}
  </Body>
);

const meta: Meta<typeof FileView> = {
  title: 'Look/FileView',
  component: FileView,
  args: {
    glyph: <MarkOutline kind="step" size={16} />,
    name: 'draft.md',
    kind: 'step',
    path: 'drafts/draft.md',
    source: STEP_SOURCE,
    keys: stepKeys,
  },
};
export default meta;
type Story = StoryObj<typeof meta>;

/**
 * A step's file in Read: a row for each key it sets and none for one it leaves out; the kind with its outline, the schema as a file, the
 * long fence folded behind its count.
 */
export const StepRead: Story = {
  play: async ({ canvasElement }) => {
    const rows = [...canvasElement.querySelectorAll('[data-key]')].map((row) => row.getAttribute('data-key'));
    await expect(rows).toEqual(['kind', 'place', 'owner', 'output', 'reviewers', 'notes']);
    await expect(canvasElement.querySelector('[data-key=kind] [data-mark-outline]')).not.toBeNull();
    await expect(canvasElement.querySelector('[data-key=output] [data-glyph=schema]')).not.toBeNull();
    await expect(canvasElement.querySelector('[data-key=notes] [data-fold]')).toHaveTextContent('57 notes');
    await expect(canvasElement.querySelector('[data-key=notes] [data-chips]')).toBeNull();
    for (const key of rows) {
      const title = canvasElement.querySelector(`[data-key=${key}] [title]`)?.getAttribute('title');
      await expect(title, `${key}'s meaning on hover`).toBe(MEANINGS[key!]);
    }
    await settled(canvasElement);
  },
};

/**
 * The same file with Source pressed: its 8 lines as written, the frontmatter muted, nothing after the closing fence, and the button
 * now reading Read.
 */
export const StepSource: Story = {
  play: async ({ canvasElement, userEvent }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: 'Source' }));
    const lines = [...canvasElement.querySelectorAll('[data-line]')];
    await expect(lines).toHaveLength(8);
    await expect(lines.map((line) => line.textContent).join('\n')).toBe(STEP_SOURCE);
    await expect(lines.at(-1)).toHaveTextContent('---');
    await expect(canvasElement.querySelector('[data-key]')).toBeNull();
    await expect(canvas.getByRole('button', { name: 'Read' })).toBeVisible();
    await settled(canvasElement);
  },
};

/** An agent's file: chips for its lists, its schema as a file, its instructions as the body. */
export const AgentRead: Story = {
  args: {
    glyph: <Glyph name="agents" size={20} />,
    name: 'editor.md',
    kind: 'agent',
    path: 'agents/editor.md',
    source: AGENT_SOURCE,
    keys: agentKeys,
    children: body(
      <>
        <Title size="small" component="h3">
          Instructions
        </Title>
        <Markdown>{'You are the editor. **Ask** before you cut, and keep each question short.'}</Markdown>
      </>,
    ),
  },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-key=skills] [data-chips]')).toHaveTextContent('proofread');
    await expect(canvasElement.querySelector('[data-key=notes] [data-fold]')).toHaveTextContent('57 notes');
    await settled(canvasElement);
  },
};

/** A card's file: only the keys the card sets. */
export const CardRead: Story = {
  args: {
    glyph: <Glyph name="inbox" size={20} />,
    name: 'fix-the-typo.md',
    kind: 'card',
    path: 'inbox/fix-the-typo.md',
    source: CARD_SOURCE,
    keys: cardKeys,
    children: body(<p>Fix the typo on the runs page.</p>),
  },
  play: async ({ canvasElement }) => {
    await expect([...canvasElement.querySelectorAll('[data-key]')]).toHaveLength(2);
    await settled(canvasElement);
  },
};

/** The folded list opened: its count says it is open, and the names are in a box that scrolls on its own. */
export const ListOpened: Story = {
  play: async ({ canvasElement, userEvent }) => {
    const fold = canvasElement.querySelector<HTMLElement>('[data-fold]')!;
    await userEvent.click(fold);
    await expect(fold).toHaveAttribute('aria-expanded', 'true');
    const box = canvasElement.querySelector<HTMLElement>('[data-key=notes] [data-chips]')!;
    await expect(box.scrollHeight).toBeGreaterThan(box.clientHeight);
    await settled(canvasElement);
  },
};

/** At 360 pixels the key sits above its value, Source wraps inside its box and nothing is wider than the frame. */
export const Narrow: Story = {
  render: (args) => (
    <div style={{ width: 360 }}>
      <FileView {...args} />
    </div>
  ),
  play: async ({ canvasElement, userEvent }) => {
    const row = canvasElement.querySelector('[data-key=place]')!;
    const [key, value] = [row.querySelector('[role=rowheader]')!, row.querySelector('[data-value]')!];
    await expect(key.getBoundingClientRect().bottom).toBeLessThanOrEqual(value.getBoundingClientRect().top);
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Source' }));
    const box = canvasElement.querySelector<HTMLElement>('[data-source]')!;
    await expect(box.scrollWidth).toBeLessThanOrEqual(box.clientWidth);
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Read' }));
    await settled(canvasElement);
  },
};

/** At 1280 pixels the key and its value sit side by side, in two columns. */
export const Wide: Story = {
  render: (args) => (
    <div style={{ width: 1280 }}>
      <FileView {...args} />
    </div>
  ),
  play: async ({ canvasElement }) => {
    const row = canvasElement.querySelector('[data-key=place]')!;
    const [key, value] = [row.querySelector('[role=rowheader]')!, row.querySelector('[data-value]')!];
    await expect(value.getBoundingClientRect().left).toBeGreaterThan(key.getBoundingClientRect().right - 1);
    await settled(canvasElement);
  },
};
