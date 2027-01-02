import type { CSSProperties } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { QueryClientProvider } from '@tanstack/react-query';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { page } from 'vitest/browser';
import { DEFAULT_NAMESPACE } from 'objects';
import { factoriesQuery } from '@/lib/api/factories';
import { nemiaQuery } from '@/lib/api/nemia';
import { runObjectQuery } from '@/lib/api/run';
import { NemiaChatProvider } from '@/lib/useNemiaChat';
import { nemiaStatus } from '../../../.storybook/fixtures/agents';
import { quietChat } from '../../../.storybook/fixtures/frame';
import { FACTORY, factoryView, seeded } from '../../../.storybook/fixtures/proposals';
import { RUN } from '../../../.storybook/viewer';
import { FrameHeader } from './FrameHeader';
import { FrameSidebarProvider, HerSheetProvider } from './HerSheet';

/** What a story of the head draws: the page at `path`. */
type Args = { path: string; width?: number | string };

/**
 * The page's head at `path`, as wide as a page's column (`width`, 720 by default; a string takes the room the story's ground leaves),
 * under the frame's own state.
 */
const drawn = ({ path, width = 720 }: Args) => (
  <FrameSidebarProvider>
    <div style={{ width, '--frame-top': '4rem' } as CSSProperties}>
      <FrameHeader path={path} />
    </div>
  </FrameSidebarProvider>
);

/**
 * The page's head on a screen wider than a tablet, a story a state: it names a page, and names nothing on an address no route has. On a
 * narrow screen the menu button and her face come first, which the frame's e2e pages hold (`sidebar`).
 */
const meta: Meta<Args> = { title: 'Frame/FrameHeader', args: { path: '/runs' }, render: drawn };
export default meta;

type Story = StoryObj<Args>;

/** A page of the store's: its name alone, no factory before it, and no menu button, the sidebar holding it. */
export const NamesThePage: Story = {
  play: async ({ canvasElement }) => {
    const head = within(canvasElement);
    await expect(head.getByRole('heading', { level: 1, name: 'Runs' })).toBeVisible();
    await expect(head.queryByRole('button')).toBeNull();
    await expect(head.queryByRole('link')).toBeNull();
    await expect(canvasElement.querySelector('[data-factory-mark]')).toBeNull();
  },
};

