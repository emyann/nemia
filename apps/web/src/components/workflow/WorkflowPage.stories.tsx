import { QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import type { ReactNode } from 'react';
import { expect, waitFor, within } from 'storybook/test';
import { page } from 'vitest/browser';
import { factoriesQuery, factoryTriggersQuery } from '@/lib/api/factories';
import { agentQuery } from '@/lib/api/agents';
import { keyFormQuery } from '@/lib/api/builder';
import { workflowQuery, workflowsInQuery, workflowsQuery, type WorkflowListing } from '@/lib/api/workflows';
import { listing } from '../../../.storybook/fixtures/factories';
import { atRest } from '../../../.storybook/play';
import { offering } from '../../../.storybook/fixtures/factories';
import { FACTORY, seeded } from '../../../.storybook/fixtures/proposals';
import { BUILD, TRIGGERS } from '../../../.storybook/fixtures/workflows';
import { HIRED, PAPER } from '../../../.storybook/fixtures/files';
import { keyForm } from '../../../.storybook/fixtures/reviewer';
import { WorkflowPage } from './WorkflowPage';

/** The page's column at `width` pixels, as the frame's main is: its parts lay out by the room it has. */
const column = (width: number, children: ReactNode) => (
  <div className="@container/page" style={{ width }}>
    {children}
  </div>
);

/** A workflow of the person's own, with no step yet. */
const TRIAGE: WorkflowListing = { ...listing('triage'), from: 'user', dir: '/work/nemia/mine/triage' };

/** A workflow's page, one story a state: one of the person's own, which the kit's Build opens in its builder, and one not listed. */
const meta: Meta<typeof WorkflowPage> = {
  title: 'Pages/Workflow',
  component: WorkflowPage,
  args: { from: 'user', name: 'triage', address: {}, building: false },
  render: (args) => (
    <QueryClientProvider
      client={seeded([
        [factoriesQuery.queryKey, []],
        [workflowsQuery.queryKey, [TRIAGE]],
        [workflowQuery('user', 'triage').queryKey, TRIAGE],
      ])}
    >
      {column(1100, <WorkflowPage {...args} />)}
    </QueryClientProvider>
  ),
};
export default meta;

type Story = StoryObj<typeof WorkflowPage>;

/** One of yours: its folder, and the kit's small outlined Build beside Remove…. */
export const Yours: Story = {
  play: async ({ canvasElement }) => {
    const build = within(canvasElement).getByRole('button', { name: 'Build' });
    await expect(build).toHaveAttribute('data-variant', 'outlined');
  },
};

/** A name no workflow has: said not listed. */
export const NotListed: Story = {
  args: { name: 'nowhere' },
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).queryByRole('button', { name: 'Build' })).toBeNull();
  },
};

/** Build as one of yours: its mark, its steps and its aside, drawn whole. */
const SHAPED: WorkflowListing = { ...BUILD, from: 'user', dir: '/store/library/build' };

/** The page of `SHAPED` at `width` pixels, read with no factory, or in the factory `in` where it is given. */
const shaped = (args: Parameters<NonNullable<Story['render']>>[0], width: number, factory?: string) => {
  const place = { factory: FACTORY, repo: '/work/nemia' };
  return (
    <QueryClientProvider
      client={seeded([
        [factoriesQuery.queryKey, factory ? [offering()] : []],
        [workflowsQuery.queryKey, [SHAPED]],
        [workflowQuery('user', 'build').queryKey, SHAPED],
        ...(factory
          ? ([
              [workflowsInQuery(place).queryKey, [SHAPED]],
              [workflowQuery('user', 'build', place).queryKey, SHAPED],
              [
                factoryTriggersQuery(FACTORY).queryKey,
                TRIGGERS.map((one) => ({ ...one, spec: { ...one.spec, target: { ...one.spec.target, name: 'build' } } })),
              ],
            ] as Array<[readonly unknown[], unknown]>)
          : []),
      ])}
    >
      {column(width, <WorkflowPage {...args} name="build" address={factory ? { factory } : {}} />)}
    </QueryClientProvider>
  );
};

