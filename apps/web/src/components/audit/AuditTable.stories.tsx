import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { DEFAULT_NAMESPACE } from 'objects';
import type { AuditEvent } from '@/lib/api/audit';
import { saysReading } from '../../../.storybook/unread';
import { AuditReading, AuditTable } from './AuditTable';

const USER = { groups: ['system:authenticated'] };

/** The owner's retry of a run's step, taken back by a command; a label with no take-back; a refused write; an anonymous pairing. */
const EVENTS: AuditEvent[] = [
  {
    auditID: 'a-1',
    requestReceivedTimestamp: '2026-12-06T08:30:00.000Z',
    stageTimestamp: '2026-12-06T08:30:00.100Z',
    requestURI: '/api/namespaces/default/runs/r-1/steps/build/retry',
    verb: 'create',
    endpoint: 'runs.retry',
    user: { username: 'owner', ...USER },
    actor: { kind: 'user', user: 'owner', token: 'laptop' },
    objectRef: { resource: 'runs', subresource: 'retry', namespace: DEFAULT_NAMESPACE, name: 'r-1', step: 'build' },
    responseStatus: { code: 202, status: 'Success' },
    takeBack: { command: 'retry r-1 build --off' },
  },
  {
    auditID: 'a-2',
    requestReceivedTimestamp: '2026-12-06T08:20:00.000Z',
    stageTimestamp: '2026-12-06T08:20:00.100Z',
    requestURI: '/api/namespaces/default/runs/r-1/labels',
    verb: 'create',
    endpoint: 'runs.labels',
    user: { username: 'implementer', ...USER },
    actor: { kind: 'agent', agent: 'implementer', run: 'r-1', step: 'build' },
    objectRef: { resource: 'runs', subresource: 'labels', namespace: DEFAULT_NAMESPACE, name: 'r-1' },
    responseStatus: { code: 200, status: 'Success' },
  },
  {
    auditID: 'a-3',
    requestReceivedTimestamp: '2026-12-06T08:10:00.000Z',
    stageTimestamp: '2026-12-06T08:10:00.100Z',
    requestURI: '/api/namespaces/default/cards',
    verb: 'create',
    endpoint: 'cards.create',
    user: { username: 'operator', ...USER },
    actor: { kind: 'user', user: 'operator', token: 'ops' },
    objectRef: { resource: 'cards', namespace: DEFAULT_NAMESPACE },
    responseStatus: { code: 403, status: 'Failure' },
  },
  {
    auditID: 'a-4',
    requestReceivedTimestamp: '2026-12-06T08:00:00.000Z',
    stageTimestamp: '2026-12-06T08:00:00.100Z',
    requestURI: '/api/pairings',
    verb: 'create',
    endpoint: 'pairings.ask',
    user: { username: 'system:anonymous', groups: ['system:unauthenticated'] },
    objectRef: { resource: 'pairings' },
    responseStatus: { code: 201, status: 'Success' },
  },
];

/** The audit log, one story a state: written, more to read, and still being read. */
const meta: Meta<typeof AuditTable> = {
  title: 'Store/AuditTable',
  component: AuditTable,
  args: { events: EVENTS },
  render: (args) => (
    <div style={{ width: 1100 }}>
      <AuditTable {...args} />
    </div>
  ),
};
export default meta;

type Story = StoryObj<typeof AuditTable>;

/** Four writes: the retry links to its run's step and offers its take-back command with a copy control, the others say None. */
export const Written: Story = {
  play: async ({ canvasElement }) => {
    const rows = canvasElement.querySelectorAll('tbody tr');
    await expect(rows).toHaveLength(EVENTS.length);
    const first = canvasElement.querySelector('[data-audit="a-1"]');
    await expect(first?.querySelector('[data-audit-take-back] [data-copy-id]')).toHaveAttribute('data-copy-id', 'retry r-1 build --off');
    await expect(first?.querySelector('[data-audit-object] a')).toHaveAttribute('href', '/runs/r-1/steps/build');
    await expect(canvasElement.querySelector('[data-audit="a-2"] [data-audit-take-back]')).toHaveTextContent('None');
    await expect(canvasElement.querySelector('[data-audit="a-3"] [data-audit-failure]')).not.toBeNull();
  },
};

/** A page with another after it: a Show more under the table. */
export const More: Story = {
  args: { more: () => undefined },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-audit-more]')).not.toBeNull();
  },
};

/** The record still read: the shape of its table. */
export const Reading: Story = {
  render: () => (
    <div style={{ width: 880 }}>
      <AuditReading />
    </div>
  ),
  play: saysReading('Reading the audit log…'),
};
