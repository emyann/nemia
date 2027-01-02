/**
 * What the stories of the gate's role share (`components/gate/GateRole`): the line at a width, its holders the ones the binding names now,
 * and the api's answers to what its form reads and writes, each write kept in `bound` so the line and the form read it again.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { http, HttpResponse } from 'msw';
import { expect, screen, userEvent, waitFor, within } from 'storybook/test';
import { grown } from 'ui/stories/play';
import type { RoleBinding, RoleSubject, SelfSubjectReview, User } from 'objects';
import { useState, useSyncExternalStore } from 'react';
import { GateRole } from '@/components/gate/GateRole';
import { whoamiQuery } from '@/lib/api/tokens';
import { refusal } from './fixtures/refusal';
import { bindingOf, FACTORY } from './fixtures/roles';

/** A user, as a binding names one, held until `expiresAt` where one is given. */
export const user = (name: string, expiresAt?: string) =>
  ({ kind: 'User', name, ...(expiresAt === undefined ? {} : { expiresAt }) }) satisfies RoleSubject;

/** The time `hours` from now, as a binding writes it. */
export const inHours = (hours: number) => new Date(Date.now() + hours * 3_600_000).toISOString();

/** The binding named as the role is, as a story's writes left it: null where none was written yet. */
let bound: RoleBinding | null = null;
/** Each binding the story put, in order. */
export const puts: unknown[] = [];
const drawers = new Set<() => void>();
const subscribe = (drawn: () => void) => {
  drawers.add(drawn);
  return () => drawers.delete(drawn);
};

/** The story's `beforeEach`: the binding names `subjects`, and nothing was put. */
export const binds = (subjects: RoleSubject[]) => () => {
  bound = bindingOf('signer', 'signer', subjects);
  puts.length = 0;
};

/**
 * What a story draws: who holds the role (null where the read serves none, as a list's item), who looks, and the width; `room`, how tall
 * the ground is, in pixels, where the form opens over it: its picture ends where the ground does.
 */
export type RoleArgs = { holders: RoleSubject[] | null; viewer: string; width: number; room?: number };

/** Who is signed in, as the api says it. */
export const signedIn = (username: string) =>
  ({
    apiVersion: 'nemia/v1',
    kind: 'SelfSubjectReview',
    status: { userInfo: { username, groups: ['system:authenticated'] } },
  }) satisfies SelfSubjectReview;

/** The line at `width`: its holders are `holders`, and once the story put the binding, the owner, who always holds it, and its users. */
export function RoleLine({ holders, viewer, width, room }: RoleArgs) {
  const now = useSyncExternalStore(subscribe, () => bound);
  const [client] = useState(() => {
    const made = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
    made.setQueryData(whoamiQuery.queryKey, signedIn(viewer));
    return made;
  });
  const kept = (now?.spec.subjects ?? []).filter((one) => one.kind !== 'User' || one.name !== 'owner');
  const said = puts.length > 0 ? [user('owner'), ...kept] : holders;
  return (
    <QueryClientProvider client={client}>
      <div data-role-room style={{ width, maxWidth: '100%', minHeight: room }}>
        <GateRole run={{ id: 'r-1', factory: FACTORY }} role={{ name: 'signer', ...(said === null ? {} : { holders: said }) }} />
      </div>
    </QueryClientProvider>
  );
}

/**
 * The api's answers: the binding as it stands, the users there are, and a write, kept, or refused in the words `refused`. The users read
 * again after a write wait on `again`, where a story holds them.
 */
export const roleHandlers = (users: readonly string[], refused?: string, again?: () => Promise<void>) => [
  http.get('/api/namespaces/:namespace/rolebindings/:name', () =>
    bound === null
      ? HttpResponse.json(refusal(404, 'there is no role binding signer in nemia'), { status: 404 })
      : HttpResponse.json(bound),
  ),
  http.get('/api/users', async () => {
    if (puts.length > 0) await again?.();
    return HttpResponse.json({
      apiVersion: 'nemia/v1',
      kind: 'UserList',
      metadata: { resourceVersion: '7' },
      items: users.map(
        (name) =>
          ({
            apiVersion: 'nemia/v1',
            kind: 'User',
            metadata: { name, creationTimestamp: '2026-11-15T18:00:00.000Z', resourceVersion: `${name}-1` },
            status: { tokens: [], roles: [] },
          }) satisfies User,
      ),
    });
  }),
  http.put<{ name: string }, RoleBinding['spec']>('/api/namespaces/:namespace/rolebindings/:name', async ({ request }) => {
    const spec = await request.json();
    if (refused !== undefined) return HttpResponse.json(refusal(403, refused, 'Escalates'), { status: 403 });
    puts.push(spec);
    bound = bindingOf('signer', 'signer', [...spec.subjects]);
    for (const drawn of drawers) drawn();
    return HttpResponse.json(bound);
  }),
];

/** The press that opens the form. */
export const handOnPress = () => screen.getByRole('button', { name: 'Hand on' });

/** Closes the suggestions, which typing in the field opened, so the rest of the form is reached. */
export const suggestionsShut = async () => {
  if (screen.queryByRole('listbox')) await userEvent.keyboard('{Escape}');
  await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull());
};

/** Presses Hand on and answers the plate it grew into, once it has read who the binding names. */
export const openHandOn = async () => {
  await userEvent.click(handOnPress());
  const plate = await grown('Hand on signer');
  await within(plate).findByRole('button', { name: 'Take back from kim' });
  return plate;
};

/** The holders the line names, in order. */
export const namedOn = (root: HTMLElement) =>
  [...root.querySelectorAll('[data-gate-holder]:not([data-leaving])')].map((one) => one.textContent?.replace(',', ''));