/** A factory's page: the factory's mark and name, a slash, then the page's name; the factory's name leads to its Runs. */
export const NamesTheFactory: Story = {
  args: { path: `/factories/${FACTORY}/proposals` },
  render: (args) => (
    <QueryClientProvider client={seeded([[factoriesQuery.queryKey, [factoryView(DEFAULT_NAMESPACE, true), factoryView(FACTORY)]]])}>
      {drawn(args)}
    </QueryClientProvider>
  ),
  play: async ({ canvasElement }) => {
    const head = within(canvasElement);
    const factory = head.getByRole('link', { name: FACTORY });
    await expect(factory).toBeVisible();
    await expect(factory.querySelector('[data-factory-mark]')).not.toBeNull();
    const name = head.getByRole('heading', { level: 1, name: 'Proposals' });
    await expect(name).toBeVisible();
    await expect(head.getByText('/', { exact: true })).toBeVisible();
    await expect(factory.compareDocumentPosition(name) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await userEvent.click(factory);
    await waitFor(() =>
      expect(canvasElement.querySelector('[data-story-ground]')?.getAttribute('data-at')).toBe(`/factories/${FACTORY}/runs`),
    );
    await userEvent.unhover(factory);
    factory.blur();
  },
};

/** The head of a factory's Runs: its name, and at the right the one filled press, Start a run, which opens the start in the side sheet. */
export const StartsARun: Story = {
  args: { path: `/factories/${FACTORY}/runs` },
  render: (args) => (
    <QueryClientProvider client={seeded([[factoriesQuery.queryKey, [factoryView(DEFAULT_NAMESPACE, true), factoryView(FACTORY)]]])}>
      {drawn(args)}
    </QueryClientProvider>
  ),
  play: async ({ canvasElement, userEvent }) => {
    const head = within(canvasElement);
    const start = await head.findByRole('button', { name: 'Start a run' });
    await expect(head.getAllByRole('button')).toHaveLength(1);
    await expect(start).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(start);
    await waitFor(() => expect(start).toHaveAttribute('aria-expanded', 'true'));
  },
};

/** A factory whose name cannot fit the row, on its Runs. */
const LONG = 'a-factory-with-a-name-far-too-long-for-the-row';

/** The head of the long-named factory's Runs in a column `width` wide, as the narrow-column stories draw it. */
const longNamed = (args: Args) => (
  <QueryClientProvider client={seeded([[factoriesQuery.queryKey, [factoryView(DEFAULT_NAMESPACE, true), factoryView(LONG)]]])}>
    {drawn(args)}
  </QueryClientProvider>
);

/**
 * Reads the head's row: the crumb is as `crumb` says (`cut`: drawn and truncated, its mark whole and clear of the page's name;
 * `hidden`: not drawn, the row having no room for it), the page's name stands clear of it, and the action stays whole inside the row's
 * right edge, which is the screen's.
 */
/** The boxes of the head and of every child of its row, one line each, for a failing check to say what overflows. */
function boxesOf(canvasElement: HTMLElement) {
  const head = canvasElement.querySelector('[data-frame-header]')!;
  const line = (el: Element) => {
    const box = el.getBoundingClientRect();
    const mark = [...el.attributes].find((a) => a.name.startsWith('data-'))?.name ?? '';
    return `${el.tagName.toLowerCase()}[${mark}] left ${Math.round(box.left)} right ${Math.round(box.right)} width ${Math.round(box.width)}`;
  };
  return [`window ${window.innerWidth}`, line(head), ...[...(head.querySelector('[data-frame-head-row]')?.children ?? [])].map(line)].join(
    '; ',
  );
}

async function rowHolds(canvasElement: HTMLElement, crumb: 'cut' | 'hidden') {
  const head = within(canvasElement);
  const start = await head.findByRole('button', { name: 'Start a run' });
  const row = canvasElement.querySelector('[data-frame-header]')!.getBoundingClientRect();
  const link = canvasElement.querySelector('[data-head-factory]')!;
  const mark = canvasElement.querySelector('[data-factory-mark]')!.getBoundingClientRect();
  const name = canvasElement.querySelector('[data-page-name]')!.getBoundingClientRect();
  const press = start.getBoundingClientRect();
  await expect(link.getClientRects().length > 0).toBe(crumb === 'cut');
  await expect(press.right, boxesOf(canvasElement)).toBeLessThanOrEqual(row.right + 1);
  await expect(name.right).toBeLessThanOrEqual(press.left + 1);
  if (crumb === 'cut') {
    const label = link.querySelector('.truncate')!;
    await expect(label.scrollWidth).toBeGreaterThan(label.clientWidth);
    await expect(mark.width).toBeGreaterThanOrEqual(20);
    await expect(mark.right).toBeLessThanOrEqual(name.left + 1);
    await expect(link.getBoundingClientRect().right).toBeLessThanOrEqual(name.left + 1);
  }
  await expect(start.scrollWidth).toBeLessThanOrEqual(start.clientWidth + 1);
  await expect(canvasElement.querySelector('[data-frame-header]')!.scrollWidth).toBeLessThanOrEqual(row.width + 1);
}

/** In a 640 px column a long factory name is cut, and Start a run stays whole beside the page's name. */
export const LongNameAt640: Story = {
  args: { path: `/factories/${LONG}/runs`, width: 640 },
  render: longNamed,
  play: async ({ canvasElement }) => rowHolds(canvasElement, 'cut'),
};

/** A 360 px column in a wide window: the crumb has no room and is not drawn; the name and the action are whole. */
export const LongNameAt360: Story = {
  args: { path: `/factories/${LONG}/runs`, width: 360 },
  render: longNamed,
  play: async ({ canvasElement }) => rowHolds(canvasElement, 'hidden'),
};

/** The head as a phone draws it: the window itself 360 px wide, so the menu button leads and the row's edges are `px-3`. */
const phone = (args: Args) => (
  <QueryClientProvider
    client={seeded([
      [factoriesQuery.queryKey, [factoryView(DEFAULT_NAMESPACE, true), factoryView(FACTORY)]],
      [nemiaQuery.queryKey, nemiaStatus('edit')],
    ])}
  >
    <NemiaChatProvider>
      <HerSheetProvider>{drawn(args)}</HerSheetProvider>
    </NemiaChatProvider>
  </QueryClientProvider>
);

/**
 * At a real 360 px window (`useIsMobile` is true, which a narrow div in a wide window never makes it): the menu button leads, her face
 * follows it, the crumb is not drawn, and the page's name and Start a run (the play icon alone, named Start a run) all end inside the
 * screen, clear of each other. The head fills the
 * room the story's ground leaves, as the frame's does the window, so the story's own margin is not counted as the row's overflow.
 */
export const OnAPhone: Story = {
  tags: ['network'],
  args: { path: `/factories/${FACTORY}/runs`, width: '100%' },
  parameters: { msw: quietChat },
  render: phone,
  beforeEach: async () => {
    const { innerWidth, innerHeight } = window;
    await page.viewport(360, 800);
    return async () => {
      await page.viewport(innerWidth, innerHeight);
    };
  },
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(canvasElement.querySelector('[data-menu-button]')).not.toBeNull());
    await rowHolds(canvasElement, 'hidden');
    const press = within(canvasElement).getByRole('button', { name: 'Start a run' }).getBoundingClientRect();
    await expect(press.right, boxesOf(canvasElement)).toBeLessThanOrEqual(window.innerWidth);
    await expect(press.left).toBeGreaterThanOrEqual(0);
    const face = canvasElement.querySelector('[data-nemia-face]')!.getBoundingClientRect();
    const menu = canvasElement.querySelector('[data-menu-button]')!.getBoundingClientRect();
    await expect(face.width, boxesOf(canvasElement)).toBeGreaterThan(0);
    await expect(menu.right, boxesOf(canvasElement)).toBeLessThanOrEqual(face.left + 1);
    await expect(face.right, boxesOf(canvasElement)).toBeLessThanOrEqual(
      canvasElement.querySelector('[data-page-name]')!.getBoundingClientRect().left + 1,
    );
    await expect(press.width, boxesOf(canvasElement)).toBeLessThan(100);
  },
};