/** The columns of the steps table: every row's agent and budget start where the others' do. */
const columnsAlign = async (root: HTMLElement) => {
  for (const cell of ['[data-agent-cell]', '[data-budget-cell]'])
    await expect(new Set([...root.querySelectorAll(cell)].map((one) => Math.round(one.getBoundingClientRect().left))).size, cell).toBe(1);
  for (const row of root.querySelectorAll('[data-step-row]')) {
    const name = row.querySelector<HTMLElement>('[data-step-cell] a')!.getBoundingClientRect();
    const budget = row.querySelector<HTMLElement>('[data-budget-cell]')!.getBoundingClientRect();
    await expect(Math.abs(name.bottom - budget.bottom), "a row's first lines share one baseline").toBeLessThanOrEqual(6);
  }
};

/** The folded body shows whole lines only, and its Read more starts at the body's left edge: no line is cut at the fold. */
const foldedWhole = async (root: HTMLElement) => {
  const body = root.querySelector<HTMLElement>('[data-body]')!;
  const edge = body.getBoundingClientRect();
  const range = document.createRange();
  const walk = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
  for (let text = walk.nextNode(); text; text = walk.nextNode()) {
    range.selectNodeContents(text);
    for (const line of range.getClientRects())
      if (line.height > 0)
        await expect(line.top >= edge.bottom - 1 || line.bottom <= edge.bottom + 1, 'no line is cut by the fold').toBe(true);
  }
  const button = within(root).getByRole('button', { name: 'Read more' });
  const word = document.createRange();
  word.selectNodeContents(document.createTreeWalker(button, NodeFilter.SHOW_TEXT).nextNode()!);
  await expect(Math.abs(word.getBoundingClientRect().left - edge.left), 'Read more starts at the text edge').toBeLessThanOrEqual(1);
};

/** The aside holds a Cost line part whose form, with its Save, stays inside `within` (the aside) and the page never scrolls sideways. */
const costLineWithin = async (root: HTMLElement, within_: string) => {
  const part = root.querySelector<HTMLElement>('[data-workflow-cost-line="build"]')!;
  await expect(part, 'a Cost line part in the aside').not.toBeNull();
  await expect(within(part).getByRole('button', { name: 'Save' })).toBeVisible();
  const edge = root.querySelector<HTMLElement>(within_)!.getBoundingClientRect();
  const form = part.querySelector<HTMLElement>('form')!.getBoundingClientRect();
  await expect(form.right, 'its form stays inside the aside').toBeLessThanOrEqual(edge.right + 1);
  await expect(form.left).toBeGreaterThanOrEqual(edge.left - 1);
  await expect(document.documentElement.scrollWidth, 'the page never scrolls sideways').toBeLessThanOrEqual(
    document.documentElement.clientWidth,
  );
};

/** Wide: the description, the body folded to three lines with Read more, the shape whole, the steps table with its aside beside it. */
export const Shaped: Story = {
  render: (args) => shaped(args, 1100),
  play: async ({ canvasElement, userEvent }) => {
    const page = within(canvasElement);
    await page.findByRole('region', { name: 'Shape' });
    await expect(page.queryByRole('region', { name: 'Runs' }), 'no runs list').toBeNull();
    await expect(canvasElement.querySelectorAll('[data-step-row]').length).toBe(6);
    await columnsAlign(canvasElement);
    const more = await page.findByRole('button', { name: 'Read more' });
    const body = canvasElement.querySelector<HTMLElement>('[data-body]')!;
    await expect(body.clientHeight, 'folded').toBeLessThan(body.scrollHeight);
    await foldedWhole(canvasElement);
    await userEvent.click(more);
    await expect(page.getByRole('button', { name: 'Show less' })).toBeVisible();
    await expect(body.clientHeight, 'the whole body').toBe(body.scrollHeight);
    await expect(canvasElement.querySelector('[data-workflow-aside]'), 'the aside beside the table at this width').not.toBeNull();
    await expect(canvasElement.querySelector('[data-workflow-cost-line]'), 'no factory, no cost line').toBeNull();
    atRest();
  },
};

