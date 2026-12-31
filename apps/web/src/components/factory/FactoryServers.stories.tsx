import type { CSSProperties } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { http, HttpResponse } from 'msw';
import type { McpServer, McpServerList, SecretList, SignedOut, SignInState } from 'objects';
import { expect, waitFor, within } from 'storybook/test';
import type { FactoryServer, BuiltinServer } from '@/lib/api/factories';
import { FactoryServers, ServerRow } from './FactoryServers';
import { ServerForm } from './ServerForm';
import { ServerStanding } from './ServerRuns';
import { SignInView } from './ServerSignIn';
import { refusal } from '../../../.storybook/fixtures/refusal';
import { saysPending, Unread } from '../../../.storybook/unread';
import { onlyWaits } from '../../../.storybook/waits';

/**
 * A factory's MCP servers: every state a chip carries, a row in each of them, and the form that records a remote one. The colour of a
 * state is what no node test can judge — `needs-auth` is the one that waits on a person, and a state that could not be read is a note
 * in rest and not a caution — so each is drawn here.
 */
const meta: Meta = { title: 'Factory/FactoryServers' };
export default meta;

/** A row of a factory's list, in the state `state`, with whatever else that state comes with. */
const server = (name: string, state: string | null, more: Partial<FactoryServer> = {}) =>
  ({
    name,
    type: 'http',
    url: 'https://api.githubcopilot.com/mcp/',
    state,
    ...more,
  }) satisfies FactoryServer;

/** The box the MCP page gives its list. */
const BOX: CSSProperties = { width: 720 };

/** Nemia's builtin servers, as the form offers them: a press fills the fields, so a person types no address and no client id. */
const BUILTIN: readonly BuiltinServer[] = [
  {
    name: 'github',
    type: 'http',
    url: 'https://api.githubcopilot.com/mcp/',
    oauth: { clientId: 'Iv1.b507a08c87ecfe98', callbackPort: 33418 },
  },
];

/** Every state a chip carries, the two the board draws for itself last: none read, and a word a newer harness grew. */
export const States: StoryObj = {
  render: () => (
    <div className="flex flex-wrap items-center gap-2" style={BOX}>
      {['connected', 'needs-auth', 'failed', 'pending', 'disabled', null, 'reconnecting'].map((state) => (
        <ServerStanding key={state ?? 'unread'} server={{ state }} />
      ))}
    </div>
  ),
};

/** A row in each state: its tools where it has them, its sign-in facts, and the harness's own words where it failed. */
export const Rows: StoryObj = {
  render: () => (
    <ul className="flex flex-col gap-2" style={BOX}>
      <ServerRow
        server={server('github', 'connected', { tools: 42, oauth: { clientId: 'Iv1.b507a08c87ecfe98', callbackPort: 33418 } })}
        pending={false}
        onRemove={() => {}}
        signIn={<SignInView shown={{ at: 'connected' }} refused={null} out={null} onSignIn={() => {}} onSignOut={() => {}} />}
      />
      <ServerRow
        server={server('linear', 'needs-auth', { oauth: { clientId: 'lin_app_01' } })}
        pending={false}
        onRemove={() => {}}
        signIn={<SignInView shown={{ at: 'offer' }} refused={null} out={null} onSignIn={() => {}} onSignOut={() => {}} />}
      />
      <ServerRow server={server('sentry', 'failed', { error: 'connect ETIMEDOUT 140.82.121.6:443' })} pending={false} onRemove={() => {}} />
      <ServerRow server={server('notion', 'pending')} pending={false} onRemove={() => {}} />
      <ServerRow server={server('figma', 'disabled', { type: 'sse' })} pending={false} onRemove={() => {}} />
      <ServerRow server={server('slack', null, { headers: { 'x-team': 'nemia' } })} pending={false} onRemove={() => {}} />
    </ul>
  ),
};

/** Two headers, a long plain one and one that names a key of a Secret with no value yet, in a box `width` wide. */
const headed = (width: number) => (
  <ul style={{ maxWidth: width }}>
    <ServerRow
      server={server('docs', 'pending', {
        url: 'https://docs.example/mcp',
        headers: {
          'X-Toolsets': 'actions,code_security,dependabot,discussions,issues,notifications,pull_requests,repos,secret_protection',
          Authorization: { valueFrom: { secretKeyRef: { name: 'docs', key: 'token' } } },
        },
      })}
      pending={false}
      onRemove={() => {}}
      awaits={[{ name: 'docs', key: 'token' }]}
    />
  </ul>
);

/** Each header on a line of its own: a plain one's value, and the key another is read from. */
export const Headers: StoryObj = { render: () => headed(720) };

