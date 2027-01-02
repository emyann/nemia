/**
 * A factory's settings as the api serves them, for the stories that edit one: a mill's, one of each type (`SETTINGS`), the cache a story
 * draws them over, and the api a save asks (`settingsAnswers`), which holds what was written and notes each proposal it was sent.
 */
import { createElement, type ReactNode } from 'react';
import { QueryClientProvider, useQuery } from '@tanstack/react-query';
import { http, HttpResponse } from 'msw';
import type { Decided, Factory as FactoryObject, FactorySetting, FactorySettings, Template } from 'objects';
import { factoriesQuery, type Factory } from '../../src/lib/api/factories';
import { factorySettingsQuery } from '../../src/lib/api/settings';
import { factoryWorkflowsQuery } from '../../src/lib/api/workflows';
import { listing, offering } from './factories';
import { FACTORY, proposal, seeded } from './proposals';
import { refusal } from './refusal';

/** The proposal each save files. */
export const FILED = 'person-m4k2x';

/** A setting nothing reads, with no group, no default and no value, but for what `over` says. */
const setting = (name: string, over: Partial<FactorySetting> & Pick<FactorySetting, 'type' | 'description'>) => ({ name, group: null, default: null, oneOf: null, value: null, readers: [], ...over }) satisfies FactorySetting;

/** A long text of several lines. */
const NOTES = ['Close the north door before the furnace is lit.', 'Sweep the floor twice on a day of casting.', 'Call the foreman past eight.'].join('\n');

/** The step of the workflow `cast` that reads a setting. */
const POUR = { kind: 'step', name: 'pour', workflow: 'cast' } as const;

/** The mill's settings: a number two workflows read, a switch, a short text an agent reads, a long one, and one nothing reads. */
export const SETTINGS: FactorySettings = {
  factory: FACTORY,
  resourceVersion: 'factory-1',
  savesApproved: true,
  settings: [
    setting('courier', { type: 'string', description: 'How the orders leave the mill.', default: 'van', readers: [{ kind: 'agent', name: 'smith', workflow: null }] }),
    setting('dust', { type: 'boolean', description: 'Whether the floor is swept after each order.', default: false, readers: [POUR] }),
    setting('heat', {
      type: 'number',
      description: 'How hot the furnace runs, in hundreds of degrees.',
      default: 3,
      value: 5,
      readers: [POUR, { kind: 'step', name: 'load', workflow: 'ship' }, { kind: 'program', name: 'watch', workflow: null }],
    }),
    setting('notes', { type: 'string', description: 'What the foreman tells every shift.', default: NOTES, readers: [POUR] }),
    setting('shift', { type: 'string', description: 'Which shift the floor works.', default: 'day' }),
  ],
  unread: [],
};

/**
 * `read` with the setting `name` holding `value`, at another version.
 * @param read The settings.
 * @param name The setting's name.
 * @param value The value it holds; null for none.
 */
export const holding = (read: FactorySettings, name: string, value: FactorySetting['value']) =>
  ({
    ...read,
    resourceVersion: `${read.resourceVersion}+`,
    settings: read.settings.map((one) => (one.name === name ? { ...one, value } : one)),
  }) satisfies FactorySettings;

/**
 * The settings of a factory applied from `template`, as the api answers them, none read by anything.
 * @param template The template it applied.
 * @param factory The factory, for the values it holds.
 */
export const settingsOf = (template: Template, factory: Factory) => ({
  factory: factory.name,
  resourceVersion: 'factory-1',
  savesApproved: true,
  settings: Object.entries(template.spec.settings).map(([name, { type, description, group, default: fallback, oneOf }]) =>
    setting(name, { type, description, group: group ?? null, default: fallback ?? null, oneOf: oneOf ?? null, value: factory.template?.settings[name] ?? null }),
  ),
  unread: [],
}) satisfies FactorySettings;

/** What the stand-in api was sent: a proposal's settings with the version it names, or an approval. */
export type Sent = { settings: Record<string, FactorySetting['value']>; at: string } | 'approve';