/** A window 2560 pixels wide: the shape at M whole, the steps table with its aside beside it, the page not scrolling. */
export const VeryWide: Story = {
  beforeEach: async () => {
    const { innerWidth, innerHeight } = window;
    await page.viewport(2560, 1200);
    return async () => {
      await page.viewport(innerWidth, innerHeight);
    };
  },
  render: (args) => shaped(args, 2520),
  play: async ({ canvasElement }) => {
    await within(canvasElement).findByRole('region', { name: 'Shape' });
    await expect(canvasElement.querySelector<HTMLElement>('[data-graph-mark]')!.dataset.size).toBe('m');
    const table = canvasElement.querySelector<HTMLElement>('[data-step-row]')!.getBoundingClientRect();
    const aside = canvasElement.querySelector<HTMLElement>('[data-workflow-aside]')!.getBoundingClientRect();
    await expect(aside.left, 'the aside stands beside the table').toBeGreaterThanOrEqual(table.right - 1);
    await columnsAlign(canvasElement);
    await expect(document.documentElement.scrollWidth, 'the page never scrolls sideways').toBeLessThanOrEqual(
      document.documentElement.clientWidth,
    );
  },
};

/** A press on a node of the shape opens the step in the side sheet: the address gains `bar=spec:…`. */
export const NodePress: Story = {
  render: (args) => shaped(args, 1100),
  play: async ({ canvasElement, userEvent }) => {
    await userEvent.click(await within(canvasElement).findByRole('button', { name: 'Inspect step design' }));
    await waitFor(() => expect(document.querySelector<HTMLElement>('[data-story-ground]')?.dataset.at).toContain('spec'));
  },
};

/** In a factory: Start run is the one filled press, and a press opens the side sheet's start with this workflow picked. */
export const InAFactory: Story = {
  render: (args) => shaped(args, 1100, FACTORY),
  play: async ({ canvasElement, userEvent }) => {
    const page = within(canvasElement);
    const start = await page.findByRole('button', { name: 'Start run' });
    await expect(canvasElement.querySelectorAll('[data-cut-button]:not([data-quiet])').length, 'one filled action').toBe(1);
    await expect(canvasElement.querySelector('[data-workflow-aside]')?.textContent).toContain('sdlc/stage=sprint');
    await costLineWithin(canvasElement, '[data-workflow-aside]');
    await userEvent.click(start);
    await waitFor(() => expect(document.querySelector<HTMLElement>('[data-story-ground]')?.dataset.at).toContain('start'));
  },
};

/** At 360 pixels: the head, the table's rows and the aside stack, the shape scrolls inside its own box and the page does not. */
export const Narrow: Story = {
  render: (args) => shaped(args, 360, FACTORY),
  play: async ({ canvasElement }) => {
    await within(canvasElement).findByRole('region', { name: 'Shape' });
    await expect(document.documentElement.scrollWidth, 'the page never scrolls sideways').toBeLessThanOrEqual(
      document.documentElement.clientWidth,
    );
    const mark = canvasElement.querySelector<HTMLElement>('[data-graph-mark]')!;
    await expect(mark.dataset.size, 'the shape is drawn at S on a narrow page').toBe('s');
    const box = mark.parentElement!;
    await expect(box.scrollWidth, 'the shape is wider than the column and scrolls in its box').toBeGreaterThan(box.clientWidth);
    await expect(getComputedStyle(box).maskImage, 'its edge fades where it scrolls').toContain('linear-gradient');
    await expect(box.getBoundingClientRect().height - mark.getBoundingClientRect().height, 'no empty band under it').toBeLessThanOrEqual(
      30,
    );
    await foldedWhole(canvasElement);
    const dashes = [...canvasElement.querySelectorAll<HTMLElement>('[data-step-row] [aria-hidden="true"]')].filter(
      (one) => one.textContent?.trim() === '—' && one.offsetParent !== null,
    );
    await expect(dashes.length, 'a stacked row draws no dash').toBe(0);
    await expect(canvasElement.querySelector('[data-workflow-aside]')).not.toBeNull();
    await costLineWithin(canvasElement, '[data-workflow-aside]');
  },
};

