import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import { page } from 'vitest/browser';
import { Receipts } from './Receipts';
import { FOLDER_LATER } from '../../../.storybook/fixtures/owes';
import { CODES, PLAN, runOf, stepOf, tryOf } from '../../../.storybook/fixtures/steps';

/** The run's receipts, a story a state: the links at the foot of the page, and a receipt opened in its sheet by the address. */
const meta: Meta<typeof Receipts> = { title: 'Run/Receipts', component: Receipts };
export default meta;
type Story = StoryObj<typeof Receipts>;

const framed = (width: number) => (args: Parameters<typeof Receipts>[0]) => (
  <div style={{ width, maxWidth: '100%' }}>
    <Receipts {...args} />
  </div>
);

const DONE = runOf(stepOf(CODES.done, [tryOf(1, CODES.done, true, PLAN)]));

const SPAN = {
  taskId: 't-1',
  at: 'ended',
  filedAt: null,
  spawnedAt: null,
  endedAt: null,
  attempts: 1,
  queuedMs: null,
  ranMs: null,
  queued: '1s',
  ran: '2m',
} as const;

const tried = (
  n: number,
  skills: Array<{ skill: string; by: 'tool' | 'path'; origin: 'repository' | null; file: string | null }> | null,
) => ({
  try: n,
  round: 1,
  session: SPAN,
  sessionOf: null,
  said: null,
  check: null,
  used: null,
  ran: null,
  skills,
});

/** The links, at a wide column: each receipt the run has something of. */
export const Links: Story = {
  args: { run: DONE },
  render: framed(880),
  play: async ({ canvasElement }) => {
    const links = [...canvasElement.querySelectorAll('[data-receipt-link]')].map((l) => l.getAttribute('data-receipt-link'));
    await expect(links).toContain('ask');
    await expect(links).toContain('where');
    await expect(canvasElement.querySelector('[data-receipt-sheet]')).toBeNull();
  },
};

/** The same links at a narrow column: they wrap, and nothing scrolls sideways. */
export const LinksNarrow: Story = {
  args: { run: DONE },
  render: framed(360),
  play: async ({ canvasElement }) => {
    const box = canvasElement.querySelector<HTMLElement>('[data-receipts]')!;
    await expect(box.scrollWidth).toBeLessThanOrEqual(box.clientWidth);
  },
};

/**
 * Two tries of a step: the first loaded one skill by the tool and read another by path; the second's session did not say. The address
 * names the sheet.
 */
export const SkillsLoaded: Story = {
  tags: ['overlay'],
  parameters: { at: '/?receipt=skills' },
  args: {
    run: runOf({
      ...stepOf(CODES.done, [tryOf(1, CODES.done, true, PLAN)]),
      timeline: [
        tried(1, [
          { skill: 'look', by: 'tool', origin: 'repository', file: null },
          { skill: 'grill-me', by: 'path', origin: null, file: '/h/grill-me/SKILL.md' },
        ]),
        tried(2, null),
      ],
    }),
  },
  render: (args) => (
    <div style={{ width: 880, minHeight: 420 }}>
      <Receipts {...args} />
    </div>
  ),
  play: async ({ canvasElement }) => {
    const sheet = await within(canvasElement.ownerDocument.body).findByRole('dialog');
    const fold = sheet.querySelector('[data-receipt="skills"]');
    await expect(fold).not.toBeNull();
    const rows = within(fold as HTMLElement);
    await expect(rows.getByText('look · repository, grill-me · origin not known · read by path')).toBeTruthy();
    await expect(fold?.textContent).not.toContain('try 2');
  },
};

const HELD = {
  products: { count: 12, size: 1_468_006 },
  byproducts: { count: 7, size: 2_362_232_013, unmeasured: 1 },
  uploads: { count: 1, size: 48_128, unmeasured: 0 },
};

/** Where the run ran and what it holds on the disk: its files, its folders with one not measured yet, and what it was given. */
export const Storage: Story = {
  tags: ['overlay'],
  parameters: { at: '/?receipt=where' },
  args: { run: { ...DONE, storage: HELD } },
  render: (args) => (
    <div style={{ width: 880, minHeight: 560 }}>
      <Receipts {...args} />
    </div>
  ),
  play: async ({ canvasElement }) => {
    const sheet = await within(canvasElement.ownerDocument.body).findByRole('dialog');
    const fact = (name: string) => sheet.querySelector(`[data-fact="${name}"] dd`);
    await expect(fact('files kept')).toHaveTextContent('12 files · 1.4 MB');
    await expect(fact('folders left')).toHaveTextContent('7 folders · 2.20 GB · 1 not measured');
    await expect(fact('given to it')).toHaveTextContent('1 folder · 47.0 KB');
    await expect(sheet).toHaveTextContent("The runtime's own files are left out.");
  },
};

/** The same in a window of 360 pixels: each size wraps beside its label, whole, and nothing scrolls sideways. */
export const StorageNarrow: Story = {
  tags: ['overlay'],
  parameters: { at: '/?receipt=where' },
  args: { run: { ...DONE, storage: HELD } },
  render: (args) => (
    <div style={{ minHeight: 560 }}>
      <Receipts {...args} />
    </div>
  ),
  beforeEach: async () => {
    const { innerWidth, innerHeight } = window;
    await page.viewport(360, 800);
    return async () => {
      await page.viewport(innerWidth, innerHeight);
    };
  },
  play: async ({ canvasElement }) => {
    const sheet = await within(canvasElement.ownerDocument.body).findByRole('dialog');
    const folders = sheet.querySelector<HTMLElement>('[data-fact="folders left"] dd');
    await expect(folders).toHaveTextContent('7 folders · 2.20 GB · 1 not measured');
    await expect(folders?.getBoundingClientRect().right).toBeLessThanOrEqual(window.innerWidth);
    await expect(sheet.scrollWidth).toBeLessThanOrEqual(sheet.clientWidth);
  },
};

/** The days an ended folder run keeps its work folder and its transcripts until. */
const saysUntil = async (canvasElement: HTMLElement) => {
  const sheet = await within(canvasElement.ownerDocument.body).findByRole('dialog');
  await expect(sheet.querySelector('[data-fact="work folder"] dd')).toHaveTextContent('kept until 18 Nov');
  await expect(sheet.querySelector('[data-fact="transcripts"] dd')).toHaveTextContent('kept until 11 Dec');
  await expect(sheet.scrollWidth).toBeLessThanOrEqual(sheet.clientWidth);
};

/** What an ended folder run left, each with the day it goes. */
export const KeptUntil: Story = {
  tags: ['overlay'],
  parameters: { at: '/?receipt=where' },
  args: { run: FOLDER_LATER },
  render: Storage.render,
  play: ({ canvasElement }) => saysUntil(canvasElement),
};

/** The same in a window of 360 pixels. */
export const KeptUntilNarrow: Story = {
  tags: ['overlay'],
  parameters: { at: '/?receipt=where' },
  args: { run: FOLDER_LATER },
  render: StorageNarrow.render,
  beforeEach: StorageNarrow.beforeEach,
  play: ({ canvasElement }) => saysUntil(canvasElement),
};