/**
 * The api as a save asks it: the settings as they are now, a proposal filed, and its approval, which writes the value. Starts from
 * `now` each time the page of a story is drawn.
 * @param sent Where each write is noted, newest last.
 * @param now The settings the factory holds as the save is made, which a story of a change meanwhile makes other than those drawn.
 * @param how What the api answers besides: the value refused with these words, the change widening access, its approval refused.
 */
export const settingsAnswers = (
  sent: Sent[],
  now: FactorySettings = SETTINGS,
  how: { refuses?: string; widens?: boolean; approvalRefused?: string } = {},
) => {
  let read = now;
  return [
    http.get('/api/factories/:name', ({ request }) => {
      if (new URL(request.url).searchParams.get('include') !== 'settings') return undefined;
      if (sent.length === 0) read = now;
      return HttpResponse.json({
        apiVersion: 'nemia/v1',
        kind: 'Factory',
        metadata: { name: read.factory, creationTimestamp: '2026-11-18T10:00:00.000Z', resourceVersion: read.resourceVersion },
        spec: { hires: {}, volumes: [] },
        status: { conditions: [], untrusted: [], settings: read },
      } satisfies FactoryObject);
    }),
    http.post('/api/namespaces/:namespace/proposals', async ({ request }) => {
      const body = (await request.json()) as {
        objects: { metadata: { resourceVersion: string }; spec: { settings: Record<string, FactorySetting['value']> } }[];
      };
      const [object] = body.objects;
      if (object === undefined) return HttpResponse.json(refusal(400, 'no object'), { status: 400 });
      sent.push({ settings: object.spec.settings, at: object.metadata.resourceVersion });
      if (how.refuses !== undefined) return HttpResponse.json(refusal(422, how.refuses), { status: 422 });
      return HttpResponse.json(proposal(FILED, 'waiting', how.widens), { status: 201 });
    }),
    http.post('/api/namespaces/:namespace/proposals/:name/approve', async ({ request }) => {
      const filed = sent.at(-1);
      const { decided } = (await request.json()) as { decided?: Decided };
      if (decided?.how !== 'own') return HttpResponse.json(refusal(400, 'a save is the decision of who presses it'), { status: 400 });
      sent.push('approve');
      if (how.approvalRefused !== undefined) return HttpResponse.json(refusal(409, how.approvalRefused), { status: 409 });
      if (filed !== undefined && filed !== 'approve') for (const [name, value] of Object.entries(filed.settings)) read = holding(read, name, value);
      return HttpResponse.json(proposal(FILED, 'applied'));
    }),
  ];
};

/**
 * What a story of settings reads, each under its query's key: the settings, the factory on its one repository, and its workflows, which
 * say where a reader's page is.
 * @param read The settings.
 */
export const settingsReads = (read: FactorySettings = SETTINGS) =>
  [
    [factorySettingsQuery(FACTORY).queryKey, read],
    [factoriesQuery.queryKey, [offering()]],
    [factoryWorkflowsQuery({ factory: FACTORY, repo: '/work/nemia' }).queryKey, [listing('cast'), listing('ship')]],
  ] as const;

/** What `draw` makes of the settings as the cache holds them, so what a save writes there is drawn. */
function Drawn({ draw }: { draw: (read: FactorySettings) => ReactNode }) {
  const { data } = useQuery(factorySettingsQuery(FACTORY));
  return data === undefined ? null : draw(data);
}

/**
 * The ground of a story of settings: a column `width` wide over a cache that holds `read`.
 * @param props.width The column's width in pixels.
 * @param props.read The settings as the page read them.
 * @param props.children The part, given the settings as the cache then holds them.
 */
export function SettingsGround({
  width = 720,
  read = SETTINGS,
  children,
}: {
  width?: number;
  read?: FactorySettings;
  children: (read: FactorySettings) => ReactNode;
}) {
  const client = seeded([...settingsReads(read)]);
  return createElement(
    QueryClientProvider,
    { client },
    createElement('div', { className: '@container/page', style: { width }, 'data-ground': '' }, createElement(Drawn, { draw: children })),
  );
}