/** A run of the factory, by a title longer than a narrow row. */
const TITLED = {
  ...RUN,
  spec: { ...RUN.spec, brief: 'Start every page at the left edge of its frame, under one name, at every width\n\nAs the owner asked.' },
};

/** Its page's path, under the factory. */
const TITLED_AT = `/factories/${FACTORY}/runs/${RUN.metadata.name}`;

/** The head over the factory and the titled run, as read. */
const overRun = (args: Args) => (
  <QueryClientProvider
    client={seeded([
      [factoriesQuery.queryKey, [factoryView(DEFAULT_NAMESPACE, true), factoryView(FACTORY)]],
      [runObjectQuery(RUN.metadata.name).queryKey, TITLED],
    ])}
  >
    {drawn(args)}
  </QueryClientProvider>
);

/** The levels the head draws, in their order: each link's words and where it leads. */
const levelsIn = (canvasElement: HTMLElement) =>
  [...canvasElement.querySelectorAll('nav[aria-label="Where you are"] a')]
    .filter((link) => link.getClientRects().length > 0)
    .map((link) => [link.querySelector('.truncate')?.textContent, link.getAttribute('href')]);

/** A place under another: the factory, Settings as a link, then the page's own name. */
export const PlaceUnderAnother: Story = {
  args: { path: `/factories/${FACTORY}/roles` },
  render: overRun,
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).getByRole('heading', { level: 1, name: 'Roles' })).toBeVisible();
    await expect(levelsIn(canvasElement)).toEqual([
      [FACTORY, `/factories/${FACTORY}/runs`],
      ['Settings', `/factories/${FACTORY}/settings`],
    ]);
  },
};

/** A run's step: each level above it a link, the run by its title, and no name, which the page itself says. */
export const WayToAStep: Story = {
  args: { path: `${TITLED_AT}/steps/plan`, width: 1040 },
  render: overRun,
  play: async ({ canvasElement }) => {
    await expect(within(canvasElement).queryByRole('heading')).toBeNull();
    await expect(levelsIn(canvasElement)).toEqual([
      [FACTORY, `/factories/${FACTORY}/runs`],
      ['Runs', `/factories/${FACTORY}/runs`],
      ['Start every page at the left edge of its frame, under one name, at every width', TITLED_AT],
    ]);
  },
};

/** The same in a 360 px column: the nearest level alone, its long title cut on one line inside the row. */
export const WayToAStepAt360: Story = {
  args: { path: `${TITLED_AT}/steps/plan`, width: 360 },
  render: overRun,
  play: async ({ canvasElement }) => {
    await expect(levelsIn(canvasElement).map(([, href]) => href)).toEqual([TITLED_AT]);
    const label = canvasElement.querySelector('[data-head-level="run"] .truncate')!;
    await expect(label.scrollWidth).toBeGreaterThan(label.clientWidth);
    const row = canvasElement.querySelector('[data-frame-head-row]')!.getBoundingClientRect();
    await expect(label.getBoundingClientRect().right).toBeLessThanOrEqual(row.right + 1);
  },
};

/** An address no route has: the head names nothing. */
export const NamesNothing: Story = {
  args: { path: '/nowhere' },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-page-name]')).toBeNull();
  },
};
