import type { ReactNode } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import type { WorkflowListing } from '@/lib/api/workflows';
import { BUILD, NIGHTLY, QUICK, TRIGGERS } from '../../../.storybook/fixtures/workflows';
import { scaled } from '../../../.storybook/scales';
import { startsOf } from '@/lib/triggers';
import { WorkflowAside, WorkflowSteps } from './WorkflowSteps';

/** The page's column at `width` pixels, as the frame's main is: the table lays out by the room it has. */
const column = (width: number, children: ReactNode) => (
  <div className="@container/page" style={{ width }}>
    {children}
  </div>
);

/** A workflow's steps table and its aside, one story a width and a workflow. */
const meta: Meta<typeof WorkflowSteps> = { title: 'Pages/Workflow/Steps', component: WorkflowSteps, decorators: [scaled], args: {} };
export default meta;

type Story = StoryObj<typeof WorkflowSteps>;

/** The table of `workflow` with its aside under it, at `width` pixels. */
const drawn = (workflow: WorkflowListing, width: number) =>
  column(
    width,
    <div className="space-y-6">
      <WorkflowSteps workflow={workflow} />
      <WorkflowAside workflow={workflow} starts={startsOf(workflow.name, TRIGGERS)} factory="nemia" />
    </div>,
  );

/** The left edge of each row's cell `cell`: one number where the columns line up. */
const edges = (root: HTMLElement, cell: string) =>
  new Set([...root.querySelectorAll(cell)].map((one) => Math.round(one.getBoundingClientRect().left)));

/**
 * Build, wide: a line a step, each tagged from its own keys and the routes that lead to it, its agent with model and effort, its budget,
 * the columns in line.
 */
export const Wide: Story = {
  render: () => drawn(BUILD, 1100),
  play: async ({ canvasElement }) => {
    const table = within(canvasElement);
    await expect(table.getByText('waits for your approval')).toBeVisible();
    await expect(table.getByText('routes: spec · cut')).toBeVisible();
    await expect(table.getByText('only on spec')).toBeVisible();
    await expect(table.getByText('only on cut')).toBeVisible();
    await expect(table.getByText('back to implement, up to 5 rounds')).toBeVisible();
    await expect(table.getByText('waits on ci · turn')).toBeVisible();
    await expect(table.getByText('once for each item of design.parts')).toBeVisible();
    for (const cell of ['[data-step-cell]', '[data-agent-cell]', '[data-budget-cell]'])
      await expect(edges(canvasElement, cell).size, cell).toBe(1);
    await expect(table.getByRole('link', { name: 'design' })).toHaveAttribute('href', '/workflows/repo/build/design');
  },
};

/** Build at 360 pixels: each row stacks, the step and its tags, then its agent, then its budget; nothing clips. */
export const Narrow: Story = {
  render: () => drawn(BUILD, 360),
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByText('only on spec')).toBeVisible();
    await expect(within(canvasElement).getByText('only on cut')).toBeVisible();
    await expect(edges(canvasElement, '[data-step-cell]').size, 'steps line up').toBe(1);
    await expect(edges(canvasElement, '[data-line]').size, 'each row has one line, drawn only where it has something').toBe(1);
    await expect(canvasElement.querySelectorAll('[data-line]').length, 'only the steps that have an agent or a budget draw one').toBe(4);
    const dashes = [...canvasElement.querySelectorAll<HTMLElement>('[data-line] [aria-hidden="true"]')].filter(
      (one) => one.textContent?.trim() === '—' && one.offsetParent !== null,
    );
    await expect(dashes.length, 'no dash stands for a missing agent or budget').toBe(0);
    await expect(canvasElement.querySelector('[data-line]')?.textContent, 'agent, model, effort and budget on one line').toContain('opus');
    await expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(document.documentElement.clientWidth);
  },
};

/** Nightly, wide: a gate on its first step and two commands with no agent, so their agent cell says a dash. */
export const NightlyWide: Story = {
  render: () => drawn(NIGHTLY, 1100),
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getAllByText('—').length).toBeGreaterThan(0);
    await expect(canvasElement.querySelector('[data-workflow-aside]')?.textContent).toContain('Europe/Paris');
    await expect(canvasElement.querySelector('[data-workflow-aside] [data-glyph="schedule"]')).not.toBeNull();
  },
};

/** Quick, at a column of two cards' room: its table stacks below the room a table needs and takes its columns above it. */
export const Middle: Story = { render: () => drawn(QUICK, 820) };