/** The same in a narrow column (360 px): the long value wraps, and nothing scrolls sideways. */
export const HeadersNarrow: StoryObj = {
  render: () => headed(328),
  play: async ({ canvasElement }) => {
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth);
  },
};

/** The form as a person meets it: the builtin list to press, Remote chosen, and the fields a remote server needs. */
export const Form: StoryObj = {
  render: () => (
    <div style={BOX}>
      <ServerForm builtin={BUILTIN} pending={false} onRecord={() => {}} />
    </div>
  ),
};

/** The form while a write is in flight: its press is disabled, and nothing of the draft is lost. */
export const Writing: StoryObj = {
  render: () => (
    <div style={BOX}>
      <ServerForm builtin={BUILTIN} pending onRecord={() => {}} />
    </div>
  ),
};

/** A factory's servers while they are read: the wait's glyph and its words. */
export const Reading: StoryObj = {
  args: {},
  render: () => (
    <Unread>
      <div style={BOX}>
        <FactoryServers name="nemia" />
      </div>
    </Unread>
  ),
  play: async (context) => {
    await saysPending('Reading servers…')(context);
    await expect(context.canvasElement.querySelector('[data-plate]'), 'its head counts nothing yet').toHaveTextContent(/^MCP servers$/);
  },
};

/** The reads of the record a story made: how many, and what answers each it holds. */
const reads = { made: 0, held: [] as (() => void)[] };

/** A page of servers holding `items`. */
const page = (items: readonly McpServer[]) =>
  HttpResponse.json({ apiVersion: 'nemia/v1', kind: 'McpServerList', metadata: {}, items } satisfies McpServerList);

/** github as the factory records it, its sign-in Nemia's, in the state `state`. */
const github = (state: 'connected' | 'needs-auth') =>
  ({
    apiVersion: 'nemia/v1',
    kind: 'McpServer',
    metadata: { name: 'github', namespace: 'nemia', creationTimestamp: '2026-10-22T12:00:00.000Z', resourceVersion: '1' },
    spec: { type: 'http', url: 'https://api.githubcopilot.com/mcp/', oauth: { clientId: 'Iv1.b507a08c87ecfe98' } },
    status: { state },
  }) satisfies McpServer;

/** The record's reads: the first answered by `first`, each later one held until the story answers it with github needing a sign-in. */
const record = (first: () => Response) => [
  http.get('/api/namespaces/:namespace/secrets', () =>
    HttpResponse.json({ apiVersion: 'nemia/v1', kind: 'SecretList', metadata: { remainingItemCount: 0 }, items: [] } satisfies SecretList),
  ),
  http.get('/api/mcpservers', () => page([])),
  http.get('/api/namespaces/:namespace/mcpservers', async () => {
    reads.made += 1;
    if (reads.made === 1) return first();
    await new Promise<void>((resolve) => reads.held.push(resolve));
    return page([github('needs-auth')]);
  }),
];

/** Starts a story's reads over. */
const readsAnew = () => {
  reads.made = 0;
  reads.held.length = 0;
};

/** Answers the read `canvas` holds, and waits until no press of it waits. */
const answered = async (canvas: HTMLElement) => {
  for (const answer of reads.held.splice(0)) answer();
  await waitFor(() => expect(canvas.querySelector('button [data-pending]')).toBeNull());
};

/** The section over the record the story's handlers serve. */
const section = () => (
  <div style={BOX}>
    <FactoryServers name="nemia" />
  </div>
);

/** Check again pressed after a first read the api refused: the press waits though nothing was read yet, and the servers come. */
export const CheckedAfterARefusal: StoryObj = {
  args: {},
  tags: ['network'],
  parameters: { msw: record(() => HttpResponse.json(refusal(500, 'the harness did not answer'), { status: 500 })) },
  beforeEach: readsAnew,
  render: section,
  play: async ({ canvasElement, userEvent }) => {
    const again = within(canvasElement).getByRole('button', { name: 'Check again' });
    await waitFor(() => expect(again).toBeEnabled());
    await userEvent.click(again);
    await waitFor(() => expect(reads.held).toHaveLength(1));
    await onlyWaits(canvasElement, 'Check again', []);
    await answered(canvasElement);
    await expect(within(canvasElement).getByRole('button', { name: 'Sign in' })).toBeEnabled();
  },
};

