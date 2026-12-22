import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor } from 'storybook/test';
import { DEFAULT_NAMESPACE } from 'objects';
import type { AuditEvent } from '@/lib/api/audit';
import { saysReading } from '../../../.storybook/unread';
import { AuditFeed, AuditReading } from './AuditFeed';

/** A write of `endpoint` that went through, as the record keeps one, made by a person on a token unless `over` says who. */
const wrote = (auditID: string, at: string, endpoint: string, over: Partial<AuditEvent>) =>
  ({
    auditID,
    requestReceivedTimestamp: at,
    stageTimestamp: at,
    requestURI: '/api',
    verb: 'create',
    endpoint,
    user: { username: 'operator', groups: ['system:authenticated'] },
    actor: { kind: 'user', user: 'operator', token: 'laptop' },
    responseStatus: { code: 200, status: 'Success' },
    ...over,
  }) satisfies AuditEvent;

const RUN = { resource: 'runs', namespace: DEFAULT_NAMESPACE, name: 'store-keep-a-revision-per-row-9ykp' };
const WATCHER = { actor: { kind: 'agent', agent: 'watcher' }, user: { username: 'watcher', groups: [] } } satisfies Partial<AuditEvent>;

/** A pairing asked by a device that presented no token, so the record names no actor. */
const NOBODY: AuditEvent = {
  auditID: 'pairing',
  requestReceivedTimestamp: '2026-11-11T18:05:00.000Z',
  stageTimestamp: '2026-11-11T18:05:00.100Z',
  requestURI: '/api/pairings',
  verb: 'create',
  endpoint: 'pairings.ask',
  user: { username: 'system:anonymous', groups: ['system:unauthenticated'] },
  objectRef: { resource: 'pairings' },
  responseStatus: { code: 201, status: 'Success' },
};

/** Two days of writes, one of each way a row is drawn: with words, with a take-back, an agent's, refused, failed, by nobody signed in. */
const EVENTS: AuditEvent[] = [
  wrote('approve', '2026-11-12T11:36:00.000Z', 'runs.approve', {
    objectRef: { ...RUN, step: 'draft' },
    message: 'Good. Keep the old rows readable for one release, then drop them.',
    takeBack: { command: `nemia approve ${RUN.name} draft --off` },
  }),
  wrote('pause', '2026-11-12T11:34:00.000Z', 'server.pause', {
    objectRef: { resource: 'pause' },
    message: 'Moving the server to the new disk, back in ten minutes.',
  }),
  wrote('report', '2026-11-12T11:30:00.000Z', 'runs.condition', {
    ...WATCHER,
    verb: 'update',
    objectRef: { ...RUN, step: 'build' },
    message: 'The tests passed on the pushed commit.',
  }),
  wrote('refused', '2026-11-12T11:12:00.000Z', 'factories.setAccess', {
    ...WATCHER,
    verb: 'update',
    objectRef: { resource: 'factories', name: 'kit' },
    responseStatus: { code: 403, status: 'Failure' },
  }),
  wrote('delete', '2026-11-11T19:40:00.000Z', 'cards.delete', {
    verb: 'delete',
    objectRef: { resource: 'cards', namespace: 'kit', name: 'an-idea-we-dropped' },
  }),
  wrote('failed', '2026-11-11T19:22:00.000Z', 'upgrades.start', {
    objectRef: { resource: 'upgrades' },
    responseStatus: { code: 500, status: 'Failure' },
  }),
  NOBODY,
];

/** The audit log's timeline: at the three widths a page gives it, with more to read, and still being read. */
const meta: Meta<typeof AuditFeed> = {
  title: 'Store/AuditFeed',
  component: AuditFeed,
  args: { events: EVENTS },
  parameters: { room: 1150 },
  render: (args, { parameters }) => (
    <div className="@container/page" style={{ width: Number(parameters.room) }}>
      <AuditFeed {...args} />
    </div>
  ),
};
export default meta;

type Story = StoryObj<typeof AuditFeed>;

/** Nothing of the feed runs past the room it was given. */
const holdsItsRoom = async (canvasElement: HTMLElement) => {
  const room = canvasElement.querySelector<HTMLElement>('.\\@container\\/page');
  await expect(room?.scrollWidth).toBe(room?.clientWidth);
};

/** A wide page: the time, the mark and the sentence, and how to undo it in a column at the right. */
export const Wide: Story = {
  play: async ({ canvasElement }) => {
    const row = (id: string) => canvasElement.querySelector(`[data-audit="${id}"]`);
    await expect(canvasElement.querySelectorAll('[data-audit-day]')).toHaveLength(2);
    await expect(row('approve')?.querySelector('[data-audit-said] a')).toHaveAttribute('href', `/runs/${RUN.name}/steps/draft`);
    await expect(row('approve')?.querySelector('[data-audit-take-back] [data-copy-id]')).not.toBeNull();
    await expect(row('pause')?.querySelector('[data-audit-message]')).toHaveTextContent('Moving the server');
    await expect(row('pause')?.querySelector('[data-audit-take-back]')).toBeNull();
    await expect(row('refused')?.querySelector('[data-audit-failure]')).toHaveTextContent('refused');
    await expect(row('failed')?.querySelector('[data-audit-failure]')).toHaveTextContent('failed');
    await holdsItsRoom(canvasElement);
  },
};

/** A tablet's page: how to undo a write stands under its sentence. */
export const Tablet: Story = {
  parameters: { room: 720 },
  play: ({ canvasElement }) => holdsItsRoom(canvasElement),
};

/** A phone's page: the time joins the line under the sentence. */
export const Phone: Story = {
  parameters: { room: 328 },
  play: ({ canvasElement }) => holdsItsRoom(canvasElement),
};

/** A page with another after it: Show more adds its rows under the last ones, and goes once there is no other. */
export const More: Story = {
  render: function Pages(args) {
    const [all, setAll] = useState(false);
    return <AuditFeed {...args} events={all ? EVENTS : EVENTS.slice(0, 2)} {...(all ? {} : { more: () => setAll(true) })} />;
  },
  play: async ({ canvasElement }) => {
    const more = canvasElement.querySelector<HTMLElement>('[data-audit-more]');
    if (more === null) throw new Error('no Show more');
    await userEvent.click(more);
    await waitFor(() => expect(canvasElement.querySelectorAll('[data-audit]')).toHaveLength(EVENTS.length));
    await expect(canvasElement.querySelector('[data-audit-more]')).toBeNull();
  },
};

/** The record still read: the shape of its rows. */
export const Reading: Story = {
  render: () => <AuditReading />,
  play: saysReading('Reading audit log…'),
};
