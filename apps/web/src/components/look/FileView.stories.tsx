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
  { key: 'output', meaning: MEANINGS.output, value: { type: 'file', name: 'draft.schema.json' } },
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
  { key: 'output', meaning: MEANINGS.output, value: { type: 'file', name: 'editor.schema.json' } },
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
    about: ['drafts/draft.md'],
    content: { form: 'markdown', source: STEP_SOURCE, keys: stepKeys, read: null },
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
    about: ['agents/editor.md'],
    content: {
      form: 'markdown',
      source: AGENT_SOURCE,
      keys: agentKeys,
      read: body(
        <>
          <Title size="small" component="h3">
            Instructions
          </Title>
          <Markdown>{'You are the editor. **Ask** before you cut, and keep each question short.'}</Markdown>
        </>,
      ),
    },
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
    about: ['inbox/fix-the-typo.md'],
    content: { form: 'markdown', source: CARD_SOURCE, keys: cardKeys, read: body(<p>Fix the typo on the runs page.</p>) },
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

const CSS_SOURCE = [
  '.card {',
  '  color: #1a1a1a;',
  '  border: 1px solid rgb(0 0 0 / 20%);',
  '}',
  '',
  '@media (width < 40rem) {',
  '  .card { padding: 0 }',
  '}',
].join('\n');

const HTML_SOURCE = ['<!doctype html>', '<main class="card">', '  <h1>Runs</h1>', '  <script>alert("not run")</script>', '</main>'].join(
  '\n',
);

/** The card's own file as written, highlighted: its frontmatter as yaml, its body as markdown, in the theme's light or dark colours. */
export const CardSource: Story = {
  args: {
    glyph: <Glyph name="inbox" size={16} />,
    name: 'fix-the-typo.md',
    kind: 'card',
    about: ['inbox/fix-the-typo.md'],
    content: { form: 'markdown', source: CARD_SOURCE, keys: cardKeys, read: null },
  },
  play: async ({ canvasElement, userEvent }) => {
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Source' }));
    await expect((await within(canvasElement).findByText('tidy')).getAttribute('style')).toContain('--shiki-dark');
    await settled(canvasElement);
  },
};

/** A style sheet's source, numbered and highlighted, with no Read and Source switch. */
export const CssSource: Story = {
  args: {
    glyph: <Glyph name="code" size={16} />,
    name: 'page.css',
    kind: 'file',
    about: ['text/css', '3 KB'],
    content: { form: 'source', source: CSS_SOURCE, language: 'css' },
  },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-source]')).toHaveAttribute('data-language', 'css');
    await expect(within(canvasElement).queryByRole('button', { name: 'Source' })).toBeNull();
    await settled(canvasElement);
  },
};

/** An HTML file is drawn as its text, never as a page: no frame or object is on the screen, and its script is only text. */
export const HtmlSource: Story = {
  args: {
    glyph: <Glyph name="code" size={16} />,
    name: 'index.html',
    kind: 'file',
    about: ['text/html'],
    content: { form: 'source', source: HTML_SOURCE, language: 'html' },
  },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('iframe, object, embed, script')).toBeNull();
    await expect(canvasElement.querySelector('[data-source]')).toHaveTextContent('<h1>Runs</h1>');
    await settled(canvasElement);
  },
};

/** A text file of an extension the reader does not highlight: plain numbered lines. */
export const PlainText: Story = {
  args: {
    glyph: <Glyph name="doc" size={16} />,
    name: 'run.log',
    kind: 'file',
    about: ['text/plain'],
    content: { form: 'source', source: 'started\nstep one done\nstep two done', language: 'text' },
  },
  play: async ({ canvasElement }) => {
    await expect([...canvasElement.querySelectorAll('[data-line]')]).toHaveLength(3);
    await settled(canvasElement);
  },
};

/** A line longer than the box wraps inside it, and the box does not scroll sideways. */
export const LongLineWraps: Story = {
  render: (args) => (
    <div style={{ width: 480 }}>
      <FileView {...args} />
    </div>
  ),
  args: {
    glyph: <Glyph name="code" size={16} />,
    name: 'minified.json',
    kind: 'file',
    about: ['application/octet-stream'],
    content: {
      form: 'source',
      source: `{"items":[${Array.from({ length: 60 }, (_, i) => `"item-number-${i}"`).join(',')}]}`,
      language: 'json',
    },
  },
  play: async ({ canvasElement }) => {
    const box = canvasElement.querySelector<HTMLElement>('[data-source]')!;
    await expect(box.scrollWidth).toBeLessThanOrEqual(box.clientWidth);
    await settled(canvasElement);
  },
};

const PICTURE =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180"><rect width="320" height="180" fill="#6b7fd7"/><circle cx="110" cy="90" r="50" fill="#f2c94c"/></svg>',
  );

/** A picture the api serves as itself, previewed and contained. */
export const Picture: Story = {
  args: {
    glyph: <Glyph name="picture" size={16} />,
    name: 'shot.png',
    kind: 'file',
    about: ['image/png', '24 KB'],
    content: { form: 'picture', src: PICTURE, alt: 'shot.png' },
  },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByRole('img', { name: 'shot.png' })).toBeVisible();
    await settled(canvasElement);
  },
};

/** A file that is not text: said by its type and size, with a link that downloads it. */
export const Other: Story = {
  args: {
    glyph: <Glyph name="doc" size={16} />,
    name: 'archive.zip',
    kind: 'file',
    about: ['application/octet-stream', '2 MB'],
    content: { form: 'other', href: '/api/namespaces/default/files/file_0/content', size: '2 MB', mediaType: 'application/octet-stream' },
  },
  play: async ({ canvasElement }) => {
    const link = canvasElement.querySelector('a[download]');
    await expect(link).toHaveTextContent('Download');
    await expect(link).toHaveAttribute('download', 'archive.zip');
    await settled(canvasElement);
  },
};

/** Highlighted source at 360 pixels: the header wraps, the box holds the lines and nothing is wider than the frame. */
export const NarrowSource: Story = {
  render: (args) => (
    <div style={{ width: 360 }}>
      <FileView {...args} />
    </div>
  ),
  args: {
    glyph: <Glyph name="code" size={16} />,
    name: 'a-rather-long-stylesheet-name-for-the-board.css',
    kind: 'file',
    about: ['text/css', '3 KB'],
    content: { form: 'source', source: CSS_SOURCE, language: 'css' },
  },
  play: async ({ canvasElement }) => {
    const view = canvasElement.querySelector<HTMLElement>('[data-file-view]')!;
    await expect(view.scrollWidth).toBeLessThanOrEqual(view.clientWidth);
    await settled(canvasElement);
  },
};
