import { useState, type ReactNode } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import type { Program } from 'objects';
import { factoryProgramsQuery } from '@/lib/api/factories';
import { FactoryPrograms } from './FactoryPrograms';
import { FACTORY, seeded } from '../../../.storybook/fixtures/proposals';

/** A program of the factory named `name`, writing `writes`, its status as given. */
const program = (name: string, writes: string[], status: Program['status']) =>
  ({
    apiVersion: 'nemia/v1',
    kind: 'Program',
    metadata: { name, namespace: FACTORY, creationTimestamp: '2026-11-19T00:00:00.000Z', resourceVersion: 'v1' },
    spec: { run: 'node $WF_CARRIED_FILES/writer.ts', writes },
    status,
  }) satisfies Program;

/** `children` over a query client that holds `items` as the factory's programs, asking the network nothing. */
function Served({ items, children }: { items: readonly Program[]; children: ReactNode }) {
  const [client] = useState(() => seeded([[factoryProgramsQuery(FACTORY).queryKey, items]]));
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

/**
 * A factory's programs on its settings page, a story a state: one running and one down with what to type, one waiting with why, at
 * the page's width and at a narrow one; a factory with none draws
 * nothing.
 */
const meta: Meta<typeof FactoryPrograms> = {
  title: 'Factory/FactoryPrograms',
  component: FactoryPrograms,
  args: { name: FACTORY },
};
export default meta;

type Story = StoryObj<typeof meta>;

/** `items` served as the factory's programs, in the settings page's width. */
const served = (items: readonly Program[], width = 640) =>
  function ServedPrograms(args: Parameters<typeof FactoryPrograms>[0]) {
    return (
      <Served items={items}>
        <div style={{ width }}>
          <FactoryPrograms {...args} />
        </div>
      </Served>
    );
  } satisfies Story['render'];

/** A program that runs, started again once, beside one the runtime settled, which says what to type. */
export const RunningAndDown: Story = {
  render: served([
    program('ci-writer', ['ci'], { phase: 'Running', restarts: 1, since: '2026-11-26T12:00:00.000Z' }),
    program('deploy-writer', ['deployed'], {
      phase: 'Down',
      restarts: 0,
      since: '2026-11-26T12:30:00.000Z',
      message:
        'The program task program-mill-deploy-writer is down and the runtime will not restart it: change its `run:` and apply the template again.',
    }),
  ]),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-factory-program="ci-writer"]')).not.toBeNull();
    await expect(canvasElement.querySelector('[data-factory-program="deploy-writer"] [data-program-fix]')).not.toBeNull();
  },
};

/** A program the runtime has not admitted yet, with why, beside one that runs. */
const waitingItems = [
  program('ci-writer', ['ci'], { phase: 'Running', restarts: 0, since: '2026-11-26T12:00:00.000Z' }),
  program('ci-watch', ['checked'], {
    phase: 'Waiting',
    restarts: 0,
    since: '2026-12-09T13:47:00.000Z',
    message: 'waits for memory: needs 256Mi, 128Mi free',
  }),
];

/** The waiting program says Waiting since its filing, and why. */
const showsWaiting: Story['play'] = async ({ canvasElement }) => {
  const row = canvasElement.querySelector('[data-factory-program="ci-watch"]');
  await expect(row?.querySelector('[data-program-phase="Waiting"]')).not.toBeNull();
  await expect(row?.textContent).toContain('Waiting since');
  await expect(row?.querySelector('[data-program-fix]')?.textContent).toContain('waits for memory');
};

/** A program held back by the runtime: Waiting, since when, and why. */
export const Waiting: Story = { render: served(waitingItems), play: showsWaiting };

/** The same at about the width of a phone: the rows stack and the reason wraps. */
export const WaitingNarrow: Story = { render: served(waitingItems, 360), play: showsWaiting };
