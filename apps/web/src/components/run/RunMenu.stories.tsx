import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { http, HttpResponse } from 'msw';
import { page } from 'vitest/browser';
import { runActionsOf } from '@/lib/runActions';
import { RunMenu } from './RunMenu';
import { CODES, runOf, stepOf, tryOf } from '../../../.storybook/fixtures/steps';
import { TARGET_RUNS } from '../../../.storybook/fixtures/runs';

/** A try at work: one a person may remove, or hold. */
const TRY_AT_WORK = { ...runOf(stepOf(CODES.work, [tryOf(1, CODES.work, false, null)])), try: { agent: 'scribe' } };

/** A try over and held, its worktrees and files on disk: one a person may remove, lift and prune, every kind of action at once. */
const HELD_OVER = {
  ...runOf(stepOf(CODES.done, [tryOf(1, CODES.done, true, null)])),
  try: { agent: 'scribe' },
  holding: { at: '2026-11-16T09:00:00.000Z', runs: [], word: 'held', blockers: [], message: '', waitingOnYou: true },
};

/** The run's actions behind one button in its header, the kit's menu: Remove for a try, Hold or Lift, and Prune, each its own question. */
const meta: Meta<typeof RunMenu> = {
  title: 'Run/RunMenu',
  component: RunMenu,
  args: { run: TRY_AT_WORK },
  render: (args) => (
    <div style={{ width: 480, minHeight: 320, display: 'flex', justifyContent: 'flex-end' }}>
      <RunMenu {...args} />
    </div>
  ),
};
export default meta;

/** The labels of the menu's items, in their order. */
const itemsOf = (menu: HTMLElement) =>
  within(menu)
    .getAllByRole('menuitem')
    .map((item) => item.textContent?.trim() ?? '');

/** Opened by a press on a try at work: Remove… and Hold…, in the order the run's actions say (`runActionsOf`). */
export const Opened: StoryObj<typeof meta> = {
  play: async ({ canvasElement, args }) => {
    await userEvent.click(within(canvasElement).getByRole('button', { name: `Actions on ${args.run.id}` }));
    const menu = await within(canvasElement.ownerDocument.body).findByRole('menu', { name: `Actions on ${args.run.id}` });
    await expect(itemsOf(menu)).toEqual(['Remove…', 'Hold…', 'Edit labels…']);
  },
};

/**
 * Opened by the keyboard on a try over and held: Tab reaches the button, Enter opens the menu on its first item, and the arrow keys walk
 * Remove…, Lift…, Prune… and Edit labels…, the run's actions in their order; Escape closes it and gives the focus back to the button.
 */
export const ByKeyboard: StoryObj<typeof meta> = {
  args: { run: HELD_OVER },
  play: async ({ canvasElement, args }) => {
    const button = within(canvasElement).getByRole('button', { name: `Actions on ${args.run.id}` });
    await userEvent.tab();
    await expect(button).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    const menu = await within(canvasElement.ownerDocument.body).findByRole('menu', { name: `Actions on ${args.run.id}` });
    const labels = runActionsOf(args.run).map((action) => action.label);
    await expect(labels).toEqual(['Remove…', 'Lift…', 'Prune…', 'Edit labels…']);
    await expect(itemsOf(menu)).toEqual(labels);
    const items = within(menu).getAllByRole('menuitem');
    await waitFor(() => expect(items[0]).toHaveFocus());
    await userEvent.keyboard('{ArrowDown}');
    await expect(items[1]).toHaveFocus();
    await userEvent.keyboard('{ArrowDown}');
    await expect(items[2]).toHaveFocus();
    await userEvent.keyboard('{ArrowDown}');
    await expect(items[3]).toHaveFocus();
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(within(canvasElement.ownerDocument.body).queryByRole('menu')).toBeNull());
    await waitFor(() => expect(button).toHaveFocus());
  },
};

/** Remove… pressed: the menu closes, and its question opens beside the button, its files' fate, Remove and Cancel, which takes it back. */
export const Asks: StoryObj<typeof meta> = {
  tags: ['network'],
  parameters: { msw: [http.get('/api/runs/:name', () => HttpResponse.json(TARGET_RUNS.x57v))] },
  play: async ({ canvasElement, args }) => {
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.click(within(canvasElement).getByRole('button', { name: `Actions on ${args.run.id}` }));
    await userEvent.click(within(await body.findByRole('menu')).getByRole('menuitem', { name: 'Remove…' }));
    const asked = await body.findByRole('dialog', { name: `Remove ${args.run.id}` });
    await expect(body.queryByRole('menu')).toBeNull();
    await expect(within(asked).getByRole('button', { name: 'Remove' })).toBeEnabled();
    await userEvent.click(within(asked).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(body.queryByRole('dialog')).toBeNull());
  },
};

/** The run as the api answers it once a label is written: labelled `size=wide`. */
const LABELLED = {
  ...TARGET_RUNS.x57v,
  metadata: { ...TARGET_RUNS.x57v.metadata, labels: { ...TARGET_RUNS.x57v.metadata.labels, size: 'wide' } },
};

