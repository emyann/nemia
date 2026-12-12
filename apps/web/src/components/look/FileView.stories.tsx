import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import type { ReactNode } from 'react';
import { agentFileKeys, stepFileKeys, type FileKey } from '@/lib/fileKeys';
import { settled } from '../../../.storybook/play';
import { Markdown } from '../markdown/Markdown';
import { FileView } from './FileView';
import { Glyph } from './Glyph';
import { MarkOutline } from './GraphMark';

/**
 * The board's one file reader: a header with Read and Source, the keys a file sets in a table, each value drawn by its type, then the
 * file's body; or the file as written. The data is story data: a step's file, an agent's file and a card.
 */
const FENCE = Array.from({ length: 57 }, (_, i) => `Bash(tool${i + 1} *)`);

const STEP_SOURCE = [
  '---',
  'kind: step',
  'place: folder',
  'slot: none',
  'memoryRequest: 1Gi',
  'produces: intake',
  'output: intake.schema.json',
  'tally: [ready, questions]',
  'retries: 2',
  `disallowedTools: [${FENCE.join(', ')}]`,
  '---',
].join('\n');

const MEANINGS: Readonly<Record<string, string>> = {
  kind: 'What the node is: step, condition, workflow, card, command or wait.',
  place: 'Where the step works: git, or a folder the run makes.',
  slot: 'The one a step takes in the factory: none, or none of its own.',
  memoryRequest: 'The memory each session of the step asks of the machine.',
  produces: 'The handoff this node produces.',
  output: 'A JSON Schema file beside the step: what its closeout declares.',
  tally: "What stats count of the step's closeouts.",
  retries: 'How many times the run re-files the step after its check refuses it.',
  disallowedTools: 'What the session may not have, in permission rules.',
};

const stepKeys = stepFileKeys(
  {
    kind: 'step',
    place: 'folder',
    slot: 'none',
    memoryRequest: '1Gi',
    produces: 'intake',
    output: 'intake.schema.json',
    tally: ['ready', 'questions'],
    retries: 2,
    disallowedTools: FENCE,
  },
  Object.entries(MEANINGS).map(([key, meaning]) => ({ key, value: null, meaning })),
  () => {},
);

const AGENT_SOURCE = [
  '---',
  'role: Product engineer',
  'description: Turns an idea into an intent a team can build.',
  'harness: claude',
  'model: fable',
  'skills: grilling, grill-me',
  'tools: Read, Grep, Glob',
  'output: iris.schema.json',
  '---',
  '',
  'You are Iris. **Ask** before you write, and keep each question short.',
].join('\n');

const agentKeys = agentFileKeys(
  {
    role: 'Product engineer',
    description: 'Turns an idea into an intent a team can build.',
    keys: { harness: 'claude', model: 'fable', tools: 'Read, Grep, Glob', disallowedTools: FENCE.join(', '), output: 'iris.schema.json' },
    skills: 'grilling, grill-me',
    mcp: null,
    harnessPrompt: null,
  },
  { keys: [{ key: 'model', meaning: 'The model the session runs on.', kind: 'text', choices: null, byHarness: null }] },
  () => {},
);

const CARD_SOURCE = ['---', 'workflow: quick', 'model: implement=fable', '---', 'Fix the typo on the runs page.'].join('\n');

const cardKeys: FileKey[] = [
  { key: 'workflow', meaning: 'what runs the card when it is started', value: { type: 'text', text: 'quick', mono: true } },
  { key: 'model', meaning: 'the model a step runs on in the run it starts', value: { type: 'chips', items: ['implement=fable'] } },
];

const body = (children: ReactNode) => <div className="space-y-2 text-body-medium">{children}</div>;

const meta: Meta<typeof FileView> = {
  title: 'Look/FileView',
  component: FileView,
  args: {
    glyph: <MarkOutline kind="step" size={16} />,
    name: 'intake.md',
    kind: 'step',
    path: 'workflows/intake/intake.md',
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
    await expect(rows).toEqual(['kind', 'place', 'slot', 'memoryRequest', 'produces', 'output', 'tally', 'disallowedTools']);
    await expect(canvasElement.querySelector('[data-key=kind] [data-mark-outline]')).not.toBeNull();
    await expect(canvasElement.querySelector('[data-key=output] [data-glyph=schema]')).not.toBeNull();
    await expect(canvasElement.querySelector('[data-key=disallowedTools] [data-fold]')).toHaveTextContent('57 calls refused');
    await expect(canvasElement.querySelector('[data-key=disallowedTools] [data-chips]')).toBeNull();
    for (const key of rows) {
      const title = canvasElement.querySelector(`[data-key=${key}] [title]`)?.getAttribute('title');
      await expect(title, `${key}'s meaning on hover`).toBe(MEANINGS[key!]);
    }
    await settled(canvasElement);
  },
};

/**
 * The same file with Source pressed: its 11 lines as written, the frontmatter muted, nothing after the closing fence, and the button
 * now reading Read.
 */
export const StepSource: Story = {
  play: async ({ canvasElement, userEvent }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: 'Source' }));
    const lines = [...canvasElement.querySelectorAll('[data-line]')];
    await expect(lines).toHaveLength(11);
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
    name: 'iris.md',
    kind: 'agent',
    path: 'agents/iris.md',
    source: AGENT_SOURCE,
    keys: agentKeys,
    children: body(
      <>
        <h3 className="text-title-small">Instructions</h3>
        <Markdown>{'You are Iris. **Ask** before you write, and keep each question short.'}</Markdown>
      </>,
    ),
  },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-key=skills] [data-chips]')).toHaveTextContent('grilling');
    await expect(canvasElement.querySelector('[data-key=disallowedTools] [data-fold]')).toHaveTextContent('57 calls refused');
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
    const box = canvasElement.querySelector<HTMLElement>('[data-chips]')!;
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
