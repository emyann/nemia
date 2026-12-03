import type { CSSProperties } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { QueryClientProvider } from '@tanstack/react-query';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { DEFAULT_NAMESPACE } from 'objects';
import { factoriesQuery } from '@/lib/api/factories';
import { FACTORY, factoryView, seeded } from '../../../.storybook/fixtures/proposals';
import { FrameHeader } from './FrameHeader';
import { FrameSidebarProvider } from './HerSheet';

/** What a story of the head draws: the page at `path`. */
type Args = { path: string };

/** The page's head at `path`, as wide as a page's column, under the frame's own state. */
const drawn = ({ path }: Args) => (
  <FrameSidebarProvider>
    <div style={{ width: 720, '--frame-top': '4rem' } as CSSProperties}>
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

/** An address no route has: the head names nothing. */
export const NamesNothing: Story = {
  args: { path: '/nowhere' },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-page-name]')).toBeNull();
  },
};