/** The api's answers for the labels question: the run's object, labelled once a write came. */
const labelsApi = () => {
  let written = false;
  return [
    http.get('/api/runs/:name', () => HttpResponse.json(written ? LABELLED : TARGET_RUNS.x57v)),
    http.post('/api/namespaces/:namespace/runs/:name/labels', () => {
      written = true;
      return HttpResponse.json({ kind: 'Run', name: 'r-1', labels: { size: 'wide' }, was: {} });
    }),
  ];
};

/** Edit labels… pressed: the editor opens beside the button, a label added shows in it, written by Add alone, and Done closes it. */
export const EditsLabels: StoryObj<typeof meta> = {
  tags: ['network'],
  parameters: { msw: labelsApi() },
  play: async ({ canvasElement, args }) => {
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.click(within(canvasElement).getByRole('button', { name: `Actions on ${args.run.id}` }));
    await userEvent.click(within(await body.findByRole('menu')).getByRole('menuitem', { name: 'Edit labels…' }));
    const asked = await body.findByRole('dialog', { name: `Labels of ${args.run.id}` });
    await expect(body.queryByRole('menu')).toBeNull();
    const editor = asked.querySelector('[data-labels-edit]') as HTMLElement;
    await userEvent.type(within(editor).getByRole('textbox', { name: 'Add a label' }), 'size=wide');
    await userEvent.click(within(editor).getByRole('button', { name: 'Add' }));
    await waitFor(() => expect(editor.querySelector('[data-label="size=wide"]')).not.toBeNull());
    await userEvent.click(within(asked).getByRole('button', { name: 'Done' }));
    await waitFor(() => expect(body.queryByRole('dialog')).toBeNull());
  },
};

/** A run started from a card: the menu's last entry, Open its card, is a link, and pressed it takes the story's router to the card. */
export const OpensItsCard: StoryObj<typeof meta> = {
  args: { run: { ...TRY_AT_WORK, from: { inbox: 'add-a-flag-c4rd' } } },
  play: async ({ canvasElement, args }) => {
    const body = within(canvasElement.ownerDocument.body);
    await userEvent.click(within(canvasElement).getByRole('button', { name: `Actions on ${args.run.id}` }));
    const menu = await body.findByRole('menu');
    await expect(itemsOf(menu).at(-1)).toBe('Open its card');
    await userEvent.click(within(menu).getByRole('menuitem', { name: 'Open its card' }));
    await waitFor(() => expect(document.querySelector('[data-story-ground]')?.getAttribute('data-at')).toBe('/inbox/add-a-flag-c4rd'));
  },
};

/** Whether `box` lies inside the window, sideways. */
const inside = (box: DOMRect) => box.left >= 0 && box.right <= window.innerWidth;

/** The menu and then the labels question opened: each lies inside the window, and the page scrolls not sideways. */
async function opensWithin(canvasElement: HTMLElement, id: string) {
  const body = within(canvasElement.ownerDocument.body);
  await userEvent.click(within(canvasElement).getByRole('button', { name: `Actions on ${id}` }));
  const menu = await body.findByRole('menu');
  await expect(inside(menu.getBoundingClientRect())).toBe(true);
  await userEvent.click(within(menu).getByRole('menuitem', { name: 'Edit labels…' }));
  const asked = await body.findByRole('dialog', { name: `Labels of ${id}` });
  await expect(inside(asked.getBoundingClientRect())).toBe(true);
  await expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(document.documentElement.clientWidth);
}

/** At 360 pixels, the narrowest window: the menu and its question stay inside it, the question as wide as the window leaves it. */
export const Narrow: StoryObj<typeof meta> = {
  tags: ['network'],
  parameters: { msw: labelsApi() },
  render: (args) => (
    <div style={{ minHeight: 320, display: 'flex', justifyContent: 'flex-end' }}>
      <RunMenu {...args} />
    </div>
  ),
  beforeEach: async () => {
    const { innerWidth, innerHeight } = window;
    await page.viewport(360, 800);
    return async () => {
      await page.viewport(innerWidth, innerHeight);
    };
  },
  play: async ({ canvasElement, args }) => opensWithin(canvasElement, args.run.id),
};

/** At a wide window, the menu at the right of a full-width bar: the menu and its question open inside it. */
export const Wide: StoryObj<typeof meta> = {
  tags: ['network'],
  parameters: { msw: labelsApi() },
  render: (args) => (
    <div style={{ width: '100%', minHeight: 320, display: 'flex', justifyContent: 'flex-end' }}>
      <RunMenu {...args} />
    </div>
  ),
  beforeEach: async () => {
    const { innerWidth, innerHeight } = window;
    await page.viewport(1600, 900);
    return async () => {
      await page.viewport(innerWidth, innerHeight);
    };
  },
  play: async ({ canvasElement, args }) => opensWithin(canvasElement, args.run.id),
};
