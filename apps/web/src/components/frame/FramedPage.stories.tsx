import type { ReactNode } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { QueryClientProvider } from '@tanstack/react-query';
import { expect, waitFor } from 'storybook/test';
import { page } from 'vitest/browser';
import { FloatingColumn, FrameGrid, type PageSpan } from '@/components/look';
import { proposalsQuery } from '@/lib/api/proposals';
import { FACTORY, LISTED, LIST_NOW, LIST_ZONE } from '../../../.storybook/fixtures/proposals';
import { accessStands, acts, reads, ROWS } from '../../../.storybook/fixtures/roles';
import { settingsFactory, settingsSeeded, storageAnswer } from '../../../.storybook/fixtures/settings';
import { FactoryProposals } from '../factory/FactoryProposals';
import { FactorySettings } from '../factory/FactorySettings';
import { RolesPage } from '../role/RolesPage';
import { FrameHeader } from './FrameHeader';
import { FrameSidebarProvider } from './HerSheet';

/** What a story draws: the page's place in the factory, its span, and what marks it read. */
type Args = { place: 'roles' | 'proposals' | 'settings'; span: PageSpan; read: string };

/** Each page's body, as its route draws it. */
const BODIES: Readonly<Record<Args['place'], ReactNode>> = {
  roles: <RolesPage factory={FACTORY} />,
  proposals: <FactoryProposals factory={FACTORY} choice={{}} now={LIST_NOW} timeZone={LIST_ZONE} />,
  settings: <FactorySettings name={FACTORY} search={{}} />,
};

/** The factory's own reads, and its proposals; the roles page's reads alone are asked, and answered by MSW. */
function seed(place: Args['place']) {
  const client = settingsSeeded(settingsFactory());
  client.setQueryData(proposalsQuery(FACTORY).queryKey, LISTED);
  if (place === 'roles') client.setDefaultOptions({ queries: { enabled: true, retry: false, staleTime: Infinity } });
  return client;
}

/** The head and the page's column under it, the page on the frame's grid by its span, as the root route composes them. */
const framed = ({ place, span }: Args) => (
  <QueryClientProvider client={seed(place)}>
    <FrameSidebarProvider>
      <div className="flex min-h-200 flex-col bg-background">
        <FrameHeader path={`/factories/${FACTORY}/${place}`} />
        <main className="@container/page relative flex flex-1 flex-col">
          <FloatingColumn>{span === 'bleed' ? BODIES[place] : <FrameGrid span={span}>{BODIES[place]}</FrameGrid>}</FloatingColumn>
        </main>
      </div>
    </FrameSidebarProvider>
  </QueryClientProvider>
);

/** The room the story's ground keeps on its two sides. */
const GROUND = 48;

/** Opens the window so that the frame is `width` pixels wide, and answers what puts it back. */
const wide = (width: number) => async () => {
  accessStands();
  const { innerWidth, innerHeight } = window;
  await page.viewport(width + GROUND, 900);
  return async () => {
    await page.viewport(innerWidth, innerHeight);
  };
};

/**
 * A page under its head, one of each span on a laptop and on a very wide window: the content starts where the head does, and a span says
 * only how wide it may grow. Each page's name is the head's alone.
 */
const meta: Meta<Args> = {
  title: 'Frame/Page',
  tags: ['network'],
  parameters: { msw: [...acts(), ...reads([ROWS.create]), storageAnswer] },
  render: framed,
  play: async ({ args, canvasElement }) => {
    await waitFor(() => expect(canvasElement.querySelector(args.read)).not.toBeNull(), { timeout: 5000 });
    const leftOf = (selector: string) => canvasElement.querySelector(selector)!.getBoundingClientRect().left;
    await expect(leftOf('[data-frame-grid]')).toBeCloseTo(leftOf('[data-frame-head-row]'), 0);
    await expect(leftOf('[data-frame-span]')).toBeCloseTo(leftOf('[data-head-factory]'), 0);
    await expect(canvasElement.querySelectorAll('h1')).toHaveLength(1);
  },
};
export default meta;

type Story = StoryObj<Args>;

const READING: Args = { place: 'roles', span: 'reading', read: '[data-roles-page="loaded"]' };
const WIDE: Args = { place: 'proposals', span: 'wide', read: '[data-factory-proposal]' };
const BLEED: Args = { place: 'settings', span: 'bleed', read: '[data-disk="files"]' };

/** A reading page on a laptop: its measure, from the left edge. */
export const Reading1440: Story = { args: READING, beforeEach: wide(1440) };

/** A reading page on a very wide window: the same measure, the room at its right. */
export const Reading2560: Story = { args: READING, beforeEach: wide(2560) };

/** A wide page on a laptop: the whole grid. */
export const Wide1440: Story = { args: WIDE, beforeEach: wide(1440) };

/** A wide page on a very wide window: the grid stops at its most, the room past it at the right. */
export const Wide2560: Story = { args: WIDE, beforeEach: wide(2560) };

/** A page with a ground of its own on a laptop: the ground spans the column, its content on the same edge. */
export const Bleed1440: Story = { args: BLEED, beforeEach: wide(1440) };

/** A page with a ground of its own on a very wide window. */
export const Bleed2560: Story = { args: BLEED, beforeEach: wide(2560) };