/** The Files tab of `PAPER`, read in the stories' factory, with the file the address names open, at `width` pixels. */
const filesOf = (args: Parameters<NonNullable<Story['render']>>[0], width: number) => {
  const place = { factory: FACTORY, repo: '/work/nemia' };
  return (
    <QueryClientProvider
      client={seeded([
        [factoriesQuery.queryKey, [offering()]],
        [workflowsInQuery(place).queryKey, [PAPER]],
        [workflowQuery('repo', 'paper', place).queryKey, PAPER],
        [factoryTriggersQuery(FACTORY).queryKey, []],
        [keyFormQuery.queryKey, keyForm],
        [agentQuery('repo', 'reviewer', place).queryKey, HIRED],
      ])}
    >
      {column(width, <WorkflowPage {...args} from="repo" name="paper" address={place} />)}
    </QueryClientProvider>
  );
};

/** Files, wide (1100 px): the map and its caption, the tree beside it ordered by use, and a step's file with what it signs off with. */
export const FilesRead: Story = {
  args: { files: { file: 'check.md' } },
  render: (args) => filesOf(args, 1100),
  play: async ({ canvasElement }) => {
    const page = within(canvasElement);
    await page.findByRole('tab', { name: 'Files', selected: true });
    await expect(page.getByText('Every node is a file of the folder. Press a node to open its file.')).toBeVisible();
    const names = [...canvasElement.querySelectorAll('[data-file-tree] [data-file-name]')].map((name) => name.textContent);
    await expect(names).toEqual([
      'WORKFLOW.md',
      'draft.md',
      'check.md',
      'check.schema.json',
      'reviewer.md',
      'reviewer.schema.json',
      'notes.md',
    ]);
    await expect(canvasElement.querySelector('[data-tile="check"]')).toHaveAttribute('aria-pressed', 'true');
    const fields = [...canvasElement.querySelectorAll('[data-signs-row] [data-field]')].map((field) => field.textContent);
    await expect(fields).toEqual(['notes', 'again']);
    await expect(canvasElement.querySelectorAll('[data-signs-row][data-ruled]')).toHaveLength(1);
    atRest();
  },
};

/** Files with Source pressed: the file as written, its frontmatter first. */
export const FilesSource: Story = {
  args: { files: { file: 'check.md' } },
  render: (args) => filesOf(args, 1100),
  play: async ({ canvasElement, userEvent }) => {
    await userEvent.click(await within(canvasElement).findByRole('button', { name: 'Source' }));
    await expect(canvasElement.querySelector('[data-source]')).toBeVisible();
    await expect(canvasElement.querySelectorAll('[data-line]')).toHaveLength(5);
    atRest();
  },
};

/** Files, narrow (400 px): the tree is the File picker, Signs off with stacks each row, and nothing runs past the column. */
export const FilesNarrow: Story = {
  args: { files: { file: 'check.md' } },
  render: (args) => filesOf(args, 400),
  play: async ({ canvasElement }) => {
    await within(canvasElement).findByRole('tab', { name: 'Files', selected: true });
    await expect(canvasElement.querySelector('[data-file-picker]')).toBeVisible();
    await expect(canvasElement.querySelector('[data-file-tree]')).not.toBeVisible();
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth);
    atRest();
  },
};
