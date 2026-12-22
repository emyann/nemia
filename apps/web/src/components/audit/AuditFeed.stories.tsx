import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { DEFAULT_NAMESPACE } from 'objects';
import type { AuditEvent } from '@/lib/api/audit';
import { saysReading } from '../../../.storybook/unread';
import { AuditFeed, AuditReading } from './AuditFeed';

const USER = { groups: ['system:authenticated'] };

/**
 * The owner's retry of a run's step, with the words they gave and the command that undoes it; a session's label; a refused card; an
 * anonymous pairing; the store paused with its why; a program's condition.
 */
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
    said: 'Main moved under it: merge the base, resolve the two conflicts and sign off again.',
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
  {
    auditID: 'a-5',
    requestReceivedTimestamp: '2026-12-06T07:50:00.000Z',
    stageTimestamp: '2026-12-06T07:50:00.100Z',
    requestURI: '/api/pause',
    verb: 'create',
    endpoint: 'server.pause',
    user: { username: 'owner', ...USER },
    actor: { kind: 'user', user: 'owner', token: 'laptop' },
    objectRef: { resource: 'pause' },
    responseStatus: { code: 200, status: 'Success' },
    said: 'Upgrade to the next release',
  },
  {
    auditID: 'a-6',
    requestReceivedTimestamp: '2026-12-06T07:40:00.000Z',
    stageTimestamp: '2026-12-06T07:40:00.100Z',
    requestURI: '/api/namespaces/default/runs/r-1/steps/build/conditions/ci',
    verb: 'update',
    endpoint: 'runs.condition',
    user: { username: 'ci-watch', ...USER },
    actor: { kind: 'agent', agent: 'ci-watch', run: 'r-1', step: 'build' },
    objectRef: { resource: 'runs', subresource: 'conditions', namespace: DEFAULT_NAMESPACE, name: 'r-1', step: 'build' },
    responseStatus: { code: 200, status: 'Success' },
  },
];

/** The audit log, one story a state: written, at the two narrower widths, more to read, and still being read. */
const meta: Meta<typeof AuditFeed> = {
  title: 'Store/AuditFeed',
  component: AuditFeed,
  args: { events: EVENTS },
  render: (args) => (
    <div style={{ width: 1100 }}>
      <AuditFeed {...args} />
    </div>
  ),
};
export default meta;

type Story = StoryObj<typeof AuditFeed>;

/**
 * Six writes, each a sentence: the retry names its step and links to it, quotes the words given with it and offers the command that
 * undoes it; the pause quotes its why and names no object; the refused card is tagged; a write with nothing to undo offers nothing.
 */
export const Written: Story = {
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelectorAll('[data-audit-feed] > li')).toHaveLength(EVENTS.length);
    const first = canvasElement.querySelector('[data-audit="a-1"]');
    await expect(first?.querySelector('[data-audit-what]')).toHaveTextContent('retried');
    await expect(first?.querySelector('[data-audit-undo] [data-copy-id]')).toHaveAttribute('data-copy-id', 'retry r-1 build --off');
    await expect(first?.querySelector('[data-audit-object] a')).toHaveAttribute('href', '/runs/r-1/steps/build');
    await expect(first?.querySelector('[data-audit-said]')).toHaveTextContent('Main moved under it');
    await expect(canvasElement.querySelector('[data-audit="a-2"] [data-audit-undo]')).toBeNull();
    await expect(canvasElement.querySelector('[data-audit="a-3"] [data-audit-failure]')).not.toBeNull();
    const pause = canvasElement.querySelector('[data-audit="a-5"]');
    await expect(pause?.querySelector('[data-audit-what]')).toHaveTextContent('paused the store');
    await expect(pause?.querySelector('[data-audit-object]')).toBeNull();
    await expect(canvasElement.querySelector('[data-audit="a-6"] [data-audit-what]')).toHaveTextContent('wrote the condition ci on');
  },
};

/** At a tablet's width: the time keeps its column, and the undo sits under its sentence. */
export const Medium: Story = {
  render: (args) => (
    <div style={{ width: 720 }}>
      <AuditFeed {...args} />
    </div>
  ),
};

/** At a phone's width: each row stacks its sentence, its words, its time and its undo. */
export const Narrow: Story = {
  render: (args) => (
    <div style={{ width: 360 }}>
      <AuditFeed {...args} />
    </div>
  ),
};

/** A page with another after it: a Show more under the feed. */
export const More: Story = {
  args: { more: () => undefined },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-audit-more]')).not.toBeNull();
  },
};

/** The record still read: the shape of its feed. */
export const Reading: Story = {
  render: () => (
    <div style={{ width: 880 }}>
      <AuditReading />
    </div>
  ),
  play: saysReading('Reading audit log…'),
};
