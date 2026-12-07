import { QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { proposalsQuery } from '@/lib/api/proposals';
import { FactoryProposals } from './FactoryProposals';
import { FACTORY, LISTED, LISTED_AT_REST, LIST_NOW, LIST_ZONE, seeded } from '../../../.storybook/fixtures/proposals';

/**
 * The proposals of a factory, on their own page: a line of counts, the filter rail, what waits first in a yellow frame, then each day's
 * rows, newest first; a filter's choice with the bar that says what is shown, and a factory with none. The days and hours are said in
 * Paris at a fixed instant, so a picture is the same on every machine.
 */
const meta: Meta<typeof FactoryProposals> = {
  title: 'Factory/FactoryProposals',
  component: FactoryProposals,
  args: { factory: FACTORY, choice: {}, now: LIST_NOW, timeZone: LIST_ZONE },
  render: (args) => (
    <QueryClientProvider client={seeded([[proposalsQuery(args.factory).queryKey, LISTED]])}>
      <div style={{ width: 1120 }}>
        <FactoryProposals {...args} />
      </div>
    </QueryClientProvider>
  ),
};
export default meta;

type Story = StoryObj<typeof FactoryProposals>;

/** One proposal waits: it comes first in its yellow frame, its Review the view's one filled action, the days under it. */
export const Waiting: Story = {
  play: async ({ canvasElement }) => {
    const waiting = canvasElement.querySelector('[data-proposals-waiting]');
    const firstDay = canvasElement.querySelector('[data-proposals-day]');
    await expect(waiting?.querySelector('[data-factory-proposal="person-w14y1"]')).not.toBeNull();
    await expect(waiting!.compareDocumentPosition(firstDay!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await expect(canvasElement.querySelectorAll('[data-cut-button]')).toHaveLength(1);
    await expect(canvasElement.querySelector('[data-proposals-filtered]')).toBeNull();
  },
};

/** None waits: the days alone, newest first. */
export const Listed: Story = {
  render: (args) => (
    <QueryClientProvider client={seeded([[proposalsQuery(args.factory).queryKey, LISTED_AT_REST]])}>
      <div style={{ width: 1120 }}>
        <FactoryProposals {...args} />
      </div>
    </QueryClientProvider>
  ),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-proposals-waiting]')).toBeNull();
    const days = [...canvasElement.querySelectorAll('[data-proposals-day]')].map((day) => day.getAttribute('data-proposals-day'));
    await expect(days).toEqual(['2026-12-06', '2026-12-05', '2026-12-04', '2026-12-03', '2026-11-30']);
    await expect(canvasElement.querySelector('[data-proposals-day] h2')?.textContent).toContain('TODAY · SUN 6 DEC');
    await expect(canvasElement.querySelectorAll('[data-cut-button]')).toHaveLength(0);
    const edges = (selector: string) =>
      [...canvasElement.querySelectorAll('[data-factory-proposal]')].map((row) =>
        Math.round(row.querySelector(selector)?.getBoundingClientRect().left ?? -1),
      );
    await expect(new Set(edges('[data-who-label]')).size).toBe(1);
    await expect(new Set(edges('[data-actor]')).size).toBe(1);
  },
};

/** Applied chosen: the bar says what is shown, with Show all, and the plate of what waits is gone. */
export const Filtered: Story = {
  args: { choice: { status: 'applied' } },
  play: async ({ canvasElement }) => {
    const bar = canvasElement.querySelector('[data-proposals-filtered]');
    await expect(bar?.textContent).toContain('Show all');
    await expect(canvasElement.querySelector('[data-proposals-waiting]')).toBeNull();
    await expect(canvasElement.querySelector('[data-proposal-phase="declined"]')).toBeNull();
  },
};

/** A choice no proposal holds, from an old or mistyped link: the whole list shows, with no bar. */
export const ChoiceNoProposalHolds: Story = {
  args: { choice: { workflow: 'nowhere' } },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-proposals-filtered]')).toBeNull();
    await expect(canvasElement.querySelector('[data-proposals-waiting]')).not.toBeNull();
  },
};

/** A factory with no proposal: one line that says so. */
export const None: Story = {
  args: { factory: 'empty' },
  render: (args) => (
    <QueryClientProvider client={seeded([[proposalsQuery(args.factory).queryKey, []]])}>
      <div style={{ width: 640 }}>
        <FactoryProposals {...args} />
      </div>
    </QueryClientProvider>
  ),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-no-proposals="empty"]')).not.toBeNull();
  },
};
