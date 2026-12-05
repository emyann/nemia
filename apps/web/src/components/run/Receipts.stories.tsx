import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import { Receipts } from './Receipts';
import { CODES, PLAN, runOf, stepOf, tryOf } from '../../../.storybook/fixtures/steps';

/** The run's receipts, a story a state: here the Skills fold, the skills each step's sessions loaded. */
const meta: Meta = { title: 'Run/Receipts' };
export default meta;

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
  skills,
});

/** Two tries of a step: the first loaded one skill by the tool and read another by path; the second's session did not say. */
export const SkillsLoaded: StoryObj<{ open: boolean }> = {
  args: { open: true },
  render: ({ open }) => (
    <div style={{ maxWidth: 880 }}>
      <Receipts
        run={runOf({
          ...stepOf(CODES.done, [tryOf(1, CODES.done, true, PLAN)]),
          timeline: [
            tried(1, [
              { skill: 'look', by: 'tool', origin: 'repository', file: null },
              { skill: 'grill-me', by: 'path', origin: null, file: '/h/grill-me/SKILL.md' },
            ]),
            tried(2, null),
          ],
        })}
        open={open}
      />
    </div>
  ),
  play: async ({ canvasElement }) => {
    const fold = canvasElement.querySelector('[data-receipt="skills"]');
    await expect(fold).not.toBeNull();
    const rows = within(fold as HTMLElement);
    await expect(rows.getByText('look · repository, grill-me · origin not known · read by path')).toBeTruthy();
    await expect(fold?.textContent).not.toContain('try 2');
  },
};
