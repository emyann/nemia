import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import { Receipts } from './Receipts';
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