/** A record the api refuses: its words stand in the form, above Record, what was typed stays, and nothing is said under the form. */
export const RecordRefused: StoryObj = {
  args: {},
  tags: ['network'],
  parameters: {
    msw: [
      ...record(() => page([])),
      http.put('/api/namespaces/:namespace/mcpservers/:name', () =>
        HttpResponse.json(refusal(422, 'the address is not one the server can reach'), { status: 422 }),
      ),
    ],
  },
  beforeEach: readsAnew,
  render: section,
  play: async ({ canvasElement, userEvent }) => {
    const name = await within(canvasElement).findByRole('textbox', { name: 'Name' });
    await userEvent.type(name, 'docs');
    await userEvent.type(within(canvasElement).getByRole('textbox', { name: 'Address' }), 'https://docs.example/mcp{Enter}');
    const form = canvasElement.querySelector<HTMLElement>('[data-server-form]')!;
    const said = await within(form).findByText('the address is not one the server can reach');
    const button = within(form).getByRole('button', { name: 'Record' });
    await expect(said.getBoundingClientRect().bottom).toBeLessThanOrEqual(button.getBoundingClientRect().top);
    await expect(name).toHaveValue('docs');
    await expect(canvasElement.querySelector('[data-servers-refused]')).toBeNull();
  },
};

/** Sign out pressed, the servers being read again after it: Sign out alone waits, and Check again is off with no wait. */
export const SignedOutOf: StoryObj = {
  args: {},
  tags: ['network'],
  parameters: {
    msw: [
      ...record(() => page([github('connected')])),
      http.get('/api/namespaces/:namespace/mcpservers/:name/sign-in', () => HttpResponse.json({ state: 'none' } satisfies SignInState)),
      http.delete('/api/namespaces/:namespace/mcpservers/:name/sign-in', () =>
        HttpResponse.json({ ended: 'signed-out' } satisfies SignedOut),
      ),
    ],
  },
  beforeEach: readsAnew,
  render: section,
  play: async ({ canvasElement, userEvent }) => {
    await userEvent.click(await within(canvasElement).findByRole('button', { name: 'Sign out' }));
    await waitFor(() => expect(reads.held).toHaveLength(1));
    await onlyWaits(canvasElement, 'Sign out', ['Check again']);
    await answered(canvasElement);
    await expect(within(canvasElement).getByRole('button', { name: 'Sign in' })).toBeEnabled();
  },
};

/** Whether the waiting sign-in a story holds was cancelled. */
const cancel = { asked: false };

/** A waiting sign-in cancelled, its state read before the servers are: the Sign in that takes its place is off until they are. */
export const SignInCancelled: StoryObj = {
  args: {},
  tags: ['network'],
  parameters: {
    msw: [
      ...record(() => page([github('needs-auth')])),
      http.get('/api/namespaces/:namespace/mcpservers/:name/sign-in', () => {
        const until = '2026-10-22T12:05:00.000Z';
        const started = { route: 'device', userCode: 'WDJB-MJHT', verificationUri: 'https://github.com/login/device', until } as const;
        return HttpResponse.json((cancel.asked ? { state: 'none' } : { state: 'waiting', until, started }) satisfies SignInState);
      }),
      http.delete('/api/namespaces/:namespace/mcpservers/:name/sign-in', () => {
        cancel.asked = true;
        return HttpResponse.json({ ended: 'cancelled' } satisfies SignedOut);
      }),
    ],
  },
  beforeEach: () => {
    readsAnew();
    cancel.asked = false;
  },
  render: section,
  play: async ({ canvasElement, userEvent }) => {
    await userEvent.click(await within(canvasElement).findByRole('button', { name: 'Cancel' }));
    const signIn = await within(canvasElement).findByRole('button', { name: 'Sign in' });
    await expect(reads.held).not.toHaveLength(0);
    await expect(signIn).toBeDisabled();
    await answered(canvasElement);
    await waitFor(() => expect(signIn).toBeEnabled());
  },
};

/** A local server whose environment names a Secret with no value: the key it awaits, and Set. */
export const AwaitsSecret: StoryObj = {
  args: {},
  render: () => (
    <div style={{ width: 328 }}>
      <ul>
        <ServerRow
          server={server('notes', null, {
            type: 'stdio',
            package: { registryType: 'npm', identifier: '@acme/notes', version: '1.2.3' },
            env: { LOG: 'info', TOKEN: { valueFrom: { secretKeyRef: { name: 'github', key: 'token' } } } },
            install: { phase: 'installed' },
          })}
          pending={false}
          onRemove={() => {}}
          awaits={[{ name: 'github', key: 'token' }]}
        />
      </ul>
    </div>
  ),
  play: async ({ canvasElement }) => {
    const row = within(canvasElement);
    await expect(row.getByText('TOKEN from github/token')).toBeVisible();
    await expect(row.getByText('Awaited')).toBeVisible();
    await expect(row.getByRole('button', { name: 'Set github/token' })).toBeVisible();
  },
};
